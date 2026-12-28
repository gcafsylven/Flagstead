// Context popup HTML builders, build tooltip, and delegated popup click handlers.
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
  SITE_TYPE,
  SOLDIER_RANKS,
  TERRAIN_NAMES,
  TOOL_LIST,
} from '../constants.js';
import { getResourceIconHTML } from '../icons.js';
import { evaluateSite } from '../mapGen.js';
import {
  callGeologist,
  callScout,
  clearToolQueue,
  demolishBuilding,
  dequeueToolOrder,
  enqueueToolOrder,
  getAvailableAttackers,
  getFactionPopulationSummary,
  getFactionTotalGoods,
  getMineVeinInfo,
  launchAttack,
  placeBuilding,
  placeFlag,
  pushNotification,
  removeFlag,
  removeRoad,
  setBuildingTargetSoldiers,
  toggleBuildingGold,
  toggleBuildingPause,
} from '../simulation.js';
import { getBuildingThumbnailUrl } from '../sprites.js';
import { actBtn, swordSlotHTML } from './helpers.js';

export function showBuildTooltip(ui, typeId, cx, cy) {
    const tip = ui.els.buildTooltip;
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
    positionBuildTooltip(ui, cx, cy);
  }

export function positionBuildTooltip(ui, cx, cy) {
    const tip = ui.els.buildTooltip;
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

export function updateBuildCaption(ui, typeId) {
    const def = BUILDING_DEFS[typeId];
    const cap = ui.els.contextPopup.querySelector('.build-caption');
    if (!def || !cap) return;
    const chips = [];
    if (def.cost.plank) chips.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.PLANK, 16)}${def.cost.plank}</span>`);
    if (def.cost.stone) chips.push(`<span class="cost-chip">${getResourceIconHTML(GOODS.STONE, 16)}${def.cost.stone}</span>`);
    cap.querySelector('.cap-name').textContent = def.name;
    cap.querySelector('.cap-cost').innerHTML = chips.join('') || '<span class="cost-chip">Free</span>';
  }

export function hideBuildTooltip(ui) {
    if (ui.els.buildTooltip) {
      ui.els.buildTooltip.classList.add('hidden');
    }
  }

export function renderContextPopup(ui, reposition = true) {
    const { state, uiState } = ui.app;
    const sel = uiState.selected;
    if (!sel) {
      ui.closeContextPopup();
      return;
    }

    const popup = ui.els.contextPopup;
    let html = '';

    if (sel.type === 'building') {
      const bld = state.buildings.get(sel.id);
      if (!bld) { ui.closeContextPopup(); return; }
      html = buildBuildingPopupHTML(ui, bld);
    } else if (sel.type === 'flag') {
      const flag = state.flags.get(sel.id);
      if (!flag) { ui.closeContextPopup(); return; }
      html = buildFlagPopupHTML(ui, flag);
    } else if (sel.type === 'tile') {
      html = buildTilePopupHTML(ui, sel.x, sel.y);
    }

    // Skip DOM replacement if markup didn't change — prevents button hover/click interruptions!
    popup.classList.toggle('build-site-mode', sel.type === 'tile');
    if (reposition || html !== ui.lastPopupHTML) {
      popup.innerHTML = html;
      ui.lastPopupHTML = html;
    }
    popup.classList.remove('hidden');

    if (reposition && ui.popupAnchor) {
      const pad = 12;
      const topBarEl = document.getElementById('top-bar');
      const minTop = (topBarEl ? topBarEl.getBoundingClientRect().bottom : 60) + 8;
      const pw = popup.offsetWidth || (sel.type === 'tile' ? 486 : 356);
      const ph = Math.min(620, popup.offsetHeight || 340);
      let left = ui.popupAnchor.x + 18;
      let top = ui.popupAnchor.y - 24;
      if (left + pw > window.innerWidth - pad) left = ui.popupAnchor.x - pw - 18;
      if (top + ph > window.innerHeight - pad) top = window.innerHeight - ph - pad;
      if (top < minTop) top = minTop;
      if (left < pad) left = pad;
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    }
  }

export function buildTilePopupHTML(ui, x, y) {
    const { state } = ui.app;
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
        if (ui.lastTileKey !== tileKey) {
          ui.lastTileKey = tileKey;
          // Always default to Small buildings (built most frequently!)
          ui.buildMenuTab = SITE_TYPE.SMALL;
        }
        if (ui.buildMenuTab < SITE_TYPE.SMALL || ui.buildMenuTab > site) {
          ui.buildMenuTab = SITE_TYPE.SMALL;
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
              const active = ui.buildMenuTab === t.size;
              return `<button class="build-size-tab ${t.cls} ${active ? 'active' : ''}" data-build-tab="${t.size}" ${allowed ? '' : 'disabled'} title="${allowed ? `Show ${t.label} buildings` : `Site too small for ${t.label} buildings`}">
                <span class="tab-emblem">${allowed ? t.icon : '🔒'}</span>
                <span class="tab-lbl">${t.label}</span>
              </button>`;
            })
            .join('')}
        </div>`;
        body += renderCards(BUILDABLE_BY_SITE[ui.buildMenuTab] || []);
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

