import {
  BUILDING_DEFS,
  CHILD_TIMERS,
  FACTION,
  FOOD_GOODS,
  GOODS,
  GOOD_LIST,
  INITIAL_HQ_GOODS,
  MINERAL,
  OBJECT_TYPE,
  RAW_PROTEIN_GOODS,
  ROLE_TOOL_MAP,
  SITE_TYPE,
  SOLDIER_RANKS,
  TERRAIN,
  TOOL_LIST,
  getMineRichnessLevel,
  getNeighbors,
  getSENeighbor,
  gridDist,
} from './constants.js';
import {
  createMap,
  evaluateSite,
  isPassableLand,
  isScenicDecor,
  isTileUnderBuilding,
  isTree,
  isWaterTerrain,
  recomputeSiteCache,
} from './mapGen.js';
import { expandFlagPathToWaypoints, findFlagPath, findGridPath, findRoadPath } from './pathfinding.js';

export function createGameState(scenario) {
  const map = createMap(scenario);
  const state = {
    scenario,
    map,
    time: 0,
    speed: 1,
    paused: false,
    nextId: 1,
    flags: new Map(),
    roads: new Map(),
    buildings: new Map(),
    settlers: new Map(),
    flagAt: new Map(),           // mapIdx -> flagId
    buildingAt: new Map(),       // mapIdx -> buildingId
    roadVertexCount: new Map(),  // mapIdx -> number of roads passing through
    roadEdgeSet: new Set(),      // "idxA-idxB" sorted
    wildlife: [],                // Roaming deer, rabbits, ducks, soaring birds, butterflies!
    effects: [],
    notifications: [],
    stats: {
      produced: { [FACTION.PLAYER]: {}, [FACTION.AI]: {} },
      battlesWon: { [FACTION.PLAYER]: 0, [FACTION.AI]: 0 },
      buildingsBuilt: { [FACTION.PLAYER]: 0, [FACTION.AI]: 0 },
      deliveries: { [FACTION.PLAYER]: 0, [FACTION.AI]: 0 },
      graduated: { [FACTION.PLAYER]: 0, [FACTION.AI]: 0 },
    },
    winner: null, // null | FACTION.PLAYER | FACTION.AI
    economyTimer: 0,
    growthTimer: 0,
    bordersDirty: true,
    sitesDirty: true,
    visionDirty: true,
    soundEvents: [],
    revealAllMap: false,
    // Player-controllable Settlers II Economy, Transport & Military Policies!
    policies: createDefaultPolicies(),
  };

  for (const g of GOOD_LIST) {
    state.stats.produced[FACTION.PLAYER][g] = 0;
    state.stats.produced[FACTION.AI][g] = 0;
  }

  // Place Player Headquarters
  placeInitialHQ(state, map.playerStart.x, map.playerStart.y, FACTION.PLAYER);

  // Place Rival AI Headquarters if scenario has AI
  if (scenario.hasAI) {
    placeInitialHQ(state, map.aiStart.x, map.aiStart.y, FACTION.AI);
  }

  // Spawn living wildlife across forests, meadows, lakes, and skies!
  spawnInitialWildlife(state);

  recomputeBorders(state);
  recomputeVision(state);
  recomputeSiteCache(state, FACTION.PLAYER);

  pushNotification(
    state,
    'Welcome, Governor! Build a Woodcutter, Sawmill & Quarry, then connect flags with roads.',
    'info'
  );

  return state;
}

function createDefaultPolicies() {
  const toolPrios = {};
  for (const t of TOOL_LIST) toolPrios[t] = 7;
  return {
    // Distribution weights (0 = Stop delivery, 1..5 = relative priority)
    distribution: {
      food: { coal_mine: 4, iron_mine: 4, gold_mine: 3, granite_mine: 2, house: 4, school: 4 },
      grain: { mill: 4, brewery: 3, pigfarm: 2, donkeyfarm: 3 },
      water: { bakery: 4, brewery: 3, pigfarm: 2, donkeyfarm: 3, house: 4, farm: 4 },
      coal: { smelter: 4, armory: 4, mint: 3 },
      iron: { armory: 4, metalworks: 4 },
      wood: { sawmill: 5, barbecue: 4 },
    },
    // Carrier pickup priority order (higher number = picked up first at busy flags!)
    transportPriority: {
      [GOODS.GOLD]: 9,
      [GOODS.SWORD]: 8,
      [GOODS.SHIELD]: 8,
      [GOODS.BEER]: 7,
      [GOODS.DONKEY]: 7,
      ...toolPrios,
      [GOODS.PLANK]: 7,
      [GOODS.STONE]: 6,
      [GOODS.BREAD]: 6,
      [GOODS.MEAL]: 6,
      [GOODS.FISH]: 5,
      [GOODS.MEAT]: 5,
      [GOODS.COAL]: 5,
      [GOODS.IRON]: 5,
      [GOODS.IRON_ORE]: 5,
      [GOODS.GOLD_ORE]: 4,
      [GOODS.WOOD]: 4,
      [GOODS.FLOUR]: 4,
      [GOODS.GRAIN]: 3,
      [GOODS.WATER]: 3,
      [GOODS.PIG]: 3,
    },
    // Military management settings (Gold Coins OFF & 1 Soldier per new fort by default!)
    military: {
      defaultGoldAllowed: false,
      defaultTargetSoldiers: 1,
      hqReserveMin: 2,
      garrisonFillRatio: 1.0, // Used by AI; player buildings use per-building targetSoldiers!
      autoRecruit: true,
    },
  };
}

function allocId(state) {
  return state.nextId++;
}

export function emitSound(state, name, x = null, y = null, foley = false) {
  // Human vocal sounds were removed (they sounded silly) - villagers still show mood bubbles silently.
  if (name.startsWith('voice_')) return;
  if (state.soundEvents.length > 24) return;
  state.soundEvents.push({ name, x, y, foley });
}

export function pushNotification(state, text, type = 'info', x = null, y = null) {
  state.notifications.unshift({
    id: allocId(state),
    text,
    type,
    x,
    y,
    time: state.time,
  });
  if (state.notifications.length > 12) {
    state.notifications.length = 12;
  }
}

export function addEffect(state, type, x, y, extra = {}) {
  state.effects.push({
    type,
    x,
    y,
    age: 0,
    duration: extra.duration || 1.2,
    ...extra,
  });
}

function edgeKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function createSoldier(rank = 0) {
  const r = SOLDIER_RANKS[Math.min(rank, SOLDIER_RANKS.length - 1)];
  return { rank: r.rank, hp: r.hp, maxHp: r.hp };
}

function placeInitialHQ(state, x, y, faction) {
  const { map } = state;
  const i = map.idx(x, y);
  map.objectType[i] = OBJECT_TYPE.NONE;

  const se = getSENeighbor(x, y);
  const seIdx = map.idx(se.x, se.y);
  map.objectType[seIdx] = OBJECT_TYPE.NONE;

  const flagId = allocId(state);
  const bldId = allocId(state);

  const flag = {
    id: flagId,
    x: se.x,
    y: se.y,
    faction,
    buildingId: bldId,
    roads: new Set(),
    goods: [],
  };
  state.flags.set(flagId, flag);
  state.flagAt.set(seIdx, flagId);

  const stock = {};
  for (const g of GOOD_LIST) {
    stock[g] = INITIAL_HQ_GOODS[g] || 0;
  }

  // Starting garrison: 8 Privates, 2 Corporals, 1 Sergeant
  const soldiers = [
    createSoldier(2),
    createSoldier(1),
    createSoldier(1),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
    createSoldier(0),
  ];

  const bld = {
    id: bldId,
    type: 'headquarters',
    x,
    y,
    faction,
    flagId,
    state: 'active',
    buildProgress: 1,
    buildCostDelivered: { plank: 0, stone: 0 },
    buildCostOrdered: { plank: 0, stone: 0 },
    builderId: null,
    workerId: null,
    workerPresent: true,
    storeStock: stock,
    inputStock: {},
    inputOrdered: {},
    workTimer: 0,
    paused: false,
    altOutputIndex: 0,
    soldiers,
    adults: { male: 14, female: 14 },
    goldAllowed: false,
    goldOrdered: 0,
    depleted: false,
    animPhase: 0,
    activeDefenderId: null,
    toolQueue: [],
    isWorking: true,
    missingTool: null,
  };
  state.buildings.set(bldId, bld);
  state.buildingAt.set(i, bldId);
  return bld;
}

// =========================================================================
// PLAYER & AI ACTIONS (Flags, Roads, Buildings, Specialists, Combat)
// =========================================================================

export function placeFlag(state, x, y, faction) {
  const { map } = state;
  if (!map.inBounds(x, y)) return { ok: false, reason: 'Out of bounds' };
  const idx = map.idx(x, y);
  if (map.owner[idx] !== faction) return { ok: false, reason: 'Outside territory' };
  if (!isPassableLand(map, x, y)) return { ok: false, reason: 'Impassable terrain' };
  if (state.flagAt.has(idx) || state.buildingAt.has(idx) || isTileUnderBuilding(state, x, y)) {
    return { ok: false, reason: 'Tile occupied by building' };
  }
  const obj = map.objectType[idx];
  if (isTree(obj) || obj === OBJECT_TYPE.GRANITE) {
    return { ok: false, reason: 'Blocked by natural obstacle' };
  }
  if (obj === OBJECT_TYPE.WHEAT) {
    return { ok: false, reason: 'Cannot build on farm crop fields' };
  }
  if (isScenicDecor(obj)) {
    map.objectType[idx] = OBJECT_TYPE.NONE;
    map.objectStage[idx] = 0;
  }

  const nbs = getNeighbors(x, y, map.width, map.height);
  for (const nb of nbs) {
    const ni = map.idx(nb.x, nb.y);
    if (state.flagAt.has(ni)) {
      return { ok: false, reason: 'Too close to another flag' };
    }
  }

  // Check if splitting an existing road of the same faction!
  let roadToSplit = null;
  if ((state.roadVertexCount.get(idx) || 0) > 0) {
    for (const road of state.roads.values()) {
      if (road.faction !== faction) continue;
      const pos = road.path.findIndex((p, k) => k > 0 && k < road.path.length - 1 && p.x === x && p.y === y);
      if (pos !== -1) {
        roadToSplit = { road, splitIdx: pos };
        break;
      }
    }
  }

  const flagId = allocId(state);
  const flag = {
    id: flagId,
    x,
    y,
    faction,
    buildingId: null,
    roads: new Set(),
    goods: [],
  };
  state.flags.set(flagId, flag);
  state.flagAt.set(idx, flagId);

  if (roadToSplit) {
    splitRoadAtFlag(state, roadToSplit.road, roadToSplit.splitIdx, flagId);
  }

  state.sitesDirty = true;
  if (faction === FACTION.PLAYER) emitSound(state, 'place_flag', x, y);
  return { ok: true, flag };
}

function splitRoadAtFlag(state, oldRoad, splitIdx, midFlagId) {
  const pathA = oldRoad.path.slice(0, splitIdx + 1);
  const pathB = oldRoad.path.slice(splitIdx);
  const flagAId = oldRoad.flagA;
  const flagBId = oldRoad.flagB;
  const faction = oldRoad.faction;

  removeRoadInternal(state, oldRoad.id, false);
  createRoadInternal(state, flagAId, midFlagId, pathA, faction);
  createRoadInternal(state, midFlagId, flagBId, pathB, faction);
}

export function buildRoad(state, startFlagId, path, faction) {
  const { map } = state;
  if (!path || path.length < 2) return { ok: false, reason: 'Path too short' };
  const flagA = state.flags.get(startFlagId);
  if (!flagA || flagA.faction !== faction) return { ok: false, reason: 'Invalid starting flag' };

  const startPt = path[0];
  if (startPt.x !== flagA.x || startPt.y !== flagA.y) {
    return { ok: false, reason: 'Path does not start at flag' };
  }

  const endPt = path[path.length - 1];
  const endIdx = map.idx(endPt.x, endPt.y);
  let flagBId = state.flagAt.get(endIdx);

  // Validate intermediate tiles
  for (let k = 1; k < path.length - 1; k++) {
    const pt = path[k];
    const pi = map.idx(pt.x, pt.y);
    if (map.owner[pi] !== faction || !isPassableLand(map, pt.x, pt.y)) {
      return { ok: false, reason: 'Road leaves valid territory' };
    }
    if (state.buildingAt.has(pi) || state.flagAt.has(pi) || isTileUnderBuilding(state, pt.x, pt.y)) {
      return { ok: false, reason: 'Road cannot pass under a building' };
    }
    if (map.objectType[pi] === OBJECT_TYPE.WHEAT) {
      return { ok: false, reason: 'Cannot build road across farm crop fields' };
    }
    if ((state.roadVertexCount.get(pi) || 0) > 0) {
      return { ok: false, reason: 'Road crosses another road (place a flag first)' };
    }
  }

  // If endpoint has no flag, create one there!
  if (!flagBId) {
    const res = placeFlag(state, endPt.x, endPt.y, faction);
    if (!res.ok) return res;
    flagBId = res.flag.id;
  } else {
    const flagB = state.flags.get(flagBId);
    if (!flagB || flagB.faction !== faction) {
      return { ok: false, reason: 'Cannot connect to rival flag' };
    }
  }

  if (flagBId === startFlagId) {
    return { ok: false, reason: 'Cannot connect flag to itself' };
  }

  // Avoid duplicate road between exact same two flags if path overlaps edges
  for (let k = 0; k < path.length - 1; k++) {
    const a = map.idx(path[k].x, path[k].y);
    const b = map.idx(path[k + 1].x, path[k + 1].y);
    if (state.roadEdgeSet.has(edgeKey(a, b))) {
      return { ok: false, reason: 'Road already exists along that edge' };
    }
  }

  const road = createRoadInternal(state, startFlagId, flagBId, path, faction);
  state.sitesDirty = true;
  if (faction === FACTION.PLAYER) emitSound(state, 'build_road', endPt.x, endPt.y);
  return { ok: true, road, endFlagId: flagBId };
}

function createRoadInternal(state, flagAId, flagBId, path, faction) {
  const { map } = state;
  const roadId = allocId(state);
  const road = {
    id: roadId,
    flagA: flagAId,
    flagB: flagBId,
    faction,
    path: path.map((p) => ({ x: p.x, y: p.y })),
    carrierId: null,
    donkeyId: null,
    trafficCount: 0,
    isUpgraded: false,
  };
  state.roads.set(roadId, road);
  state.flags.get(flagAId)?.roads.add(roadId);
  state.flags.get(flagBId)?.roads.add(roadId);

  for (let k = 1; k < path.length - 1; k++) {
    const pi = map.idx(path[k].x, path[k].y);
    state.roadVertexCount.set(pi, (state.roadVertexCount.get(pi) || 0) + 1);
    if (isScenicDecor(map.objectType[pi])) {
      map.objectType[pi] = OBJECT_TYPE.NONE;
      map.objectStage[pi] = 0;
    }
  }
  for (let k = 0; k < path.length - 1; k++) {
    const a = map.idx(path[k].x, path[k].y);
    const b = map.idx(path[k + 1].x, path[k + 1].y);
    state.roadEdgeSet.add(edgeKey(a, b));
  }
  return road;
}

function removeRoadInternal(state, roadId, rerouteGoods = true) {
  const { map } = state;
  const road = state.roads.get(roadId);
  if (!road) return;

  state.flags.get(road.flagA)?.roads.delete(roadId);
  state.flags.get(road.flagB)?.roads.delete(roadId);

  for (let k = 1; k < road.path.length - 1; k++) {
    const pi = map.idx(road.path[k].x, road.path[k].y);
    const c = (state.roadVertexCount.get(pi) || 1) - 1;
    if (c <= 0) state.roadVertexCount.delete(pi);
    else state.roadVertexCount.set(pi, c);
  }
  for (let k = 0; k < road.path.length - 1; k++) {
    const a = map.idx(road.path[k].x, road.path[k].y);
    const b = map.idx(road.path[k + 1].x, road.path[k + 1].y);
    state.roadEdgeSet.delete(edgeKey(a, b));
  }

  // Release carrier & donkey, clearing any stale reservations they held on flags!
  for (const sid of [road.carrierId, road.donkeyId]) {
    if (sid) {
      for (const f of state.flags.values()) {
        if (f.faction !== road.faction) continue;
        for (const g of f.goods) {
          if (g.reservedByCarrierId === sid) g.reservedByCarrierId = null;
        }
      }
      const s = state.settlers.get(sid);
      if (s) {
        if (s.carrying) dropGoodAtNearestFlag(state, s.carrying, s.x, s.y, s.faction);
        s.carrying = null;
        s.roadId = null;
        s.state = 'returning_home';
        sendSettlerHome(state, s);
      }
    }
  }

  state.roads.delete(roadId);
  if (rerouteGoods) {
    rerouteOrphanedGoods(state, road.faction);
  }
}

export function removeRoad(state, roadId, faction) {
  const road = state.roads.get(roadId);
  if (!road || road.faction !== faction) return { ok: false };
  removeRoadInternal(state, roadId, true);
  state.sitesDirty = true;
  if (faction === FACTION.PLAYER) emitSound(state, 'demolish');
  return { ok: true };
}

export function removeFlag(state, flagId, faction) {
  const flag = state.flags.get(flagId);
  if (!flag || flag.faction !== faction) return { ok: false, reason: 'Invalid flag' };
  if (flag.buildingId) {
    return { ok: false, reason: 'Demolish the attached building instead' };
  }

  for (const roadId of [...flag.roads]) {
    removeRoadInternal(state, roadId, false);
  }
  state.flagAt.delete(state.map.idx(flag.x, flag.y));
  state.flags.delete(flagId);
  rerouteOrphanedGoods(state, faction);
  state.sitesDirty = true;
  if (faction === FACTION.PLAYER) emitSound(state, 'demolish', flag.x, flag.y);
  return { ok: true };
}

