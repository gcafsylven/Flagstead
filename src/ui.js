import {
  BUILDABLE_BY_SITE,
  BUILDING_DEFS,
  CHILD_TIMERS,
  FACTION,
  FACTION_INFO,
  FOOD_GOODS,
  GOODS,
  GOOD_INFO,
  GOOD_LIST,
  MINERAL_INFO,
  MINE_RICHNESS_INFO,
  OBJECT_TYPE,
  RAW_PROTEIN_GOODS,
  SCENARIOS,
  SITE_TYPE,
  SOLDIER_RANKS,
  TERRAIN_NAMES,
  TOOL_LIST,
} from './constants.js';
import { getResourceIconHTML } from './icons.js';
import { evaluateSite } from './mapGen.js';
import {
  callGeologist,
  callScout,
  clearToolQueue,
  demolishBuilding,
  dequeueToolOrder,
  enqueueToolOrder,
  getAvailableAttackers,
  getFactionMilitarySummary,
  getFactionPopulationSummary,
  getFactionTotalGoods,
  getMineVeinInfo,
  launchAttack,
  placeBuilding,
  placeFlag,
  pushNotification,
  removeFlag,
  removeRoad,
  setAllMilitaryGold,
  setBuildingTargetSoldiers,
  toggleBuildingGold,
  toggleBuildingPause,
} from './simulation.js';
import { getBuildingThumbnailUrl } from './sprites.js?v=12';

// ---------- Settlers II style icon helpers ----------
function actBtn(ico, label, attrs = '', cls = '') {
  return `<button class="action-btn ${cls}" ${attrs}><span class="ab-ico">${ico}</span><span class="ab-lbl">${label}</span></button>`;
}