export function buildFlagPopupHTML(ui, flag) {
    const { state } = ui.app;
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
          <span>${road.isUpgraded ? 'Stone Road' : 'Grass Path'} (${road.path.length - 1} steps${road.carrierId ? ' • Carrier' : ''}${road.donkeyId ? ' + Donkey' : ''})</span>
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

export function buildBuildingPopupHTML(ui, bld) {
    const { state } = ui.app;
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
        details += buildToolQueueHTML(ui, bld);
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
            <div style="font-weight:700;margin-bottom:4px;">👥 Village Population</div>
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
        details += buildToolQueueHTML(ui, bld);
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

export function buildToolQueueHTML(ui, bld) {
    const { state } = ui.app;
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

export function handlePopupClick(ui, e) {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    const sel = ui.app.uiState.selected;
    if (!sel) return;
    const { state } = ui.app;
    const act = btn.dataset.act;

    if (act === 'close') {
      ui.closeContextPopup();
      return;
    }

    if (sel.type === 'tile') {
      if (act === 'place_flag') {
        const res = placeFlag(state, sel.x, sel.y, FACTION.PLAYER);
        if (res.ok) {
          ui.app.uiState.selected = { type: 'flag', id: res.flag.id };
          renderContextPopup(ui, false);
        } else {
          pushNotification(state, res.reason, 'warning');
        }
        return;
      }
      if (btn.dataset.cutRoad) {
        removeRoad(state, Number(btn.dataset.cutRoad), FACTION.PLAYER);
        ui.closeContextPopup();
        return;
      }
      if (btn.dataset.buildTab) {
        ui.buildMenuTab = Number(btn.dataset.buildTab);
        renderContextPopup(ui, false);
        return;
      }
      if (btn.dataset.buildType) {
        const res = placeBuilding(state, btn.dataset.buildType, sel.x, sel.y, FACTION.PLAYER);
        if (res.ok) {
          const bldFlag = state.flags.get(res.building.flagId);
          const hasRoad = res.autoConnected || (bldFlag && bldFlag.roads.size > 0);
          if (hasRoad) {
            ui.closeContextPopup();
          } else {
            ui.app.startRoadMode(res.building.flagId, e.clientX, e.clientY);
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
        ui.app.startRoadMode(flag.id);
      } else if (act === 'geologist') {
        const res = callGeologist(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        ui.closeContextPopup();
      } else if (act === 'scout') {
        const res = callScout(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        ui.closeContextPopup();
      } else if (act === 'remove_flag') {
        const res = removeFlag(state, flag.id, FACTION.PLAYER);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        else ui.closeContextPopup();
      } else if (btn.dataset.removeRoad) {
        removeRoad(state, Number(btn.dataset.removeRoad), FACTION.PLAYER);
        renderContextPopup(ui, false);
      }
      return;
    }

    if (sel.type === 'building') {
      const bld = state.buildings.get(sel.id);
      if (!bld) return;
      if (btn.dataset.garrisonSet) {
        setBuildingTargetSoldiers(state, bld.id, FACTION.PLAYER, Number(btn.dataset.garrisonSet));
        renderContextPopup(ui, false);
        return;
      }
      if (btn.dataset.garrisonStep) {
        const cur = bld.targetSoldiers ?? 1;
        setBuildingTargetSoldiers(state, bld.id, FACTION.PLAYER, cur + Number(btn.dataset.garrisonStep));
        renderContextPopup(ui, false);
        return;
      }
      if (btn.dataset.toolAdd) {
        const res = enqueueToolOrder(state, bld.id, FACTION.PLAYER, btn.dataset.toolAdd);
        if (!res.ok && res.reason) pushNotification(state, res.reason, 'warning');
        renderContextPopup(ui, false);
        return;
      }
      if (btn.dataset.toolRem) {
        dequeueToolOrder(state, bld.id, FACTION.PLAYER, btn.dataset.toolRem);
        renderContextPopup(ui, false);
        return;
      }
      if (act === 'clear_tools') {
        clearToolQueue(state, bld.id, FACTION.PLAYER);
        renderContextPopup(ui, false);
        return;
      }
      if (act === 'road_from_bld') {
        ui.app.startRoadMode(bld.flagId);
      } else if (act === 'toggle_pause') {
        toggleBuildingPause(state, bld.id, FACTION.PLAYER);
        renderContextPopup(ui, false);
      } else if (act === 'toggle_gold') {
        toggleBuildingGold(state, bld.id, FACTION.PLAYER);
        renderContextPopup(ui, false);
      } else if (act === 'open_stock') {
        ui.closeContextPopup();
        ui.openInventoryModal();
      } else if (act === 'demolish') {
        demolishBuilding(state, bld.id, FACTION.PLAYER);
        ui.closeContextPopup();
      } else if (act === 'launch_attack') {
        const slider = ui.els.contextPopup.querySelector('#atk-slider');
        const count = slider ? Number(slider.value) : 1;
        const res = launchAttack(state, bld.id, FACTION.PLAYER, count);
        if (!res.ok) pushNotification(state, res.reason, 'warning');
        else ui.closeContextPopup();
      }
    }
  }