export function placeBuilding(state, type, x, y, faction) {
  const def = BUILDING_DEFS[type];
  if (!def || type === 'headquarters') return { ok: false, reason: 'Invalid building type' };

  const site = evaluateSite(state, x, y, faction);
  const canFit =
    (def.size === SITE_TYPE.MINE && site === SITE_TYPE.MINE) ||
    (def.size === SITE_TYPE.SMALL && (site === SITE_TYPE.SMALL || site === SITE_TYPE.MEDIUM || site === SITE_TYPE.LARGE)) ||
    (def.size === SITE_TYPE.MEDIUM && (site === SITE_TYPE.MEDIUM || site === SITE_TYPE.LARGE)) ||
    (def.size === SITE_TYPE.LARGE && site === SITE_TYPE.LARGE);

  if (!canFit) {
    return { ok: false, reason: 'Terrain cannot fit this building size' };
  }

  const { map } = state;
  const idx = map.idx(x, y);
  const se = getSENeighbor(x, y);
  const seIdx = map.idx(se.x, se.y);

  // Use existing standalone flag at SE or create a new one
  let flagId = state.flagAt.get(seIdx);
  let autoConnected = false;

  if (!flagId) {
    flagId = allocId(state);
    const flag = {
      id: flagId,
      x: se.x,
      y: se.y,
      faction,
      buildingId: null,
      roads: new Set(),
      goods: [],
    };
    state.flags.set(flagId, flag);
    state.flagAt.set(seIdx, flagId);

    // Case A: SE entrance tile lies directly ON an existing road -> split that road at SE!
    if ((state.roadVertexCount.get(seIdx) || 0) > 0) {
      for (const road of [...state.roads.values()]) {
        if (road.faction !== faction) continue;
        const pos = road.path.findIndex((p, k) => k > 0 && k < road.path.length - 1 && p.x === se.x && p.y === se.y);
        if (pos !== -1) {
          splitRoadAtFlag(state, road, pos, flagId);
          autoConnected = true;
          break;
        }
      }
    }
  } else {
    const existingFlag = state.flags.get(flagId);
    if (existingFlag && existingFlag.roads.size > 0) autoConnected = true;
  }

  // Clear bush/scenic decor/sign on building tile (never overwrite established wheat crops!)
  map.objectType[idx] = OBJECT_TYPE.NONE;
  map.objectStage[idx] = 0;
  map.signMineral[idx] = MINERAL.NONE;
  if (isScenicDecor(map.objectType[seIdx])) {
    map.objectType[seIdx] = OBJECT_TYPE.NONE;
    map.objectStage[seIdx] = 0;
  }
  for (const nb of getNeighbors(x, y, map.width, map.height)) {
    const ni = map.idx(nb.x, nb.y);
    if (nb.y < y && map.objectType[ni] === OBJECT_TYPE.BUSH) {
      map.objectType[ni] = OBJECT_TYPE.NONE;
      map.objectStage[ni] = 0;
    }
  }

  const bldId = allocId(state);
  const inputStock = {};
  const inputOrdered = {};
  if (def.inputs) {
    for (const g of Object.keys(def.inputs)) {
      inputStock[g] = 0;
      inputOrdered[g] = 0;
    }
  }
  if (def.needsFood) {
    for (const fg of FOOD_GOODS) {
      inputStock[fg] = 0;
      inputOrdered[fg] = 0;
    }
  }
  if (def.needsRawProtein) {
    for (const rg of RAW_PROTEIN_GOODS) {
      inputStock[rg] = 0;
      inputOrdered[rg] = 0;
    }
  }

  const bld = {
    id: bldId,
    type,
    x,
    y,
    faction,
    flagId,
    state: 'constructing',
    buildProgress: 0,
    buildCostDelivered: { plank: 0, stone: 0 },
    buildCostOrdered: { plank: 0, stone: 0 },
    builderId: null,
    workerId: null,
    workerPresent: false,
    storeStock: def.isStorehouse ? Object.fromEntries(GOOD_LIST.map((g) => [g, 0])) : null,
    inputStock,
    inputOrdered,
    workTimer: 0,
    paused: false,
    altOutputIndex: 0,
    soldiers: [],
    soldiersOrdered: 0,
    // Per-building desired soldier garrison count (defaults to 1 for Player!)
    targetSoldiers:
      def.isMilitary && type !== 'headquarters'
        ? faction === FACTION.PLAYER
          ? Math.max(1, Math.min(def.maxSoldiers, state.policies?.military?.defaultTargetSoldiers ?? 1))
          : def.maxSoldiers
        : 0,
    // Gold coin promotion OFF by default for Player (player toggles per-fort or in Manage menu!)
    goldAllowed: faction === FACTION.PLAYER ? !!state.policies.military.defaultGoldAllowed : !!def.isMilitary,
    goldOrdered: 0,
    depleted: false,
    animPhase: 0,
    activeDefenderId: null,
    toolQueue: [],
    isWorking: false,
    missingTool: null,
    residents: def.isHousing
      ? { maleId: null, femaleId: null, malePresent: false, femalePresent: false }
      : null,
    familyTimer: 0,
    childrenIds: def.isHousing ? [] : null,
    students: def.isSchool ? [] : null,
  };

  state.buildings.set(bldId, bld);
  state.buildingAt.set(idx, bldId);
  state.flags.get(flagId).buildingId = bldId;

  // Case B: If the house was placed right next to an existing road (or 2 steps from a flag/road),
  // automatically attach its entrance flag into the road network!
  if (!autoConnected) {
    autoConnected = tryAutoAttachFlagToNearbyRoad(state, flagId, faction);
  }

  state.sitesDirty = true;
  if (faction === FACTION.PLAYER) {
    emitSound(state, autoConnected ? 'build_road' : 'place_building', x, y);
    if (autoConnected) {
      pushNotification(state, `${def.name} placed and automatically attached to your road!`, 'success', x, y);
    }
  }
  return { ok: true, building: bld, autoConnected };
}

function tryAutoAttachFlagToNearbyRoad(state, flagId, faction) {
  const { map } = state;
  const flag = state.flags.get(flagId);
  if (!flag) return false;

  const seNbs = getNeighbors(flag.x, flag.y, map.width, map.height);
  const seNbSet = new Set(seNbs.map((nb) => map.idx(nb.x, nb.y)));

  // 1. Best case on hex grid: flag is adjacent to TWO consecutive vertices (u, v) of a passing road!
  //    Splice the road right through this flag: (flagA..u -> flag) and (flag -> v..flagB)!
  for (const road of [...state.roads.values()]) {
    if (road.faction !== faction) continue;
    for (let k = 0; k < road.path.length - 1; k++) {
      const u = road.path[k];
      const v = road.path[k + 1];
      const uIdx = map.idx(u.x, u.y);
      const vIdx = map.idx(v.x, v.y);
      if (seNbSet.has(uIdx) && seNbSet.has(vIdx) && !isTileUnderBuilding(state, u.x, u.y) && !isTileUnderBuilding(state, v.x, v.y)) {
        const pathA = [...road.path.slice(0, k + 1), { x: flag.x, y: flag.y }];
        const pathB = [{ x: flag.x, y: flag.y }, ...road.path.slice(k + 1)];
        const fA = road.flagA;
        const fB = road.flagB;
        removeRoadInternal(state, road.id, false);
        createRoadInternal(state, fA, flagId, pathA, faction);
        createRoadInternal(state, flagId, fB, pathB, faction);
        return true;
      }
    }
  }

  // 2. If there is an existing friendly flag within ~3 steps, connect with a short direct road!
  let nearestFlag = null;
  let nearestDist = 3.2;
  for (const other of state.flags.values()) {
    if (other.faction !== faction || other.id === flagId) continue;
    if (other.roads.size === 0 && other.buildingId) {
      const ob = state.buildings.get(other.buildingId);
      if (!ob || ob.type !== 'headquarters') continue;
    }
    const d = gridDist(flag.x, flag.y, other.x, other.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestFlag = other;
    }
  }
  if (nearestFlag) {
    const path = findRoadPath(state, flag.x, flag.y, nearestFlag.x, nearestFlag.y, faction, 5);
    if (path && path.length >= 2 && path.length <= 5) {
      const res = buildRoad(state, flagId, path, faction);
      if (res.ok) return true;
    }
  }

  // 3. If a passing road runs within ~2.8 steps of our entrance flag (or wraps around the house),
  //    place a junction flag on the nearest valid tile of that road and link our entrance flag to it!
  const roadCandidates = [];
  for (const road of [...state.roads.values()]) {
    if (road.faction !== faction) continue;
    for (let k = 1; k < road.path.length - 1; k++) {
      const pt = road.path[k];
      const d = gridDist(flag.x, flag.y, pt.x, pt.y);
      if (d > 1.2 && d <= 2.9) {
        roadCandidates.push({ pt, d });
      }
    }
  }
  roadCandidates.sort((a, b) => a.d - b.d);
  for (const cand of roadCandidates) {
    const splitRes = placeFlag(state, cand.pt.x, cand.pt.y, faction);
    if (splitRes.ok) {
      const linkPath = findRoadPath(state, flag.x, flag.y, cand.pt.x, cand.pt.y, faction, 5);
      if (linkPath && linkPath.length >= 2) {
        const r = buildRoad(state, flagId, linkPath, faction);
        if (r.ok) return true;
      }
    }
  }

  return false;
}

export function demolishBuilding(state, buildingId, faction, force = false) {
  const bld = state.buildings.get(buildingId);
  if (!bld) return { ok: false };
  if (!force && bld.faction !== faction) return { ok: false };
  if (!force && bld.type === 'headquarters') {
    return { ok: false, reason: 'Cannot demolish your Headquarters' };
  }

  const def = BUILDING_DEFS[bld.type];
  const idx = state.map.idx(bld.x, bld.y);

  // Release builder, worker, house residents/children, and school students safely!
  const releaseIds = [bld.builderId, bld.workerId];
  if (bld.residents) {
    if (bld.residents.maleId) releaseIds.push(bld.residents.maleId);
    if (bld.residents.femaleId) releaseIds.push(bld.residents.femaleId);
  }
  if (Array.isArray(bld.childrenIds)) {
    for (const cid of bld.childrenIds) releaseIds.push(cid);
  }
  if (Array.isArray(bld.students)) {
    for (const st of bld.students) releaseIds.push(st.settlerId);
  }
  for (const sid of releaseIds) {
    if (sid) {
      const s = state.settlers.get(sid);
      if (s) {
        if (sid === bld.workerId && ROLE_TOOL_MAP[s.role]) {
          s.returnTool = true;
        }
        s.homeBuildingId = null;
        s.targetBuildingId = null;
        s.schoolBuildingId = null;
        sendSettlerHome(state, s);
      }
    }
  }

  // Return garrisoned soldiers to HQ if friendly demolish
  if (!force && bld.soldiers.length > 0) {
    const hq = findHQ(state, bld.faction);
    if (hq && hq.id !== bld.id) {
      for (const sol of bld.soldiers) {
        hq.soldiers.push(sol);
      }
    }
  }

  state.buildingAt.delete(idx);
  state.buildings.delete(buildingId);

  // Detach or remove its entrance flag
  const flag = state.flags.get(bld.flagId);
  if (flag) {
    flag.buildingId = null;
    if (force || flag.roads.size === 0) {
      for (const rId of [...flag.roads]) {
        removeRoadInternal(state, rId, false);
      }
      state.flagAt.delete(state.map.idx(flag.x, flag.y));
      state.flags.delete(flag.id);
    }
  }

  addEffect(state, 'smoke', bld.x, bld.y, { duration: 1.4, count: 6 });

  if (def.isMilitary) {
    state.bordersDirty = true;
    state.visionDirty = true;
  }
  state.sitesDirty = true;
  rerouteOrphanedGoods(state, bld.faction);
  if (!force && faction === FACTION.PLAYER) emitSound(state, 'demolish', bld.x, bld.y);
  return { ok: true };
}

export function toggleBuildingPause(state, buildingId, faction) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction) return false;
  bld.paused = !bld.paused;
  return true;
}

export function toggleBuildingGold(state, buildingId, faction) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction) return false;
  bld.goldAllowed = !bld.goldAllowed;
  return true;
}

export function enqueueToolOrder(state, buildingId, faction, toolType) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction || bld.type !== 'metalworks') return { ok: false };
  if (!TOOL_LIST.includes(toolType)) return { ok: false };
  if (!Array.isArray(bld.toolQueue)) bld.toolQueue = [];
  if (bld.toolQueue.length >= 24) return { ok: false, reason: 'Order queue full (max 24)' };
  bld.toolQueue.push(toolType);
  if (faction === FACTION.PLAYER) emitSound(state, 'click');
  return { ok: true, queueLength: bld.toolQueue.length };
}

export function dequeueToolOrder(state, buildingId, faction, toolType) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction || bld.type !== 'metalworks') return { ok: false };
  if (!Array.isArray(bld.toolQueue)) bld.toolQueue = [];
  const idx = bld.toolQueue.lastIndexOf(toolType);
  if (idx === -1) return { ok: false };
  bld.toolQueue.splice(idx, 1);
  if (faction === FACTION.PLAYER) emitSound(state, 'click');
  return { ok: true, queueLength: bld.toolQueue.length };
}

export function clearToolQueue(state, buildingId, faction) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction || bld.type !== 'metalworks') return { ok: false };
  bld.toolQueue = [];
  return { ok: true };
}

export function setBuildingTargetSoldiers(state, buildingId, faction, targetCount) {
  const bld = state.buildings.get(buildingId);
  if (!bld || bld.faction !== faction) return { ok: false };
  const def = BUILDING_DEFS[bld.type];
  if (!def || !def.isMilitary || bld.type === 'headquarters') return { ok: false };

  const clamped = Math.max(1, Math.min(def.maxSoldiers, Math.round(targetCount)));
  bld.targetSoldiers = clamped;

  // 1. If incoming + stationed exceeds new target, turn excess incoming soldiers back home first!
  if (bld.soldiers.length + (bld.soldiersOrdered || 0) > clamped) {
    for (const s of state.settlers.values()) {
      if (bld.soldiers.length + (bld.soldiersOrdered || 0) <= clamped) break;
      if (s.faction === faction && s.state === 'walking_to_garrison' && s.targetBuildingId === bld.id) {
        s.targetBuildingId = null;
        bld.soldiersOrdered = Math.max(0, (bld.soldiersOrdered || 0) - 1);
        sendSettlerHome(state, s);
      }
    }
  }

  // 2. If already stationed soldiers exceed new target, march excess soldiers back to HQ (lowest rank first, always keeping >= 1)!
  if (bld.soldiers.length > clamped && bld.soldiers.length > 1) {
    bld.soldiers.sort((a, b) => b.rank - a.rank);
    const bldFlag = state.flags.get(bld.flagId);
    const sx = bldFlag ? bldFlag.x : bld.x;
    const sy = bldFlag ? bldFlag.y : bld.y;
    while (bld.soldiers.length > clamped && bld.soldiers.length > 1) {
      const excess = bld.soldiers.pop();
      const departing = spawnSettler(state, 'soldier', faction, sx, sy, {
        rank: excess.rank,
        hp: excess.hp,
        maxHp: excess.maxHp,
        state: 'returning_home',
      });
      sendSettlerHome(state, departing);
    }
  }

  return { ok: true, targetSoldiers: clamped };
}

export function callGeologist(state, flagId, faction) {
  const flag = state.flags.get(flagId);
  if (!flag || flag.faction !== faction) return { ok: false, reason: 'Invalid flag' };
  const reqHammer = faction === FACTION.PLAYER ? GOODS.TOOL_HAMMER : null;
  const store = findNearestConnectedStorehouse(state, flagId, faction, reqHammer);
  if (!store) {
    const anyStore = findNearestConnectedStorehouse(state, flagId, faction);
    if (!anyStore) return { ok: false, reason: 'Flag must be connected to your Headquarters by road!' };
    return { ok: false, reason: 'No Hammer in storehouse! Craft a Hammer in the Toolsmith.' };
  }

  const fPath = findFlagPath(state, store.flagId, flagId, faction);
  if (!fPath) return { ok: false, reason: 'No road path to flag' };

  if (reqHammer && store.storeStock[reqHammer] > 0) {
    store.storeStock[reqHammer]--;
  }

  const geoGender = takeHQAdult(state, faction, null, 'geologist');
  if (!geoGender) {
    if (reqHammer) store.storeStock[reqHammer] = (store.storeStock[reqHammer] || 0) + 1;
    return { ok: false, reason: 'No reserve settlers in Headquarters! Raise more in Peasant Houses & Village School.' };
  }

  const waypoints = expandFlagPathToWaypoints(state, fPath);
  const geo = spawnSettler(state, 'geologist', faction, store.x, store.y, {
    gender: geoGender,
    homeBuildingId: store.id,
    targetFlagId: flagId,
    targetX: flag.x,
    targetY: flag.y,
    waypoints,
    state: 'walking_to_work',
    prospectsLeft: 8,
    returnTool: !!reqHammer,
  });

  if (faction === FACTION.PLAYER) {
    emitSound(state, 'horn_soft', flag.x, flag.y);
    pushNotification(state, 'Geologist dispatched to prospect the mountains!', 'info', flag.x, flag.y);
  }
  return { ok: true, settler: geo };
}

export function callScout(state, flagId, faction) {
  const flag = state.flags.get(flagId);
  if (!flag || flag.faction !== faction) return { ok: false, reason: 'Invalid flag' };
  const store = findNearestConnectedStorehouse(state, flagId, faction);
  if (!store) return { ok: false, reason: 'Flag must be connected to your Headquarters by road!' };

  const fPath = findFlagPath(state, store.flagId, flagId, faction);
  if (!fPath) return { ok: false, reason: 'No road path to flag' };

  const scoutGender = takeHQAdult(state, faction, null, 'scout');
  if (!scoutGender) {
    return { ok: false, reason: 'No reserve settlers in Headquarters! Raise more in Peasant Houses & Village School.' };
  }

  const waypoints = expandFlagPathToWaypoints(state, fPath);
  const scout = spawnSettler(state, 'scout', faction, store.x, store.y, {
    gender: scoutGender,
    homeBuildingId: store.id,
    targetFlagId: flagId,
    targetX: flag.x,
    targetY: flag.y,
    waypoints,
    state: 'walking_to_work',
    scoutStepsLeft: 7,
    speed: 2.3,
  });

  if (faction === FACTION.PLAYER) {
    emitSound(state, 'horn_soft', flag.x, flag.y);
    pushNotification(state, 'Scout dispatched to explore the frontier!', 'info', flag.x, flag.y);
  }
  return { ok: true, settler: scout };
}

export function getAvailableAttackers(state, targetBuildingId, attackerFaction) {
  const target = state.buildings.get(targetBuildingId);
  if (!target || target.faction === attackerFaction) return { total: 0, sources: [] };
  const def = BUILDING_DEFS[target.type];
  if (!def.isMilitary || target.state !== 'active') return { total: 0, sources: [] };

  let total = 0;
  const sources = [];
  for (const bld of state.buildings.values()) {
    if (bld.faction !== attackerFaction || bld.state !== 'active') continue;
    const bDef = BUILDING_DEFS[bld.type];
    if (!bDef.isMilitary) continue;
    const dist = gridDist(bld.x, bld.y, target.x, target.y);
    if (dist > 26) continue;
    const minKeep = bld.type === 'headquarters' ? 2 : 1;
    const spare = Math.max(0, bld.soldiers.length - minKeep);
    if (spare > 0) {
      total += spare;
      sources.push({ building: bld, spare, dist });
    }
  }
  sources.sort((a, b) => a.dist - b.dist);
  return { total, sources };
}

export function launchAttack(state, targetBuildingId, attackerFaction, requestedCount) {
  const target = state.buildings.get(targetBuildingId);
  if (!target || target.faction === attackerFaction) return { ok: false, reason: 'Invalid target' };
  const targetFlag = state.flags.get(target.flagId);
  if (!targetFlag) return { ok: false, reason: 'Target has no flag' };

  const { total, sources } = getAvailableAttackers(state, targetBuildingId, attackerFaction);
  if (total === 0) return { ok: false, reason: 'No spare soldiers in range! Build military buildings closer or train more soldiers.' };

  let remaining = Math.min(requestedCount, total);
  let sent = 0;

  for (const src of sources) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, src.spare);
    // Send highest-rank soldiers first!
    src.building.soldiers.sort((a, b) => b.rank - a.rank);

    for (let k = 0; k < take; k++) {
      const sol = src.building.soldiers.shift();
      const srcFlag = state.flags.get(src.building.flagId);
      const sx = srcFlag ? srcFlag.x : src.building.x;
      const sy = srcFlag ? srcFlag.y : src.building.y;
      const path = findGridPath(state, sx, sy, targetFlag.x, targetFlag.y, {
        maxNodes: 900,
        allowEnemy: true,
        faction: attackerFaction,
      });

      if (!path) {
        src.building.soldiers.push(sol);
        continue;
      }

      spawnSettler(state, 'soldier', attackerFaction, sx, sy, {
        homeBuildingId: src.building.id,
        targetBuildingId: target.id,
        waypoints: path,
        state: 'marching_attack',
        rank: sol.rank,
        hp: sol.hp,
        maxHp: sol.maxHp,
        speed: 1.9,
      });
      sent++;
      remaining--;
    }
  }

  if (sent === 0) return { ok: false, reason: 'No overland path to target' };

  if (attackerFaction === FACTION.PLAYER) {
    emitSound(state, 'war_horn', target.x, target.y);
    pushNotification(state, `Attacking enemy ${BUILDING_DEFS[target.type].name} with ${sent} soldier${sent > 1 ? 's' : ''}!`, 'combat', target.x, target.y);
  } else {
    emitSound(state, 'alarm', target.x, target.y);
    pushNotification(state, `Under attack! Rival soldiers are marching on your ${BUILDING_DEFS[target.type].name}!`, 'danger', target.x, target.y);
  }
  return { ok: true, sent };
}

// =========================================================================
// HELPERS: HQ, Storehouses, Settler Spawning, Territory & Vision
// =========================================================================

export function findHQ(state, faction) {
  for (const b of state.buildings.values()) {
    if (b.faction === faction && b.type === 'headquarters') return b;
  }
  return null;
}

export function getFactionTotalGoods(state, faction) {
  const totals = {};
  for (const g of GOOD_LIST) totals[g] = 0;
  for (const b of state.buildings.values()) {
    if (b.faction === faction && b.state === 'active' && b.storeStock) {
      for (const g of GOOD_LIST) {
        totals[g] += b.storeStock[g] || 0;
      }
    }
  }
  return totals;
}

export function getFactionMilitarySummary(state, faction) {
  let totalSoldiers = 0;
  const byRank = [0, 0, 0, 0, 0];
  let territoryTiles = 0;
  for (const b of state.buildings.values()) {
    if (b.faction === faction && b.state === 'active' && b.soldiers) {
      for (const s of b.soldiers) {
        totalSoldiers++;
        byRank[s.rank] = (byRank[s.rank] || 0) + 1;
      }
    }
  }
  for (const s of state.settlers.values()) {
    if (s.faction === faction && s.role === 'soldier') {
      totalSoldiers++;
      byRank[s.rank] = (byRank[s.rank] || 0) + 1;
    }
  }
  for (let i = 0; i < state.map.owner.length; i++) {
    if (state.map.owner[i] === faction) territoryTiles++;
  }
  return { totalSoldiers, byRank, territoryTiles };
}

