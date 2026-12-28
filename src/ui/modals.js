// Fullscreen modal views: Economy/Manage, HQ Stock Inventory, Scenarios, and Victory.
import {
  BUILDING_DEFS,
  FACTION,
  GOODS,
  GOOD_INFO,
  GOOD_LIST,
  SCENARIOS,
  SOLDIER_RANKS,
} from '../constants.js';
import { getResourceIconHTML } from '../icons.js';
import {
  getFactionMilitarySummary,
  getFactionPopulationSummary,
  getFactionTotalGoods,
  pushNotification,
  setAllMilitaryGold,
} from '../simulation.js';
import { getBuildingThumbnailUrl } from '../sprites.js';

export function openManageModal(ui, tab = ui.manageTab) {
    ui.manageTab = tab;
    const { state } = ui.app;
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

    ui.els.modalCard.innerHTML = `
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

    ui.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => closeModal(ui));

    ui.els.modalCard.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => openManageModal(ui, btn.dataset.tab));
    });

    // Bind Distribution sliders
    ui.els.modalCard.querySelectorAll('[data-dist-group]').forEach((inp) => {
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
    ui.els.modalCard.querySelectorAll('[data-trans-good]').forEach((inp) => {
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
      openManageModal(ui, 'military');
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
      openManageModal(ui, 'military');
    });
  }

export function openInventoryModal(ui) {
    const { state } = ui.app;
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

    ui.els.modalCard.innerHTML = `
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
    ui.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => closeModal(ui));
  }

export function openScenarioModal(ui) {
    const hasSave = !!(localStorage.getItem('flagstead_save_v1') || localStorage.getItem('settlers2_save_v1'));
    const cards = SCENARIOS.map(
      (s) => `<button class="scenario-card" data-scenario="${s.id}">
        <h3>${s.name}</h3>
        <p>${s.description}</p>
      </button>`
    ).join('');

    ui.els.modalCard.innerHTML = `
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
    ui.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => closeModal(ui));
    document.getElementById('btn-load-save')?.addEventListener('click', () => {
      ui.app.loadGame();
      closeModal(ui);
    });
    ui.els.modalCard.querySelectorAll('[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = SCENARIOS.find((x) => x.id === btn.dataset.scenario);
        if (sc) {
          ui.app.startScenario(sc);
          closeModal(ui);
        }
      });
    });
  }

export function openVictoryModal(ui) {
    const { state } = ui.app;
    const won = state.winner === FACTION.PLAYER;
    const mins = Math.floor(state.time / 60);
    const secs = Math.floor(state.time % 60);

    ui.els.modalCard.innerHTML = `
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
    ui.els.modalOverlay.classList.remove('hidden');
    document.getElementById('modal-close-btn').addEventListener('click', () => closeModal(ui));
    document.getElementById('btn-keep-watching').addEventListener('click', () => closeModal(ui));
    document.getElementById('btn-new-map-win').addEventListener('click', () => openScenarioModal(ui));
  }

export function closeModal(ui) {
    ui.els.modalOverlay.classList.add('hidden');
  }
