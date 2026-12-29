// Bottom build bar: Small / Medium / Large (+ Mines) buttons -> building picker -> dot overlay placement.
import { BUILDABLE_BY_SITE, BUILDING_DEFS, FACTION, GOODS, MINERAL_INFO, OBJECT_TYPE, SITE_TYPE, TERRAIN } from './constants.js';
import { getResourceIconHTML } from './icons.js';
import { MINE_MINERAL_MAP, hasMatchingMineSign } from './mapGen.js';
import { placeBuilding, pushNotification } from './simulation.js';
import { getBuildingThumbnailUrl } from './sprites.js';
import { onBuildingSpritesUpdated } from './buildingSprites.js';
import { getBuildingUnlockStatus, getCategoryUnlockStatus, getUnlockedSet } from './unlocks.js';

const BUTTONS = [
  { size: SITE_TYPE.SMALL, label: 'Small', iconType: 'woodcutter', cls: 'tab-small' },
  { size: SITE_TYPE.MEDIUM, label: 'Medium', iconType: 'mill', cls: 'tab-medium' },
  { size: SITE_TYPE.LARGE, label: 'Large', iconType: 'fortress', cls: 'tab-large' },
  { size: SITE_TYPE.MINE, label: 'Mines', iconType: 'gold_mine', cls: 'tab-mine' },
];

export function isSiteValidFor(def, site, map = null, idx = -1) {
  if (def.size === SITE_TYPE.MINE) {
    if (site !== SITE_TYPE.MINE) return false;
    if (map && idx >= 0) return hasMatchingMineSign(map, idx, def.id);
    return true;
  }
  return site >= def.size && site <= SITE_TYPE.LARGE;
}