export function getFactionPopulationSummary(state, faction) {
  const hq = findHQ(state, faction);
  const reserveMale = hq?.adults?.male ?? 0;
  const reserveFemale = hq?.adults?.female ?? 0;
  let children = 0;
  let students = 0;
  let activeAdults = 0;
  for (const s of state.settlers.values()) {
    if (s.faction !== faction || s.role === 'donkey' || s.role === 'soldier') continue;
    if (s.role === 'child') {
      if (s.state === 'child_going_school' || s.state === 'child_studying') students++;
      else children++;
    } else {
      activeAdults++;
    }
  }
  return {
    reserveMale,
    reserveFemale,
    reserveTotal: reserveMale + reserveFemale,
    children,
    students,
    activeAdults,
    totalAdults: reserveMale + reserveFemale + activeAdults,
  };
}

function takeHQAdult(state, faction, preferredGender = null, role = 'carrier') {
  const hq = findHQ(state, faction);
  if (!hq) return preferredGender || 'male';
  if (!hq.adults) hq.adults = { male: 14, female: 14 };
  const canFemale = preferredGender === 'female' || (preferredGender === null && MIXED_GENDER_ROLES.has(role));
  const canMale = preferredGender === 'male' || preferredGender === null;

  let chosen = null;
  if (preferredGender === 'male') {
    if ((hq.adults.male || 0) > 0) chosen = 'male';
  } else if (preferredGender === 'female') {
    if ((hq.adults.female || 0) > 0) chosen = 'female';
  } else {
    if (
      canFemale &&
      (hq.adults.female || 0) > 0 &&
      ((hq.adults.female || 0) >= (hq.adults.male || 0) || !canMale || (hq.adults.male || 0) <= 0)
    ) {
      chosen = 'female';
    } else if (canMale && (hq.adults.male || 0) > 0) {
      chosen = 'male';
    } else if (canFemale && (hq.adults.female || 0) > 0) {
      chosen = 'female';
    }
  }

  if (chosen) {
    hq.adults[chosen]--;
    return chosen;
  }
  if (faction === FACTION.AI) {
    return preferredGender || (MIXED_GENDER_ROLES.has(role) && Math.random() < 0.5 ? 'female' : 'male');
  }
  return null;
}

function returnHQAdult(state, faction, gender) {
  const hq = findHQ(state, faction);
  if (!hq) return;
  if (!hq.adults) hq.adults = { male: 14, female: 14 };
  const gKey = gender === 'female' ? 'female' : 'male';
  hq.adults[gKey] = (hq.adults[gKey] || 0) + 1;
}

export function getMineVeinInfo(map, bx, by, mineralType) {
  const centerIdx = map.idx(bx, by);
  let remaining = 0;
  let centerAmt = 0;
  if (map.mineralType[centerIdx] === mineralType && map.mineralAmount[centerIdx] > 0) {
    centerAmt = map.mineralAmount[centerIdx];
    remaining += centerAmt;
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = bx + dx;
      const y = by + dy;
      if (!map.inBounds(x, y)) continue;
      if (gridDist(bx, by, x, y) > 2.6) continue;
      const i = map.idx(x, y);
      if (map.mineralType[i] === mineralType && map.mineralAmount[i] > 0) {
        remaining += map.mineralAmount[i];
      }
    }
  }
  const level = getMineRichnessLevel(centerAmt > 0 ? centerAmt : Math.min(80, Math.round(remaining * 0.4)));
  return { remaining, centerAmt, level };
}

function findNearestConnectedStorehouse(state, flagId, faction, requiredGood = null) {
  let best = null;
  let bestCost = Infinity;
  for (const b of state.buildings.values()) {
    if (b.faction !== faction || b.state !== 'active' || !b.storeStock) continue;
    if (requiredGood && (b.storeStock[requiredGood] || 0) <= 0) continue;
    const p = findFlagPath(state, flagId, b.flagId, faction);
    if (p && p.cost < bestCost) {
      bestCost = p.cost;
      best = b;
    }
  }
  return best;
}

const MIXED_GENDER_ROLES = new Set([
  'carrier',
  'builder',
  'farmer',
  'baker',
  'miller',
  'brewer',
  'wellworker',
  'pigbreeder',
  'donkeybreeder',
  'forester',
  'fisher',
  'woodcutter',
  'butcher',
  'cook',
  'scout',
  'teacher',
  'resident',
  'child',
]);

function spawnSettler(state, role, faction, x, y, extra = {}) {
  const id = allocId(state);
  const defaultGender = MIXED_GENDER_ROLES.has(role)
    ? (id % 2 === 0 ? 'female' : 'male')
    : 'male';
  const s = {
    id,
    role,
    faction,
    gender: defaultGender,
    x,
    y,
    fromX: x,
    fromY: y,
    toX: x,
    toY: y,
    progress: 1,
    speed: extra.speed || 1.85,
    waypoints: [],
    waypointIdx: 0,
    state: 'idle',
    carrying: null,
    homeBuildingId: null,
    targetBuildingId: null,
    targetFlagId: null,
    roadId: null,
    actionTimer: 0,
    targetX: x,
    targetY: y,
    rank: 0,
    hp: 10,
    maxHp: 10,
    combatTargetId: null,
    attackCooldown: 0,
    hitFlash: 0,
    animTime: Math.random() * 10,
    walkDist: 0,        // Exact pixel distance walked -> locks feet to ground with zero sliding!
    moveAngle: Math.PI * 0.5, // Exact 2D screen movement angle in radians
    emote: null,
    emoteTimer: 0,
    voiceCooldown: 5 + Math.random() * 14,
    ...extra,
  };
  if (s.waypoints && s.waypoints.length > 0) {
    s.waypointIdx = 0;
    s.fromX = x;
    s.fromY = y;
    s.toX = s.waypoints[0].x;
    s.toY = s.waypoints[0].y;
    s.progress = s.fromX === s.toX && s.fromY === s.toY ? 1 : 0;
  }
  state.settlers.set(id, s);
  return s;
}

function sendSettlerHome(state, s) {
  const hq = findHQ(state, s.faction);
  if (!hq) {
    state.settlers.delete(s.id);
    return;
  }
  const hqFlag = state.flags.get(hq.flagId);
  const tx = hqFlag ? hqFlag.x : hq.x;
  const ty = hqFlag ? hqFlag.y : hq.y;
  const path = findGridPath(state, Math.round(s.x), Math.round(s.y), tx, ty, {
    maxNodes: 500,
    allowEnemy: true,
    faction: s.faction,
  });
  if (path) {
    setSettlerPath(s, path);
    s.state = 'returning_home';
    s.homeBuildingId = hq.id;
  } else {
    // Still restore settler / tool / donkey to HQ if cut off so population never leaks
    if (s.role === 'soldier') {
      hq.soldiers.push({ rank: s.rank, hp: s.maxHp, maxHp: s.maxHp });
    } else if (s.role === 'donkey' && hq.storeStock) {
      hq.storeStock[GOODS.DONKEY] = (hq.storeStock[GOODS.DONKEY] || 0) + 1;
    } else if (s.role !== 'child') {
      if (s.returnTool && ROLE_TOOL_MAP[s.role] && hq.storeStock) {
        const t = ROLE_TOOL_MAP[s.role];
        hq.storeStock[t] = (hq.storeStock[t] || 0) + 1;
      }
      returnHQAdult(state, s.faction, s.gender);
    }
    state.settlers.delete(s.id);
  }
}

function updateSettlerHeading(s, dxGrid, dyGrid) {
  if (Math.abs(dxGrid) < 0.01 && Math.abs(dyGrid) < 0.01) return;
  // Convert hex grid step into true screen-space vector (TILE_W=56, TILE_H=30)
  const sx = dxGrid * 56;
  const sy = dyGrid * 30;
  s.moveAngle = Math.atan2(sy, sx);
  if (Math.abs(sx) >= Math.abs(sy) * 0.65) {
    s.facingDir = sx >= 0 ? 'right' : 'left';
  } else {
    s.facingDir = sy >= 0 ? 'down' : 'up';
  }
}

function setSettlerPath(s, path) {
  if (!path || path.length === 0) {
    s.waypoints = [];
    s.waypointIdx = 0;
    s.progress = 1;
    return;
  }
  s.waypoints = path;
  s.waypointIdx = 0;
  s.fromX = s.x;
  s.fromY = s.y;
  s.toX = path[0].x;
  s.toY = path[0].y;
  s.progress = Math.hypot(s.toX - s.fromX, s.toY - s.fromY) < 0.01 ? 1 : 0;
  const lookPt = path.length > 1 && s.progress >= 1 ? path[1] : path[0];
  updateSettlerHeading(s, lookPt.x - s.x, lookPt.y - s.y);
}

function dropGoodAtNearestFlag(state, good, x, y, faction) {
  let bestFlag = null;
  let bestDist = Infinity;
  for (const f of state.flags.values()) {
    if (f.faction !== faction || f.goods.length >= 9) continue;
    const d = gridDist(x, y, f.x, f.y);
    if (d < bestDist) {
      bestDist = d;
      bestFlag = f;
    }
  }
  if (bestFlag) {
    good.reservedByCarrierId = null;
    // If dropped directly at its destination flag, deliver immediately!
    if (good.destFlagId === bestFlag.id && good.destBuildingId) {
      const bld = state.buildings.get(good.destBuildingId);
      if (bld && bld.faction === faction) {
        deliverGoodToBuilding(state, good, bld);
        return;
      }
    }
    bestFlag.goods.push(good);
    // Keep existing valid destination if still reachable from this flag; otherwise re-route!
    const stillValid =
      good.destFlagId &&
      state.flags.has(good.destFlagId) &&
      (!good.destBuildingId || state.buildings.has(good.destBuildingId)) &&
      findFlagPath(state, bestFlag.id, good.destFlagId, faction);
    if (!stillValid) {
      good.destBuildingId = null;
      good.destFlagId = null;
      routeGoodFromFlag(state, good, bestFlag);
    }
  }
}

export function recomputeBorders(state) {
  const { map } = state;
  const oldOwner = new Int8Array(map.owner);
  map.owner.fill(-1);

  // Gather active occupied military buildings
  const anchors = [];
  for (const b of state.buildings.values()) {
    const def = BUILDING_DEFS[b.type];
    if (!def.isMilitary || b.state !== 'active') continue;
    if (b.type !== 'headquarters' && b.soldiers.length === 0) continue;
    anchors.push({ x: b.x, y: b.y, faction: b.faction, radius: def.borderRadius });
  }

  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      const i = map.idx(x, y);
      if (isWaterTerrain(map.terrain[i])) continue;
      let bestFaction = -1;
      let bestScore = Infinity;
      for (const a of anchors) {
        const d = gridDist(x, y, a.x, a.y);
        if (d <= a.radius) {
          // Normalized distance lets stronger fortresses push slightly harder
          const score = d / a.radius;
          if (score < bestScore) {
            bestScore = score;
            bestFaction = a.faction;
          }
        }
      }
      map.owner[i] = bestFaction;
    }
  }

  // Destroy any buildings or flags that lost their territory! (Classic Settlers 2!)
  for (const b of [...state.buildings.values()]) {
    if (b.type === 'headquarters') continue;
    const i = map.idx(b.x, b.y);
    if (map.owner[i] !== b.faction) {
      // Military buildings only fall through capture, not border shift; non-military buildings burn down!
      if (!BUILDING_DEFS[b.type].isMilitary) {
        demolishBuilding(state, b.id, b.faction, true);
      }
    }
  }
  for (const f of [...state.flags.values()]) {
    if (f.buildingId) continue;
    const i = map.idx(f.x, f.y);
    if (map.owner[i] !== f.faction) {
      for (const rId of [...f.roads]) removeRoadInternal(state, rId, false);
      state.flagAt.delete(i);
      state.flags.delete(f.id);
    }
  }

  // Also check if any road crosses lost territory
  for (const r of [...state.roads.values()]) {
    let valid = true;
    for (const pt of r.path) {
      if (map.owner[map.idx(pt.x, pt.y)] !== r.faction) {
        valid = false;
        break;
      }
    }
    if (!valid) removeRoadInternal(state, r.id, false);
  }

  // Check if player gained new territory
  let playerGained = 0;
  for (let i = 0; i < map.owner.length; i++) {
    if (map.owner[i] === FACTION.PLAYER && oldOwner[i] !== FACTION.PLAYER) playerGained++;
  }
  if (playerGained > 0 && state.time > 1) {
    emitSound(state, 'border_expand');
  }

  state.bordersDirty = false;
  state.sitesDirty = true;
  state.visionDirty = true;
}

export function recomputeVision(state) {
  const { map } = state;
  // Demote currently visible (2) to previously seen (1)
  for (let i = 0; i < map.explored.length; i++) {
    if (map.explored[i] === 2) map.explored[i] = 1;
  }

  const revealCircle = (cx, cy, radius) => {
    const rCeil = Math.ceil(radius) + 1;
    const minY = Math.max(0, Math.floor(cy) - rCeil);
    const maxY = Math.min(map.height - 1, Math.ceil(cy) + rCeil);
    const minX = Math.max(0, Math.floor(cx) - rCeil);
    const maxX = Math.min(map.width - 1, Math.ceil(cx) + rCeil);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (gridDist(x, y, cx, cy) <= radius) {
          map.explored[map.idx(x, y)] = 2;
        }
      }
    }
  };

  for (const b of state.buildings.values()) {
    if (b.faction !== FACTION.PLAYER) continue;
    const def = BUILDING_DEFS[b.type];
    const r = def.visionRadius || 5;
    revealCircle(b.x, b.y, b.state === 'active' ? r : 4.5);
  }
  for (const s of state.settlers.values()) {
    if (s.faction !== FACTION.PLAYER) continue;
    if (s.role === 'scout') revealCircle(s.x, s.y, 7.5);
    else if (s.role === 'soldier' || s.role === 'geologist') revealCircle(s.x, s.y, 4.5);
  }

  state.visionDirty = false;
}

// =========================================================================
// MAIN SIMULATION STEP
// =========================================================================

export function stepSimulation(state, dt) {
  if (state.paused || state.winner !== null) return;
  const scaledDt = Math.min(dt, 0.1) * state.speed;
  state.time += scaledDt;

  // 1. Update buildings (production, animations, recruitment)
  updateBuildings(state, scaledDt);

  // 2. Update settlers (carriers, builders, workers, geologists, scouts, soldiers)
  updateSettlers(state, scaledDt);

  // 2b. Update living wildlife (deer, rabbits, ducks, soaring birds, butterflies)
  updateWildlife(state, scaledDt);

  // 3. Periodic economy dispatcher (carriers, workers, material requests, goods routing)
  state.economyTimer += scaledDt;
  if (state.economyTimer >= 0.85) {
    state.economyTimer = 0;
    runEconomyDispatch(state, FACTION.PLAYER);
    if (state.scenario.hasAI) {
      runEconomyDispatch(state, FACTION.AI);
    }
  }

  // 4. Periodic natural growth (saplings -> mature trees, wheat -> ripe wheat)
  state.growthTimer += scaledDt;
  if (state.growthTimer >= 3.0) {
    state.growthTimer = 0;
    updateNatureGrowth(state);
  }

  // 5. Update visual effects
  for (let i = state.effects.length - 1; i >= 0; i--) {
    const e = state.effects[i];
    e.age += scaledDt;
    if (e.age >= e.duration) {
      state.effects.splice(i, 1);
    }
  }

  if (state.bordersDirty) recomputeBorders(state);
  if (state.visionDirty) recomputeVision(state);
  if (state.sitesDirty) {
    recomputeSiteCache(state, FACTION.PLAYER);
    state.sitesDirty = false;
  }
}

function updateNatureGrowth(state) {
  const { map } = state;
  for (let i = 0; i < map.objectType.length; i++) {
    const obj = map.objectType[i];
    if (isTree(obj) && map.objectStage[i] < 3) {
      if (Math.random() < 0.35) {
        map.objectStage[i]++;
      }
    } else if (obj === OBJECT_TYPE.WHEAT && map.objectStage[i] >= 1 && map.objectStage[i] < 3) {
      if (Math.random() < 0.24) {
        map.objectStage[i]++;
      }
    }
  }
}

// =========================================================================
// ECONOMY & LOGISTICS DISPATCHER
// =========================================================================

function reconcileLogisticsState(state, faction) {
  // 1. Clean up stale carrier reservations & immediately deliver goods already sitting at their destination flag!
  for (const flag of state.flags.values()) {
    if (flag.faction !== faction) continue;
    for (let i = flag.goods.length - 1; i >= 0; i--) {
      const g = flag.goods[i];

      // Clear stale reservation if carrier is gone, not picking up, or targeting a different flag
      if (g.reservedByCarrierId) {
        const carrier = state.settlers.get(g.reservedByCarrierId);
        if (!carrier || carrier.state !== 'carrier_pickup' || carrier.pickupFlagId !== flag.id) {
          g.reservedByCarrierId = null;
        }
      }

      // If good is ALREADY sitting on its destination flag, deliver it immediately so flags never clog!
      if (g.destFlagId === flag.id && g.destBuildingId) {
        const bld = state.buildings.get(g.destBuildingId);
        if (bld && bld.faction === faction) {
          flag.goods.splice(i, 1);
          deliverGoodToBuilding(state, g, bld);
          continue;
        }
      }

      // Check if destination building disappeared, paused, stopped accepting this good, or path broke
      const destBld = g.destBuildingId ? state.buildings.get(g.destBuildingId) : null;
      let destInvalid =
        !g.destFlagId ||
        !state.flags.has(g.destFlagId) ||
        (g.destBuildingId && !destBld);
      if (!destInvalid && destBld && !destBld.storeStock && destBld.state === 'active') {
        const dDef = BUILDING_DEFS[destBld.type];
        const acceptsGood =
          (dDef.inputs && dDef.inputs[g.type]) ||
          (dDef.needsFood && FOOD_GOODS.includes(g.type)) ||
          (dDef.needsRawProtein && RAW_PROTEIN_GOODS.includes(g.type)) ||
          (dDef.isMilitary && g.type === GOODS.GOLD && destBld.goldAllowed);
        if (destBld.paused || !acceptsGood || (destBld.inputStock[g.type] || 0) >= 6) {
          destInvalid = true;
        }
      }
      if (destInvalid || !findFlagPath(state, flag.id, g.destFlagId, faction)) {
        g.destBuildingId = null;
        g.destFlagId = null;
        routeGoodFromFlag(state, g, flag);
        // Check again if routing decided this very flag's storehouse should absorb it
        if (g.destFlagId === flag.id && g.destBuildingId) {
          const bld = state.buildings.get(g.destBuildingId);
          if (bld && bld.faction === faction) {
            flag.goods.splice(i, 1);
            deliverGoodToBuilding(state, g, bld);
          }
        }
      }
    }
  }

  // 2. Recompute ALL in-transit ordered counts from ground truth (prevents any permanent order leaks!)
  for (const b of state.buildings.values()) {
    if (b.faction !== faction) continue;
    b.buildCostOrdered = { plank: 0, stone: 0 };
    b.goldOrdered = 0;
    b.soldiersOrdered = 0;
    for (const k of Object.keys(b.inputOrdered)) {
      b.inputOrdered[k] = 0;
    }
  }

  const countInTransitGood = (g) => {
    if (!g || !g.destBuildingId) return;
    const b = state.buildings.get(g.destBuildingId);
    if (!b || b.faction !== faction) return;
    if (b.state === 'constructing') {
      b.buildCostOrdered[g.type] = (b.buildCostOrdered[g.type] || 0) + 1;
    } else if (g.type === GOODS.GOLD && BUILDING_DEFS[b.type].isMilitary && b.type !== 'headquarters') {
      b.goldOrdered = (b.goldOrdered || 0) + 1;
    } else if (!b.storeStock) {
      b.inputOrdered[g.type] = (b.inputOrdered[g.type] || 0) + 1;
    }
  };

  for (const flag of state.flags.values()) {
    if (flag.faction !== faction) continue;
    for (const g of flag.goods) countInTransitGood(g);
  }
  for (const s of state.settlers.values()) {
    if (s.faction !== faction) continue;
    if (s.carrying && s.carrying.destBuildingId) {
      countInTransitGood(s.carrying);
    }
    if (s.state === 'walking_to_garrison' && s.targetBuildingId) {
      const b = state.buildings.get(s.targetBuildingId);
      if (b && b.faction === faction) {
        b.soldiersOrdered = (b.soldiersOrdered || 0) + 1;
      }
    }
  }
}

