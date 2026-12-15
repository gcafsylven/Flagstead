import {
  BUILDING_DEFS,
  FACTION,
  MINERAL,
  OBJECT_TYPE,
  SITE_TYPE,
  TERRAIN,
  gridDist,
} from './constants.js';
import { evaluateSite, isTree } from './mapGen.js';
import { findFlagPath, findRoadPath } from './pathfinding.js';
import {
  buildRoad,
  findHQ,
  getAvailableAttackers,
  launchAttack,
  placeBuilding,
  placeFlag,
} from './simulation.js';

export function createAIController() {
  return {
    thinkTimer: 2.0,
    attackTimer: 55.0,
    buildStep: 0,
  };
}

export function stepAI(state, ai, dt) {
  if (!state.scenario.hasAI || state.paused || state.winner !== null) return;
  const scaledDt = Math.min(dt, 0.1) * state.speed;
  ai.thinkTimer -= scaledDt;
  ai.attackTimer -= scaledDt;

  if (ai.thinkTimer <= 0) {
    ai.thinkTimer = 4.5;
    runAIBuildOrder(state);
  }

  if (ai.attackTimer <= 0) {
    ai.attackTimer = 38.0;
    tryAIAttack(state);
  }
}

function countBuildings(state, faction, type) {
  let n = 0;
  for (const b of state.buildings.values()) {
    if (b.faction === faction && b.type === type) n++;
  }
  return n;
}

function countConstructing(state, faction) {
  let n = 0;
  for (const b of state.buildings.values()) {
    if (b.faction === faction && b.state === 'constructing') n++;
  }
  return n;
}

function runAIBuildOrder(state) {
  const faction = FACTION.AI;
  const hq = findHQ(state, faction);
  if (!hq) return;

  // Limit simultaneous construction sites so AI doesn't stall on planks/stone
  if (countConstructing(state, faction) >= 2) {
    ensureAllBuildingsConnected(state, faction, hq);
    return;
  }

  ensureAllBuildingsConnected(state, faction, hq);

  // Ordered Settlers II expansion build plan
  const plan = [
    { type: 'woodcutter', target: 2, near: 'tree' },
    { type: 'sawmill', target: 1, near: 'hq' },
    { type: 'quarry', target: 1, near: 'granite' },
    { type: 'barracks', target: 1, near: 'frontier' },
    { type: 'forester', target: 1, near: 'tree' },
    { type: 'fishery', target: 1, near: 'water' },
    { type: 'farm', target: 1, near: 'hq' },
    { type: 'well', target: 1, near: 'hq' },
    { type: 'guardhouse', target: 1, near: 'frontier' },
    { type: 'mill', target: 1, near: 'hq' },
    { type: 'bakery', target: 1, near: 'hq' },
    { type: 'coal_mine', target: 1, near: 'coal' },
    { type: 'iron_mine', target: 1, near: 'iron' },
    { type: 'smelter', target: 1, near: 'hq' },
    { type: 'armory', target: 1, near: 'hq' },
    { type: 'brewery', target: 1, near: 'hq' },
    { type: 'gold_mine', target: 1, near: 'gold' },
    { type: 'mint', target: 1, near: 'hq' },
    { type: 'watchtower', target: 2, near: 'frontier' },
    { type: 'barracks', target: 3, near: 'frontier' },
  ];

  const playerHQ = findHQ(state, FACTION.PLAYER);

  for (const item of plan) {
    if (countBuildings(state, faction, item.type) < item.target) {
      const spot = findBestBuildSpot(state, faction, item.type, item.near, hq, playerHQ);
      if (spot) {
        const res = placeBuilding(state, item.type, spot.x, spot.y, faction);
        if (res.ok) {
          connectFlagToNetwork(state, res.building.flagId, faction, hq);
          return;
        }
      }
    }
  }
}