function swordSlotHTML(n, target) {
  return `<button class="sword-slot ${n <= target ? 'on' : ''}" data-garrison-set="${n}" title="${n} soldier${n > 1 ? 's' : ''}">${getResourceIconHTML(GOODS.SWORD, 26)}<span class="sword-n">${n}</span></button>`;
}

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
    document.getElementById('btn-manage').addEventListener('click', () => this.openManageModal());
    document.getElementById('btn-inventory').addEventListener('click', () => this.openInventoryModal());
    document.getElementById('btn-menu').addEventListener('click', () => this.openScenarioModal());
    document.getElementById('btn-save').addEventListener('click', () => this.app.saveGame());
    document.getElementById('btn-cancel-road').addEventListener('click', () => this.app.cancelRoadMode());

    this.els.btnPause.addEventListener('click', () => this.app.togglePause());
    this.els.btnSpeed1.addEventListener('click', () => this.app.setSpeed(1));
    this.els.btnSpeed2.addEventListener('click', () => this.app.setSpeed(2));
    this.els.btnSpeed4.addEventListener('click', () => this.app.setSpeed(4));
    this.els.btnSites.addEventListener('click', () => this.app.toggleSites());
    this.els.btnFog.addEventListener('click', () => this.app.toggleFog());
    this.els.btnMute.addEventListener('click', () => {
      const muted = this.app.sound.toggleMute();
      this.els.btnMute.textContent = muted ? '🔇' : '🔊';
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
      { label: 'Settlers', val: pop.reserveTotal, icon: 'settler' },
      { label: 'Soldiers', val: mil.totalSoldiers, icon: 'soldier' },
    ];

    this.els.resourceStrip.innerHTML = pills
      .map((p) => {
        const low = (p.label === 'Planks' || p.label === 'Stone') && p.val < 4 ? ' low' : '';
        return `<div class="res-pill${low}" title="${p.label}: ${p.val} (click for full stock)">${getResourceIconHTML(p.icon, 17)}<div class="res-pill-info"><span class="res-val">${p.val}</span><span class="res-label">${p.label}</span></div></div>`;
      })
      .join('');

    this.els.territoryBadge.textContent = `${mil.territoryTiles} tiles`;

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

    this.els.questChecklist.innerHTML = quests
      .map((q) => `<div class="quest-item ${q.done ? 'done' : ''}"><span>${q.done ? '☑' : '☐'}</span><span>${q.text}</span></div>`)
      .join('');

    this.els.eventLog.innerHTML = state.notifications
      .slice(0, 6)
      .map((n, idx) => {
        const clickable = n.x !== null && n.y !== null ? 'clickable' : '';
        return `<div class="event-item ${n.type} ${clickable}" data-notif-idx="${idx}">${n.text}</div>`;
      })
      .join('');

    this.els.eventLog.querySelectorAll('.event-item.clickable').forEach((el) => {
      el.addEventListener('click', () => {
        const n = state.notifications[Number(el.dataset.notifIdx)];
        if (n && n.x !== null) this.app.panToGrid(n.x, n.y);
      });
    });
  }

  openContextPopup(screenX, screenY) {
    this.popupAnchor = { x: screenX, y: screenY };
    this.renderContextPopup(true);
  }

  closeContextPopup() {
    this.hideBuildTooltip();
    this.els.contextPopup.classList.add('hidden');
    this.app.uiState.selected = null;
    this.lastPopupHTML = '';
    this.pointerDownInPopup = false;
  }

  showBuildTooltip(typeId, cx, cy) {
    const tip = this.els.buildTooltip;
    const def = BUILDING_DEFS[typeId];
    if (!tip || !def) return;

    const costItems = [];
    if (def.cost.plank) costItems.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.PLANK, 13)}${def.cost.plank}</span>`);
    if (def.cost.stone) costItems.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.STONE, 13)}${def.cost.stone}</span>`);

    let recipeHtml = '';
    const inIcons = [];
    if (def.needsFood) inIcons.push(getResourceIconHTML('food', 13));
    if (def.needsRawProtein) {
      inIcons.push(getResourceIconHTML(GOODS.MEAT, 13));
      inIcons.push(getResourceIconHTML(GOODS.FISH, 13));
    }
    if (def.inputs) {
      for (const g of Object.keys(def.inputs)) inIcons.push(getResourceIconHTML(g, 13));
    }
    const outIcons = [];
    if (def.outputs) {
      for (const g of Object.keys(def.outputs)) outIcons.push(getResourceIconHTML(g, 13));
    } else if (def.action === 'produce_tool') {
      outIcons.push(getResourceIconHTML(GOODS.TOOL_HAMMER, 13));
    } else if (def.isHousing) {
      outIcons.push(getResourceIconHTML('settler', 13));
    } else if (def.isSchool) {
      outIcons.push(getResourceIconHTML('school', 13));
    } else if (def.isMilitary) {
      outIcons.push(getResourceIconHTML('soldier', 13));
    }
    if (inIcons.length > 0 || outIcons.length > 0) {
      recipeHtml = `<div class="tip-recipe">${inIcons.length ? `${inIcons.join('')} <span class="tip-arrow">→</span> ` : ''}${outIcons.join('')}</div>`;
    }

    tip.innerHTML = `
      <div class="tip-head">
        <span class="tip-name">${def.name}</span>
        <span class="tip-cost">${costItems.join('') || '<span class="cost-chip">Free</span>'}</span>
      </div>
      ${recipeHtml}
      <div class="tip-desc">${def.description}</div>
    `;
    tip.classList.remove('hidden');
    this.positionBuildTooltip(cx, cy);
  }

  positionBuildTooltip(cx, cy) {
    const tip = this.els.buildTooltip;
    if (!tip || tip.classList.contains('hidden')) return;
    const pad = 10;
    const tw = tip.offsetWidth || 225;
    const th = tip.offsetHeight || 90;
    let left = cx + 16;
    let top = cy - th - 12;
    if (left + tw > window.innerWidth - pad) left = cx - tw - 16;
    if (left < pad) left = pad;
    if (top < pad) top = cy + 18;
    if (top + th > window.innerHeight - pad) top = window.innerHeight - th - pad;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  updateBuildCaption(typeId) {
    const def = BUILDING_DEFS[typeId];
    const cap = this.els.contextPopup.querySelector('.build-caption');
    if (!def || !cap) return;
    const chips = [];
    if (def.cost.plank) chips.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.PLANK, 16)}${def.cost.plank}</span>`);
    if (def.cost.stone) chips.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.STONE, 16)}${def.cost.stone}</span>`);
    cap.querySelector('.cap-name').textContent = def.name;
    cap.querySelector('.cap-cost').innerHTML = chips.join('') || '<span class="cost-chip">Free</span>';
  }

  hideBuildTooltip() {
    if (this.els.buildTooltip) {
      this.els.buildTooltip.classList.add('hidden');
    }
  }

  renderContextPopup(reposition = true) {
    const { state, uiState } = this.app;
    const sel = uiState.selected;
    if (!sel) {
      this.closeContextPopup();
      return;
    }

    const popup = this.els.contextPopup;
    let html = '';

    if (sel.type === 'building') {
      const bld = state.buildings.get(sel.id);
      if (!bld) { this.closeContextPopup(); return; }
      html = this.buildBuildingPopupHTML(bld);
    } else if (sel.type === 'flag') {
      const flag = state.flags.get(sel.id);
      if (!flag) { this.closeContextPopup(); return; }
      html = this.buildFlagPopupHTML(flag);
    } else if (sel.type === 'tile') {
      html = this.buildTilePopupHTML(sel.x, sel.y);
    }

    // Skip DOM replacement if markup didn't change — prevents button hover/click interruptions!
    popup.classList.toggle('build-site-mode', sel.type === 'tile');
    if (reposition || html !== this.lastPopupHTML) {
      popup.innerHTML = html;
      this.lastPopupHTML = html;
    }
    popup.classList.remove('hidden');

    if (reposition && this.popupAnchor) {
      const pad = 12;
      const topBarEl = document.getElementById('top-bar');
      const minTop = (topBarEl ? topBarEl.getBoundingClientRect().bottom : 60) + 8;
      const pw = popup.offsetWidth || (sel.type === 'tile' ? 486 : 356);
      const ph = Math.min(620, popup.offsetHeight || 340);
      let left = this.popupAnchor.x + 18;
      let top = this.popupAnchor.y - 24;
      if (left + pw > window.innerWidth - pad) left = this.popupAnchor.x - pw - 18;
      if (top + ph > window.innerHeight - pad) top = window.innerHeight - ph - pad;
      if (top < minTop) top = minTop;
      if (left < pad) left = pad;
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    }
  }

  buildTilePopupHTML(x, y) {
    const { state } = this.app;
    const { map } = state;
    const idx = map.idx(x, y);
    const site = evaluateSite(state, x, y, FACTION.PLAYER);
    const tName = TERRAIN_NAMES[map.terrain[idx]] || 'Land';
    const own = map.owner[idx];
    const signMin = map.signMineral[idx];

    let subtitle = `${tName} (${x}, ${y})`;
    if (signMin && signMin !== 99 && MINERAL_INFO[signMin]) {
      const tierInfo = MINE_RICHNESS_INFO[map.signSize[idx] || 1];
      subtitle += ` • ${MINERAL_INFO[signMin].name}${tierInfo?.stars ? ` ${tierInfo.stars} (${tierInfo.name})` : ''}`;
    } else if (map.fishAmount && map.fishAmount[idx] > 0) {
      subtitle += ` • 🐟 Fish Stock: ${map.fishAmount[idx]}`;
    }

    const isOnRoad = (state.roadVertexCount.get(idx) || 0) > 0;
    let roadOnTile = null;
    if (isOnRoad) {
      for (const r of state.roads.values()) {
        if (r.faction === FACTION.PLAYER && r.path.some((p, k) => k > 0 && k < r.path.length - 1 && p.x === x && p.y === y)) {
          roadOnTile = r;
          break;
        }
      }
    }

    let body = '';
    if (map.fishAmount && map.fishAmount[idx] > 0 && own !== FACTION.PLAYER) {
      body = `<div class="info-box">🐟 Rich coastal fishing waters (${map.fishAmount[idx]} fish remaining). Build a Fishery on the nearby shore to catch them!</div>`;
    } else if (own !== FACTION.PLAYER) {
      body = `<div class="info-box">${own === FACTION.AI ? 'Rival territory! Capture nearby forts to claim this land.' : 'Unclaimed territory. Build a Barracks or Guardhouse near your border to expand here.'}</div>`;
    } else if (roadOnTile) {
      const canFlagHere = site === SITE_TYPE.FLAG;
      body = `
        <div class="info-box">
          ${
            canFlagHere
              ? 'Place a flag here to split this road into two shorter carrier segments (speeds up transport and lets you branch off new roads!).'
              : 'This road tile is directly next to another flag, so a new flag must be placed at least 2 tiles away.'
          }
        </div>
        <div class="action-row">
          ${actBtn('🚩', 'Place Flag (Split Road)', `data-act="place_flag" ${canFlagHere ? '' : 'disabled'}`, 'primary')}
          ${actBtn('✂', 'Cut Road', `data-cut-road="${roadOnTile.id}"`, 'danger')}
        </div>
      `;
    } else if (map.objectType[idx] === OBJECT_TYPE.WHEAT) {
      body = `<div class="info-box">🌾 Established farm crop field — once tilled by a Farmer, nothing can be built on this land.</div>`;
    } else if (site === SITE_TYPE.NONE) {
      body = `<div class="info-box">Cannot place a flag or building directly on this tile (blocked by obstacle, farmland, slope, or adjacent flag).</div>`;
    } else {
      body += `<div class="action-row">
        ${actBtn('🚩', 'Place Flag', 'data-act="place_flag"', 'primary wide')}
      </div>`;

      const renderCards = (ids) => {
        // Ultra-compact picture-only grid (4 across -> all buildings fit cleanly with zero scrolling!)
        let out = `<div class="build-grid compact">`;
        for (const id of ids) {
          const def = BUILDING_DEFS[id];
          const thumbUrl = getBuildingThumbnailUrl(id, FACTION.PLAYER);

          let outIcons = '';
          if (def.outputs) {
            outIcons = Object.keys(def.outputs).slice(0, 2).map((g) => getResourceIconHTML(g, 12)).join('');
          } else if (def.action === 'produce_tool') {
            outIcons = getResourceIconHTML(GOODS.TOOL_HAMMER, 12);
          } else if (def.isHousing) {
            outIcons = getResourceIconHTML('settler', 12);
          } else if (def.isSchool) {
            outIcons = getResourceIconHTML('school', 12);
          } else if (def.isMilitary) {
            outIcons = getResourceIconHTML('soldier', 12);
          }

          out += `<button class="build-icon-tile" data-build-type="${id}" aria-label="${def.name}">
            <div class="build-tile-header">${def.name}</div>
            <div class="build-tile-img-wrap">
              <img class="build-thumb" src="${thumbUrl}" alt="${def.name}" />
              ${outIcons ? `<div class="build-out-badge compact">${outIcons}</div>` : ''}
            </div>
          </button>`;
        }
        out += `</div>`;
        return out;
      };

      if (site === SITE_TYPE.MINE) {
        body += `<div class="build-section-title">⛏ Mountain Mines</div>`;
        body += renderCards(BUILDABLE_BY_SITE[SITE_TYPE.MINE]);
        body += `<div class="build-caption"><span class="cap-name">Choose a mine</span><span class="cap-cost"></span></div>`;
      } else if (site >= SITE_TYPE.SMALL && site <= SITE_TYPE.LARGE) {
        const tileKey = `${x},${y}`;
        if (this.lastTileKey !== tileKey) {
          this.lastTileKey = tileKey;
          // Always default to Small buildings (built most frequently!)
          this.buildMenuTab = SITE_TYPE.SMALL;
        }
        if (this.buildMenuTab < SITE_TYPE.SMALL || this.buildMenuTab > site) {
          this.buildMenuTab = SITE_TYPE.SMALL;
        }
        const tabs = [
          { size: SITE_TYPE.SMALL, label: 'Small', cls: 'tab-small', icon: '🏠' },
          { size: SITE_TYPE.MEDIUM, label: 'Medium', cls: 'tab-medium', icon: '🏛' },
          { size: SITE_TYPE.LARGE, label: 'Large', cls: 'tab-large', icon: '🏰' },
        ];
        body += `<div class="build-size-tabs">
          ${tabs
            .map((t) => {
              const allowed = site >= t.size;
              const active = this.buildMenuTab === t.size;
              return `<button class="build-size-tab ${t.cls} ${active ? 'active' : ''}" data-build-tab="${t.size}" ${allowed ? '' : 'disabled'} title="${allowed ? `Show ${t.label} buildings` : `Site too small for ${t.label} buildings`}">
                <span class="tab-emblem">${allowed ? t.icon : '🔒'}</span>
                <span class="tab-lbl">${t.label}</span>
              </button>`;
            })
            .join('')}
        </div>`;
        body += renderCards(BUILDABLE_BY_SITE[this.buildMenuTab] || []);
        body += `<div class="build-caption"><span class="cap-name">Choose a building</span><span class="cap-cost"></span></div>`;
      }
    }

    return `
      <div class="popup-head">
        <div>
          <div class="popup-title">${roadOnTile ? '🛤 Road Segment' : 'Build Site'}</div>
          <div class="popup-sub">${subtitle}</div>
        </div>
        <button class="icon-close" data-act="close">×</button>
      </div>
      ${body}
    `;
  }

  buildFlagPopupHTML(flag) {
    const { state } = this.app;
    const isOwn = flag.faction === FACTION.PLAYER;
    const goodsSummary = {};
    for (const g of flag.goods) {
      goodsSummary[g.type] = (goodsSummary[g.type] || 0) + 1;
    }

    const goodsHtml =
      flag.goods.length === 0
        ? '<div class="popup-sub">No goods waiting at this flag.</div>'
        : Object.entries(goodsSummary)
            .map(
              ([gt, cnt]) =>
                `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(gt, 15)}${GOOD_INFO[gt]?.name || gt}</span><strong>${cnt}</strong></div>`
            )
            .join('');

    let roadListHtml = '';
    if (isOwn && flag.roads.size > 0) {
      roadListHtml = `<div class="build-section-title">Connected Roads (${flag.roads.size})</div>`;
      for (const rId of flag.roads) {
        const road = state.roads.get(rId);
        if (!road) continue;
        roadListHtml += `<div class="stock-row">
          <span>${road.isUpgraded ? 'Cobble' : 'Dirt'} Road (${road.path.length - 1} steps${road.carrierId ? ' • Carrier' : ''}${road.donkeyId ? ' + Donkey' : ''})</span>
          <button class="mini-btn danger" data-remove-road="${rId}">Cut</button>
        </div>`;
      }
    }

    const actions = isOwn
      ? `<div class="action-row">
          ${actBtn('🛤', 'Build Road', 'data-act="start_road"', 'primary')}
          ${actBtn('⛏', 'Geologist', 'data-act="geologist"')}
          ${actBtn('🔭', 'Scout', 'data-act="scout"')}
          ${!flag.buildingId ? actBtn('🗑', 'Remove', 'data-act="remove_flag"', 'danger') : ''}
        </div>`
      : `<div class="info-box">Rival empire flag.</div>`;

    return `
      <div class="popup-head">
        <div>
          <div class="popup-title">🚩 ${isOwn ? 'Roman Flag' : 'Rival Flag'}</div>
          <div class="popup-sub">Position (${flag.x}, ${flag.y}) • ${flag.goods.length}/8 goods</div>
        </div>
        <button class="icon-close" data-act="close">×</button>
      </div>
      ${actions}
      <div class="info-box">
        <div style="font-weight:700;margin-bottom:4px;">Waiting Goods</div>
        ${goodsHtml}
      </div>
      ${roadListHtml}
    `;
  }

  buildBuildingPopupHTML(bld) {
    const { state } = this.app;
    const def = BUILDING_DEFS[bld.type];
    const isOwn = bld.faction === FACTION.PLAYER;
    const thumbUrl = getBuildingThumbnailUrl(bld.type, bld.faction);

    // ENEMY MILITARY BUILDING -> ATTACK PANEL
    if (!isOwn) {
      if (def.isMilitary && bld.state === 'active') {
        const avail = getAvailableAttackers(state, bld.id, FACTION.PLAYER);
        const defChips = bld.soldiers
          .map((s) => `<span class="soldier-chip enemy">${getResourceIconHTML('soldier', 13)} ${SOLDIER_RANKS[s.rank].name}</span>`)
          .join('') || '<span class="popup-sub">Ungarrisoned!</span>';
        const maxAtk = avail.total;
        const defaultSend = Math.min(maxAtk, Math.max(1, bld.soldiers.length + 2));

        return `
          <div class="popup-head">
            <div class="popup-head-with-thumb">
              <img class="popup-mini-thumb" src="${thumbUrl}" alt="${def.name}" />
              <div>
                <div class="popup-title">⚔ Enemy ${def.name}</div>
                <div class="popup-sub">${FACTION_INFO[bld.faction].name}</div>
              </div>
            </div>
            <button class="icon-close" data-act="close">×</button>
          </div>
          <div class="info-box">
            <div style="font-weight:700;margin-bottom:4px;">Enemy Garrison (${bld.soldiers.length}/${def.maxSoldiers})</div>
            <div>${defChips}</div>
          </div>
          <div class="info-box">
            <div style="font-weight:700;">Available Attackers Nearby: ${maxAtk}</div>
            ${
              maxAtk > 0
                ? `<div class="attack-slider-row">
                    <span>Send:</span>
                    <input type="range" id="atk-slider" min="1" max="${maxAtk}" value="${defaultSend}" />
                    <strong id="atk-count-label">${defaultSend}</strong>
                  </div>
                  ${actBtn('⚔', 'Launch Attack!', 'data-act="launch_attack"', 'danger wide')}`
                : `<div class="popup-sub" style="margin-top:4px;">No spare soldiers within range. Build a Barracks/Guardhouse closer or train soldiers!</div>`
            }
          </div>
        `;
      }
      return `
        <div class="popup-head">
          <div class="popup-head-with-thumb">
            <img class="popup-mini-thumb" src="${thumbUrl}" alt="${def.name}" />
            <div>
              <div class="popup-title">Enemy ${def.name}</div>
              <div class="popup-sub">${FACTION_INFO[bld.faction].name}</div>
            </div>
          </div>
          <button class="icon-close" data-act="close">×</button>
        </div>
        <div class="info-box">Capture nearby enemy military buildings to claim this territory and destroy enemy economy structures!</div>
      `;
    }

    // OWN BUILDING INSPECTOR
    let statusPill = '';
    let details = '';

    if (bld.state === 'constructing') {
      const pct = Math.round(bld.buildProgress * 100);
      const needP = def.cost.plank || 0;
      const needS = def.cost.stone || 0;
      const haveP = bld.buildCostDelivered.plank || 0;
      const haveS = bld.buildCostDelivered.stone || 0;
      statusPill = `<span class="status-pill warn">🔨 Under Construction (${pct}%)</span>`;
      details = `<div class="info-box">
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${needP ? `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(GOODS.PLANK, 15)}Planks delivered</span><strong>${haveP} / ${needP}</strong></div>` : ''}
        ${needS ? `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(GOODS.STONE, 15)}Stone delivered</span><strong>${haveS} / ${needS}</strong></div>` : ''}
        <div class="popup-sub" style="margin-top:4px;">${bld.builderId ? 'Builder assigned.' : 'Connect entrance flag to HQ road network!'}</div>
      </div>`;
      if (bld.type === 'metalworks') {
        details += this.buildToolQueueHTML(bld);
      }
      if (def.isMilitary && bld.type !== 'headquarters') {
        const target = Math.max(1, Math.min(def.maxSoldiers, bld.targetSoldiers ?? 1));
        const slotBtns = Array.from({ length: def.maxSoldiers }, (_, idx) => {
          const n = idx + 1;
          return swordSlotHTML(n, target);
        }).join('');
        details += `<div class="info-box">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span style="font-weight:700;">${getResourceIconHTML('soldier', 14)} Soldiers to Enter</span>
            <strong>${target} / ${def.maxSoldiers}</strong>
          </div>
          <div class="garrison-selector">
            <button class="garrison-step-btn" data-garrison-step="-1" ${target <= 1 ? 'disabled' : ''}>−</button>
            <div class="garrison-slots">${slotBtns}</div>
            <button class="garrison-step-btn" data-garrison-step="1" ${target >= def.maxSoldiers ? 'disabled' : ''}>+</button>
          </div>
        </div>`;
      }
    } else {
      if (bld.depleted) {
        statusPill = `<span class="status-pill bad">⚠ ${bld.type === 'fishery' ? 'Coastal Waters Fished Out' : 'Vein Depleted'}</span>`;
      } else if (bld.paused) {
        statusPill = `<span class="status-pill warn">⏸ Production Paused</span>`;
      } else if (bld.missingTool) {
        statusPill = `<span class="status-pill warn">🛠 Waiting for ${GOOD_INFO[bld.missingTool]?.name || 'Tool'} (craft in Toolsmith)</span>`;
      } else if (def.worker && !bld.workerPresent) {
        statusPill = `<span class="status-pill warn">🚶 Waiting for Worker</span>`;
      } else if (bld.type === 'metalworks' && (!bld.toolQueue || bld.toolQueue.length === 0)) {
        statusPill = `<span class="status-pill warn">⏸ Idle — Add Tools to Order Queue</span>`;
      } else {
        statusPill = `<span class="status-pill ok">✓ Active & Operating</span>`;
      }

      // HEADQUARTERS & STOREHOUSE LIVE INVENTORY GRID RIGHT IN THE POPUP!
      if (bld.storeStock) {
        if (bld.type === 'headquarters') {
          const pop = getFactionPopulationSummary(state, FACTION.PLAYER);
          details += `<div class="info-box">
            <div style="font-weight:700;margin-bottom:4px;">👥 Settler Population</div>
            <div class="stock-row"><span>Adults in HQ (♂ / ♀)</span><strong>${pop.reserveMale} / ${pop.reserveFemale}</strong></div>
            <div class="stock-row"><span>Children / Students</span><strong>${pop.children} / ${pop.students}</strong></div>
          </div>`;
        }
        const invItems = GOOD_LIST.map((g) => {
          const count = bld.storeStock[g] || 0;
          return `<div class="hq-inv-item ${count === 0 ? 'empty' : ''}" title="${GOOD_INFO[g].name}: ${count}">
            ${getResourceIconHTML(g, 16)}
            <span class="hq-inv-name">${GOOD_INFO[g].name}</span>
            <strong class="hq-inv-val">${count}</strong>
          </div>`;
        }).join('');
        details += `<div class="info-box">
          <div style="font-weight:700;margin-bottom:5px;">📦 Stored Inventory</div>
          <div class="hq-inv-grid">${invItems}</div>
        </div>`;
      }

      if (def.inputs) {
        const rows = Object.keys(def.inputs)
          .map(
            (g) =>
              `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(g, 15)}${GOOD_INFO[g].name}</span><strong>${bld.inputStock[g] || 0} / 4</strong></div>`
          )
          .join('');
        const extraHint =
          bld.type === 'farm' && (bld.inputStock[GOODS.WATER] || 0) === 0
            ? `<div class="popup-sub" style="margin-top:4px;color:#ffd978;">💧 Build a Well so the Farmer can water & sow prepared soil!</div>`
            : '';
        details += `<div class="info-box"><div style="font-weight:700;margin-bottom:4px;">Input Stock</div>${rows}${extraHint}</div>`;
      }
      if (bld.type === 'metalworks') {
        details += this.buildToolQueueHTML(bld);
      }
      if (def.action === 'mine') {
        const vein = getMineVeinInfo(state.map, bld.x, bld.y, def.mineralType);
        const rInfo = MINE_RICHNESS_INFO[vein.level] || MINE_RICHNESS_INFO[0];
        details += `<div class="info-box">
          <div class="stock-row">
            <span style="font-weight:700;">⛏ Vein Richness</span>
            <strong style="color:${rInfo.color}">${rInfo.stars || '×'} ${rInfo.name}</strong>
          </div>
          <div class="stock-row"><span>Estimated Ore Remaining</span><strong>${vein.remaining}</strong></div>
        </div>`;
      }
      if (def.isHousing && bld.residents) {
        const mStatus = bld.residents.malePresent ? '✓ Home' : bld.residents.maleId ? '🚶 Moving in' : 'Waiting';
        const fStatus = bld.residents.femalePresent ? '✓ Home' : bld.residents.femaleId ? '🚶 Moving in' : 'Waiting';
        const famPct = Math.min(100, Math.round(((bld.familyTimer || 0) / CHILD_TIMERS.BIRTH_TIME) * 100));
        const kidsHtml = (bld.childrenIds || [])
          .map((cid) => {
            const ch = state.settlers.get(cid);
            if (!ch) return '';
            const label = ch.state === 'child_waiting_school'
              ? '🎓 Ready for School (build a Village School!)'
              : `🌼 Playing in garden (${Math.max(1, Math.ceil(ch.playTimer || 0))}s)`;
            return `<div class="stock-row"><span>${ch.gender === 'female' ? '👧 Girl' : '👦 Boy'}</span><strong style="font-size:11px;">${label}</strong></div>`;
          })
          .join('');
        details += `<div class="info-box">
          <div style="font-weight:700;margin-bottom:4px;">🏡 Family Home</div>
          <div class="stock-row"><span>Husband (Male)</span><strong>${mStatus}</strong></div>
          <div class="stock-row"><span>Wife (Female)</span><strong>${fStatus}</strong></div>
          ${bld.residents.malePresent && bld.residents.femalePresent ? `<div class="progress-track"><div class="progress-fill" style="width:${famPct}%"></div></div><div class="popup-sub">${famPct > 0 ? `Raising child (${famPct}%) — needs Food & Water` : 'Deliver Food & Water to raise a child'}</div>` : `<div class="popup-sub">Needs a male & female peasant to move in from HQ.</div>`}
          ${kidsHtml}
        </div>`;
      }
      if (def.isSchool && Array.isArray(bld.students)) {
        const stuRows =
          bld.students.length === 0
            ? `<div class="popup-sub">No students enrolled yet. Children from Peasant Houses walk here once done playing in their garden!</div>`
            : bld.students
                .map((st) => {
                  const pct = Math.min(100, Math.round(((st.studyTimer || 0) / CHILD_TIMERS.SCHOOL_TIME) * 100));
                  const label = !st.arrived
                    ? '🚶 Walking here'
                    : st.foodEaten < 1
                      ? '🍞 Waiting for Food'
                      : `📚 Studying ${pct}%`;
                  return `<div class="stock-row"><span>${st.gender === 'female' ? '👧 Student' : '👦 Student'}</span><strong>${label}</strong></div>`;
                })
                .join('');
        details += `<div class="info-box">
          <div style="font-weight:700;margin-bottom:4px;">🏫 Classroom (${bld.students.length}/${def.maxStudents || 4})</div>
          ${stuRows}
        </div>`;
      }
      if (def.needsFood) {
        const rows = FOOD_GOODS.map(
          (fg) =>
            `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(fg, 15)}${GOOD_INFO[fg].name}</span><strong>${bld.inputStock[fg] || 0}</strong></div>`
        ).join('');
        const foodTitle = def.isHousing ? 'Family Food Supply' : def.isSchool ? 'School Food Supply' : 'Miner Food Supply';
        details += `<div class="info-box"><div style="font-weight:700;margin-bottom:4px;">${foodTitle}</div>${rows}</div>`;
      }
      if (def.needsRawProtein) {
        const rows = RAW_PROTEIN_GOODS.map(
          (rg) =>
            `<div class="stock-row"><span class="icon-label">${getResourceIconHTML(rg, 15)}${GOOD_INFO[rg].name}</span><strong>${bld.inputStock[rg] || 0}</strong></div>`
        ).join('');
        details += `<div class="info-box"><div style="font-weight:700;margin-bottom:4px;">🔥 Raw Meat / Fish to Grill</div>${rows}</div>`;
      }
      if (def.isMilitary) {
        const chips = bld.soldiers
          .map((s) => `<span class="soldier-chip">${SOLDIER_RANKS[s.rank].badge} ${SOLDIER_RANKS[s.rank].name}</span>`)
          .join('') || '<span class="popup-sub">Waiting for soldiers from HQ...</span>';
        const target = bld.type === 'headquarters' ? def.maxSoldiers : Math.max(1, Math.min(def.maxSoldiers, bld.targetSoldiers ?? 1));
        const capLabel =
          bld.type === 'headquarters'
            ? `${bld.soldiers.length} reserve`
            : `${bld.soldiers.length} / ${target} assigned (Max ${def.maxSoldiers})`;
        let selectorHtml = '';
        if (bld.type !== 'headquarters') {
          const slotBtns = Array.from({ length: def.maxSoldiers }, (_, idx) => {
            const n = idx + 1;
            return swordSlotHTML(n, target);
          }).join('');
          selectorHtml = `
            <div style="margin-top:8px;padding-top:7px;border-top:1px solid rgba(201,155,68,0.28);">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;font-size:11.5px;">
                <span style="color:#e6d7bd;font-weight:700;">Soldiers to Station:</span>
                <span class="popup-sub">${bld.soldiersOrdered ? `${bld.soldiersOrdered} marching from HQ` : 'Excess return to HQ'}</span>
              </div>
              <div class="garrison-selector">
                <button class="garrison-step-btn" data-garrison-step="-1" ${target <= 1 ? 'disabled' : ''}>−</button>
                <div class="garrison-slots">${slotBtns}</div>
                <button class="garrison-step-btn" data-garrison-step="1" ${target >= def.maxSoldiers ? 'disabled' : ''}>+</button>
              </div>
            </div>`;
        }
        details += `<div class="info-box">
          <div style="font-weight:700;margin-bottom:4px;">Garrison (${capLabel})</div>
          <div>${chips}</div>
          ${selectorHtml}
          ${
            bld.type === 'headquarters'
              ? `<div class="popup-sub" style="margin-top:5px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;">Recruits Privates from ${getResourceIconHTML(GOODS.SWORD, 13)} + ${getResourceIconHTML(GOODS.SHIELD, 13)} + ${getResourceIconHTML(GOODS.BEER, 13)}</div>`
              : ''
          }
        </div>`;
      }
    }

    const bldFlag = state.flags.get(bld.flagId);
    const hasRoad = bldFlag && bldFlag.roads.size > 0;

    return `
      <div class="popup-head">
        <div class="popup-head-with-thumb">
          <img class="popup-mini-thumb" src="${thumbUrl}" alt="${def.name}" />
          <div>
            <div class="popup-title">${def.name}</div>
            <div class="popup-sub">${def.description}</div>
          </div>
        </div>
        <button class="icon-close" data-act="close">×</button>
      </div>
      ${statusPill}
      ${details}
      <div class="action-row">
        ${actBtn('🛤', hasRoad ? 'Add Road' : 'Connect Road', 'data-act="road_from_bld"', 'primary')}
        ${bld.state === 'active' && def.action ? actBtn(bld.paused ? '▶' : '⏸', bld.paused ? 'Resume' : 'Pause', 'data-act="toggle_pause"') : ''}
        ${bld.state === 'active' && def.isMilitary && bld.type !== 'headquarters' ? actBtn(getResourceIconHTML(GOODS.GOLD, 24), bld.goldAllowed ? 'Coins: ON' : 'Coins: OFF', 'data-act="toggle_gold"') : ''}
        ${bld.type === 'headquarters' ? actBtn('📊', 'Economy', 'data-act="open_stock"') : ''}
        ${bld.type !== 'headquarters' ? actBtn('🔥', 'Demolish', 'data-act="demolish"', 'danger') : ''}
      </div>
    `;
  }

  buildToolQueueHTML(bld) {
    const { state } = this.app;
    const queue = Array.isArray(bld.toolQueue) ? bld.toolQueue : [];
    const totalGoods = getFactionTotalGoods(state, FACTION.PLAYER);

    // Count queued per tool
    const counts = {};
    for (const t of queue) counts[t] = (counts[t] || 0) + 1;

    const queueChips =
      queue.length === 0
        ? `<span class="popup-sub">No tools queued — click <strong>+</strong> below to order tools (1 Iron + 1 Plank each).</span>`
        : queue
            .slice(0, 8)
            .map(
              (t, idx) =>
                `<span class="tool-queue-chip">${idx === 0 ? '▶ ' : ''}${getResourceIconHTML(t, 12)}${GOOD_INFO[t]?.name || t}</span>`
            )
            .join('') + (queue.length > 8 ? `<span class="popup-sub">+${queue.length - 8} more</span>` : '');

    const rows = TOOL_LIST.map((t) => {
      const info = GOOD_INFO[t];
      const queued = counts[t] || 0;
      const inStock = totalGoods[t] || 0;
      return `<div class="tool-order-row ${queued > 0 ? 'queued' : ''}">
        <div class="tool-order-info">
          ${getResourceIconHTML(t, 17)}
          <div class="tool-order-text">
            <span class="tool-order-name">${info.name}</span>
            <span class="tool-order-sub">${info.usedBy || 'Specialist'}</span>
          </div>
        </div>
        <div class="tool-order-ctrl">
          <span class="tool-stock-tag" title="Currently in storehouses">HQ:${inStock}</span>
          <button class="garrison-step-btn" data-tool-rem="${t}" ${queued <= 0 ? 'disabled' : ''}>−</button>
          <span class="tool-qty-badge">${queued}</span>
          <button class="garrison-step-btn" data-tool-add="${t}">+</button>
        </div>
      </div>`;
    }).join('');

    return `<div class="info-box">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;">
        <span style="font-weight:700;">🛠 Manufacture Order List (${queue.length})</span>
        ${queue.length > 0 ? `<button class="mini-btn danger" data-act="clear_tools">Clear</button>` : ''}
      </div>
      <div class="tool-queue-strip">${queueChips}</div>
      <div class="tool-order-list">${rows}</div>
    </div>`;
  }

  handlePopupClick(e) {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    const sel = this.app.uiState.selected;
    if (!sel) return;
    const { state } = this.app;
    const act = btn.dataset.act;

    if (act === 'close') {
      this.closeContextPopup();
      return;
    }

    if (sel.type === 'tile') {
      if (act === 'place_flag') {
        const res = placeFlag(state, sel.x, sel.y, FACTION.PLAYER);
        if (res.ok) {
          this.app.uiState.selected = { type: 'flag', id: res.flag.id };
          this.renderContextPopup(false);
        } else {
          pushNotification(state, res.reason, 'warning');
        }
        return;
      }
      if (btn.dataset.cutRoad) {
        removeRoad(state, Number(btn.dataset.cutRoad), FACTION.PLAYER);
        this.closeContextPopup();
        return;
      }
      if (btn.dataset.buildTab) {
        this.buildMenuTab = Number(btn.dataset.buildTab);
        this.renderContextPopup(false);
        return;
      }
      if (btn.dataset.buildType) {
        const res = placeBuilding(state, btn.dataset.buildType, sel.x, sel.y, FACTION.PLAYER);
        if (res.ok) {
          if (res.autoConnected) {
            this.closeContextPopup();
          } else {
            this.app.uiState.selected = { type: 'building', id: res.building.id };
            this.renderContextPopup(false);
          }
        } else {
          pushNotification(state, res.reason, 'warning');
        }
        return;
      }
    }

    if (sel.type === 'flag') {
      const flag = state.flags.get(sel.id);
      if (!flag) return;
      if (act === 'start_road') {
        this.app.startRoadMode(flag.id);
      } else if (act === 'geologist') {
        const res = callGeologist(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        this.closeContextPopup();
      } else if (act === 'scout') {
        const res = callScout(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        this.closeContextPopup();
      } else if (act === 'remove_flag') {
        const res = removeFlag(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        else this.closeContextPopup();
      } else if (btn.dataset.removeRoad) {
        removeRoad(state, Number(btn.dataset.removeRoad), FACTION.PLAYER);
        this.renderContextPopup(false);
      }
      return;
    }

    if (sel.type === 'building') {
      const bld = state.buildings.get(sel.id);
      if (!bld) return;
      if (btn.dataset.garrisonSet) {
        setBuildingTargetSoldiers(state, bld.id, FACTION.PLAYER, Number(btn.dataset.garrisonSet));
        this.renderContextPopup(false);
        return;
      }
      if (btn.dataset.garrisonStep) {
        const cur = bld.targetSoldiers ?? 1;
        setBuildingTargetSoldiers(state, bld.id, FACTION.PLAYER, cur + Number(btn.dataset.garrisonStep));
        this.renderContextPopup(false);
        return;
      }
      if (btn.dataset.toolAdd) {
        const res = enqueueToolOrder(state, bld.id, FACTION.PLAYER, btn.dataset.toolAdd);
        if (!res.ok && res.reason) pushNotification(state, res.reason, 'warning');
        this.renderContextPopup(false);
        return;
      }
      if (btn.dataset.toolRem) {
        dequeueToolOrder(state, bld.id, FACTION.PLAYER, btn.dataset.toolRem);
        this.renderContextPopup(false);
        return;
      }
      if (act === 'clear_tools') {
        clearToolQueue(state, bld.id, FACTION.PLAYER);
        this.renderContextPopup(false);
        return;
      }
      if (act === 'road_from_bld') {
        this.app.startRoadMode(bld.flagId);
      } else if (act === 'toggle_pause') {
        toggleBuildingPause(state, bld.id, FACTION.PLAYER);
        this.renderContextPopup(false);
      } else if (act === 'toggle_gold') {
        toggleBuildingGold(state, bld.id, FACTION.PLAYER);
        this.renderContextPopup(false);
      } else if (act === 'open_stock') {
        this.closeContextPopup();
        this.openInventoryModal();
      } else if (act === 'demolish') {
        demolishBuilding(state, bld.id, FACTION.PLAYER);
        this.closeContextPopup();
      } else if (act === 'launch_attack') {
        const slider = this.els.contextPopup.querySelector('#atk-slider');
        const count = slider ? Number(slider.value) : 1;
        const res = launchAttack(state, bld.id, FACTION.PLAYER, count);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        else this.closeContextPopup();
      }
    }
  }

  openManageModal(tab = this.manageTab) {
    this.manageTab = tab;
    const { state } = this.app;
    const pol = state.policies;

    let bodyHtml = '';

    if (tab === 'distribution') {
      const groups = [
        {
          key: 'food',
          title: 'Food (Bread / Cooked Meal)',
          icon: 'food',
          targets: ['coal_mine', 'iron_mine', 'gold_mine', 'granite_mine', 'house', 'school'],
        },
        {
          key: 'wood',
          title: 'Logs Distribution',
          icon: GOODS.WOOD,
          targets: ['sawmill', 'barbecue'],
        },
        {
          key: 'grain',
          title: 'Grain Distribution',
          icon: GOODS.GRAIN,
          targets: ['mill', 'brewery', 'pigfarm', 'donkeyfarm'],
        },
        {
          key: 'water',
          title: 'Water Distribution',
          icon: GOODS.WATER,
          targets: ['farm', 'bakery', 'brewery', 'pigfarm', 'donkeyfarm', 'house'],
        },
        {
          key: 'coal',
          title: 'Coal Distribution',
          icon: GOODS.COAL,
          targets: ['smelter', 'armory', 'mint'],
        },
        {
          key: 'iron',
          title: 'Iron Bar Distribution',
          icon: GOODS.IRON,
          targets: ['armory', 'metalworks'],
        },
      ];

      bodyHtml = `
        <div class="popup-sub" style="margin-bottom:8px;">Control which buildings receive shared resources first. Set to <strong>0 (Stop)</strong> to halt deliveries to that building type.</div>
        <div class="manage-dist-grid">
          ${groups
            .map(
              (grp) => `<div class="manage-card">
                <div class="manage-card-title">${getResourceIconHTML(grp.icon, 16)} ${grp.title}</div>
                ${grp.targets
                  .map((bType) => {
                    const val = pol.distribution[grp.key]?.[bType] ?? 3;
                    const label = val === 0 ? 'Stop' : `${val}/5`;
                    return `<div class="manage-slider-row">
                      <span class="manage-target-name"><img class="mini-bld-thumb" src="${getBuildingThumbnailUrl(bType, FACTION.PLAYER)}" alt="" />${BUILDING_DEFS[bType].name}</span>
                      <input type="range" min="0" max="5" step="1" value="${val}" data-dist-group="${grp.key}" data-dist-bld="${bType}" />
                      <strong class="manage-val ${val === 0 ? 'stopped' : ''}">${label}</strong>
                    </div>`;
                  })
                  .join('')}
              </div>`
            )
            .join('')}
        </div>
      `;
    } else if (tab === 'transport') {
      const sortedGoods = [...GOOD_LIST].sort(
        (a, b) => (pol.transportPriority[b] ?? 4) - (pol.transportPriority[a] ?? 4)
      );
      bodyHtml = `
        <div class="popup-sub" style="margin-bottom:8px;">Set which goods carriers pick up first when flags get busy (9 = Highest priority, 1 = Lowest).</div>
        <div class="transport-grid">
          ${sortedGoods
            .map((g) => {
              const val = pol.transportPriority[g] ?? 4;
              return `<div class="transport-row">
                <span class="icon-label">${getResourceIconHTML(g, 16)}<span>${GOOD_INFO[g].name}</span></span>
                <div class="transport-ctrl">
                  <input type="range" min="1" max="9" step="1" value="${val}" data-trans-good="${g}" />
                  <strong class="manage-val">${val}</strong>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      `;
    } else if (tab === 'military') {
      const mil = pol.military;
      const fillPct = Math.round(mil.garrisonFillRatio * 100);
      bodyHtml = `
        <div class="popup-sub" style="margin-bottom:8px;">Manage soldier recruitment, garrison strength, and Gold Coin promotion policy.</div>
        <div class="manage-card" style="margin-bottom:10px;">
          <div class="manage-card-title">${getResourceIconHTML(GOODS.GOLD, 16)} Gold Coin Promotion Policy</div>
          <div class="manage-toggle-row">
            <div>
              <div style="font-weight:700;font-size:12.5px;">Send Coins to New Military Buildings</div>
              <div class="popup-sub">OFF by default so coins aren't spent on rear outposts automatically.</div>
            </div>
            <button class="hud-btn ${mil.defaultGoldAllowed ? 'active' : ''}" id="btn-toggle-default-gold">${mil.defaultGoldAllowed ? 'ON' : 'OFF'}</button>
          </div>
          <div class="action-row" style="margin-top:8px;margin-bottom:0;">
            <button class="action-btn" id="btn-all-gold-off">${getResourceIconHTML(GOODS.GOLD, 14)} Turn OFF All Forts</button>
            <button class="action-btn primary" id="btn-all-gold-on">${getResourceIconHTML(GOODS.GOLD, 14)} Turn ON All Forts</button>
          </div>
        </div>
        <div class="manage-card">
          <div class="manage-card-title">${getResourceIconHTML('soldier', 16)} Garrison & Recruitment</div>
          <div class="manage-slider-row">
            <span class="manage-target-name">Default Soldiers / New Fort</span>
            <input type="range" min="1" max="9" step="1" value="${mil.defaultTargetSoldiers ?? 1}" id="slider-default-garrison" />
            <strong class="manage-val" id="label-default-garrison">${mil.defaultTargetSoldiers ?? 1}</strong>
          </div>
          <div class="manage-slider-row">
            <span class="manage-target-name">Min Reserve in HQ</span>
            <input type="range" min="1" max="8" step="1" value="${mil.hqReserveMin}" id="slider-hq-reserve" />
            <strong class="manage-val" id="label-hq-reserve">${mil.hqReserveMin}</strong>
          </div>
          <div class="manage-toggle-row" style="margin-top:8px;">
            <div>
              <div style="font-weight:700;font-size:12.5px;">Auto-Recruit Soldiers at HQ</div>
              <div class="popup-sub">Automatically train new Privates when Sword + Shield + Beer are stocked.</div>
            </div>
            <button class="hud-btn ${mil.autoRecruit ? 'active' : ''}" id="btn-toggle-recruit">${mil.autoRecruit ? 'ON' : 'OFF'}</button>
          </div>
        </div>
      `;
    }

    this.els.modalCard.innerHTML = `
      <div class="popup-head">
        <div>
          <div class="popup-title">⚖ Imperial Resource & Military Management</div>
          <div class="popup-sub">Fine-tune goods distribution, carrier transport order, and military rules</div>
        </div>
        <button class="icon-close" id="modal-close-btn">×</button>
      </div>
      <div class="modal-tabs">
        <button class="modal-tab ${tab === 'distribution' ? 'active' : ''}" data-tab="distribution"><span class="mt-ico">📦</span><span>Distribution</span></button>
        <button class="modal-tab ${tab === 'transport' ? 'active' : ''}" data-tab="transport"><span class="mt-ico">🛤</span><span>Transport</span></button>
        <button class="modal-tab ${tab === 'military' ? 'active' : ''}" data-tab="military"><span class="mt-ico">⚔</span><span>Military</span></button>
      </div>
      ${bodyHtml}
    `;

    this.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => this.closeModal());

    this.els.modalCard.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.openManageModal(btn.dataset.tab));
    });

    // Bind Distribution sliders
    this.els.modalCard.querySelectorAll('[data-dist-group]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const g = inp.dataset.distGroup;
        const b = inp.dataset.distBld;
        const v = Number(inp.value);
        pol.distribution[g][b] = v;
        const lbl = inp.nextElementSibling;
        if (lbl) {
          lbl.textContent = v === 0 ? 'Stop' : `${v}/5`;
          lbl.classList.toggle('stopped', v === 0);
        }
      });
    });

    // Bind Transport Priority sliders
    this.els.modalCard.querySelectorAll('[data-trans-good]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const g = inp.dataset.transGood;
        const v = Number(inp.value);
        pol.transportPriority[g] = v;
        if (inp.nextElementSibling) inp.nextElementSibling.textContent = String(v);
      });
    });

    // Bind Military Policy controls
    document.getElementById('btn-toggle-default-gold')?.addEventListener('click', () => {
      pol.military.defaultGoldAllowed = !pol.military.defaultGoldAllowed;
      this.openManageModal('military');
    });
    document.getElementById('btn-all-gold-off')?.addEventListener('click', () => {
      setAllMilitaryGold(state, FACTION.PLAYER, false);
      pushNotification(state, 'Disabled Gold Coin deliveries for all military buildings.', 'info');
    });
    document.getElementById('btn-all-gold-on')?.addEventListener('click', () => {
      setAllMilitaryGold(state, FACTION.PLAYER, true);
      pushNotification(state, 'Enabled Gold Coin deliveries for all military buildings.', 'info');
    });
    document.getElementById('slider-default-garrison')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      pol.military.defaultTargetSoldiers = val;
      const lbl = document.getElementById('label-default-garrison');
      if (lbl) lbl.textContent = String(val);
    });
    document.getElementById('slider-hq-reserve')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      pol.military.hqReserveMin = v;
      const lbl = document.getElementById('label-hq-reserve');
      if (lbl) lbl.textContent = String(v);
    });
    document.getElementById('btn-toggle-recruit')?.addEventListener('click', () => {
      pol.military.autoRecruit = !pol.military.autoRecruit;
      this.openManageModal('military');
    });
  }

  openInventoryModal() {
    const { state } = this.app;
    const goods = getFactionTotalGoods(state, FACTION.PLAYER);
    const prod = state.stats.produced[FACTION.PLAYER];
    const mil = getFactionMilitarySummary(state, FACTION.PLAYER);

    const goodsCards = GOOD_LIST.map((g) => {
      const info = GOOD_INFO[g];
      return `<div class="good-tile">
        <div class="good-tile-left">
          ${getResourceIconHTML(g, 20)}
          <span>${info.name}</span>
        </div>
        <div style="text-align:right">
          <div class="good-tile-count">${goods[g] || 0}</div>
          <div class="good-tile-prod">+${prod[g] || 0} made</div>
        </div>
      </div>`;
    }).join('');

    const rankRow = SOLDIER_RANKS.map(
      (r) => `<span class="soldier-chip">${r.badge} ${r.name}: <strong>${mil.byRank[r.rank] || 0}</strong></span>`
    ).join('');

    this.els.modalCard.innerHTML = `
      <div class="popup-head">
        <div>
          <div class="popup-title">📦 Imperial Storehouse & Economy</div>
          <div class="popup-sub">Deliveries completed: ${state.stats.deliveries[FACTION.PLAYER]} • Buildings built: ${state.stats.buildingsBuilt[FACTION.PLAYER]}</div>
        </div>
        <button class="icon-close" id="modal-close-btn">×</button>
      </div>
      <div class="info-box">
        <div style="font-weight:700;margin-bottom:4px;">Army Strength (${mil.totalSoldiers} Soldiers)</div>
        <div>${rankRow}</div>
      </div>
      <div class="goods-grid">${goodsCards}</div>
    `;
    this.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => this.closeModal());
  }

  openScenarioModal() {
    const hasSave = !!localStorage.getItem('settlers2_save_v1');
    const cards = SCENARIOS.map(
      (s) => `<button class="scenario-card" data-scenario="${s.id}">
        <h3>${s.name}</h3>
        <p>${s.description}</p>
      </button>`
    ).join('');

    this.els.modalCard.innerHTML = `
      <div class="popup-head">
        <div>
          <div class="popup-title">🗺 Choose Map & Scenario</div>
          <div class="popup-sub">Start a fresh empire or resume your saved colony</div>
        </div>
        <button class="icon-close" id="modal-close-btn">×</button>
      </div>
      ${
        hasSave
          ? `<div class="action-row" style="margin-top:8px;">
              <button class="action-btn primary" id="btn-load-save">📂 Load Saved Empire</button>
            </div>`
          : ''
      }
      <div class="scenario-list">${cards}</div>
    `;
    this.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-load-save')?.addEventListener('click', () => {
      this.app.loadGame();
      this.closeModal();
    });
    this.els.modalCard.querySelectorAll('[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = SCENARIOS.find((x) => x.id === btn.dataset.scenario);
        if (sc) {
          this.app.startScenario(sc);
          this.closeModal();
        }
      });
    });
  }

  openVictoryModal() {
    const { state } = this.app;
    const won = state.winner === FACTION.PLAYER;
    const mins = Math.floor(state.time / 60);
    const secs = Math.floor(state.time % 60);

    this.els.modalCard.innerHTML = `
      <div class="popup-head">
        <div>
          <div class="popup-title">${won ? '🏆 Veni, Vidi, Vici! Victory!' : '⚔ Empire Fallen'}</div>
          <div class="popup-sub">${won ? 'You conquered the Rival Headquarters!' : 'Your Headquarters was captured by the Rival Empire.'}</div>
        </div>
        <button class="icon-close" id="modal-close-btn">×</button>
      </div>
      <div class="info-box">
        <div class="stock-row"><span>Campaign Duration</span><strong>${mins}m ${secs}s</strong></div>
        <div class="stock-row"><span>Buildings Constructed</span><strong>${state.stats.buildingsBuilt[FACTION.PLAYER]}</strong></div>
        <div class="stock-row"><span>Logistics Deliveries</span><strong>${state.stats.deliveries[FACTION.PLAYER]}</strong></div>
        <div class="stock-row"><span>Duels Won</span><strong>${state.stats.battlesWon[FACTION.PLAYER]}</strong></div>
      </div>
      <div class="action-row">
        <button class="action-btn primary" id="btn-new-map-win">🗺 Play Another Map</button>
        <button class="action-btn" id="btn-keep-watching">👁 Keep Exploring</button>
      </div>
    `;
    this.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-keep-watching').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-new-map-win').addEventListener('click', () => this.openScenarioModal());
  }

  closeModal() {
    this.els.modalOverlay.classList.add('hidden');
  }
}