function runEconomyDispatch(state, faction) {
  const hq = findHQ(state, faction);
  if (!hq) return;

  // 0. Always reconcile ground-truth in-transit orders & clear stale flag reservations first!
  reconcileLogisticsState(state, faction);

  // A. HQ Soldier Recruitment (Sword + Shield + Beer + 1 Reserve Adult -> Private!)
  const allowRecruit = faction !== FACTION.PLAYER || state.policies.military.autoRecruit;
  while (
    allowRecruit &&
    hq.storeStock[GOODS.SWORD] >= 1 &&
    hq.storeStock[GOODS.SHIELD] >= 1 &&
    hq.storeStock[GOODS.BEER] >= 1
  ) {
    const recruitGender = takeHQAdult(state, faction, 'male', 'soldier') || takeHQAdult(state, faction, null, 'carrier');
    if (!recruitGender) break;
    hq.storeStock[GOODS.SWORD]--;
    hq.storeStock[GOODS.SHIELD]--;
    hq.storeStock[GOODS.BEER]--;
    hq.soldiers.push(createSoldier(0));
    addEffect(state, 'promote', hq.x, hq.y, { text: '+1 Soldier', color: '#6cb0ff' });
    if (faction === FACTION.PLAYER) {
      emitSound(state, 'recruit', hq.x, hq.y);
      pushNotification(state, 'A new Soldier has been recruited at your Headquarters!', 'info', hq.x, hq.y);
    }
  }

  // B. Assign Carriers (and Donkeys on busy upgraded roads) to roads missing them
  for (const road of state.roads.values()) {
    if (road.faction !== faction) continue;
    if (!road.carrierId || !state.settlers.has(road.carrierId)) {
      road.carrierId = null;
      dispatchRoadCarrier(state, road, false);
    } else if (road.isUpgraded && (!road.donkeyId || !state.settlers.has(road.donkeyId))) {
      road.donkeyId = null;
      dispatchRoadCarrier(state, road, true);
    }
  }

  // Sort buildings by player distribution priority so high-priority industries get scarce goods first!
  const factionBuildings = [];
  for (const b of state.buildings.values()) {
    if (b.faction === faction) factionBuildings.push(b);
  }
  factionBuildings.sort((a, b) => getBuildingDistributionWeight(state, b) - getBuildingDistributionWeight(state, a));

  // C. Assign Builders & deliver Construction materials
  for (const b of factionBuildings) {
    const def = BUILDING_DEFS[b.type];

    if (b.state === 'constructing') {
      // Dispatch builder if none assigned
      if (!b.builderId || !state.settlers.has(b.builderId)) {
        b.builderId = null;
        const store = findNearestConnectedStorehouse(state, b.flagId, faction);
        if (store) {
          const fPath = findFlagPath(state, store.flagId, b.flagId, faction);
          if (fPath) {
            const builderGender = takeHQAdult(state, faction, null, 'builder');
            if (builderGender) {
              const wps = expandFlagPathToWaypoints(state, fPath);
              wps.push({ x: b.x, y: b.y });
              const builder = spawnSettler(state, 'builder', faction, store.x, store.y, {
                gender: builderGender,
                homeBuildingId: store.id,
                targetBuildingId: b.id,
                waypoints: wps,
                state: 'walking_to_build',
              });
              b.builderId = builder.id;
            }
          }
        }
      }

      // Order construction materials (plank & stone)
      for (const mat of [GOODS.PLANK, GOODS.STONE]) {
        const needed = (def.cost[mat] || 0) - (b.buildCostDelivered[mat] || 0) - (b.buildCostOrdered[mat] || 0);
        if (needed > 0) {
          if (dispatchGoodFromStorehouse(state, mat, b, faction)) {
            b.buildCostOrdered[mat] = (b.buildCostOrdered[mat] || 0) + 1;
          }
        }
      }
      continue;
    }

    // D. Active building: dispatch Worker if missing (consuming required specialist Tool from storehouse!)
    if (def.worker && (!b.workerId || !state.settlers.has(b.workerId))) {
      b.workerId = null;
      b.workerPresent = false;
      const reqTool = ROLE_TOOL_MAP[def.worker] || null;
      let store = reqTool
        ? findNearestConnectedStorehouse(state, b.flagId, faction, reqTool)
        : findNearestConnectedStorehouse(state, b.flagId, faction);
      // Player strictly needs the specialist tool; AI falls back if out of tools so AI never stalls
      if (!store && reqTool && faction === FACTION.AI) {
        store = findNearestConnectedStorehouse(state, b.flagId, faction);
      }
      if (store) {
        const fPath = findFlagPath(state, store.flagId, b.flagId, faction);
        if (fPath) {
          const workerGender = takeHQAdult(state, faction, null, def.worker);
          if (workerGender) {
            if (reqTool && (store.storeStock[reqTool] || 0) > 0) {
              store.storeStock[reqTool]--;
            }
            b.missingTool = null;
            const wps = expandFlagPathToWaypoints(state, fPath);
            wps.push({ x: b.x, y: b.y });
            const worker = spawnSettler(state, def.worker, faction, store.x, store.y, {
              gender: workerGender,
              homeBuildingId: b.id,
              targetBuildingId: b.id,
              waypoints: wps,
              state: 'walking_to_occupy',
            });
            b.workerId = worker.id;
          }
        }
      } else if (reqTool && faction === FACTION.PLAYER) {
        const anyConnected = findNearestConnectedStorehouse(state, b.flagId, faction);
        b.missingTool = anyConnected ? reqTool : null;
      }
    }

    // D2. Peasant House: dispatch 1 Male & 1 Female peasant couple to move in!
    if (def.isHousing && b.residents) {
      for (const [idKey, presKey, gender] of [
        ['maleId', 'malePresent', 'male'],
        ['femaleId', 'femalePresent', 'female'],
      ]) {
        if (!b.residents[idKey] || !state.settlers.has(b.residents[idKey])) {
          b.residents[idKey] = null;
          b.residents[presKey] = false;
          const store = findNearestConnectedStorehouse(state, b.flagId, faction);
          if (store) {
            const fPath = findFlagPath(state, store.flagId, b.flagId, faction);
            if (fPath) {
              const resGender = takeHQAdult(state, faction, gender, 'resident');
              if (resGender) {
                const wps = expandFlagPathToWaypoints(state, fPath);
                wps.push({ x: b.x, y: b.y });
                const resSettler = spawnSettler(state, 'resident', faction, store.x, store.y, {
                  gender: resGender,
                  homeBuildingId: b.id,
                  targetBuildingId: b.id,
                  waypoints: wps,
                  state: 'walking_to_move_in',
                });
                b.residents[idKey] = resSettler.id;
              }
            }
          }
        }
      }
    }

    // E. Active building: order production inputs as soon as worker/residents are present OR on their way!
    const hasOccupants = b.workerPresent || b.workerId || (b.residents && (b.residents.maleId || b.residents.femaleId));
    if (!b.paused && def.inputs && hasOccupants) {
      const cap = def.maxStock || 6;
      const toolOrders = b.type === 'metalworks' ? (b.toolQueue ? b.toolQueue.length : 0) : null;
      for (const goodType of Object.keys(def.inputs)) {
        if (toolOrders !== null && toolOrders <= 0) continue; // Idle Toolsmith never hoards Iron/Planks!
        const weight = getGoodDistributionWeight(state, faction, goodType, b.type);
        if (weight <= 0) continue; // Stopped by player in Distribution menu!
        const targetStock =
          toolOrders !== null
            ? Math.min(cap, Math.min(4, toolOrders))
            : Math.min(cap, Math.max(1, Math.min(4, Math.ceil(weight * 0.85))));
        const have = (b.inputStock[goodType] || 0) + (b.inputOrdered[goodType] || 0);
        if (have < targetStock) {
          if (dispatchGoodFromStorehouse(state, goodType, b, faction)) {
            b.inputOrdered[goodType] = (b.inputOrdered[goodType] || 0) + 1;
          }
        }
      }
    }

    // F. Mines, Peasant Houses & Schools: order ready-to-eat food (Bread / Cooked Meal) respecting Food Distribution sliders!
    if (!b.paused && def.needsFood && !b.depleted && hasOccupants) {
      const foodWeight = getGoodDistributionWeight(state, faction, 'food', b.type);
      if (foodWeight > 0) {
        const targetFood = Math.max(1, Math.min(4, Math.ceil(foodWeight * 0.85)));
        const totalFood = FOOD_GOODS.reduce(
          (sum, fg) => sum + (b.inputStock[fg] || 0) + (b.inputOrdered[fg] || 0),
          0
        );
        if (totalFood < targetFood) {
          for (const fg of FOOD_GOODS) {
            if (dispatchGoodFromStorehouse(state, fg, b, faction)) {
              b.inputOrdered[fg] = (b.inputOrdered[fg] || 0) + 1;
              break;
            }
          }
        }
      }
    }

    // F2. Barbecue: order Raw Meat or Raw Fish to roast over Logs into Cooked Meals!
    if (!b.paused && def.needsRawProtein && hasOccupants) {
      const totalRaw = RAW_PROTEIN_GOODS.reduce(
        (sum, rg) => sum + (b.inputStock[rg] || 0) + (b.inputOrdered[rg] || 0),
        0
      );
      if (totalRaw < 4) {
        for (const rg of RAW_PROTEIN_GOODS) {
          if (dispatchGoodFromStorehouse(state, rg, b, faction)) {
            b.inputOrdered[rg] = (b.inputOrdered[rg] || 0) + 1;
            break;
          }
        }
      }
    }

    // G. Military buildings: garrison soldiers up to per-building targetSoldiers & deliver gold coins!
    if (def.isMilitary && b.type !== 'headquarters') {
      const hqReserve = faction === FACTION.PLAYER ? state.policies.military.hqReserveMin : 2;
      const desired =
        faction === FACTION.PLAYER
          ? Math.max(1, Math.min(def.maxSoldiers, b.targetSoldiers ?? 1))
          : Math.max(1, Math.round(def.maxSoldiers * 1.0));
      const currentAndIncoming = b.soldiers.length + (b.soldiersOrdered || 0);
      if (currentAndIncoming < desired && hq.soldiers.length > hqReserve) {
        const fPath = findFlagPath(state, hq.flagId, b.flagId, faction);
        if (fPath) {
          // Send a soldier from HQ to garrison
          const sol = hq.soldiers.pop();
          const wps = expandFlagPathToWaypoints(state, fPath);
          wps.push({ x: b.x, y: b.y });
          spawnSettler(state, 'soldier', faction, hq.x, hq.y, {
            homeBuildingId: b.id,
            targetBuildingId: b.id,
            waypoints: wps,
            state: 'walking_to_garrison',
            rank: sol.rank,
            hp: sol.hp,
            maxHp: sol.maxHp,
          });
          b.soldiersOrdered = (b.soldiersOrdered || 0) + 1;
        }
      }

      // Deliver Gold Coin if goldAllowed and at least one soldier can be promoted
      if (b.goldAllowed && b.soldiers.length > 0 && (b.goldOrdered || 0) < 1) {
        const canPromote = b.soldiers.some((s) => s.rank < SOLDIER_RANKS.length - 1);
        if (canPromote && dispatchGoodFromStorehouse(state, GOODS.GOLD, b, faction)) {
          b.goldOrdered = (b.goldOrdered || 0) + 1;
        }
      }
    }
  }

  // H. Re-check any unrouted or stale goods sitting on flags
  for (const flag of state.flags.values()) {
    if (flag.faction !== faction) continue;
    for (const good of flag.goods) {
      if (!good.destFlagId || !state.flags.has(good.destFlagId)) {
        routeGoodFromFlag(state, good, flag);
      } else if (good.destBuildingId && !state.buildings.has(good.destBuildingId)) {
        good.destBuildingId = null;
        routeGoodFromFlag(state, good, flag);
      }
    }
  }
}

function getGoodDistributionWeight(state, faction, goodKey, buildingType) {
  if (faction !== FACTION.PLAYER || !state.policies) return 3;
  const dist = state.policies.distribution;
  const group = FOOD_GOODS.includes(goodKey) ? 'food' : goodKey;
  if (dist[group] && dist[group][buildingType] !== undefined) {
    return dist[group][buildingType];
  }
  return 3;
}

function getBuildingDistributionWeight(state, bld) {
  if (bld.faction !== FACTION.PLAYER || !state.policies) return 3;
  if (bld.state === 'constructing') return 6;
  const dist = state.policies.distribution;
  let maxW = 3;
  for (const mapObj of Object.values(dist)) {
    if (mapObj[bld.type] !== undefined) {
      maxW = Math.max(maxW, mapObj[bld.type]);
    }
  }
  return maxW;
}

export function setAllMilitaryGold(state, faction, allowed) {
  for (const b of state.buildings.values()) {
    if (b.faction === faction && BUILDING_DEFS[b.type].isMilitary && b.type !== 'headquarters') {
      b.goldAllowed = allowed;
    }
  }
}

function dispatchRoadCarrier(state, road, isDonkey) {
  // Pack donkeys MUST come from real storehouse stock (HQ starts with 1; breed more in Donkey Farm!)
  const store = isDonkey
    ? findNearestConnectedStorehouse(state, road.flagA, road.faction, GOODS.DONKEY)
    : findNearestConnectedStorehouse(state, road.flagA, road.faction);
  if (!store) return false;
  const fPath = findFlagPath(state, store.flagId, road.flagA, road.faction);
  if (!fPath) return false;
  let carrierGender = 'male';
  if (isDonkey) {
    if ((store.storeStock[GOODS.DONKEY] || 0) <= 0) return false;
    store.storeStock[GOODS.DONKEY]--;
  } else {
    carrierGender = takeHQAdult(state, road.faction, null, 'carrier');
    if (!carrierGender) return false;
  }
  const wps = expandFlagPathToWaypoints(state, fPath);
  // Walk to midpoint of the road
  const midIdx = Math.floor(road.path.length / 2);
  for (let k = 1; k <= midIdx; k++) {
    wps.push({ x: road.path[k].x, y: road.path[k].y });
  }
  const carrier = spawnSettler(state, isDonkey ? 'donkey' : 'carrier', road.faction, store.x, store.y, {
    gender: carrierGender,
    homeBuildingId: store.id,
    roadId: road.id,
    waypoints: wps,
    state: 'walking_to_road',
    returningToMid: false,
    speed: isDonkey ? 2.45 : 1.9,
  });
  if (isDonkey) road.donkeyId = carrier.id;
  else road.carrierId = carrier.id;
  return true;
}

function dispatchGoodFromStorehouse(state, goodType, targetBuilding, faction) {
  const store = findNearestConnectedStorehouse(state, targetBuilding.flagId, faction, goodType);
  if (!store) return false;
  const storeFlag = state.flags.get(store.flagId);
  if (!storeFlag || storeFlag.goods.length >= 8) return false;

  // If target shares a flag (impossible) or connected via flag path:
  const fPath = findFlagPath(state, store.flagId, targetBuilding.flagId, faction);
  if (!fPath) return false;

  store.storeStock[goodType]--;
  const item = {
    id: allocId(state),
    type: goodType,
    destBuildingId: targetBuilding.id,
    destFlagId: targetBuilding.flagId,
    reservedByCarrierId: null,
  };
  storeFlag.goods.push(item);
  return true;
}

function routeGoodFromFlag(state, good, currentFlag) {
  const faction = currentFlag.faction;

  // 1. Try to find a connected building actively needing this good!
  let bestTarget = null;
  let bestCost = Infinity;

  for (const b of state.buildings.values()) {
    if (b.faction !== faction || b.id === currentFlag.buildingId) continue;
    const def = BUILDING_DEFS[b.type];
    let needs = false;

    if (b.state === 'constructing') {
      const rem = (def.cost[good.type] || 0) - (b.buildCostDelivered[good.type] || 0) - (b.buildCostOrdered[good.type] || 0);
      if (rem > 0) needs = true;
    } else if (!b.paused && (b.workerPresent || b.workerId || (b.residents && (b.residents.maleId || b.residents.femaleId)))) {
      if (def.inputs && def.inputs[good.type]) {
        const w = getGoodDistributionWeight(state, faction, good.type, b.type);
        const have = (b.inputStock[good.type] || 0) + (b.inputOrdered[good.type] || 0);
        const maxNeed = b.type === 'metalworks' ? Math.min(4, b.toolQueue ? b.toolQueue.length : 0) : 4;
        if (w > 0 && have < maxNeed) needs = true;
      } else if (def.needsFood && !b.depleted && FOOD_GOODS.includes(good.type)) {
        const w = getGoodDistributionWeight(state, faction, 'food', b.type);
        const totalFood = FOOD_GOODS.reduce((s, fg) => s + (b.inputStock[fg] || 0) + (b.inputOrdered[fg] || 0), 0);
        if (w > 0 && totalFood < 4) needs = true;
      } else if (def.needsRawProtein && RAW_PROTEIN_GOODS.includes(good.type)) {
        const totalRaw = RAW_PROTEIN_GOODS.reduce((s, rg) => s + (b.inputStock[rg] || 0) + (b.inputOrdered[rg] || 0), 0);
        if (totalRaw < 4) needs = true;
      }
    } else if (def.isMilitary && b.type !== 'headquarters' && good.type === GOODS.GOLD && b.goldAllowed) {
      if ((b.goldOrdered || 0) < 1 && b.soldiers.some((s) => s.rank < SOLDIER_RANKS.length - 1)) {
        needs = true;
      }
    }

    if (needs) {
      const p = findFlagPath(state, currentFlag.id, b.flagId, faction);
      if (p && p.cost < bestCost) {
        bestCost = p.cost;
        bestTarget = b;
      }
    }
  }

  if (bestTarget) {
    good.destBuildingId = bestTarget.id;
    good.destFlagId = bestTarget.flagId;
    if (bestTarget.state === 'constructing') {
      bestTarget.buildCostOrdered[good.type] = (bestTarget.buildCostOrdered[good.type] || 0) + 1;
    } else if (good.type === GOODS.GOLD && BUILDING_DEFS[bestTarget.type].isMilitary) {
      bestTarget.goldOrdered = (bestTarget.goldOrdered || 0) + 1;
    } else {
      bestTarget.inputOrdered[good.type] = (bestTarget.inputOrdered[good.type] || 0) + 1;
    }
    return;
  }

  // 2. Otherwise send to nearest connected Storehouse / HQ
  const store = findNearestConnectedStorehouse(state, currentFlag.id, faction);
  if (store) {
    good.destBuildingId = store.id;
    good.destFlagId = store.flagId;
  } else {
    good.destBuildingId = null;
    good.destFlagId = null;
  }
}

function rerouteOrphanedGoods(state, faction) {
  for (const flag of state.flags.values()) {
    if (flag.faction !== faction) continue;
    for (const good of flag.goods) {
      good.reservedByCarrierId = null;
      if (!good.destFlagId || !findFlagPath(state, flag.id, good.destFlagId, faction)) {
        good.destBuildingId = null;
        good.destFlagId = null;
        routeGoodFromFlag(state, good, flag);
      }
    }
  }
}

function deliverGoodToBuilding(state, good, bld) {
  const def = BUILDING_DEFS[bld.type];
  state.stats.deliveries[bld.faction]++;

  if (bld.storeStock && bld.state === 'active') {
    bld.storeStock[good.type] = (bld.storeStock[good.type] || 0) + 1;
    return;
  }
  if (bld.state === 'constructing') {
    bld.buildCostDelivered[good.type] = (bld.buildCostDelivered[good.type] || 0) + 1;
    bld.buildCostOrdered[good.type] = Math.max(0, (bld.buildCostOrdered[good.type] || 0) - 1);
    return;
  }
  if (def.isMilitary && good.type === GOODS.GOLD) {
    bld.goldOrdered = Math.max(0, (bld.goldOrdered || 0) - 1);
    // Promote lowest-rank soldier!
    let lowest = null;
    for (const s of bld.soldiers) {
      if (s.rank < SOLDIER_RANKS.length - 1 && (!lowest || s.rank < lowest.rank)) {
        lowest = s;
      }
    }
    if (lowest) {
      lowest.rank++;
      const rInfo = SOLDIER_RANKS[lowest.rank];
      lowest.maxHp = rInfo.hp;
      lowest.hp = rInfo.hp;
      addEffect(state, 'promote', bld.x, bld.y, { text: `★ ${rInfo.name}!`, color: '#ffd94a' });
      if (bld.faction === FACTION.PLAYER) {
        emitSound(state, 'promote', bld.x, bld.y);
      }
    }
    return;
  }

  // Regular production / mine food / barbecue protein input
  const acceptsGood =
    (def.inputs && def.inputs[good.type]) ||
    (def.needsFood && FOOD_GOODS.includes(good.type)) ||
    (def.needsRawProtein && RAW_PROTEIN_GOODS.includes(good.type));
  if (!acceptsGood) {
    // Building finished construction or no longer accepts this good — bounce it onto its flag toward HQ!
    const bFlag = state.flags.get(bld.flagId);
    if (bFlag) {
      good.destBuildingId = null;
      good.destFlagId = null;
      bFlag.goods.push(good);
      routeGoodFromFlag(state, good, bFlag);
    }
    return;
  }

  bld.inputStock[good.type] = (bld.inputStock[good.type] || 0) + 1;
  bld.inputOrdered[good.type] = Math.max(0, (bld.inputOrdered[good.type] || 0) - 1);
}

