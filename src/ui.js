// Main UI controller: binds static HUD controls, schedules refreshes, and delegates
// context popups to src/ui/contextPopup.js and modals to src/ui/modals.js.

import {
  BUILDING_DEFS,
  FACTION,
  GOODS,
  SITE_TYPE,
} from './constants.js';
import { getResourceIconHTML } from './icons.js';
import {
  getFactionMilitarySummary,
  getFactionPopulationSummary,
  getFactionTotalGoods,
} from './simulation.js';
import {
  handlePopupClick,
  hideBuildTooltip,
  positionBuildTooltip,
  renderContextPopup,
  showBuildTooltip,
  updateBuildCaption,
} from './ui/contextPopup.js';
import {
  closeModal,
  openInventoryModal,
  openManageModal,
  openScenarioModal,
  openVictoryModal,
} from './ui/modals.js';

export class UIController {
  constructor(app) {
    this.app = app;
    this.els = {
      scenarioLabel: document.getElementById('scenario-label'),
      resourceStrip: document.getElementById('resource-strip'),
      roadBanner: document.getElementById('road-banner'),
      contextPopup: document.getElementById('context-popup'),
      buildTooltip: document.getElementById('build-tooltip'),
      questChecklist: document.getElementById('quest-checklist'),
      eventLog: document.getElementById('event-log'),
      toastContainer: document.getElementById('toast-container'),
      advisorBody: document.getElementById('advisor-body'),
      territoryBadge: document.getElementById('territory-badge'),
      modalOverlay: document.getElementById('modal-overlay'),
      modalCard: document.getElementById('modal-card'),
      btnPause: document.getElementById('btn-pause'),
      btnSpeed1: document.getElementById('btn-speed-1'),
      btnSpeed2: document.getElementById('btn-speed-2'),
      btnSpeed4: document.getElementById('btn-speed-4'),
      btnSites: document.getElementById('btn-sites'),
      btnFog: document.getElementById('btn-fog'),
      btnMute: document.getElementById('btn-mute'),
      btnGameMenu: document.getElementById('btn-game-menu'),
      gameMenuDropdown: document.getElementById('game-menu-dropdown'),
    };
    this.lastPopupRefresh = 0;
    this.lastHudRefresh = 0;
    this.advisorCollapsed = false;
    this.shownVictoryModal = false;
    this.manageTab = 'distribution';
    this.buildMenuTab = SITE_TYPE.SMALL;
    this.lastTileKey = null;
    this.lastPopupHTML = '';
    this.pointerDownInPopup = false;

    this.bindStaticControls();
  }

