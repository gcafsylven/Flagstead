// Bottom build bar: Small / Medium / Large (+ Mines) buttons -> building picker -> dot overlay placement.
import { BUILDABLE_BY_SITE, BUILDING_DEFS, FACTION, GOODS, MINERAL_INFO, OBJECT_TYPE, SITE_TYPE, TERRAIN } from './constants.js';
import { getResourceIconHTML } from './icons.js';
import { MINE_MINERAL_MAP, hasMatchingMineSign } from './mapGen.js';
import { placeBuilding, pushNotification } from './simulation.js';
import { getBuildingThumbnailUrl } from './sprites.js';
import { onBuildingSpritesUpdated } from './buildingSprites.js';

const BUTTONS = [
  { size: SITE_TYPE.SMALL, label: 'Small', icon: '🏠', cls: 'tab-small' },
  { size: SITE_TYPE.MEDIUM, label: 'Medium', icon: '🏛', cls: 'tab-medium' },
  { size: SITE_TYPE.LARGE, label: 'Large', icon: '🏰', cls: 'tab-large' },
  { size: SITE_TYPE.MINE, label: 'Mines', icon: '⛏', cls: 'tab-mine' },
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
    const root = document.getElementById('game-root') || document.body;

    this.bar = document.createElement('div');
    this.bar.id = 'build-bar';
    this.bar.innerHTML = BUTTONS.map(
      (b) => `<button class="build-bar-btn ${b.cls}" data-size="${b.size}" title="${b.label} buildings">
        <span class="bb-icon">${b.icon}</span><span class="bb-lbl">${b.label}</span></button>`
    ).join('');
    root.appendChild(this.bar);

    this.panel = document.createElement('div');
    this.panel.id = 'build-bar-panel';
    this.panel.className = 'wood-panel hidden';
    root.appendChild(this.panel);

    this.banner = document.createElement('div');
    this.banner.id = 'place-banner';
    this.banner.className = 'hidden';
    root.appendChild(this.banner);

    this.bar.addEventListener('click', (e) => {
      const btn = e.target.closest('.build-bar-btn');
      if (!btn) return;
      const size = Number(btn.dataset.size);
      this.app.cancelPlacement();
      this.togglePanel(this.openSize === size ? null : size);
    });

    this.panel.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-build-type]');
      if (!tile) return;
      this.togglePanel(null);
      this.app.beginPlacement(tile.dataset.buildType);
    });

    onBuildingSpritesUpdated(() => {
      if (this.openSize !== null) this.togglePanel(this.openSize);
    });
  }

  togglePanel(size) {
    this.openSize = size;
    for (const b of this.bar.querySelectorAll('.build-bar-btn')) {
      b.classList.toggle('active', Number(b.dataset.size) === size);
    }
    if (size === null) {
      this.panel.classList.add('hidden');
      return;
    }
    const label = BUTTONS.find((b) => b.size === size).label;
    const ids = BUILDABLE_BY_SITE[size] || [];
    let html = `<div class="bbp-title">${label} buildings</div><div class="build-grid compact">`;
    for (const id of ids) {
      const def = BUILDING_DEFS[id];
      const cost = [def.cost.plank ? `${def.cost.plank} planks` : '', def.cost.stone ? `${def.cost.stone} stone` : '']
        .filter(Boolean)
        .join(', ');
      html += `<button class="build-icon-tile" data-build-type="${id}" title="${def.name} — ${cost || 'Free'}">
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