// =========================================================================
// BUILDING UPDATES
// =========================================================================

function updateBuildings(state, dt) {
  for (const b of state.buildings.values()) {
    const def = BUILDING_DEFS[b.type];
    b.animPhase += dt;
    b.isWorking = false;

    if (b.state === 'constructing') {
      // Construction advances only while builder is on-site AND materials are delivered!
      const needPlank = def.cost.plank || 0;
      const needStone = def.cost.stone || 0;
      const havePlank = b.buildCostDelivered.plank || 0;
      const haveStone = b.buildCostDelivered.stone || 0;
      const totalNeed = Math.max(1, needPlank + needStone);
      const deliveredRatio = Math.min(1, (havePlank + haveStone) / totalNeed);

      const builder = b.builderId ? state.settlers.get(b.builderId) : null;
      if (builder && builder.state === 'building') {
        const maxProgress = deliveredRatio;
        if (b.buildProgress < maxProgress) {
          b.isWorking = true;
          b.buildProgress = Math.min(maxProgress, b.buildProgress + dt / Math.max(4, def.buildTime));
          if (Math.random() < dt * 2.5) {
            addEffect(state, 'spark', b.x, b.y, { color: '#e6c387', duration: 0.45 });
            emitSound(state, 'hammer', b.x, b.y, true);
          }
        }
        if (b.buildProgress >= 0.999 && havePlank >= needPlank && haveStone >= needStone) {
          finishConstruction(state, b, builder);
        }
      }
      continue;
    }

    if (def.isStorehouse) {
      b.isWorking = true;
    } else if (def.isMilitary) {
      b.isWorking = b.soldiers.length > 0;
    }

    // Peasant House life cycle: Male + Female couple + Food + Water -> Child born & plays in garden!
    if (def.action === 'house' && !b.paused && b.residents) {
      b.childrenIds = (b.childrenIds || []).filter((cid) => {
        const ch = state.settlers.get(cid);
        return ch && (ch.state === 'child_playing' || ch.state === 'child_waiting_school');
      });
      const couplePresent = b.residents.malePresent && b.residents.femalePresent;
      if (couplePresent) {
        const foodType = FOOD_GOODS.find((fg) => (b.inputStock[fg] || 0) > 0);
        const hasWater = (b.inputStock[GOODS.WATER] || 0) > 0;
        if (b.childrenIds.length > 0 || (foodType && hasWater)) {
          b.isWorking = true;
        }
        if (b.childrenIds.length < 2 && foodType && hasWater) {
          b.familyTimer = (b.familyTimer || 0) + dt;
          if (b.familyTimer >= CHILD_TIMERS.BIRTH_TIME) {
            b.familyTimer = 0;
            b.inputStock[foodType]--;
            b.inputStock[GOODS.WATER]--;
            const childGender = (b.id + state.nextId) % 2 === 0 ? 'female' : 'male';
            const child = spawnSettler(state, 'child', b.faction, b.x + 0.45, b.y + 0.45, {
              gender: childGender,
              homeBuildingId: b.id,
              state: 'child_playing',
              playTimer: CHILD_TIMERS.PLAY_TIME,
              actionTimer: 0.8,
              speed: 1.45,
              emote: '♥',
              emoteTimer: 2.8,
            });
            b.childrenIds.push(child.id);
            addEffect(state, 'promote', b.x, b.y, { text: 'New Child!', color: '#ffe385' });
            emitSound(state, 'voice_child', b.x, b.y, true);
            if (b.faction === FACTION.PLAYER) {
              pushNotification(state, 'A child was born at a Peasant House and is playing in the garden!', 'success', b.x, b.y);
            }
          }
        }
      }
      continue;
    }

    // Village School: educates children using Food and graduates them into new Adult Settlers for HQ!
    if (def.action === 'school' && !b.paused && b.workerPresent && Array.isArray(b.students)) {
      b.students = b.students.filter((st) => state.settlers.has(st.settlerId));
      const arrivedStudents = b.students.filter((st) => st.arrived);
      if (arrivedStudents.length > 0) {
        b.isWorking = true;
      }
      for (let si = b.students.length - 1; si >= 0; si--) {
        const st = b.students[si];
        if (!st.arrived) continue;
        if (st.foodEaten < 1) {
          const foodType = FOOD_GOODS.find((fg) => (b.inputStock[fg] || 0) > 0);
          if (foodType) {
            b.inputStock[foodType]--;
            st.foodEaten = 1;
          } else {
            continue;
          }
        }
        st.studyTimer = (st.studyTimer || 0) + dt;
        if (st.studyTimer >= CHILD_TIMERS.SCHOOL_TIME) {
          // Promote child to a newly educated Adult Settler who walks into HQ!
          b.students.splice(si, 1);
          const grad = state.settlers.get(st.settlerId);
          if (grad) {
            const flag = state.flags.get(b.flagId);
            grad.role = 'carrier';
            grad.speed = 1.9;
            grad.x = flag ? flag.x : b.x;
            grad.y = flag ? flag.y : b.y;
            grad.schoolBuildingId = null;
            grad.emote = '★';
            grad.emoteTimer = 4.5;
            const hq = findHQ(state, b.faction);
            if (hq) {
              const fPath = flag ? findFlagPath(state, flag.id, hq.flagId, b.faction) : null;
              const wps = fPath ? expandFlagPathToWaypoints(state, fPath) : [{ x: hq.x, y: hq.y }];
              wps.push({ x: hq.x, y: hq.y });
              setSettlerPath(grad, wps);
              grad.state = 'graduated_to_hq';
              grad.homeBuildingId = hq.id;
            } else {
              state.settlers.delete(grad.id);
            }
            addEffect(state, 'promote', b.x, b.y, { text: '+1 Adult!', color: '#8af09f' });
            if (b.faction === FACTION.PLAYER) {
              emitSound(state, 'promote', b.x, b.y);
              pushNotification(state, 'A child graduated from Village School and is heading to your HQ as a new adult!', 'success', b.x, b.y);
            }
          }
        }
      }
      continue;
    }

    // Active building production
    if (b.paused || !b.workerPresent || !def.action) continue;

    const flag = state.flags.get(b.flagId);
    if (!flag) continue;

    // Indoor production, toolsmith manual order crafting, barbecue cooking, & mining buildings
    if (def.action === 'produce' || def.action === 'produce_tool' || def.action === 'cook' || def.action === 'mine') {
      if (flag.goods.length >= 8) continue;

      if (def.action === 'produce_tool') {
        // Toolsmith ONLY crafts what the player explicitly placed in toolQueue!
        if (!Array.isArray(b.toolQueue) || b.toolQueue.length === 0) continue;
        if (def.inputs) {
          let ready = true;
          for (const [g, amt] of Object.entries(def.inputs)) {
            if ((b.inputStock[g] || 0) < amt) {
              ready = false;
              break;
            }
          }
          if (!ready) continue;
        }
        b.isWorking = true;
        b.workTimer += dt;
        if (Math.random() < dt * 0.55) {
          emitSound(state, 'anvil', b.x, b.y, true);
        }
        if (b.workTimer >= def.cycleTime) {
          b.workTimer = 0;
          if (def.inputs) {
            for (const [g, amt] of Object.entries(def.inputs)) {
              b.inputStock[g] -= amt;
            }
          }
          const outTool = b.toolQueue.shift();
          if (outTool) {
            produceOutputOnFlag(state, b, outTool);
          }
        }
      } else if (def.action === 'produce') {
        // Check required inputs
        if (def.inputs) {
          let ready = true;
          for (const [g, amt] of Object.entries(def.inputs)) {
            if ((b.inputStock[g] || 0) < amt) {
              ready = false;
              break;
            }
          }
          if (!ready) continue;
        }
        b.isWorking = true;
        b.workTimer += dt;
        // Ambient indoor craft foley (sawmill sawing, armory anvil, smelter, well water)
        if (Math.random() < dt * 0.45) {
          if (b.type === 'sawmill') emitSound(state, 'saw', b.x, b.y, true);
          else if (b.type === 'armory' || b.type === 'mint' || b.type === 'smelter') emitSound(state, 'anvil', b.x, b.y, true);
          else if (b.type === 'well') emitSound(state, 'splash', b.x, b.y, true);
        }
        if (b.workTimer >= def.cycleTime) {
          b.workTimer = 0;
          if (def.inputs) {
            for (const [g, amt] of Object.entries(def.inputs)) {
              b.inputStock[g] -= amt;
            }
          }
          let outGood;
          if (def.alternateOutputs) {
            outGood = def.alternateOutputs[b.altOutputIndex % def.alternateOutputs.length];
            b.altOutputIndex++;
          } else {
            outGood = Object.keys(def.outputs)[0];
          }
          produceOutputOnFlag(state, b, outGood);
        }
      } else if (def.action === 'cook') {
        // Barbecue: requires 1 Wood + 1 Raw Meat OR 1 Raw Fish -> 1 Cooked Meal!
        const rawType = RAW_PROTEIN_GOODS.find((rg) => (b.inputStock[rg] || 0) > 0);
        if (!rawType || (b.inputStock[GOODS.WOOD] || 0) < 1) continue;
        b.isWorking = true;
        b.workTimer += dt;
        if (b.workTimer >= def.cycleTime) {
          b.workTimer = 0;
          b.inputStock[GOODS.WOOD]--;
          b.inputStock[rawType]--;
          produceOutputOnFlag(state, b, GOODS.MEAL);
        }
      } else if (def.action === 'mine') {
        if (b.depleted) continue;
        // Check if any food is available
        const foodType = FOOD_GOODS.find((fg) => (b.inputStock[fg] || 0) > 0);
        if (!foodType) continue;

        b.isWorking = true;
        b.workTimer += dt;
        if (Math.random() < dt * 0.5) {
          emitSound(state, 'pickaxe', b.x, b.y, true);
        }
        if (b.workTimer >= def.cycleTime) {
          b.workTimer = 0;
          b.inputStock[foodType]--;

          // Extract mineral from this vertex or nearby mountain vertices
          const depositIdx = findMineralDeposit(state.map, b.x, b.y, def.mineralType);
          if (depositIdx === -1) {
            b.depleted = true;
            if (b.faction === FACTION.PLAYER) {
              pushNotification(state, `Your ${def.name} has exhausted its underground vein!`, 'warning', b.x, b.y);
            }
            continue;
          }
          state.map.mineralAmount[depositIdx]--;
          if (state.map.mineralAmount[depositIdx] <= 0) {
            state.map.mineralType[depositIdx] = MINERAL.NONE;
          }
          const outGood = Object.keys(def.outputs)[0];
          produceOutputOnFlag(state, b, outGood);
        }
      }
    }

    // Outdoor gathering buildings (Woodcutter, Forester, Quarry, Farm, Fishery, Hunter)
    // Handled by their Worker settler stepping outside to gather!
    if (
      def.action === 'chop_tree' ||
      def.action === 'plant_tree' ||
      def.action === 'quarry_stone' ||
      def.action === 'farm' ||
      def.action === 'fish' ||
      def.action === 'hunt'
    ) {
      const worker = b.workerId ? state.settlers.get(b.workerId) : null;
      if (!worker) continue;
      if (worker.state !== 'inside_building') {
        b.isWorking = true;
        continue;
      }
      if (def.outputs && flag.goods.length >= 7) continue;

      b.workTimer += dt;
      const cooldown = def.dutyCooldown || 8.0;
      if (b.workTimer >= cooldown) {
        b.workTimer = 0;
        dispatchOutdoorWorker(state, b, worker, def);
      }
    }
  }
}

function finishConstruction(state, b, builder) {
  const def = BUILDING_DEFS[b.type];
  b.state = 'active';
  b.buildProgress = 1;
  b.builderId = null;
  state.stats.buildingsBuilt[b.faction]++;

  if (builder) {
    builder.targetBuildingId = null;
    sendSettlerHome(state, builder);
  }

  addEffect(state, 'smoke', b.x, b.y, { duration: 1.0, count: 4, color: '#fff3d6' });

  if (def.isStorehouse) {
    b.workerPresent = true;
  }

  if (b.faction === FACTION.PLAYER) {
    emitSound(state, 'build_complete', b.x, b.y);
    if (def.isMilitary) {
      pushNotification(state, `${def.name} finished! Waiting for soldiers to garrison and expand borders.`, 'info', b.x, b.y);
    }
  }
  state.visionDirty = true;
}

function produceOutputOnFlag(state, bld, goodType) {
  const flag = state.flags.get(bld.flagId);
  if (!flag || flag.goods.length >= 8) return;
  const item = {
    id: allocId(state),
    type: goodType,
    destBuildingId: null,
    destFlagId: null,
    reservedByCarrierId: null,
  };
  flag.goods.push(item);
  routeGoodFromFlag(state, item, flag);
  state.stats.produced[bld.faction][goodType] = (state.stats.produced[bld.faction][goodType] || 0) + 1;
  addEffect(state, 'smoke', bld.x, bld.y, { duration: 0.9, count: 2 });
}

function findMineralDeposit(map, bx, by, mineralType) {
  const centerIdx = map.idx(bx, by);
  if (map.mineralType[centerIdx] === mineralType && map.mineralAmount[centerIdx] > 0) {
    return centerIdx;
  }
  // Check within radius 2.6 around the mine shaft
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = bx + dx;
      const y = by + dy;
      if (!map.inBounds(x, y)) continue;
      if (gridDist(bx, by, x, y) > 2.6) continue;
      const i = map.idx(x, y);
      if (map.mineralType[i] === mineralType && map.mineralAmount[i] > 0) {
        return i;
      }
    }
  }
  return -1;
}

function findWildlifeById(state, animalId) {
  if (!animalId || !state.wildlife) return null;
  for (const a of state.wildlife) {
    if (a.id === animalId) return a;
  }
  return null;
}

function sendHunterBackToHut(state, hunter) {
  if (hunter.targetAnimalId) {
    const a = findWildlifeById(state, hunter.targetAnimalId);
    if (a && a.huntedBy === hunter.id && a.state !== 'fallen') {
      a.huntedBy = null;
    }
    hunter.targetAnimalId = null;
  }
  const bld = state.buildings.get(hunter.homeBuildingId);
  if (!bld) {
    sendSettlerHome(state, hunter);
    return;
  }
  const flag = state.flags.get(bld.flagId);
  const rx = flag ? flag.x : bld.x;
  const ry = flag ? flag.y : bld.y;
  const backPath = findGridPath(state, Math.round(hunter.x), Math.round(hunter.y), rx, ry, {
    maxNodes: 420,
    allowEnemy: false,
    faction: bld.faction,
  });
  setSettlerPath(hunter, backPath || [{ x: rx, y: ry }]);
  hunter.state = 'outdoor_returning';
}

function dispatchOutdoorWorker(state, bld, worker, def) {
  const { map } = state;
  const radius = def.workRadius || 6;
  const flag = state.flags.get(bld.flagId);
  const startX = flag ? flag.x : bld.x;
  const startY = flag ? flag.y : bld.y;

  // REAL WILDLIFE HUNTING: Hunters stalk and shoot actual roaming Deer, Boars, Foxes & Rabbits!
  if (def.action === 'hunt') {
    if (!state.wildlife || state.wildlife.length === 0) return;
    const candidates = [];
    for (const a of state.wildlife) {
      if (a.kind !== 'deer' && a.kind !== 'rabbit' && a.kind !== 'fox' && a.kind !== 'boar') continue;
      if (a.state === 'fallen') continue;
      if (a.huntedBy && state.settlers.has(a.huntedBy) && a.huntedBy !== worker.id) continue;
      const d = gridDist(bld.x, bld.y, a.x, a.y);
      if (d > radius) continue;
      const ax = Math.round(a.x);
      const ay = Math.round(a.y);
      if (!map.inBounds(ax, ay) || !isPassableLand(map, ax, ay)) continue;
      const tileOwner = map.owner[map.idx(ax, ay)];
      if (tileOwner !== -1 && tileOwner !== bld.faction) continue;
      const score = d - (a.kind === 'deer' || a.kind === 'boar' ? 1.2 : 0);
      candidates.push({ animal: a, ax, ay, score });
    }
    candidates.sort((u, v) => u.score - v.score);

    for (const cand of candidates.slice(0, 4)) {
      const path = findGridPath(state, startX, startY, cand.ax, cand.ay, {
        maxNodes: 400,
        allowEnemy: false,
        faction: bld.faction,
      });
      if (path) {
        cand.animal.huntedBy = worker.id;
        worker.x = startX;
        worker.y = startY;
        worker.targetAnimalId = cand.animal.id;
        worker.targetX = cand.ax;
        worker.targetY = cand.ay;
        worker.workSub = 'hunt';
        worker.chaseSteps = 0;
        setSettlerPath(worker, path);
        worker.state = 'hunter_stalking';
        return;
      }
    }
    return;
  }

  let target = null;
  let bestDist = Infinity;

  const rInt = Math.ceil(radius);
  const minY = Math.max(2, bld.y - rInt);
  const maxY = Math.min(map.height - 3, bld.y + rInt);
  const minX = Math.max(2, bld.x - rInt);
  const maxX = Math.min(map.width - 3, bld.x + rInt);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d = gridDist(bld.x, bld.y, x, y);
      if (d > radius || d < 1.1) continue;
      const i = map.idx(x, y);
      if (state.buildingAt.has(i) || state.flagAt.has(i)) continue;

      if (def.action === 'chop_tree') {
        if (map.owner[i] === bld.faction && isTree(map.objectType[i]) && map.objectStage[i] >= 3) {
          if (d < bestDist) { bestDist = d; target = { x, y, sub: 'chop' }; }
        }
      } else if (def.action === 'plant_tree') {
        if (
          map.owner[i] === bld.faction &&
          (map.terrain[i] === TERRAIN.GRASS || map.terrain[i] === TERRAIN.MEADOW || map.terrain[i] === TERRAIN.HIGHLAND) &&
          (map.objectType[i] === OBJECT_TYPE.NONE || isScenicDecor(map.objectType[i])) &&
          (state.roadVertexCount.get(i) || 0) === 0
        ) {
          // Don't plant right next to a building
          const nbs = getNeighbors(x, y, map.width, map.height);
          const nearBld = nbs.some((nb) => state.buildingAt.has(map.idx(nb.x, nb.y)));
          if (!nearBld) {
            const score = d + Math.random() * 2.5;
            if (score < bestDist) { bestDist = score; target = { x, y, sub: 'plant' }; }
          }
        }
      } else if (def.action === 'quarry_stone') {
        if (map.owner[i] === bld.faction && map.objectType[i] === OBJECT_TYPE.GRANITE && map.objectStage[i] > 0) {
          if (d < bestDist) { bestDist = d; target = { x, y, sub: 'quarry' }; }
        }
      } else if (def.action === 'farm') {
        if (map.owner[i] === bld.faction && (state.roadVertexCount.get(i) || 0) === 0) {
          const hasWater = (bld.inputStock[GOODS.WATER] || 0) >= 1;
          if (map.objectType[i] === OBJECT_TYPE.WHEAT && map.objectStage[i] >= 3) {
            // Priority 1: harvest ripe golden wheat with scythe!
            const score = d - 22;
            if (score < bestDist) { bestDist = score; target = { x, y, sub: 'harvest' }; }
          } else if (hasWater && map.objectType[i] === OBJECT_TYPE.WHEAT && map.objectStage[i] === 0 && d <= 6.8) {
            // Priority 2: water & sow already prepared soil furrows using fresh Water!
            const score = d - 10 + Math.random() * 1.4;
            if (score < bestDist) { bestDist = score; target = { x, y, sub: 'water_sow' }; }
          } else if (
            (map.objectType[i] === OBJECT_TYPE.NONE || isScenicDecor(map.objectType[i])) &&
            (map.terrain[i] === TERRAIN.GRASS || map.terrain[i] === TERRAIN.MEADOW || map.terrain[i] === TERRAIN.DRYLAND) &&
            d >= 1.45 &&
            d <= 6.8
          ) {
            // Priority 3: prepare fresh soil furrows with a farming pick/mattock!
            const nbs = getNeighbors(x, y, map.width, map.height);
            const nearBld = nbs.some((nb) => state.buildingAt.has(map.idx(nb.x, nb.y)));
            if (!nearBld) {
              const score = d * 0.65 - 3.5 + Math.random() * 3.8;
              if (score < bestDist) { bestDist = score; target = { x, y, sub: 'till' }; }
            }
          }
        }
      } else if (def.action === 'fish') {
        if (isPassableLand(map, x, y) && map.owner[i] === bld.faction) {
          const nbs = getNeighbors(x, y, map.width, map.height);
          let bestFishWaterIdx = -1;
          let bestFishAmt = 0;
          for (const nb of nbs) {
            const ni = map.idx(nb.x, nb.y);
            if (isWaterTerrain(map.terrain[ni]) && map.fishAmount && map.fishAmount[ni] > bestFishAmt) {
              bestFishAmt = map.fishAmount[ni];
              bestFishWaterIdx = ni;
            }
          }
          if (bestFishWaterIdx !== -1) {
            const score = d - bestFishAmt * 0.08;
            if (score < bestDist) {
              bestDist = score;
              target = { x, y, sub: 'fish', fishWaterIdx: bestFishWaterIdx };
            }
          }
        }
      }
    }
  }

  if (!target) {
    if (def.action === 'fish' && !bld.depleted) {
      bld.depleted = true;
      if (bld.faction === FACTION.PLAYER) {
        pushNotification(state, 'Your Fishery has fished out the nearby coastal waters!', 'warning', bld.x, bld.y);
      }
    }
    return;
  }
  if (def.action === 'fish') bld.depleted = false;

  // Limit preparing new dry soil beds if too many fallow beds are already waiting for Water
  if (def.action === 'farm' && target.sub === 'till' && (bld.inputStock[GOODS.WATER] || 0) < 1) {
    let fallowCount = 0;
    for (let fy = minY; fy <= maxY; fy++) {
      for (let fx = minX; fx <= maxX; fx++) {
        const fi = map.idx(fx, fy);
        if (map.objectType[fi] === OBJECT_TYPE.WHEAT && map.objectStage[fi] === 0 && gridDist(bld.x, bld.y, fx, fy) <= 6.8) {
          fallowCount++;
        }
      }
    }
    if (fallowCount >= 4) return; // Wait for Water delivery to water existing tilled plots!
  }

  const path = findGridPath(state, startX, startY, target.x, target.y, {
    maxNodes: def.action === 'fish' ? 420 : 280,
    allowEnemy: false,
    faction: bld.faction,
  });
  if (!path) return;

  if (def.action === 'farm' && target.sub === 'water_sow') {
    if ((bld.inputStock[GOODS.WATER] || 0) < 1) return;
    bld.inputStock[GOODS.WATER]--;
  }

  worker.x = startX;
  worker.y = startY;
  worker.targetX = target.x;
  worker.targetY = target.y;
  worker.workSub = target.sub;
  worker.fishWaterIdx = target.fishWaterIdx ?? -1;
  setSettlerPath(worker, path);
  worker.state = 'outdoor_going';
}