function findBestBuildSpot(state, faction, type, nearKind, hq, playerHQ) {
  const { map } = state;
  const def = BUILDING_DEFS[type];
  let best = null;
  let bestScore = -Infinity;

  for (let y = 3; y < map.height - 3; y++) {
    for (let x = 3; x < map.width - 3; x++) {
      const i = map.idx(x, y);
      if (map.owner[i] !== faction) continue;

      const site = evaluateSite(state, x, y, faction);
      const fits =
        (def.size === SITE_TYPE.MINE && site === SITE_TYPE.MINE) ||
        (def.size === SITE_TYPE.SMALL && (site === SITE_TYPE.SMALL || site === SITE_TYPE.MEDIUM || site === SITE_TYPE.LARGE)) ||
        (def.size === SITE_TYPE.MEDIUM && (site === SITE_TYPE.MEDIUM || site === SITE_TYPE.LARGE)) ||
        (def.size === SITE_TYPE.LARGE && site === SITE_TYPE.LARGE);

      if (!fits) continue;

      let score = -gridDist(x, y, hq.x, hq.y) * 0.4;

      if (nearKind === 'tree') {
        const tCount = countNearby(map, x, y, 5, (ni) => isTree(map.objectType[ni]));
        if (tCount === 0) continue;
        score += tCount * 3;
      } else if (nearKind === 'granite') {
        const gCount = countNearby(map, x, y, 5, (ni) => map.objectType[ni] === OBJECT_TYPE.GRANITE);
        if (gCount === 0) continue;
        score += gCount * 5;
      } else if (nearKind === 'water') {
        const wCount = countNearby(map, x, y, 5, (ni) => map.terrain[ni] === TERRAIN.WATER);
        if (wCount === 0) continue;
        score += wCount * 4;
      } else if (nearKind === 'coal' || nearKind === 'iron' || nearKind === 'gold') {
        const targetM = nearKind === 'coal' ? MINERAL.COAL : nearKind === 'iron' ? MINERAL.IRON : MINERAL.GOLD;
        const mCount = countNearby(map, x, y, 2, (ni) => map.mineralType[ni] === targetM && map.mineralAmount[ni] > 0);
        if (mCount === 0) continue;
        score += mCount * 10;
      } else if (nearKind === 'frontier' && playerHQ) {
        // Push toward player HQ & nearest mountain!
        const dPlayer = gridDist(x, y, playerHQ.x, playerHQ.y);
        const dHQ = gridDist(x, y, hq.x, hq.y);
        score = -dPlayer * 1.4 + Math.min(dHQ, 14) * 0.5;
        // Prefer staying reasonably spaced from existing military buildings
        for (const b of state.buildings.values()) {
          if (b.faction === faction && BUILDING_DEFS[b.type].isMilitary) {
            if (gridDist(x, y, b.x, b.y) < 4.5) score -= 25;
          }
        }
      } else {
        // Near HQ
        score = -gridDist(x, y, hq.x, hq.y) * 1.5;
      }

      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

function countNearby(map, cx, cy, r, predicate) {
  let count = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (!map.inBounds(x, y)) continue;
      if (gridDist(cx, cy, x, y) > r) continue;
      if (predicate(map.idx(x, y))) count++;
    }
  }
  return count;
}

function ensureAllBuildingsConnected(state, faction, hq) {
  for (const b of state.buildings.values()) {
    if (b.faction !== faction || b.id === hq.id) continue;
    if (!findFlagPath(state, b.flagId, hq.flagId, faction)) {
      connectFlagToNetwork(state, b.flagId, faction, hq);
    }
  }
}

function connectFlagToNetwork(state, flagId, faction, hq) {
  const srcFlag = state.flags.get(flagId);
  if (!srcFlag) return false;

  // Find nearest already-connected flag belonging to this faction
  const candidates = [];
  for (const f of state.flags.values()) {
    if (f.faction !== faction || f.id === flagId) continue;
    if (f.id === hq.flagId || findFlagPath(state, f.id, hq.flagId, faction)) {
      candidates.push({ flag: f, dist: gridDist(srcFlag.x, srcFlag.y, f.x, f.y) });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);

  for (const c of candidates.slice(0, 6)) {
    const path = findRoadPath(state, srcFlag.x, srcFlag.y, c.flag.x, c.flag.y, faction, 28);
    if (path && path.length >= 2) {
      // Split long AI roads with intermediate flags every ~5 steps so goods flow fast!
      const res = buildRoad(state, flagId, path, faction);
      if (res.ok) {
        if (path.length >= 8) {
          const mid = path[Math.floor(path.length / 2)];
          placeFlag(state, mid.x, mid.y, faction);
        }
        return true;
      }
    }
  }
  return false;
}

function tryAIAttack(state) {
  const faction = FACTION.AI;
  // Find closest player military building in attack range
  let bestTarget = null;
  let bestScore = -Infinity;

  for (const b of state.buildings.values()) {
    if (b.faction !== FACTION.PLAYER || b.state !== 'active') continue;
    if (!BUILDING_DEFS[b.type].isMilitary) continue;
    const avail = getAvailableAttackers(state, b.id, faction);
    if (avail.total >= Math.max(3, b.soldiers.length + 2)) {
      const score = avail.total - b.soldiers.length * 1.5;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { bld: b, count: Math.min(avail.total, b.soldiers.length + 3) };
      }
    }
  }

  if (bestTarget) {
    launchAttack(state, bestTarget.bld.id, faction, bestTarget.count);
  }
}