export class BuildBar {
  constructor(app) {
    this.app = app;
    this.openSize = null;
    this._unlockSig = '';
    this._longPress = null;
    this._suppressClickUntil = 0;
    const root = document.getElementById('game-root') || document.body;
    const topSlot = document.getElementById('top-build-bar') || root;

    this.bar = document.createElement('div');
    this.bar.id = 'build-bar';
    this.bar.innerHTML = BUTTONS.map(
      (b) => `<button class="build-bar-btn ${b.cls}" data-size="${b.size}" title="${b.label} Buildings">
        <span class="bb-lock hidden" aria-hidden="true">🔒</span>
        <img class="bb-thumb" data-icon-type="${b.iconType}" src="${getBuildingThumbnailUrl(b.iconType, FACTION.PLAYER)}" alt="${b.label}" />
        <span class="bb-lbl">${b.label}</span></button>`
    ).join('');
    topSlot.appendChild(this.bar);

    this.panel = document.createElement('div');
    this.panel.id = 'build-bar-panel';
    this.panel.className = 'wood-panel hidden';
    root.appendChild(this.panel);

    this.tooltip = document.createElement('div');
    this.tooltip.id = 'build-bar-tooltip';
    this.tooltip.className = 'wood-panel hidden';
    root.appendChild(this.tooltip);

    this.banner = document.createElement('div');
    this.banner.id = 'place-banner';
    this.banner.className = 'hidden';
    root.appendChild(this.banner);

    this.bar.addEventListener('click', (e) => {
      const btn = e.target.closest('.build-bar-btn');
      if (!btn) return;
      const size = Number(btn.dataset.size);
      if (this.app.ui?.closeGameMenu) this.app.ui.closeGameMenu();
      this.app.cancelPlacement();
      this.hideTooltip();
      this.togglePanel(this.openSize === size ? null : size);
    });

    this.bar.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const btn = e.target.closest('.build-bar-btn');
      if (!btn) return;
      const size = Number(btn.dataset.size);
      const b = BUTTONS.find((x) => x.size === size);
      const cst = getCategoryUnlockStatus(this.app.state, size, FACTION.PLAYER);
      const body = cst.anyUnlocked
        ? `<div class="bbt-title">${b.label} Buildings (${cst.unlockedCount}/${cst.totalCount} unlocked)</div>` +
          (cst.nextHint ? `<div class="bbt-req">Next unlock — ${cst.nextHint}</div>` : `<div class="bbt-desc">All ${b.label.toLowerCase()} buildings unlocked!</div>`)
        : `<div class="bbt-title">🔒 ${b.label} Buildings</div><div class="bbt-req">Click to peek inside.<br>${cst.nextHint}</div>`;
      this.showTooltip(btn, body);
    });
    this.bar.addEventListener('pointerout', (e) => {
      if (!e.relatedTarget || !e.relatedTarget.closest?.('.build-bar-btn')) this.hideTooltip();
    });

    const buildTileTooltipHtml = (typeId) => {
      const def = BUILDING_DEFS[typeId];
      if (!def) return '';
      const ust = getBuildingUnlockStatus(this.app.state, typeId, FACTION.PLAYER);
      const costParts = [];
      if (def.cost.plank) costParts.push(`${getResourceIconHTML(GOODS.PLANK, 12)} ${def.cost.plank}`);
      if (def.cost.stone) costParts.push(`${getResourceIconHTML(GOODS.STONE, 12)} ${def.cost.stone}`);
      const costHtml = costParts.length ? `<div class="bbt-cost">Cost: ${costParts.join(' &nbsp; ')}</div>` : `<div class="bbt-cost">Cost: Free</div>`;
      let reqHtml = '';
      if (!ust.unlocked) {
        reqHtml = `<div class="bbt-req-box"><div class="bbt-req-hd">🔒 Requires:</div>` +
          ust.items.map((it) => `<div class="bbt-req-item ${it.met ? 'met' : 'miss'}">${it.met ? '✓' : '✗'} ${it.label}</div>`).join('') +
          `</div>`;
      }
      return `<div class="bbt-title">${ust.unlocked ? '' : '🔒 '}${def.name}</div><div class="bbt-desc">${def.description || ''}</div>${costHtml}${reqHtml}`;
    };

    const clearLongPress = () => {
      if (this._longPress?.timer) clearTimeout(this._longPress.timer);
      this._longPress = null;
    };

    // Suppress iOS long-press image callout inside the build picker
    this.panel.addEventListener('contextmenu', (e) => e.preventDefault());

    // Mobile press-and-hold shows building info; releasing NEVER deploys!
    // Quick tap deploys directly (handled in click below).
    this.panel.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      const tile = e.target.closest('[data-build-type]');
      if (!tile) return;
      clearLongPress();
      const typeId = tile.dataset.buildType;
      const lp = {
        typeId,
        tile,
        startX: e.clientX,
        startY: e.clientY,
        longPressed: false,
        timer: setTimeout(() => {
          if (!this._longPress) return;
          this._longPress.longPressed = true;
          const html = buildTileTooltipHtml(typeId);
          if (html) this.showTooltip(tile, html);
        }, 300),
      };
      this._longPress = lp;
    });

    this.panel.addEventListener('pointermove', (e) => {
      if (!this._longPress || this._longPress.longPressed) return;
      if (Math.hypot(e.clientX - this._longPress.startX, e.clientY - this._longPress.startY) > 10) {
        clearLongPress();
      }
    });

    const endTouchPress = () => {
      if (!this._longPress) return;
      const wasHold = this._longPress.longPressed;
      clearLongPress();
      if (wasHold) {
        this.hideTooltip();
        this._suppressClickUntil = performance.now() + 450;
      }
    };
    this.panel.addEventListener('pointerup', endTouchPress);
    this.panel.addEventListener('pointercancel', endTouchPress);

    this.panel.addEventListener('click', (e) => {
      if (performance.now() < this._suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const tile = e.target.closest('[data-build-type]');
      if (!tile) return;
      const typeId = tile.dataset.buildType;
      const ust = getBuildingUnlockStatus(this.app.state, typeId, FACTION.PLAYER);
      if (!ust.unlocked) {
        const def = BUILDING_DEFS[typeId];
        const msg = `${def?.name || typeId} locked — ${ust.summary}`;
        pushNotification(this.app.state, msg, 'warning');
        this.flashWarning(msg);
        return;
      }
      this.hideTooltip();
      this.togglePanel(null);
      this.app.beginPlacement(typeId);
    });

    this.panel.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const tile = e.target.closest('[data-build-type]');
      if (!tile) return;
      const html = buildTileTooltipHtml(tile.dataset.buildType);
      if (html) this.showTooltip(tile, html);
    });
    this.panel.addEventListener('pointerout', (e) => {
      if (e.pointerType === 'touch') return;
      if (!e.relatedTarget || !e.relatedTarget.closest?.('[data-build-type]')) this.hideTooltip();
    });

    onBuildingSpritesUpdated(() => {
      this.refreshCategoryIcons();
      if (this.openSize !== null) this.togglePanel(this.openSize);
    });
  }

  refreshCategoryIcons() {
    for (const img of this.bar.querySelectorAll('.bb-thumb[data-icon-type]')) {
      const url = getBuildingThumbnailUrl(img.dataset.iconType, FACTION.PLAYER);
      if (url && img.src !== url) img.src = url;
    }
  }

  showTooltip(anchorEl, html) {
    this.tooltip.innerHTML = html;
    this.tooltip.classList.remove('hidden');
    const r = anchorEl.getBoundingClientRect();
    const tw = this.tooltip.offsetWidth || 230;
    const th = this.tooltip.offsetHeight || 80;
    const left = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
    // Flip cleanly BELOW the anchor when near the top bar (or on mobile), else above
    let top = r.top - th - 10;
    if (top < 10) {
      top = Math.min(window.innerHeight - th - 8, r.bottom + 8);
    }
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${Math.max(8, top)}px`;
  }

  hideTooltip() {
    this.tooltip.classList.add('hidden');
  }

  syncUnlocks() {
    const state = this.app.state;
    if (!state) return;
    const set = getUnlockedSet(state, FACTION.PLAYER);
    const sig = [...set].sort().join(',');
    if (sig === this._unlockSig) return;
    this._unlockSig = sig;
    for (const btn of this.bar.querySelectorAll('.build-bar-btn')) {
      const size = Number(btn.dataset.size);
      const cst = getCategoryUnlockStatus(state, size, FACTION.PLAYER);
      btn.classList.toggle('cat-locked', !cst.anyUnlocked);
      const lockBadge = btn.querySelector('.bb-lock');
      if (lockBadge) lockBadge.classList.toggle('hidden', cst.anyUnlocked);
    }
    if (this.openSize !== null) {
      this.togglePanel(this.openSize);
    }
  }

  togglePanel(size) {
    this.openSize = size;
    this.hideTooltip();
    for (const b of this.bar.querySelectorAll('.build-bar-btn')) {
      b.classList.toggle('active', Number(b.dataset.size) === size);
    }
    if (size === null) {
      this.panel.classList.add('hidden');
      return;
    }
    const label = BUTTONS.find((b) => b.size === size).label;
    const rawIds = BUILDABLE_BY_SITE[size] || [];
    const statuses = new Map(rawIds.map((id) => [id, getBuildingUnlockStatus(this.app.state, id, FACTION.PLAYER)]));
    // Unlocked buildings first, locked buildings after (preserving original order within each group)
    const ids = [...rawIds].sort((a, b) => Number(statuses.get(b).unlocked) - Number(statuses.get(a).unlocked));
    const unlockedCount = ids.filter((id) => statuses.get(id).unlocked).length;
    let html = `<div class="bbp-title">${label} buildings <span class="bbp-count">(${unlockedCount}/${ids.length} unlocked)</span></div><div class="build-grid compact">`;
    for (const id of ids) {
      const def = BUILDING_DEFS[id];
      const ust = statuses.get(id);
      const lockCls = ust.unlocked ? '' : ' locked';
      const lockBadge = ust.unlocked ? '' : '<span class="build-tile-lock" aria-hidden="true">🔒</span>';
      html += `<button class="build-icon-tile${lockCls}" data-build-type="${id}">
        ${lockBadge}
        <div class="build-tile-header">${def.name}</div>
        <div class="build-tile-img-wrap"><img class="build-thumb" src="${getBuildingThumbnailUrl(id, FACTION.PLAYER)}" alt="${def.name}" /></div>
        <div class="bbp-cost">${def.cost.plank ? getResourceIconHTML(GOODS.PLANK, 12) + def.cost.plank : ''} ${def.cost.stone ? getResourceIconHTML(GOODS.STONE, 12) + def.cost.stone : ''}</div>
      </button>`;
    }
    html += '</div>';
    this.panel.innerHTML = html;
    this.panel.classList.remove('hidden');
  }

  setPlacing(typeId) {
    if (this._warnTimer) {
      clearTimeout(this._warnTimer);
      this._warnTimer = null;
    }
    this.banner.classList.remove('warning-flash');
    if (!typeId) {
      this.banner.classList.add('hidden');
      return;
    }
    const def = BUILDING_DEFS[typeId];
    const hint = def.size === SITE_TYPE.MINE
      ? ` — needs a matching Geologist sign on a <span class="dot-g">green</span> mountain spot.`
      : ` — click a <span class="dot-g">green</span> spot.`;
    this.banner.innerHTML = `Placing <strong>${def.name}</strong>${hint} Right-click or <kbd>Esc</kbd> to cancel.`;
    this.banner.classList.remove('hidden');
  }

  flashWarning(msg) {
    if (this._warnTimer) clearTimeout(this._warnTimer);
    this.banner.innerHTML = `⚠ <strong>${msg}</strong>`;
    this.banner.classList.add('warning-flash');
    this.banner.classList.remove('hidden');
    if (this.app.ui?.renderToasts) this.app.ui.renderToasts();
    this._warnTimer = setTimeout(() => {
      this._warnTimer = null;
      this.banner.classList.remove('warning-flash');
      if (this.app.uiState.placeType) this.setPlacing(this.app.uiState.placeType);
      else this.banner.classList.add('hidden');
    }, 2800);
  }
}

// Try to place the currently selected building at vertex v. Returns true when placed.
export function tryPlaceSelected(app, v) {
  const type = app.uiState.placeType;
  const def = BUILDING_DEFS[type];
  const { state } = app;
  const { map } = state;
  if (!def) return false;
  const ust = getBuildingUnlockStatus(state, type, FACTION.PLAYER);
  if (!ust.unlocked) {
    const msg = `${def.name} locked — ${ust.summary}`;
    pushNotification(state, msg, 'warning');
    app.buildBar.flashWarning(msg);
    return false;
  }
  const site = map.siteCache[v.idx];
  const onPlayerMountain = map.owner[v.idx] === FACTION.PLAYER && map.terrain[v.idx] === TERRAIN.MOUNTAIN;
  if (def.size === SITE_TYPE.MINE && (site === SITE_TYPE.MINE || onPlayerMountain)) {
    if (map.objectType[v.idx] !== OBJECT_TYPE.SIGN) {
      const msg = 'Send out a Geologist from a nearby flag to prospect this mountain first!';
      pushNotification(state, msg, 'warning');
      app.buildBar.flashWarning(msg);
      return false;
    }
    if (!hasMatchingMineSign(map, v.idx, type)) {
      const mName = MINERAL_INFO[MINE_MINERAL_MAP[type]]?.name || 'ore';
      const msg = `No matching ${mName} sign here — send out a Geologist to find ${mName} first!`;
      pushNotification(state, msg, 'warning');
      app.buildBar.flashWarning(msg);
      return false;
    }
  } else if (!isSiteValidFor(def, site, map, v.idx)) {
    const msg = 'Cannot build here — pick a green spot.';
    pushNotification(state, msg, 'warning');
    app.buildBar.flashWarning(msg);
    return false;
  }
  const res = placeBuilding(state, type, v.x, v.y, FACTION.PLAYER);
  if (!res.ok) {
    pushNotification(state, res.reason, 'warning');
    return false;
  }
  app.cancelPlacement();
  const bldFlag = state.flags.get(res.building.flagId);
  const hasRoad = res.autoConnected || (bldFlag && bldFlag.roads.size > 0);
  if (!hasRoad) app.startRoadMode(res.building.flagId, app.lastMouse?.x ?? null, app.lastMouse?.y ?? null);
  return true;
}