// =========================================================================
// SETTLER UPDATES (Movement, Carriers, Workers, Specialists, Combat)
// =========================================================================

function updateSettlers(state, dt) {
  for (const s of [...state.settlers.values()]) {
    s.animTime += dt;
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
    if (s.emoteTimer > 0) {
      s.emoteTimer = Math.max(0, s.emoteTimer - dt);
      if (s.emoteTimer <= 0) s.emote = null;
    }

    // Frequent charming villager & kid singing, humming, giggles & expressive mood bubbles!
    if (s.role !== 'donkey' && s.state !== 'inside_building' && s.state !== 'child_studying') {
      s.voiceCooldown = (s.voiceCooldown ?? 5) - dt;
      if (s.voiceCooldown <= 0) {
        s.voiceCooldown = s.role === 'child' ? 4.5 + Math.random() * 6.5 : 8.5 + Math.random() * 12.0;
        if (Math.random() < 0.78) {
          if (s.role === 'child') {
            const sing = Math.random() < 0.62;
            s.emote = sing ? '♫' : (Math.random() < 0.5 ? '♪' : '♥');
            s.emoteTimer = 2.6;
          } else if (s.state === 'outdoor_working' || s.state === 'building') {
            const whistleWork = Math.random() < 0.22;
            s.emote = whistleWork ? '♪' : '⚒';
            s.emoteTimer = 2.1;
            if (whistleWork) {
              emitSound(state, 'whistle', s.x, s.y, true);
            }
          } else if (s.state === 'fighting') {
            s.emote = '!';
            s.emoteTimer = 1.4;
          } else {
            const whistle = Math.random() < 0.22;
            s.emote = whistle ? '♪' : '💬';
            s.emoteTimer = 2.4;
            if (whistle) {
              emitSound(state, 'whistle', s.x, s.y, true);
            }
          }
        }
      }
    }

    // Playful child timer ticks while running around the garden (even while mid-skip!)
    if (s.state === 'child_playing') {
      s.playTimer = (s.playTimer ?? 24) - dt;
      if (s.playTimer <= 0) {
        s.state = 'child_waiting_school';
        s.schoolSearchTimer = 0;
      }
    } else if (s.state === 'child_waiting_school') {
      s.schoolSearchTimer = (s.schoolSearchTimer || 0) - dt;
      if (s.schoolSearchTimer <= 0) {
        s.schoolSearchTimer = 1.6;
        if (trySendChildToSchool(state, s)) continue;
      }
    }

    // If a carrier is walking back to the middle of its own road and a new good arrived on either flag, turn around immediately!
    if (s.state === 'walking_to_road' && s.returningToMid) {
      if (updateIdleCarrier(state, s)) {
        s.returningToMid = false;
      }
    }

    // 1. Movement along waypoints (with exact world-distance tracking for zero foot-sliding!)
    if (s.waypoints && s.waypointIdx < s.waypoints.length) {
      const dist = Math.hypot(s.toX - s.fromX, s.toY - s.fromY);
      const step = dist > 0.001 ? (s.speed * dt) / dist : 1;
      const oldX = s.x;
      const oldY = s.y;
      s.progress += step;

      if (s.progress >= 1) {
        s.x = s.toX;
        s.y = s.toY;
        s.waypointIdx++;
        if (s.waypointIdx < s.waypoints.length) {
          s.fromX = s.x;
          s.fromY = s.y;
          s.toX = s.waypoints[s.waypointIdx].x;
          s.toY = s.waypoints[s.waypointIdx].y;
          s.progress = 0;
          updateSettlerHeading(s, s.toX - s.fromX, s.toY - s.fromY);
        } else {
          s.progress = 1;
          s.waypoints = [];
          s.waypointIdx = 0;
          onSettlerArrived(state, s);
        }
      } else {
        s.x = s.fromX + (s.toX - s.fromX) * s.progress;
        s.y = s.fromY + (s.toY - s.fromY) * s.progress;
        updateSettlerHeading(s, s.toX - s.fromX, s.toY - s.fromY);
      }

      // Accumulate true screen-space world pixels traveled so footsteps lock 1:1 to ground speed!
      const dWx = (s.x - oldX) * 56;
      const dWy = (s.y - oldY) * 30;
      s.walkDist = (s.walkDist || 0) + Math.hypot(dWx, dWy);

      // Live bow-range check while Hunter stalks a moving wild deer or rabbit!
      if (s.state === 'hunter_stalking') {
        const animal = findWildlifeById(state, s.targetAnimalId);
        if (!animal) {
          sendHunterBackToHut(state, s);
          continue;
        }
        const dAnim = gridDist(s.x, s.y, animal.x, animal.y);
        if (animal.state !== 'fallen' && dAnim <= 2.65) {
          s.waypoints = [];
          s.waypointIdx = 0;
          s.progress = 1;
          updateSettlerHeading(s, animal.x - s.x, animal.y - s.y);
          s.state = 'hunter_aiming';
          s.actionTimer = 1.15;
          continue;
        }
      }

      if ((s.role === 'scout' || s.role === 'soldier' || s.role === 'geologist') && s.faction === FACTION.PLAYER) {
        state.visionDirty = true;
      }
      continue;
    }

    // 2. Stationary / action states
    if (s.state === 'carrier_idle') {
      updateIdleCarrier(state, s);
    } else if (s.state === 'hunter_aiming') {
      const animal = findWildlifeById(state, s.targetAnimalId);
      if (!animal || animal.state === 'fallen') {
        if (animal && animal.state === 'fallen') {
          const p = findGridPath(state, Math.round(s.x), Math.round(s.y), Math.round(animal.x), Math.round(animal.y), {
            maxNodes: 100,
            allowEnemy: false,
            faction: s.faction,
          });
          setSettlerPath(s, p || [{ x: animal.x, y: animal.y }]);
          s.state = 'hunter_walking_to_carcass';
        } else {
          sendHunterBackToHut(state, s);
        }
        continue;
      }
      updateSettlerHeading(s, animal.x - s.x, animal.y - s.y);
      s.actionTimer -= dt;
      if (s.actionTimer <= 0) {
        emitSound(state, 'bow_shot', s.x, s.y, true);
        addEffect(state, 'arrow', s.x, s.y, { toX: animal.x, toY: animal.y, duration: 0.24 });
        animal.state = 'fallen';
        animal.fallenTimer = 20.0;
        animal.huntedBy = s.id;

        const p = findGridPath(state, Math.round(s.x), Math.round(s.y), Math.round(animal.x), Math.round(animal.y), {
          maxNodes: 120,
          allowEnemy: false,
          faction: s.faction,
        });
        setSettlerPath(s, p || [{ x: animal.x, y: animal.y }]);
        s.state = 'hunter_walking_to_carcass';
      }
    } else if (s.state === 'hunter_dressing') {
      s.actionTimer -= dt;
      if (s.actionTimer <= 0) {
        const idx = state.wildlife ? state.wildlife.findIndex((a) => a.id === s.targetAnimalId) : -1;
        if (idx !== -1) {
          state.wildlife.splice(idx, 1);
        }
        s.targetAnimalId = null;
        s.carrying = { type: GOODS.MEAT };
        addEffect(state, 'spark', s.x, s.y, { color: '#d95b5b', duration: 0.45 });
        sendHunterBackToHut(state, s);
      }
    } else if (s.state === 'outdoor_working') {
      s.actionTimer -= dt;
      // Rhythmic live worker foley while chopping, quarrying, or fishing!
      s.foleyTick = (s.foleyTick || 0) - dt;
      if (s.foleyTick <= 0) {
        s.foleyTick = 0.65;
        if (s.workSub === 'chop') {
          emitSound(state, 'chop', s.x, s.y, true);
          addEffect(state, 'spark', s.x, s.y, { color: '#c48647', duration: 0.35 });
        } else if (s.workSub === 'quarry') {
          emitSound(state, 'pickaxe', s.x, s.y, true);
          addEffect(state, 'spark', s.x, s.y, { color: '#d0d7de', duration: 0.35 });
        } else if (s.workSub === 'till') {
          emitSound(state, 'till', s.x, s.y, true);
          addEffect(state, 'spark', s.x, s.y, { color: '#876038', duration: 0.38 });
        } else if (s.workSub === 'water_sow') {
          emitSound(state, 'water_pour', s.x, s.y, true);
          addEffect(state, 'spark', s.x, s.y, { color: '#6ec8ff', duration: 0.42 });
        } else if (s.workSub === 'fish') {
          emitSound(state, 'splash', s.x, s.y, true);
        }
      }
      if (s.actionTimer <= 0) {
        finishOutdoorWork(state, s);
      }
    } else if (s.state === 'prospecting') {
      s.actionTimer -= dt;
      s.foleyTick = (s.foleyTick || 0) - dt;
      if (s.foleyTick <= 0) {
        s.foleyTick = 0.55;
        emitSound(state, 'pickaxe', s.x, s.y, true);
      }
      if (s.actionTimer <= 0) {
        finishProspectStep(state, s);
      }
    } else if (s.state === 'scouting_pause') {
      s.actionTimer -= dt;
      if (s.actionTimer <= 0) {
        continueScouting(state, s);
      }
    } else if (s.state === 'child_playing' || s.state === 'child_waiting_school') {
      const home = state.buildings.get(s.homeBuildingId);
      if (!home || home.state !== 'active') {
        sendSettlerHome(state, s);
        continue;
      }
      s.actionTimer -= dt;
      if (s.actionTimer <= 0) {
        s.actionTimer = 1.3 + Math.random() * 2.1;
        // Skip playfully around the cottage garden yard!
        const ang = Math.random() * Math.PI * 2;
        const dist = 0.35 + Math.random() * 0.72;
        const gx = home.x + 0.32 + Math.cos(ang) * dist;
        const gy = home.y + 0.38 + Math.sin(ang) * dist * 0.85;
        setSettlerPath(s, [{ x: gx, y: gy }]);
      }
    } else if (s.state === 'fighting') {
      updateCombatDuel(state, s, dt);
    } else if (s.state === 'waiting_to_fight') {
      checkStartDuel(state, s);
    }
  }
}

function trySendChildToSchool(state, child) {
  const house = state.buildings.get(child.homeBuildingId);
  if (!house) return false;
  let bestSchool = null;
  let bestPath = null;
  let bestCost = Infinity;
  for (const b of state.buildings.values()) {
    if (b.faction !== child.faction || b.type !== 'school' || b.state !== 'active' || b.paused || !b.workerPresent) continue;
    const def = BUILDING_DEFS[b.type];
    b.students = (b.students || []).filter((st) => state.settlers.has(st.settlerId));
    if (b.students.length >= (def.maxStudents || 4)) continue;
    const fPath = findFlagPath(state, house.flagId, b.flagId, child.faction);
    if (fPath && fPath.cost < bestCost) {
      bestCost = fPath.cost;
      bestSchool = b;
      bestPath = fPath;
    }
  }
  if (!bestSchool || !bestPath) return false;

  if (Array.isArray(house.childrenIds)) {
    const ci = house.childrenIds.indexOf(child.id);
    if (ci !== -1) house.childrenIds.splice(ci, 1);
  }
  bestSchool.students.push({
    settlerId: child.id,
    gender: child.gender,
    studyTimer: 0,
    foodEaten: 0,
    arrived: false,
  });
  child.schoolBuildingId = bestSchool.id;
  child.state = 'child_going_school';
  child.emote = '📚';
  child.emoteTimer = 3.2;
  const wps = expandFlagPathToWaypoints(state, bestPath);
  wps.push({ x: bestSchool.x, y: bestSchool.y });
  setSettlerPath(child, wps);
  return true;
}

function onSettlerArrived(state, s) {
  // Returning to HQ
  if (s.state === 'returning_home') {
    const hq = findHQ(state, s.faction);
    if (hq) {
      if (s.role === 'soldier') {
        hq.soldiers.push({ rank: s.rank, hp: s.maxHp, maxHp: s.maxHp });
      } else if (s.role === 'donkey' && hq.storeStock) {
        hq.storeStock[GOODS.DONKEY] = (hq.storeStock[GOODS.DONKEY] || 0) + 1;
      } else if (s.role !== 'child') {
        if (s.returnTool && ROLE_TOOL_MAP[s.role] && hq.storeStock) {
          const t = ROLE_TOOL_MAP[s.role];
          hq.storeStock[t] = (hq.storeStock[t] || 0) + 1;
        }
        returnHQAdult(state, s.faction, s.gender);
      }
    }
    state.settlers.delete(s.id);
    return;
  }

  // Newly graduated adult villager moving into Headquarters!
  if (s.state === 'graduated_to_hq') {
    const hq = findHQ(state, s.faction);
    if (hq) {
      if (!hq.adults) hq.adults = { male: 14, female: 14 };
      const gKey = s.gender === 'female' ? 'female' : 'male';
      hq.adults[gKey] = (hq.adults[gKey] || 0) + 1;
      state.stats.graduated = state.stats.graduated || { [FACTION.PLAYER]: 0, [FACTION.AI]: 0 };
      state.stats.graduated[s.faction] = (state.stats.graduated[s.faction] || 0) + 1;
      addEffect(state, 'promote', hq.x, hq.y, { text: '+1 Settler in HQ!', color: '#7ee88a' });
    }
    state.settlers.delete(s.id);
    return;
  }

  // Male or Female peasant resident moving into a Peasant House!
  if (s.state === 'walking_to_move_in') {
    const house = state.buildings.get(s.homeBuildingId);
    if (!house || house.state !== 'active' || !house.residents) {
      sendSettlerHome(state, s);
      return;
    }
    if (s.gender === 'male') house.residents.malePresent = true;
    else house.residents.femalePresent = true;
    s.x = house.x;
    s.y = house.y;
    s.state = 'inside_building';
    if (house.residents.malePresent && house.residents.femalePresent) {
      addEffect(state, 'promote', house.x, house.y, { text: 'Family Home!', color: '#ffd980' });
    }
    return;
  }

  // Child arriving at Village School to begin education!
  if (s.state === 'child_going_school') {
    const school = state.buildings.get(s.schoolBuildingId);
    if (!school || school.state !== 'active' || !Array.isArray(school.students)) {
      sendSettlerHome(state, s);
      return;
    }
    const entry = school.students.find((st) => st.settlerId === s.id);
    if (!entry) {
      sendSettlerHome(state, s);
      return;
    }
    entry.arrived = true;
    s.x = school.x;
    s.y = school.y;
    s.state = 'child_studying';
    return;
  }

  // Carrier / Donkey reaching assigned road
  if (s.state === 'walking_to_road') {
    const road = state.roads.get(s.roadId);
    if (!road) {
      sendSettlerHome(state, s);
      return;
    }
    s.returningToMid = false;
    s.state = 'carrier_idle';
    updateIdleCarrier(state, s);
    return;
  }

  // Carrier arriving at flag to pick up a reserved good
  if (s.state === 'carrier_pickup') {
    const road = state.roads.get(s.roadId);
    if (!road) { sendSettlerHome(state, s); return; }
    const srcFlag = state.flags.get(s.pickupFlagId);
    const dstFlag = state.flags.get(s.dropoffFlagId);
    if (!srcFlag || !dstFlag) {
      s.state = 'carrier_idle';
      return;
    }
    const gIdx = srcFlag.goods.findIndex((g) => g.reservedByCarrierId === s.id);
    if (gIdx === -1) {
      s.state = 'carrier_idle';
      return;
    }
    const [good] = srcFlag.goods.splice(gIdx, 1);
    good.reservedByCarrierId = null;
    s.carrying = good;
    s.state = 'carrier_deliver';

    const pts = road.flagA === srcFlag.id ? road.path : [...road.path].reverse();
    setSettlerPath(s, pts);
    return;
  }

  // Carrier arriving at destination flag with good
  if (s.state === 'carrier_deliver') {
    const road = state.roads.get(s.roadId);
    const dstFlag = state.flags.get(s.dropoffFlagId);
    const good = s.carrying;
    s.carrying = null;

    if (good && dstFlag) {
      if (road) {
        road.trafficCount++;
        if (!road.isUpgraded && road.trafficCount >= 14) {
          road.isUpgraded = true;
          addEffect(state, 'promote', dstFlag.x, dstFlag.y, { text: 'Cobble Road!', color: '#e6d8b5' });
        }
      }

      if (dstFlag.id === good.destFlagId && good.destBuildingId) {
        const targetBld = state.buildings.get(good.destBuildingId);
        if (targetBld) {
          deliverGoodToBuilding(state, good, targetBld);
        } else {
          dstFlag.goods.push(good);
          routeGoodFromFlag(state, good, dstFlag);
        }
      } else {
        // Put on relay flag for the next carrier
        dstFlag.goods.push(good);
      }
    }

    // Walk back toward center of road if idle
    if (road) {
      s.state = 'carrier_idle';
      if (!updateIdleCarrier(state, s)) {
        const midIdx = Math.floor(road.path.length / 2);
        const pts = road.flagA === s.dropoffFlagId
          ? road.path.slice(0, midIdx + 1)
          : [...road.path].reverse().slice(0, road.path.length - midIdx);
        setSettlerPath(s, pts);
        s.returningToMid = true;
        s.state = 'walking_to_road';
      }
    } else {
      sendSettlerHome(state, s);
    }
    return;
  }

  // Builder arriving at construction site
  if (s.state === 'walking_to_build') {
    const bld = state.buildings.get(s.targetBuildingId);
    if (!bld || bld.state !== 'constructing') {
      sendSettlerHome(state, s);
      return;
    }
    s.moveAngle = -0.35; // Face cleanly into front scaffolding
    s.state = 'building';
    return;
  }

  // Worker arriving to occupy building
  if (s.state === 'walking_to_occupy') {
    const bld = state.buildings.get(s.homeBuildingId);
    if (!bld || bld.state !== 'active') {
      sendSettlerHome(state, s);
      return;
    }
    bld.workerPresent = true;
    s.state = 'inside_building';
    return;
  }

  // Soldier arriving to garrison military building
  if (s.state === 'walking_to_garrison') {
    const bld = state.buildings.get(s.targetBuildingId);
    if (!bld || bld.state !== 'active' || bld.faction !== s.faction) {
      sendSettlerHome(state, s);
      return;
    }
    const wasEmpty = bld.soldiers.length === 0;
    bld.soldiersOrdered = Math.max(0, (bld.soldiersOrdered || 0) - 1);
    bld.soldiers.push({ rank: s.rank, hp: s.hp, maxHp: s.maxHp });
    state.settlers.delete(s.id);
    if (wasEmpty) {
      state.bordersDirty = true;
      state.visionDirty = true;
      if (bld.faction === FACTION.PLAYER) {
        pushNotification(state, `${BUILDING_DEFS[bld.type].name} garrisoned! Territory expanded.`, 'success', bld.x, bld.y);
      }
    }
    return;
  }

  // Hunter stalking or walking up to fallen quarry
  if (s.state === 'hunter_stalking') {
    const animal = findWildlifeById(state, s.targetAnimalId);
    if (!animal) {
      sendHunterBackToHut(state, s);
      return;
    }
    const dAnim = gridDist(s.x, s.y, animal.x, animal.y);
    if (animal.state === 'fallen') {
      const p = findGridPath(state, Math.round(s.x), Math.round(s.y), Math.round(animal.x), Math.round(animal.y), {
        maxNodes: 120,
        allowEnemy: false,
        faction: s.faction,
      });
      setSettlerPath(s, p || [{ x: animal.x, y: animal.y }]);
      s.state = 'hunter_walking_to_carcass';
      return;
    }
    if (dAnim <= 2.85) {
      updateSettlerHeading(s, animal.x - s.x, animal.y - s.y);
      s.state = 'hunter_aiming';
      s.actionTimer = 1.15;
      return;
    }
    if ((s.chaseSteps || 0) < 4) {
      s.chaseSteps = (s.chaseSteps || 0) + 1;
      const p = findGridPath(state, Math.round(s.x), Math.round(s.y), Math.round(animal.x), Math.round(animal.y), {
        maxNodes: 300,
        allowEnemy: false,
        faction: s.faction,
      });
      if (p) {
        setSettlerPath(s, p);
        return;
      }
    }
    sendHunterBackToHut(state, s);
    return;
  }

  if (s.state === 'hunter_walking_to_carcass') {
    const animal = findWildlifeById(state, s.targetAnimalId);
    if (!animal) {
      sendHunterBackToHut(state, s);
      return;
    }
    s.x = animal.x;
    s.y = animal.y;
    s.state = 'hunter_dressing';
    s.actionTimer = 0.95;
    return;
  }

  // Outdoor worker arriving at tree/rock/wheat/shore
  if (s.state === 'outdoor_going') {
    if (s.workSub === 'fish') {
      // Orient fisher toward adjacent water tile so fishing rod casts over water!
      const gx = Math.round(s.x);
      const gy = Math.round(s.y);
      const nbs = getNeighbors(gx, gy, state.map.width, state.map.height);
      const waterNb = nbs.find((nb) => isWaterTerrain(state.map.terrain[state.map.idx(nb.x, nb.y)]));
      if (waterNb) {
        updateSettlerHeading(s, waterNb.x - gx, waterNb.y - gy);
      }
    } else if (s.workSub === 'chop' || s.workSub === 'quarry') {
      // Consistent 3/4 right-facing stance into the tree trunk or granite boulder!
      s.moveAngle = 0;
    }
    s.state = 'outdoor_working';
    s.actionTimer = 2.6;
    return;
  }

  // Outdoor worker returning to building with gathered good
  if (s.state === 'outdoor_returning') {
    const bld = state.buildings.get(s.homeBuildingId);
    if (!bld) {
      sendSettlerHome(state, s);
      return;
    }
    if (s.carrying) {
      produceOutputOnFlag(state, bld, s.carrying.type);
      s.carrying = null;
    }
    bld.workTimer = 0; // Rest inside for the full dutyCooldown before stepping out again!
    s.x = bld.x;
    s.y = bld.y;
    s.state = 'inside_building';
    return;
  }

  // Geologist arriving at flag or mountain tile
  if (s.role === 'geologist' && (s.state === 'walking_to_work' || s.state === 'geologist_moving')) {
    if (s.state === 'walking_to_work') {
      moveGeologistToNextSpot(state, s);
    } else {
      s.state = 'prospecting';
      s.actionTimer = 1.6;
    }
    return;
  }

  // Scout arriving at flag or exploration tile
  if (s.role === 'scout' && (s.state === 'walking_to_work' || s.state === 'scouting_moving')) {
    s.state = 'scouting_pause';
    s.actionTimer = 0.8;
    state.visionDirty = true;
    return;
  }

  // Attacking soldier reaching enemy military building's flag!
  if (s.state === 'marching_attack') {
    s.state = 'waiting_to_fight';
    checkStartDuel(state, s);
    return;
  }

  // Defender returning inside military building after winning a duel!
  if (s.state === 'defender_returning') {
    const bld = state.buildings.get(s.homeBuildingId);
    if (bld && bld.faction === s.faction) {
      bld.activeDefenderId = null;
      bld.soldiers.push({ rank: s.rank, hp: Math.min(s.maxHp, s.hp + 2), maxHp: s.maxHp });
    }
    state.settlers.delete(s.id);
  }
}