  bindStaticControls() {
    document.getElementById('btn-home').addEventListener('click', () => this.app.centerOnHQ());
    document.getElementById('resource-strip').addEventListener('click', () => this.openInventoryModal());
    document.getElementById('btn-manage').addEventListener('click', () => { this.closeGameMenu(); this.openManageModal(); });
    document.getElementById('btn-inventory').addEventListener('click', () => { this.closeGameMenu(); this.openInventoryModal(); });
    document.getElementById('btn-manage-mob')?.addEventListener('click', () => { this.closeGameMenu(); this.openManageModal(); });
    document.getElementById('btn-inventory-mob')?.addEventListener('click', () => { this.closeGameMenu(); this.openInventoryModal(); });
    document.getElementById('btn-menu').addEventListener('click', () => { this.closeGameMenu(); this.openScenarioModal(); });
    document.getElementById('btn-save').addEventListener('click', () => { this.app.saveGame(); this.closeGameMenu(); });
    document.getElementById('btn-cancel-road').addEventListener('click', () => this.app.cancelRoadMode());

    if (this.els.btnGameMenu && this.els.gameMenuDropdown) {
      this.els.btnGameMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = this.els.gameMenuDropdown.classList.contains('hidden');
        this.els.gameMenuDropdown.classList.toggle('hidden', !willOpen);
        this.els.btnGameMenu.classList.toggle('active', willOpen);
        if (willOpen && this.app.buildBar) this.app.buildBar.togglePanel(null);
      });
      document.addEventListener('click', (e) => {
        if (this.els.gameMenuDropdown.classList.contains('hidden')) return;
        if (this.els.gameMenuDropdown.contains(e.target) || this.els.btnGameMenu.contains(e.target)) return;
        this.closeGameMenu();
      });
    }

    this.els.btnPause.addEventListener('click', () => this.app.togglePause());
    this.els.btnSpeed1.addEventListener('click', () => this.app.setSpeed(1));
    this.els.btnSpeed2.addEventListener('click', () => this.app.setSpeed(2));
    this.els.btnSpeed4.addEventListener('click', () => this.app.setSpeed(4));
    this.els.btnSites.addEventListener('click', () => this.app.toggleSites());
    this.els.btnFog.addEventListener('click', () => this.app.toggleFog());
    this.els.btnMute.addEventListener('click', () => {
      const muted = this.app.sound.toggleMute();
      this.els.btnMute.textContent = muted ? '🔇 Sound Off' : '🔊 Sound On';
    });

    document.getElementById('btn-toggle-advisor').addEventListener('click', (e) => {
      this.advisorCollapsed = !this.advisorCollapsed;
      this.els.advisorBody.classList.toggle('hidden', this.advisorCollapsed);
      e.target.textContent = this.advisorCollapsed ? '+' : '−';
    });

    this.els.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.els.modalOverlay) this.closeModal();
    });

    // Pause live popup DOM refreshes while the mouse/pointer is pressed inside the popup
    // so clicks & slider drags are NEVER lost mid-click!
    const popup = this.els.contextPopup;
    popup.addEventListener('pointerdown', () => { this.pointerDownInPopup = true; });
    popup.addEventListener('mousedown', () => { this.pointerDownInPopup = true; });
    window.addEventListener('pointerup', () => { this.pointerDownInPopup = false; });
    window.addEventListener('mouseup', () => { this.pointerDownInPopup = false; });

    // Single delegated click, hover tooltip, & input handler for all context popup controls
    popup.addEventListener('click', (e) => {
      this.hideBuildTooltip();
      this.handlePopupClick(e);
    });
    popup.addEventListener('mouseover', (e) => {
      const card = e.target.closest('[data-build-type]');
      if (card) {
        this.showBuildTooltip(card.dataset.buildType, e.clientX, e.clientY);
        this.updateBuildCaption(card.dataset.buildType);
      }
    });
    popup.addEventListener('mousemove', (e) => {
      const card = e.target.closest('[data-build-type]');
      if (card) this.positionBuildTooltip(e.clientX, e.clientY);
      else this.hideBuildTooltip();
    });
    popup.addEventListener('mouseleave', () => this.hideBuildTooltip());
    popup.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'atk-slider') {
        const lbl = popup.querySelector('#atk-count-label');
        if (lbl) lbl.textContent = e.target.value;
      }
    });
  }

  syncTopButtons() {
    const { state, uiState } = this.app;
    this.els.scenarioLabel.textContent = state.scenario.name.split(' (')[0];
    this.els.btnPause.classList.toggle('active', state.paused);
    this.els.btnSpeed1.classList.toggle('active', !state.paused && state.speed === 1);
    this.els.btnSpeed2.classList.toggle('active', !state.paused && state.speed === 2);
    this.els.btnSpeed4.classList.toggle('active', !state.paused && state.speed === 4);
    this.els.btnSites.classList.toggle('active', uiState.showSites);
    this.els.btnFog.classList.toggle('active', !state.revealAllMap);
    this.els.roadBanner.classList.toggle('hidden', !uiState.roadMode);
  }

  update(now) {
    if (now - this.lastHudRefresh > 350) {
      this.lastHudRefresh = now;
      this.renderHUD();
    }
    if (!this.els.contextPopup.classList.contains('hidden') && !this.pointerDownInPopup && now - this.lastPopupRefresh > 450) {
      this.lastPopupRefresh = now;
      if (this.app.uiState.selected && (this.app.uiState.selected.type === 'building' || this.app.uiState.selected.type === 'flag')) {
        // Don't wipe popup while user is interacting with an attack slider!
        const hasSlider = !!this.els.contextPopup.querySelector('#atk-slider');
        if (!hasSlider) {
          this.renderContextPopup(false);
        }
      }
    }
    if (this.app.state.winner !== null && !this.shownVictoryModal) {
      this.shownVictoryModal = true;
      this.openVictoryModal();
    }
  }

  renderHUD() {
    const { state } = this.app;
    const stripVisible = !!(this.els.resourceStrip && this.els.resourceStrip.offsetParent !== null);
    const questVisible = !!(this.els.questChecklist && this.els.questChecklist.offsetParent !== null);
    const eventVisible = !!(this.els.eventLog && this.els.eventLog.offsetParent !== null);

    if (stripVisible) {
      const goods = getFactionTotalGoods(state, FACTION.PLAYER);
      const mil = getFactionMilitarySummary(state, FACTION.PLAYER);
      const pop = getFactionPopulationSummary(state, FACTION.PLAYER);
      const foodTotal = (goods[GOODS.BREAD] || 0) + (goods[GOODS.MEAL] || 0);

      const pills = [
        { label: 'Logs', val: goods[GOODS.WOOD], icon: GOODS.WOOD },
        { label: 'Planks', val: goods[GOODS.PLANK], icon: GOODS.PLANK },
        { label: 'Stone', val: goods[GOODS.STONE], icon: GOODS.STONE },
        { label: 'Food', val: foodTotal, icon: 'food' },
        { label: 'Coal', val: goods[GOODS.COAL], icon: GOODS.COAL },
        { label: 'Iron', val: (goods[GOODS.IRON] || 0) + (goods[GOODS.IRON_ORE] || 0), icon: GOODS.IRON },
        { label: 'Coins', val: goods[GOODS.GOLD], icon: GOODS.GOLD },
        { label: 'Villagers', val: pop.reserveTotal, icon: 'settler' },
        { label: 'Soldiers', val: mil.totalSoldiers, icon: 'soldier' },
      ];

      const resHTML = pills
        .map((p) => {
          const low = (p.label === 'Planks' || p.label === 'Stone') && p.val < 4 ? ' low' : '';
          return `<div class="res-pill${low}" title="${p.label}: ${p.val} (click for full stock)">${getResourceIconHTML(p.icon, 17)}<div class="res-pill-info"><span class="res-val">${p.val}</span><span class="res-label">${p.label}</span></div></div>`;
        })
        .join('');
      if (resHTML !== this._lastResHTML) {
        this._lastResHTML = resHTML;
        this.els.resourceStrip.innerHTML = resHTML;
      }
    }

    if (this.els.territoryBadge) {
      const tiles = state.playerTerritoryTiles ?? 0;
      const badgeText = `${tiles} tiles`;
      if (this._lastTerritoryBadge !== badgeText) {
        this._lastTerritoryBadge = badgeText;
        this.els.territoryBadge.textContent = badgeText;
      }
    }

    if (questVisible) {
      // Advisor progress checklist
      let hasWood = false;
      let hasSawmill = false;
      let hasQuarry = false;
      let hasRoad = false;
      let hasFrontier = false;
      let hasMine = false;
      for (const b of state.buildings.values()) {
        if (b.faction !== FACTION.PLAYER) continue;
        if (b.type === 'woodcutter') hasWood = true;
        if (b.type === 'sawmill') hasSawmill = true;
        if (b.type === 'quarry') hasQuarry = true;
        if (BUILDING_DEFS[b.type].isMilitary && b.type !== 'headquarters') hasFrontier = true;
        if (BUILDING_DEFS[b.type].size === SITE_TYPE.MINE) hasMine = true;
      }
      for (const r of state.roads.values()) {
        if (r.faction === FACTION.PLAYER) { hasRoad = true; break; }
      }

      const quests = [
        { done: hasWood && hasSawmill, text: 'Build a Woodcutter & Sawmill for Planks' },
        { done: hasRoad, text: 'Click a Flag & lay a Road to your Headquarters' },
        { done: hasQuarry, text: 'Build a Quarry near boulders for Stone' },
        { done: hasFrontier, text: 'Expand borders with a Barracks or Guardhouse' },
        { done: hasMine, text: 'Send a Geologist to mountains & build a Mine' },
      ];
      if (state.scenario.hasAI) {
        quests.push({
          done: state.winner === FACTION.PLAYER,
          text: 'Click enemy forts to Attack & capture Rival HQ!',
        });
      }

      const questHTML = quests
        .map((q) => `<div class="quest-item ${q.done ? 'done' : ''}"><span>${q.done ? '☑' : '☐'}</span><span>${q.text}</span></div>`)
        .join('');
      if (questHTML !== this._lastQuestHTML) {
        this._lastQuestHTML = questHTML;
        this.els.questChecklist.innerHTML = questHTML;
      }
    }

    if (eventVisible) {
      const eventHTML = state.notifications
        .slice(0, 6)
        .map((n, idx) => {
          const clickable = n.x !== null && n.y !== null ? 'clickable' : '';
          return `<div class="event-item ${n.type} ${clickable}" data-notif-idx="${idx}">${n.text}</div>`;
        })
        .join('');
      if (eventHTML !== this._lastEventHTML) {
        this._lastEventHTML = eventHTML;
        this.els.eventLog.innerHTML = eventHTML;
        this.els.eventLog.querySelectorAll('.event-item.clickable').forEach((el) => {
          el.addEventListener('click', () => {
            const n = state.notifications[Number(el.dataset.notifIdx)];
            if (n && n.x !== null) this.app.panToGrid(n.x, n.y);
          });
        });
      }
    }

    this.renderToasts();
    if (this.app.buildBar?.syncUnlocks) {
      this.app.buildBar.syncUnlocks();
    }
  }

  renderToasts() {
    if (!this.els.toastContainer) return;
    const { state } = this.app;
    const recent = state.notifications
      .filter((n) => (state.time - n.time) < 4.5)
      .slice(0, 3);
    const html = recent
      .map((n) => `<div class="toast-item ${n.type || 'info'}">${n.text}</div>`)
      .join('');
    if (this._lastToastHTML !== html) {
      this._lastToastHTML = html;
      this.els.toastContainer.innerHTML = html;
    }
  }

  openContextPopup(screenX, screenY) {
    this.popupAnchor = { x: screenX, y: screenY };
    this.renderContextPopup(true);
  }

  closeGameMenu() {
    if (this.els.gameMenuDropdown) this.els.gameMenuDropdown.classList.add('hidden');
    if (this.els.btnGameMenu) this.els.btnGameMenu.classList.remove('active');
  }

  closeContextPopup() {
    this.hideBuildTooltip();
    this.els.contextPopup.classList.add('hidden');
    this.app.uiState.selected = null;
    this.lastPopupHTML = '';
    this.pointerDownInPopup = false;
  }


  showBuildTooltip(typeId, cx, cy) { return showBuildTooltip(this, typeId, cx, cy); }
  positionBuildTooltip(cx, cy) { return positionBuildTooltip(this, cx, cy); }
  updateBuildCaption(typeId) { return updateBuildCaption(this, typeId); }
  hideBuildTooltip() { return hideBuildTooltip(this); }
  renderContextPopup(reposition = true) { return renderContextPopup(this, reposition); }
  handlePopupClick(e) { return handlePopupClick(this, e); }
  openManageModal(tab = this.manageTab) { return openManageModal(this, tab); }
  openInventoryModal() { return openInventoryModal(this); }
  openScenarioModal() { return openScenarioModal(this); }
  openVictoryModal() { return openVictoryModal(this); }
  closeModal() { return closeModal(this); }
}
