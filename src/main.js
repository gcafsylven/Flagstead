import { FACTION, SCENARIOS, TILE_H, TILE_W, gridToWorld } from './constants.js';
import { createAIController, stepAI } from './ai.js';
import { SoundEngine } from './audio.js';
import { diagnoseRoadFailure, findRoadPath } from './pathfinding.js';
import { pickVertex, renderMinimap, renderWorld } from './renderer.js';
import {
  buildRoad,
  createGameState,
  deserializeState,
  findHQ,
  pushNotification,
  serializeState,
  stepSimulation,
} from './simulation.js';
import { UIController } from './ui.js';
import { BuildBar, tryPlaceSelected } from './buildBar.js';
import { whenBuildingSpritesReady } from './buildingSprites.js';
import { whenWorldSpritesReady } from './worldSprites.js';
import { initVersionCheck } from './version.js';

initVersionCheck();

class FlagsteadApp {
  constructor() {
    this.canvas = document.getElementById('world-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.sound = new SoundEngine();
    this.camera = { x: 0, y: 0, zoom: 1.16, targetZoom: 1.16, zoomAnchorX: 0, zoomAnchorY: 0 };
    this.keys = new Set();
    this.isPanning = false;
    this.panDragged = false;
    this.panStart = { x: 0, y: 0, camX: 0, camY: 0 };
    this.leftPan = null;
    this.touchPan = null;
    this.touchPinch = null;
    this.minimapDragging = false;

    this.uiState = {
      showSites: false,
      hoverVertex: null,
      selected: null,
      roadMode: false,
      roadStartFlagId: null,
      roadPreviewPath: null,
      roadPreviewValid: false,
      placeType: null,
    };
    this.lastMouse = null;

    this.state = createGameState(SCENARIOS[0]);
    this.ai = createAIController();
    this.ui = new UIController(this);
    this.buildBar = new BuildBar(this);

    this.handleResize();
    this.centerOnHQ();
    this.bindInputEvents();
    this.ui.syncTopButtons();
    this.ui.renderHUD();

    // Expose debug hook for automated browser inspection
    window.__flagsteadApp = this;

    // Wait until all HD PNG manifests & sprites finish preloading so the very first
    // rendered frame is pure diorama art (zero flash of legacy vector fallbacks!).
    Promise.all([whenBuildingSpritesReady(), whenWorldSpritesReady()]).then(() => {
      const loader = document.getElementById('boot-loader');
      if (loader) {
        loader.classList.add('fade-out');
        setTimeout(() => loader.remove(), 260);
      }
      this.ui.renderHUD();
      if (this.buildBar && this.buildBar.openSize !== null) {
        this.buildBar.togglePanel(this.buildBar.openSize);
      }
      this.lastTime = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    });
  }

  startScenario(scenario) {
    this.state = createGameState(scenario);
    this.ai = createAIController();
    this.ui.shownVictoryModal = false;
    this.cancelRoadMode();
    this.ui.closeContextPopup();
    this.centerOnHQ();
    this.ui.syncTopButtons();
    this.ui.renderHUD();
  }

  saveGame() {
    try {
      localStorage.setItem('flagstead_save_v1', serializeState(this.state));
      pushNotification(this.state, 'Empire saved to browser storage!', 'success');
      this.sound.play('place_flag');
    } catch (e) {
      pushNotification(this.state, 'Could not save game: storage full.', 'warning');
    }
  }

  loadGame() {
    const raw = localStorage.getItem('flagstead_save_v1') || localStorage.getItem('settlers2_save_v1');
    if (!raw) return;
    try {
      this.state = deserializeState(raw);
      this.ai = createAIController();
      this.ui.shownVictoryModal = false;
      this.cancelRoadMode();
      this.ui.closeContextPopup();
      this.centerOnHQ();
      this.ui.syncTopButtons();
      this.ui.renderHUD();
      pushNotification(this.state, 'Saved empire loaded!', 'success');
    } catch (e) {
      pushNotification(this.state, 'Failed to load saved game.', 'danger');
    }
  }

  handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvasW = window.innerWidth;
    this.canvasH = window.innerHeight;
    this.canvas.width = Math.floor(this.canvasW * dpr);
    this.canvas.height = Math.floor(this.canvasH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  centerOnHQ() {
    const hq = findHQ(this.state, FACTION.PLAYER);
    if (hq) this.panToGrid(hq.x, hq.y);
  }

  panToGrid(gx, gy) {
    const { map } = this.state;
    const x = Math.max(0, Math.min(map.width - 1, gx));
    const y = Math.max(0, Math.min(map.height - 1, gy));
    const pos = gridToWorld(x, y, map.elevation[map.idx(x, y)]);
    this.camera.x = pos.wx;
    this.camera.y = pos.wy;
    this.clampCamera();
  }

  clampCamera() {
    const { map } = this.state;
    const maxW = map.width * TILE_W;
    const maxH = map.height * TILE_H;
    this.camera.x = Math.max(0, Math.min(maxW, this.camera.x));
    this.camera.y = Math.max(-40, Math.min(maxH, this.camera.y));
  }

  togglePause() {
    this.state.paused = !this.state.paused;
    this.ui.syncTopButtons();
  }

  setSpeed(s) {
    this.state.paused = false;
    this.state.speed = s;
    this.ui.syncTopButtons();
  }

  toggleSites() {
    // build-site icons removed: placement now uses the bottom build bar
    this.ui.syncTopButtons();
  }

  toggleFog() {
    this.state.revealAllMap = !this.state.revealAllMap;
    this.state.fogVersion = (this.state.fogVersion || 0) + 1;
    this.ui.syncTopButtons();
  }

  startRoadMode(flagId, clientX = null, clientY = null) {
    const flag = this.state.flags.get(flagId);
    if (!flag || flag.faction !== FACTION.PLAYER) return;
    if (typeof document !== 'undefined' && document.activeElement?.blur) {
      document.activeElement.blur();
    }
    this.ui.closeContextPopup();
    this.uiState.roadMode = true;
    this.uiState.roadStartFlagId = flagId;
    this.uiState.roadPreviewPath = null;
    this.uiState.roadPreviewValid = false;
    this.canvas.style.cursor = 'crosshair';
    if (clientX !== null && clientY !== null) {
      this.uiState.hoverVertex = pickVertex(this.state, this.camera, clientX, clientY, this.canvasW, this.canvasH, true);
      this.updateRoadPreview();
    }
    this.ui.syncTopButtons();
  }

  beginPlacement(typeId) {
    this.cancelRoadMode();
    this.ui.closeContextPopup();
    this.uiState.placeType = typeId;
    this.canvas.style.cursor = 'crosshair';
    this.buildBar.setPlacing(typeId);
  }

  cancelPlacement() {
    if (!this.uiState.placeType) return;
    this.uiState.placeType = null;
    this.canvas.style.cursor = 'default';
    this.buildBar.setPlacing(null);
  }

  cancelRoadMode() {
    this.uiState.roadMode = false;
    this.uiState.roadStartFlagId = null;
    this.uiState.roadPreviewPath = null;
    this.uiState.roadPreviewValid = false;
    this.canvas.style.cursor = 'default';
    this.ui.syncTopButtons();
  }

  updateRoadPreview() {
    if (!this.uiState.roadMode || !this.uiState.hoverVertex) {
      this.uiState.roadPreviewPath = null;
      this.uiState.roadPreviewValid = false;
      return;
    }
    const startFlag = this.state.flags.get(this.uiState.roadStartFlagId);
    if (!startFlag) {
      this.cancelRoadMode();
      return;
    }
    const hv = this.uiState.hoverVertex;
    if (hv.x === startFlag.x && hv.y === startFlag.y) {
      this.uiState.roadPreviewPath = null;
      return;
    }
    const path = findRoadPath(this.state, startFlag.x, startFlag.y, hv.x, hv.y, FACTION.PLAYER, 56, true);
    if (path && path.length >= 2) {
      const el = document.getElementById('road-banner-text');
      if (el) el.innerHTML = '🛤 <strong>Road Mode:</strong> Click a destination flag or valid land tile. Right-click or <kbd>Esc</kbd> to finish.';
      this.uiState.roadPreviewPath = path;
      this.uiState.roadPreviewValid = true;
    } else {
      this.uiState.roadPreviewPath = [{ x: startFlag.x, y: startFlag.y }, { x: hv.x, y: hv.y }];
      this.uiState.roadPreviewValid = false;
      const why = diagnoseRoadFailure(this.state, startFlag.x, startFlag.y, hv.x, hv.y, FACTION.PLAYER);
      const el = document.getElementById('road-banner-text');
      if (el) el.textContent = `🛤 No road possible: ${why}`;
      return;
    }
  }

  bindInputEvents() {
    window.addEventListener('resize', () => this.handleResize());

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);

      if (e.code === 'Space') {
        e.preventDefault();
        this.toggleSites();
      } else if (k === 'escape') {
        this.ui.closeGameMenu();
        if (this.uiState.placeType || this.buildBar.openSize !== null) {
          e.preventDefault();
          this.cancelPlacement();
          this.buildBar.togglePanel(null);
        } else if (this.uiState.roadMode) {
          e.preventDefault();
          this.cancelRoadMode();
        } else {
          this.ui.closeContextPopup();
          this.ui.closeModal();
        }
      } else if (k === 'h') {
        this.centerOnHQ();
      } else if (k === 'p') {
        this.togglePause();
      } else if (k === '1') {
        this.setSpeed(1);
      } else if (k === '2') {
        this.setSpeed(2);
      } else if (k === '3') {
        this.setSpeed(4);
      } else if (k === 'i') {
        this.ui.openInventoryModal();
      } else if (k === 'm') {
        this.ui.openManageModal();
      } else if (k === 'f') {
        this.toggleFog();
      } else if (k === '+' || k === '=') {
        this.camera.targetZoom = Math.min(2.1, this.camera.targetZoom * 1.07);
        this.camera.zoomAnchorX = this.canvasW * 0.5;
        this.camera.zoomAnchorY = this.canvasH * 0.5;
      } else if (k === '-' || k === '_') {
        this.camera.targetZoom = Math.max(0.45, this.camera.targetZoom / 1.07);
        this.camera.zoomAnchorX = this.canvasW * 0.5;
        this.camera.zoomAnchorY = this.canvasH * 0.5;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    // Canvas mouse interactions
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      this.sound.unlock();
      if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this.isPanning = true;
        this.panDragged = false;
        this.panStart = { x: e.clientX, y: e.clientY, camX: this.camera.x, camY: this.camera.y };
        this.canvas.style.cursor = 'grabbing';
        return;
      }

      if (e.button === 0) {
        this.leftPan = {
          x: e.clientX,
          y: e.clientY,
          camX: this.camera.x,
          camY: this.camera.y,
          dragged: false,
        };
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isPanning) {
        const dx = e.clientX - this.panStart.x;
        const dy = e.clientY - this.panStart.y;
        if (Math.hypot(dx, dy) > 4) this.panDragged = true;
        this.camera.x = this.panStart.camX - dx / this.camera.zoom;
        this.camera.y = this.panStart.camY - dy / this.camera.zoom;
        this.clampCamera();
        return;
      }

      if (this.leftPan) {
        const dx = e.clientX - this.leftPan.x;
        const dy = e.clientY - this.leftPan.y;
        if (!this.leftPan.dragged && Math.hypot(dx, dy) > 6) {
          this.leftPan.dragged = true;
          this.canvas.style.cursor = 'grabbing';
        }
        if (this.leftPan.dragged) {
          this.camera.x = this.leftPan.camX - dx / this.camera.zoom;
          this.camera.y = this.leftPan.camY - dy / this.camera.zoom;
          this.clampCamera();
          return;
        }
      }

      this.lastMouse = { x: e.clientX, y: e.clientY };
      if (e.target === this.canvas) {
        const prevHover = this.uiState.hoverVertex;
        const nextHover = pickVertex(this.state, this.camera, e.clientX, e.clientY, this.canvasW, this.canvasH, this.uiState.roadMode);
        this.uiState.hoverVertex = nextHover;
        if (this.uiState.roadMode) {
          const changed = !prevHover || !nextHover || prevHover.x !== nextHover.x || prevHover.y !== nextHover.y;
          if (changed) {
            this.updateRoadPreview();
          }
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.isPanning) {
        this.isPanning = false;
        this.canvas.style.cursor = (this.uiState.roadMode || this.uiState.placeType) ? 'crosshair' : 'default';
        if (e.button === 2 && !this.panDragged) {
          // Quick right-click cancels road mode or closes popup
          if (this.uiState.placeType) this.cancelPlacement();
          else if (this.uiState.roadMode) this.cancelRoadMode();
          else this.ui.closeContextPopup();
        }
      }
      if (e.button === 0 && this.leftPan) {
        const wasDragged = this.leftPan.dragged;
        this.leftPan = null;
        this.canvas.style.cursor = (this.uiState.roadMode || this.uiState.placeType) ? 'crosshair' : 'default';
        if (!wasDragged) {
          this.handleWorldClick(e.clientX, e.clientY);
        }
      }
      this.minimapDragging = false;
    });

    // Native mobile touch panning, tap-to-select & two-finger pinch zoom
    this.canvas.addEventListener('touchstart', (e) => {
      this.sound.unlock();
      if (e.touches.length === 1) {
        const t = e.touches[0];
        this.touchPan = {
          x: t.clientX,
          y: t.clientY,
          lastX: t.clientX,
          lastY: t.clientY,
          camX: this.camera.x,
          camY: this.camera.y,
          dragged: false,
          pinched: false,
        };
        this.touchPinch = null;
      } else if (e.touches.length === 2) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        this.touchPinch = {
          d0: Math.max(10, dist),
          zoom0: this.camera.zoom,
        };
        if (this.touchPan) this.touchPan.pinched = true;
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && this.touchPinch) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const mx = (t0.clientX + t1.clientX) * 0.5 - this.canvasW * 0.5;
        const my = (t0.clientY + t1.clientY) * 0.5 - this.canvasH * 0.5;
        const oldZoom = this.camera.zoom;
        const newZoom = Math.max(0.48, Math.min(2.1, this.touchPinch.zoom0 * (dist / this.touchPinch.d0)));
        if (Math.abs(newZoom - oldZoom) > 0.0005) {
          this.camera.x += mx * (1 / oldZoom - 1 / newZoom);
          this.camera.y += my * (1 / oldZoom - 1 / newZoom);
          this.camera.zoom = newZoom;
          this.camera.targetZoom = newZoom;
          this.clampCamera();
        }
      } else if (e.touches.length === 1 && this.touchPan && !this.touchPan.pinched) {
        e.preventDefault();
        const t = e.touches[0];
        const dx = t.clientX - this.touchPan.x;
        const dy = t.clientY - this.touchPan.y;
        this.touchPan.lastX = t.clientX;
        this.touchPan.lastY = t.clientY;
        if (!this.touchPan.dragged && Math.hypot(dx, dy) > 8) {
          this.touchPan.dragged = true;
        }
        if (this.touchPan.dragged) {
          this.camera.x = this.touchPan.camX - dx / this.camera.zoom;
          this.camera.y = this.touchPan.camY - dy / this.camera.zoom;
          this.clampCamera();
        }
      }
    }, { passive: false });

    this.canvas.addEventListener('touchend', (e) => {
      if (e.touches.length === 0) {
        if (this.touchPan && !this.touchPan.dragged && !this.touchPan.pinched) {
          e.preventDefault();
          const t = e.changedTouches[0];
          const cx = t ? t.clientX : this.touchPan.lastX;
          const cy = t ? t.clientY : this.touchPan.lastY;
          this.handleWorldClick(cx, cy);
        }
        this.touchPan = null;
        this.touchPinch = null;
      } else if (e.touches.length === 1 && this.touchPinch) {
        // One finger lifted after pinch: avoid snapping into a stray click
        this.touchPinch = null;
        if (this.touchPan) this.touchPan.pinched = true;
      }
    }, { passive: false });

    this.canvas.addEventListener('touchcancel', () => {
      this.touchPan = null;
      this.touchPinch = null;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        // Smooth, gentle zoom that works evenly for both trackpads and mouse wheels!
        let delta = e.deltaY;
        if (e.deltaMode === 1) delta *= 24; // line-mode mouse wheel
        delta = Math.max(-55, Math.min(55, delta));
        const factor = Math.exp(-delta * 0.0018);
        this.camera.targetZoom = Math.max(0.48, Math.min(2.1, this.camera.targetZoom * factor));
        this.camera.zoomAnchorX = e.clientX;
        this.camera.zoomAnchorY = e.clientY;
      },
      { passive: false }
    );

    // Minimap click & drag navigation (mouse + touch)
    const panFromMinimap = (pt) => {
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (pt.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (pt.clientY - rect.top) / rect.height));
      this.camera.x = nx * this.state.map.width * TILE_W;
      this.camera.y = ny * this.state.map.height * TILE_H;
      this.clampCamera();
    };
    this.minimapCanvas.addEventListener('mousedown', (e) => {
      this.minimapDragging = true;
      panFromMinimap(e);
    });
    this.minimapCanvas.addEventListener('mousemove', (e) => {
      if (this.minimapDragging) panFromMinimap(e);
    });
    this.minimapCanvas.addEventListener('touchstart', (e) => {
      if (e.touches.length >= 1) {
        e.preventDefault();
        this.minimapDragging = true;
        panFromMinimap(e.touches[0]);
      }
    }, { passive: false });
    this.minimapCanvas.addEventListener('touchmove', (e) => {
      if (this.minimapDragging && e.touches.length >= 1) {
        e.preventDefault();
        panFromMinimap(e.touches[0]);
      }
    }, { passive: false });
    this.minimapCanvas.addEventListener('touchend', () => {
      this.minimapDragging = false;
    });
  }

  handleWorldClick(clientX, clientY) {
    this.ui.closeGameMenu();
    this.buildBar.togglePanel(null);
    this.lastMouse = { x: clientX, y: clientY };
    const v = pickVertex(this.state, this.camera, clientX, clientY, this.canvasW, this.canvasH, this.uiState.roadMode);
    if (!v) {
      this.ui.closeContextPopup();
      return;
    }

    // BUILDING PLACEMENT MODE (from bottom build bar)
    if (this.uiState.placeType) {
      tryPlaceSelected(this, v);
      return;
    }

    // ROAD BUILDING MODE
    if (this.uiState.roadMode) {
      this.uiState.hoverVertex = v;
      this.updateRoadPreview();
      if (!this.uiState.roadPreviewValid || !this.uiState.roadPreviewPath) {
        pushNotification(this.state, 'Cannot build road there — keep inside your territory and avoid trees/obstacles.', 'warning');
        return;
      }
      const connectedToNetwork = this.state.flagAt.has(v.idx) || (this.state.roadVertexCount.get(v.idx) || 0) > 0;
      const res = buildRoad(this.state, this.uiState.roadStartFlagId, this.uiState.roadPreviewPath, FACTION.PLAYER);
      if (res.ok) {
        if (connectedToNetwork) {
          // Connected to an existing flag or road (auto-creating junction flag) -> finish road mode cleanly!
          this.cancelRoadMode();
        } else {
          // Placed a new waypoint flag -> chain seamlessly from the new flag!
          this.uiState.roadStartFlagId = res.endFlagId;
          this.uiState.roadPreviewPath = null;
          this.uiState.roadPreviewValid = false;
        }
      } else {
        pushNotification(this.state, res.reason, 'warning');
      }
      return;
    }

    // NORMAL INSPECTION / BUILD SELECTION
    const bldId = this.state.buildingAt.get(v.idx);
    if (bldId) {
      this.uiState.selected = { type: 'building', id: bldId };
      this.ui.openContextPopup(clientX, clientY);
      return;
    }

    const flagId = this.state.flagAt.get(v.idx);
    if (flagId) {
      this.uiState.selected = { type: 'flag', id: flagId };
      this.ui.openContextPopup(clientX, clientY);
      return;
    }

    // Check if tile is explored before opening tile build menu
    const vis = this.state.revealAllMap ? 2 : this.state.map.explored[v.idx];
    if (vis === 0) {
      this.ui.closeContextPopup();
      return;
    }

    this.uiState.selected = { type: 'tile', x: v.x, y: v.y };
    this.ui.openContextPopup(clientX, clientY);
  }

  updateCameraKeyboard(dt) {
    const panSpeed = (540 / this.camera.zoom) * dt;
    let moved = false;
    if (this.keys.has('w') || this.keys.has('arrowup')) { this.camera.y -= panSpeed; moved = true; }
    if (this.keys.has('s') || this.keys.has('arrowdown')) { this.camera.y += panSpeed; moved = true; }
    if (this.keys.has('a') || this.keys.has('arrowleft')) { this.camera.x -= panSpeed; moved = true; }
    if (this.keys.has('d') || this.keys.has('arrowright')) { this.camera.x += panSpeed; moved = true; }
    if (moved) this.clampCamera();
  }

  updateSmoothZoom(dt) {
    const diff = this.camera.targetZoom - this.camera.zoom;
    if (Math.abs(diff) > 0.0005) {
      const oldZoom = this.camera.zoom;
      const newZoom = oldZoom + diff * Math.min(1, dt * 11);
      const mx = (this.camera.zoomAnchorX || this.canvasW * 0.5) - this.canvasW * 0.5;
      const my = (this.camera.zoomAnchorY || this.canvasH * 0.5) - this.canvasH * 0.5;
      this.camera.x += mx * (1 / oldZoom - 1 / newZoom);
      this.camera.y += my * (1 / oldZoom - 1 / newZoom);
      this.camera.zoom = newZoom;
      this.clampCamera();
    }
  }

  loop(now) {
    try {
      this.frame(now);
    } catch (err) {
      console.error('Frame error (loop kept alive):', err);
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  // Run one frame stage; a failure is logged (once per stage/message) but never stops other stages.
  safely(stage, fn) {
    try {
      fn();
    } catch (err) {
      this._errSeen = this._errSeen || new Set();
      const key = `${stage}:${err && err.message}`;
      if (!this._errSeen.has(key)) {
        this._errSeen.add(key);
        console.error(`[${stage}]`, err);
      }
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.updateCameraKeyboard(dt);
    this.updateSmoothZoom(dt);
    this.safely('sim', () => stepSimulation(this.state, dt));
    this.safely('ai', () => stepAI(this.state, this.ai, dt));

    // Ambient birdsong, breeze & spatial worker foley!
    const camGx = Math.max(0, Math.min(this.state.map.width - 1, Math.round(this.camera.x / TILE_W)));
    const camGy = Math.max(0, Math.min(this.state.map.height - 1, Math.round(this.camera.y / TILE_H)));
    const camT = this.state.map.terrain[this.state.map.idx(camGx, camGy)];
    const nearWater = camT === 0 || camT === 10;
    this.sound.updateAmbience(dt, this.state.time, nearWater);

    // Flush queued simulation sound effects & spatial worker foley
    while (this.state.soundEvents.length > 0) {
      const ev = this.state.soundEvents.shift();
      if (ev.foley) {
        let vol = 0.7;
        let pan = 0;
        if (ev.x !== null && ev.y !== null) {
          const pos = gridToWorld(ev.x, ev.y, 2);
          const dist = Math.hypot(pos.wx - this.camera.x, pos.wy - this.camera.y);
          const maxHearing = 720 / Math.max(0.5, this.camera.zoom);
          vol = Math.max(0, 1 - dist / maxHearing);
          pan = Math.max(-0.85, Math.min(0.85, (pos.wx - this.camera.x) / Math.max(220, (this.canvasW * 0.48) / Math.max(0.5, this.camera.zoom))));
        }
        this.sound.playFoley(ev.name, vol, pan);
      } else {
        this.sound.play(ev.name);
      }
    }

    // Render isometric world & minimap
    this.safely('render', () => renderWorld(this.ctx, this.state, this.camera, this.uiState, this.canvasW, this.canvasH));
    this.safely('minimap', () => renderMinimap(this.minimapCtx, this.state, this.camera, this.canvasW, this.canvasH));

    // Refresh HUD & live popups
    this.safely('ui', () => this.ui.update(now));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FlagsteadApp();
});