function updateIdleCarrier(state, carrier) {
  const road = state.roads.get(carrier.roadId);
  if (!road) {
    sendSettlerHome(state, carrier);
    return false;
  }
  const flagA = state.flags.get(road.flagA);
  const flagB = state.flags.get(road.flagB);
  if (!flagA || !flagB) return false;

  // Check both ends for an unreserved good whose next hop crosses this road,
  // choosing the highest Transport Priority good first (classic Settlers II)!
  const checks = [
    { src: flagA, dst: flagB },
    { src: flagB, dst: flagA },
  ];

  let bestPick = null;
  let bestPrio = -Infinity;

  for (const chk of checks) {
    for (const good of chk.src.goods) {
      if (good.reservedByCarrierId) continue;
      if (!good.destFlagId) continue;

      const destBld = good.destBuildingId ? state.buildings.get(good.destBuildingId) : null;
      const isReturnToStore = !!(destBld && destBld.storeStock);

      // Anti-deadlock relay cap:
      // - Direct final delivery (chk.dst === destFlagId) is NEVER blocked!
      // - Goods returning to HQ/Storehouse can always flow up to 14 on a busy relay flag.
      // - Congested source flags (>= 8) can push through up to 13 so opposing busy flags NEVER deadlock!
      if (chk.dst.id !== good.destFlagId) {
        const cap = isReturnToStore ? 14 : (chk.src.goods.length >= 8 ? 13 : 9);
        if (chk.dst.goods.length >= cap) continue;
      }

      const basePrio =
        carrier.faction === FACTION.PLAYER && state.policies
          ? (state.policies.transportPriority[good.type] ?? 4)
          : 4;
      // Slightly boost congested flags and goods returning to HQ/Storehouse so flags drain smoothly
      const prio = basePrio + (chk.src.goods.length >= 7 ? 1.5 : 0) + (isReturnToStore ? 0.5 : 0);
      if (prio <= bestPrio) continue;

      const fPath = findFlagPath(state, chk.src.id, good.destFlagId, carrier.faction);
      if (fPath && fPath.roads.length > 0 && fPath.roads[0] === road.id) {
        bestPrio = prio;
        bestPick = { good, src: chk.src, dst: chk.dst };
      }
    }
  }

  if (bestPick) {
    bestPick.good.reservedByCarrierId = carrier.id;
    carrier.pickupFlagId = bestPick.src.id;
    carrier.dropoffFlagId = bestPick.dst.id;
    carrier.state = 'carrier_pickup';
    const pathToFlag = buildRoadWalkSubpath(road.path, carrier.x, carrier.y, bestPick.src.id === road.flagA);
    setSettlerPath(carrier, pathToFlag);
    return true;
  }
  return false;
}

function buildRoadWalkSubpath(roadPath, cx, cy, towardsA) {
  // Find nearest vertex index on roadPath
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < roadPath.length; i++) {
    const d = Math.hypot(roadPath[i].x - cx, roadPath[i].y - cy);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  if (towardsA) {
    return roadPath.slice(0, bestIdx + 1).reverse();
  }
  return roadPath.slice(bestIdx);
}

function finishOutdoorWork(state, worker) {
  const { map } = state;
  const bld = state.buildings.get(worker.homeBuildingId);
  if (!bld) {
    sendSettlerHome(state, worker);
    return;
  }
  const i = map.idx(worker.targetX, worker.targetY);

  if (worker.workSub === 'chop') {
    if (isTree(map.objectType[i])) {
      map.objectType[i] = OBJECT_TYPE.NONE;
      map.objectStage[i] = 0;
      worker.carrying = { type: GOODS.WOOD };
      emitSound(state, 'tree_fall', worker.targetX, worker.targetY, true);
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#9c6633', duration: 0.6 });
      state.sitesDirty = true;
    }
  } else if (worker.workSub === 'plant') {
    if ((map.objectType[i] === OBJECT_TYPE.NONE || isScenicDecor(map.objectType[i])) && !state.buildingAt.has(i) && !state.flagAt.has(i)) {
      const t = map.terrain[i];
      const r = Math.random();
      map.objectType[i] =
        t === TERRAIN.HIGHLAND
          ? (r < 0.45 ? OBJECT_TYPE.TREE_AUTUMN : OBJECT_TYPE.TREE_PINE)
          : r < 0.35
            ? OBJECT_TYPE.TREE_PINE
            : r < 0.72
              ? OBJECT_TYPE.TREE_OAK
              : OBJECT_TYPE.TREE_BIRCH;
      map.objectStage[i] = 1; // Sapling
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#5ec953', duration: 0.6 });
      state.sitesDirty = true;
    }
  } else if (worker.workSub === 'quarry') {
    if (map.objectType[i] === OBJECT_TYPE.GRANITE && map.objectStage[i] > 0) {
      map.objectStage[i]--;
      if (map.objectStage[i] <= 0) {
        map.objectType[i] = OBJECT_TYPE.NONE;
        state.sitesDirty = true;
      }
      worker.carrying = { type: GOODS.STONE };
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#c0c7cc', duration: 0.6 });
    }
  } else if (worker.workSub === 'till') {
    const curObj = map.objectType[i];
    if (
      (curObj === OBJECT_TYPE.NONE || isScenicDecor(curObj)) &&
      !state.buildingAt.has(i) &&
      !state.flagAt.has(i)
    ) {
      // Farmer prepared fresh plowed soil furrows with their pick (ready to be watered & sown!)
      map.objectType[i] = OBJECT_TYPE.WHEAT;
      map.objectStage[i] = 0;
      state.sitesDirty = true;
    }
  } else if (worker.workSub === 'water_sow' || worker.workSub === 'sow') {
    const curObj = map.objectType[i];
    if (
      (curObj === OBJECT_TYPE.NONE || isScenicDecor(curObj) || (curObj === OBJECT_TYPE.WHEAT && map.objectStage[i] === 0)) &&
      !state.buildingAt.has(i) &&
      !state.flagAt.has(i)
    ) {
      map.objectType[i] = OBJECT_TYPE.WHEAT;
      map.objectStage[i] = 1; // Watered & sown -> grows 1 -> 2 -> 3!
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#78d0ff', duration: 0.55 });
      state.sitesDirty = true;
    }
  } else if (worker.workSub === 'harvest') {
    if (map.objectType[i] === OBJECT_TYPE.WHEAT) {
      // Keep established farmland as fallow plowed furrows (stage 0) so nothing can be built on it!
      map.objectStage[i] = 0;
      worker.carrying = { type: GOODS.GRAIN };
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#f2ca4b', duration: 0.6 });
      state.sitesDirty = true;
    }
  } else if (worker.workSub === 'fish') {
    let caught = false;
    if (map.fishAmount && worker.fishWaterIdx >= 0 && map.fishAmount[worker.fishWaterIdx] > 0) {
      map.fishAmount[worker.fishWaterIdx]--;
      caught = true;
    } else if (map.fishAmount) {
      const nbs = getNeighbors(worker.targetX, worker.targetY, map.width, map.height);
      for (const nb of nbs) {
        const ni = map.idx(nb.x, nb.y);
        if (isWaterTerrain(map.terrain[ni]) && map.fishAmount[ni] > 0) {
          map.fishAmount[ni]--;
          caught = true;
          break;
        }
      }
    }
    if (caught) {
      worker.carrying = { type: GOODS.FISH };
      addEffect(state, 'spark', worker.targetX, worker.targetY, { color: '#78c9ff', duration: 0.6 });
    }
  } else if (worker.workSub === 'hunt') {
    worker.carrying = { type: GOODS.MEAT };
  }

  const flag = state.flags.get(bld.flagId);
  const rx = flag ? flag.x : bld.x;
  const ry = flag ? flag.y : bld.y;
  const backPath = findGridPath(state, worker.targetX, worker.targetY, rx, ry, {
    maxNodes: 250,
    allowEnemy: false,
    faction: bld.faction,
  });
  setSettlerPath(worker, backPath || [{ x: rx, y: ry }]);
  worker.state = 'outdoor_returning';
}

function moveGeologistToNextSpot(state, geo) {
  if (geo.prospectsLeft <= 0) {
    sendSettlerHome(state, geo);
    return;
  }
  const { map } = state;
  const flag = state.flags.get(geo.targetFlagId);
  const cx = flag ? flag.x : Math.round(geo.x);
  const cy = flag ? flag.y : Math.round(geo.y);

  // Pick a nearby un-prospected mountain tile (or land tile)
  const candidates = [];
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (!map.inBounds(x, y)) continue;
      if (gridDist(cx, cy, x, y) > 5.2) continue;
      const i = map.idx(x, y);
      if (map.owner[i] !== geo.faction) continue;
      if (state.buildingAt.has(i) || state.flagAt.has(i)) continue;
      if (map.signMineral[i] !== 0) continue;
      if (map.terrain[i] === TERRAIN.MOUNTAIN) {
        candidates.push({ x, y, prio: 1 });
      } else if (isPassableLand(map, x, y) && map.objectType[i] === OBJECT_TYPE.NONE) {
        candidates.push({ x, y, prio: 2 });
      }
    }
  }

  candidates.sort((a, b) => a.prio - b.prio || Math.random() - 0.5);
  const pick = candidates[0];
  if (!pick) {
    sendSettlerHome(state, geo);
    return;
  }

  const path = findGridPath(state, Math.round(geo.x), Math.round(geo.y), pick.x, pick.y, {
    maxNodes: 220,
    allowEnemy: false,
    faction: geo.faction,
  });
  if (!path) {
    sendSettlerHome(state, geo);
    return;
  }
  geo.targetX = pick.x;
  geo.targetY = pick.y;
  setSettlerPath(geo, path);
  geo.state = 'geologist_moving';
}

function finishProspectStep(state, geo) {
  const { map } = state;
  const i = map.idx(geo.targetX, geo.targetY);
  const mType = map.mineralType[i];
  const mAmt = map.mineralAmount[i];

  if (mType !== MINERAL.NONE && mAmt > 0) {
    const tier = mType === MINERAL.WATER ? 2 : getMineRichnessLevel(mAmt);
    map.signMineral[i] = mType;
    map.signSize[i] = tier;
    const tierStars = mType === MINERAL.WATER ? '' : tier === 3 ? ' ★★★' : tier === 2 ? ' ★★' : ' ★';
    geo.emote = '!';
    geo.emoteTimer = 2.0;
    addEffect(state, 'promote', geo.targetX, geo.targetY, {
      text:
        (mType === MINERAL.GOLD
          ? 'Gold'
          : mType === MINERAL.IRON
            ? 'Iron'
            : mType === MINERAL.COAL
              ? 'Coal'
              : mType === MINERAL.GRANITE
                ? 'Granite'
                : 'Water') + tierStars,
      color: mType === MINERAL.GOLD ? '#ffd94a' : mType === MINERAL.IRON ? '#e08b5c' : '#d4d9e0',
    });
    if (geo.faction === FACTION.PLAYER && mType !== MINERAL.WATER) {
      emitSound(state, 'geologist_found', geo.targetX, geo.targetY);
      emitSound(state, 'voice_eureka', geo.targetX, geo.targetY, true);
    }
  } else {
    map.signMineral[i] = 99; // Prospected empty marker
    map.signSize[i] = 1;
  }

  geo.prospectsLeft--;
  moveGeologistToNextSpot(state, geo);
}

function continueScouting(state, scout) {
  if (scout.scoutStepsLeft <= 0) {
    sendSettlerHome(state, scout);
    return;
  }
  const { map } = state;
  // Pick an unexplored or distant passable tile to reveal fog of war!
  let best = null;
  let bestScore = -Infinity;
  for (let tries = 0; tries < 25; tries++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 4 + Math.random() * 6;
    const tx = Math.round(scout.x + Math.cos(angle) * dist);
    const ty = Math.round(scout.y + Math.sin(angle) * dist);
    if (!map.inBounds(tx, ty) || !isPassableLand(map, tx, ty)) continue;
    const i = map.idx(tx, ty);
    const score = (map.explored[i] === 0 ? 20 : map.explored[i] === 1 ? 8 : 0) + Math.random() * 5;
    if (score > bestScore) {
      bestScore = score;
      best = { x: tx, y: ty };
    }
  }
  if (!best) {
    sendSettlerHome(state, scout);
    return;
  }
  const path = findGridPath(state, Math.round(scout.x), Math.round(scout.y), best.x, best.y, {
    maxNodes: 260,
    allowEnemy: true,
    faction: scout.faction,
  });
  if (!path) {
    sendSettlerHome(state, scout);
    return;
  }
  scout.scoutStepsLeft--;
  setSettlerPath(scout, path);
  scout.state = 'scouting_moving';
}

// =========================================================================
// COMBAT & CAPTURE (Classic Settlers II 1v1 Flag Duels!)
// =========================================================================

function checkStartDuel(state, attacker) {
  const target = state.buildings.get(attacker.targetBuildingId);
  if (!target || target.faction === attacker.faction) {
    // Already captured or destroyed — walk home
    sendSettlerHome(state, attacker);
    return;
  }

  // If another duel is currently active at this building, wait our turn (just like S2!)
  if (target.activeDefenderId && state.settlers.has(target.activeDefenderId)) {
    return;
  }

  // If building has NO defenders left, CAPTURE IT IMMEDIATELY!
  if (target.soldiers.length === 0) {
    captureBuilding(state, target, attacker);
    return;
  }

  // Pop strongest defender out to duel!
  target.soldiers.sort((a, b) => b.rank - a.rank);
  const defSol = target.soldiers.shift();
  const flag = state.flags.get(target.flagId);
  const fx = flag ? flag.x : target.x;
  const fy = flag ? flag.y : target.y;

  const defender = spawnSettler(state, 'soldier', target.faction, fx + 0.18, fy - 0.08, {
    homeBuildingId: target.id,
    state: 'fighting',
    rank: defSol.rank,
    hp: defSol.hp,
    maxHp: defSol.maxHp,
    combatTargetId: attacker.id,
    attackCooldown: 0.35,
  });

  attacker.x = fx - 0.18;
  attacker.y = fy + 0.08;
  attacker.state = 'fighting';
  attacker.combatTargetId = defender.id;
  attacker.attackCooldown = 0.25;
  target.activeDefenderId = defender.id;
}

function updateCombatDuel(state, fighter, dt) {
  const opponent = state.settlers.get(fighter.combatTargetId);
  if (!opponent) {
    // Opponent already fell!
    const target = state.buildings.get(fighter.targetBuildingId);
    if (fighter.targetBuildingId && target && target.faction !== fighter.faction) {
      fighter.state = 'waiting_to_fight';
      checkStartDuel(state, fighter);
    } else {
      // Defender returning inside
      const home = state.buildings.get(fighter.homeBuildingId);
      if (home && home.faction === fighter.faction) {
        home.activeDefenderId = null;
        fighter.state = 'defender_returning';
        setSettlerPath(fighter, [{ x: home.x, y: home.y }]);
      } else {
        sendSettlerHome(state, fighter);
      }
    }
    return;
  }

  fighter.attackCooldown -= dt;
  if (fighter.attackCooldown <= 0) {
    fighter.attackCooldown = 0.65 + Math.random() * 0.25;
    const fStats = SOLDIER_RANKS[fighter.rank];
    const oStats = SOLDIER_RANKS[opponent.rank];

    const roll = fStats.atk + Math.floor(Math.random() * 3) - Math.floor(oStats.def * 0.5);
    const dmg = Math.max(1, roll);
    opponent.hp -= dmg;
    opponent.hitFlash = 0.25;

    addEffect(state, 'clash', (fighter.x + opponent.x) * 0.5, (fighter.y + opponent.y) * 0.5, {
      duration: 0.35,
    });
    emitSound(state, 'sword_clash', fighter.x, fighter.y);

    if (opponent.hp <= 0) {
      // Opponent defeated!
      const oppHome = state.buildings.get(opponent.homeBuildingId);
      if (oppHome && oppHome.activeDefenderId === opponent.id) {
        oppHome.activeDefenderId = null;
      }
      state.settlers.delete(opponent.id);
      state.stats.battlesWon[fighter.faction]++;
      addEffect(state, 'smoke', opponent.x, opponent.y, { duration: 0.8, count: 3, color: '#ff8a8a' });

      fighter.combatTargetId = null;
      if (fighter.targetBuildingId) {
        fighter.state = 'waiting_to_fight';
        checkStartDuel(state, fighter);
      } else {
        // Defender won! Walk back inside
        const home = state.buildings.get(fighter.homeBuildingId);
        if (home) {
          home.activeDefenderId = null;
          fighter.state = 'defender_returning';
          setSettlerPath(fighter, [{ x: home.x, y: home.y }]);
        } else {
          state.settlers.delete(fighter.id);
        }
      }
    }
  }
}

function captureBuilding(state, bld, victor) {
  const oldFaction = bld.faction;
  const newFaction = victor.faction;
  const def = BUILDING_DEFS[bld.type];

  // Victory / Defeat if Headquarters is captured!
  if (bld.type === 'headquarters') {
    bld.faction = newFaction;
    bld.soldiers = [{ rank: victor.rank, hp: victor.hp, maxHp: victor.maxHp }];
    state.settlers.delete(victor.id);
    state.winner = newFaction;
    addEffect(state, 'promote', bld.x, bld.y, { text: 'VICTORY!', color: '#ffd94a', duration: 3.0 });
    emitSound(state, newFaction === FACTION.PLAYER ? 'victory' : 'defeat');
    pushNotification(
      state,
      newFaction === FACTION.PLAYER
        ? 'Veni, Vidi, Vici! You captured the Rival Headquarters and won the game!'
        : 'Defeat! Your Headquarters was conquered by the Rival Empire.',
      newFaction === FACTION.PLAYER ? 'success' : 'danger',
      bld.x,
      bld.y
    );
    return;
  }

  // Disconnect old enemy roads attached to this building's flag
  const flag = state.flags.get(bld.flagId);
  if (flag) {
    for (const rId of [...flag.roads]) {
      removeRoadInternal(state, rId, false);
    }
    flag.faction = newFaction;
    flag.goods = [];
  }

  bld.faction = newFaction;
  bld.activeDefenderId = null;
  bld.soldiers = [{ rank: victor.rank, hp: victor.hp, maxHp: victor.maxHp }];
  bld.soldiersOrdered = 0;
  bld.goldOrdered = 0;
  bld.goldAllowed = newFaction === FACTION.PLAYER ? !!state.policies.military.defaultGoldAllowed : true;
  state.settlers.delete(victor.id);

  addEffect(state, 'promote', bld.x, bld.y, {
    text: 'Captured!',
    color: newFaction === FACTION.PLAYER ? '#6cb0ff' : '#ff7a7a',
    duration: 2.0,
  });

  if (newFaction === FACTION.PLAYER) {
    emitSound(state, 'capture', bld.x, bld.y);
    pushNotification(state, `You captured an enemy ${def.name}! Connect it to your road network.`, 'success', bld.x, bld.y);
  } else if (oldFaction === FACTION.PLAYER) {
    emitSound(state, 'alarm', bld.x, bld.y);
    pushNotification(state, `Your ${def.name} was captured by the Rival Empire!`, 'danger', bld.x, bld.y);
  }

  state.bordersDirty = true;
  state.visionDirty = true;
  state.sitesDirty = true;
}

// =========================================================================
// LIVING WILDLIFE ECOSYSTEM (Deer, Rabbits, Foxes, Boars, Sheep, Frogs,
// Ducks, Swans, Butterflies, Woodland Birds, Coastal Seagulls & Eagles)
// =========================================================================

function spawnInitialWildlife(state) {
  const { map } = state;
  const animals = [];

  const isLushLand = (x, y) => {
    if (!map.inBounds(x, y)) return false;
    const t = map.terrain[map.idx(x, y)];
    return t === TERRAIN.GRASS || t === TERRAIN.MEADOW || t === TERRAIN.HIGHLAND || t === TERRAIN.DRYLAND;
  };
  const isCoastalWater = (x, y) => map.inBounds(x, y) && map.terrain[map.idx(x, y)] === TERRAIN.WATER;

  const pushAnimal = (kind, x, y, extra = {}) => {
    const isFlyer = kind === 'bird' || kind === 'seagull' || kind === 'eagle';
    animals.push({
      id: allocId(state),
      kind,
      x,
      y,
      homeX: x,
      homeY: y,
      tx: x,
      ty: y,
      vx: 0,
      vy: 0,
      facing: Math.random() < 0.5 ? 1 : -1,
      state: isFlyer ? 'flying' : 'idle',
      timer: Math.random() * 3,
      phase: Math.random() * Math.PI * 2,
      altitude: kind === 'eagle' ? 88 + Math.random() * 28 : kind === 'seagull' ? 68 + Math.random() * 22 : kind === 'bird' ? 56 + Math.random() * 24 : 0,
      isStag: kind === 'deer' && Math.random() < 0.45,
      colorVariant: Math.floor(Math.random() * 3),
      ...extra,
    });
  };

  // Guarantee rich lively wildlife right around the player's starting valley & coast!
  const ps = map.playerStart;
  const starterOrder = ['deer', 'rabbit', 'fox', 'sheep', 'butterfly', 'deer', 'boar', 'rabbit', 'sheep', 'butterfly', 'fox', 'deer'];
  for (let tries = 0; tries < 140 && animals.length < 14; tries++) {
    const x = ps.x + Math.round((Math.random() - 0.5) * 20);
    const y = ps.y + Math.round((Math.random() - 0.5) * 20);
    if (gridDist(x, y, ps.x, ps.y) < 3.5) continue;
    if (!map.inBounds(x, y)) continue;
    const t = map.terrain[map.idx(x, y)];
    if (isLushLand(x, y)) {
      pushAnimal(starterOrder[animals.length % starterOrder.length], x, y);
    } else if (t === TERRAIN.SWAMP) {
      pushAnimal('frog', x, y);
    } else if (isCoastalWater(x, y)) {
      pushAnimal(Math.random() < 0.65 ? 'duck' : 'swan', x, y);
    }
  }

  // Populate biome-appropriate wildlife across the entire large island
  const targetTotal = Math.min(175, Math.round((map.width * map.height) / 68));
  for (let tries = 0; tries < targetTotal * 4 && animals.length < targetTotal; tries++) {
    const x = 4 + Math.floor(Math.random() * (map.width - 8));
    const y = 4 + Math.floor(Math.random() * (map.height - 8));
    const t = map.terrain[map.idx(x, y)];
    if (t === TERRAIN.GRASS || t === TERRAIN.MEADOW) {
      const r = Math.random();
      const kind =
        r < 0.25 ? 'deer' : r < 0.48 ? 'rabbit' : r < 0.64 ? 'fox' : r < 0.78 ? 'sheep' : r < 0.88 ? 'boar' : 'butterfly';
      pushAnimal(kind, x, y);
    } else if (t === TERRAIN.HIGHLAND) {
      const r = Math.random();
      pushAnimal(r < 0.35 ? 'sheep' : r < 0.65 ? 'boar' : r < 0.85 ? 'deer' : 'fox', x, y);
    } else if (t === TERRAIN.DRYLAND || t === TERRAIN.DESERT) {
      if (Math.random() < 0.45) {
        pushAnimal(Math.random() < 0.55 ? 'fox' : 'rabbit', x, y);
      }
    } else if (t === TERRAIN.SWAMP) {
      pushAnimal(Math.random() < 0.72 ? 'frog' : 'boar', x, y);
    } else if (t === TERRAIN.SNOW) {
      if (Math.random() < 0.4) {
        pushAnimal(Math.random() < 0.5 ? 'fox' : 'deer', x, y);
      }
    } else if (t === TERRAIN.WATER && Math.random() < 0.22) {
      pushAnimal(Math.random() < 0.68 ? 'duck' : 'swan', x, y);
    }
  }

  // Spawn soaring flocks of woodland birds, coastal seagulls & mountain eagles!
  const flockCount = Math.max(7, Math.round(map.width / 12));
  for (let f = 0; f < flockCount; f++) {
    const fx = 8 + Math.random() * (map.width - 16);
    const fy = 8 + Math.random() * (map.height - 16);
    const angle = Math.random() * Math.PI * 2;
    const t = map.terrain[map.idx(Math.round(fx), Math.round(fy))];
    const kind = isWaterTerrain(t) || t === TERRAIN.SAND ? 'seagull' : t === TERRAIN.MOUNTAIN || t === TERRAIN.HIGHLAND || t === TERRAIN.SNOW ? 'eagle' : 'bird';
    const count = kind === 'eagle' ? 1 : 2 + Math.floor(Math.random() * 2);
    const spd = kind === 'eagle' ? 2.4 : kind === 'seagull' ? 2.1 : 1.9;
    for (let k = 0; k < count; k++) {
      pushAnimal(kind, fx + k * 0.75, fy + (k % 2) * 0.6, {
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * (spd * 0.72),
        facing: Math.cos(angle) >= 0 ? 1 : -1,
        state: 'flying',
        phase: k * 1.15,
      });
    }
  }

  state.wildlife = animals;
}

function updateWildlife(state, dt) {
  const { map } = state;
  if (!state.wildlife) return;

  for (const a of state.wildlife) {
    const isFlyer = a.kind === 'bird' || a.kind === 'seagull' || a.kind === 'eagle';
    a.phase += dt * (a.kind === 'butterfly' ? 9 : a.kind === 'eagle' ? 4.2 : isFlyer ? 7 : a.kind === 'frog' ? 8 : 5);

    if (isFlyer) {
      // Gentle soaring arcs across the island
      const turnRate = a.kind === 'eagle' ? 0.18 : 0.28;
      const turn = Math.sin(state.time * 0.25 + a.id) * turnRate * dt;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const nvx = a.vx * cos - a.vy * sin;
      const nvy = a.vx * sin + a.vy * cos;
      a.vx = nvx;
      a.vy = nvy;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      // Softly steer back inward near map edges
      if (a.x < 4) a.vx = Math.abs(a.vx);
      if (a.x > map.width - 5) a.vx = -Math.abs(a.vx);
      if (a.y < 4) a.vy = Math.abs(a.vy);
      if (a.y > map.height - 5) a.vy = -Math.abs(a.vy);
      a.facing = a.vx >= 0 ? 1 : -1;
      continue;
    }

    if (a.kind === 'butterfly') {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.timer = 1.5 + Math.random() * 2.5;
        const ang = Math.random() * Math.PI * 2;
        const dist = 1.2 + Math.random() * 2.8;
        a.tx = Math.max(3, Math.min(map.width - 4, a.homeX + Math.cos(ang) * dist));
        a.ty = Math.max(3, Math.min(map.height - 4, a.homeY + Math.sin(ang) * dist));
      }
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.08) {
        a.x += (dx / d) * 0.85 * dt;
        a.y += (dy / d) * 0.85 * dt;
        a.facing = dx >= 0 ? 1 : -1;
      }
      continue;
    }

    // Ground & water animals: deer, rabbit, fox, boar, sheep, frog, duck, swan
    if (a.state === 'fallen') {
      a.fallenTimer = (a.fallenTimer ?? 15) - dt;
      if (a.fallenTimer <= 0 && (!a.huntedBy || !state.settlers.has(a.huntedBy))) {
        const idx = state.wildlife.indexOf(a);
        if (idx !== -1) state.wildlife.splice(idx, 1);
      }
      continue;
    }

    if (a.state === 'moving') {
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const d = Math.hypot(dx, dy);
      const spd =
        a.kind === 'rabbit'
          ? 1.55
          : a.kind === 'fox'
            ? 1.45
            : a.kind === 'deer'
              ? 1.15
              : a.kind === 'boar'
                ? 1.05
                : a.kind === 'frog'
                  ? 0.9
                  : a.kind === 'sheep'
                    ? 0.58
                    : 0.62;
      if (d < 0.08) {
        a.x = a.tx;
        a.y = a.ty;
        a.state = (a.kind === 'deer' || a.kind === 'sheep' || a.kind === 'boar') && Math.random() < 0.65 ? 'grazing' : 'idle';
        a.timer = 2.0 + Math.random() * 4.5;
      } else {
        a.x += (dx / d) * spd * dt;
        a.y += (dy / d) * spd * dt;
        a.facing = dx >= 0 ? 1 : -1;
      }
    } else {
      a.timer -= dt;
      if (a.timer <= 0) {
        // Pick a nearby valid destination tile!
        let picked = false;
        for (let tries = 0; tries < 8; tries++) {
          const ang = Math.random() * Math.PI * 2;
          const isWaterBird = a.kind === 'duck' || a.kind === 'swan';
          const dist = isWaterBird || a.kind === 'frog' ? 1.2 + Math.random() * 2.5 : 1.5 + Math.random() * 4.2;
          const nx = Math.max(3, Math.min(map.width - 4, a.x + Math.cos(ang) * dist));
          const ny = Math.max(3, Math.min(map.height - 4, a.y + Math.sin(ang) * dist));
          const gx = Math.round(nx);
          const gy = Math.round(ny);
          const idx = map.idx(gx, gy);
          const t = map.terrain[idx];
          if (isWaterBird) {
            if (t === TERRAIN.WATER) {
              a.tx = nx; a.ty = ny; a.state = 'moving'; picked = true; break;
            }
          } else if (a.kind === 'frog') {
            if ((t === TERRAIN.SWAMP || t === TERRAIN.GRASS) && !state.buildingAt.has(idx)) {
              a.tx = nx; a.ty = ny; a.state = 'moving'; picked = true; break;
            }
          } else {
            if (
              (t === TERRAIN.GRASS || t === TERRAIN.MEADOW || t === TERRAIN.HIGHLAND || t === TERRAIN.DRYLAND || (a.kind === 'fox' && (t === TERRAIN.DESERT || t === TERRAIN.SNOW))) &&
              !state.buildingAt.has(idx)
            ) {
              a.tx = nx; a.ty = ny; a.state = 'moving'; picked = true; break;
            }
          }
        }
        if (!picked) a.timer = 1.5 + Math.random() * 2;
      }
    }
  }

  // Natural woodland ecology: gently repopulate huntable game (deer, rabbits, foxes, boars) in forests over time!
  state.wildlifeSpawnTimer = (state.wildlifeSpawnTimer || 0) + dt;
  if (state.wildlifeSpawnTimer >= 8.5) {
    state.wildlifeSpawnTimer = 0;
    let gameCount = 0;
    for (const a of state.wildlife) {
      if ((a.kind === 'deer' || a.kind === 'rabbit' || a.kind === 'fox' || a.kind === 'boar') && a.state !== 'fallen') {
        gameCount++;
      }
    }
    const maxGame = Math.max(24, Math.min(95, Math.round((map.width * map.height) / 100)));
    if (gameCount < maxGame) {
      for (let tries = 0; tries < 35; tries++) {
        const x = 4 + Math.floor(Math.random() * (map.width - 8));
        const y = 4 + Math.floor(Math.random() * (map.height - 8));
        const idx = map.idx(x, y);
        const t = map.terrain[idx];
        if ((t !== TERRAIN.GRASS && t !== TERRAIN.MEADOW && t !== TERRAIN.HIGHLAND) || state.buildingAt.has(idx) || state.flagAt.has(idx)) continue;
        const nbs = getNeighbors(x, y, map.width, map.height);
        if (!nbs.some((nb) => isTree(map.objectType[map.idx(nb.x, nb.y)]))) continue;
        let nearBld = false;
        for (const b of state.buildings.values()) {
          if (gridDist(x, y, b.x, b.y) < 4.2) { nearBld = true; break; }
        }
        if (nearBld) continue;
        const r = Math.random();
        const kind = r < 0.36 ? 'deer' : r < 0.66 ? 'rabbit' : r < 0.84 ? 'fox' : 'boar';
        state.wildlife.push({
          id: allocId(state),
          kind,
          x,
          y,
          homeX: x,
          homeY: y,
          tx: x,
          ty: y,
          vx: 0,
          vy: 0,
          facing: Math.random() < 0.5 ? 1 : -1,
          state: 'idle',
          timer: 1.5 + Math.random() * 2.5,
          phase: Math.random() * Math.PI * 2,
          altitude: 0,
          isStag: kind === 'deer' && Math.random() < 0.45,
          colorVariant: Math.floor(Math.random() * 3),
        });
        break;
      }
    }
  }
}

// =========================================================================
// SERIALIZATION (Save / Load to localStorage)
// =========================================================================

export function serializeState(state) {
  return JSON.stringify({
    scenario: state.scenario,
    time: state.time,
    nextId: state.nextId,
    winner: state.winner,
    stats: state.stats,
    policies: state.policies,
    map: {
      elevation: Array.from(state.map.elevation),
      terrain: Array.from(state.map.terrain),
      objectType: Array.from(state.map.objectType),
      objectStage: Array.from(state.map.objectStage),
      mineralType: Array.from(state.map.mineralType),
      mineralAmount: Array.from(state.map.mineralAmount),
      fishAmount: Array.from(state.map.fishAmount || []),
      signMineral: Array.from(state.map.signMineral),
      signSize: Array.from(state.map.signSize),
      owner: Array.from(state.map.owner),
      explored: Array.from(state.map.explored),
    },
    flags: [...state.flags.values()].map((f) => ({ ...f, roads: [...f.roads] })),
    roads: [...state.roads.values()],
    buildings: [...state.buildings.values()],
    settlers: [...state.settlers.values()],
    wildlife: state.wildlife || [],
  });
}

export function deserializeState(jsonStr) {
  const data = JSON.parse(jsonStr);
  const state = createGameState(data.scenario);
  state.time = data.time;
  state.nextId = data.nextId;
  state.winner = data.winner;
  state.stats = data.stats;
  if (data.policies) state.policies = data.policies;

  state.map.elevation.set(data.map.elevation);
  state.map.terrain.set(data.map.terrain);
  state.map.objectType.set(data.map.objectType);
  state.map.objectStage.set(data.map.objectStage);
  state.map.mineralType.set(data.map.mineralType);
  state.map.mineralAmount.set(data.map.mineralAmount);
  if (data.map.fishAmount && state.map.fishAmount) {
    state.map.fishAmount.set(data.map.fishAmount);
  }
  state.map.signMineral.set(data.map.signMineral);
  state.map.signSize.set(data.map.signSize);
  state.map.owner.set(data.map.owner);
  state.map.explored.set(data.map.explored);

  state.flags.clear();
  state.roads.clear();
  state.buildings.clear();
  state.settlers.clear();
  state.flagAt.clear();
  state.buildingAt.clear();
  state.roadVertexCount.clear();
  state.roadEdgeSet.clear();

  for (const f of data.flags) {
    f.roads = new Set(f.roads);
    state.flags.set(f.id, f);
    state.flagAt.set(state.map.idx(f.x, f.y), f.id);
  }
  for (const r of data.roads) {
    state.roads.set(r.id, r);
    for (let k = 1; k < r.path.length - 1; k++) {
      const pi = state.map.idx(r.path[k].x, r.path[k].y);
      state.roadVertexCount.set(pi, (state.roadVertexCount.get(pi) || 0) + 1);
    }
    for (let k = 0; k < r.path.length - 1; k++) {
      const a = state.map.idx(r.path[k].x, r.path[k].y);
      const b = state.map.idx(r.path[k + 1].x, r.path[k + 1].y);
      state.roadEdgeSet.add(edgeKey(a, b));
    }
  }
  for (const b of data.buildings) {
    const bDef = BUILDING_DEFS[b.type];
    if (b.targetSoldiers === undefined && bDef?.isMilitary && b.type !== 'headquarters') {
      b.targetSoldiers = b.faction === FACTION.PLAYER ? 1 : bDef.maxSoldiers;
    }
    if (b.type === 'headquarters' && !b.adults) {
      b.adults = { male: 14, female: 14 };
    }
    if (bDef?.isHousing && !b.residents) {
      b.residents = { maleId: null, femaleId: null, malePresent: false, femalePresent: false };
      b.childrenIds = b.childrenIds || [];
    }
    if (bDef?.isSchool && !Array.isArray(b.students)) {
      b.students = [];
    }
    if (!Array.isArray(b.toolQueue)) b.toolQueue = [];
    state.buildings.set(b.id, b);
    state.buildingAt.set(state.map.idx(b.x, b.y), b.id);
  }
  for (const s of data.settlers) {
    state.settlers.set(s.id, s);
  }
  if (Array.isArray(data.wildlife) && data.wildlife.length > 0) {
    state.wildlife = data.wildlife;
  }

  recomputeBorders(state);
  recomputeVision(state);
  recomputeSiteCache(state, FACTION.PLAYER);
  return state;
}
