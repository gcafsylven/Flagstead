import { getNeighbors, gridDist, OBJECT_TYPE } from './constants.js';
import { isPassableLand, isTileUnderBuilding, isTree, isWaterTerrain } from './mapGen.js';

// Min-heap priority queue for fast A* and Dijkstra
class MinHeap {
  constructor() {
    this.items = [];
  }
  push(node, priority) {
    this.items.push({ node, priority });
    this._bubbleUp(this.items.length - 1);
  }
  pop() {
    if (this.items.length === 0) return null;
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this._sinkDown(0);
    }
    return top.node;
  }
  get size() {
    return this.items.length;
  }
  _bubbleUp(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].priority <= this.items[i].priority) break;
      [this.items[p], this.items[i]] = [this.items[i], this.items[p]];
      i = p;
    }
  }
  _sinkDown(i) {
    const n = this.items.length;
    while (true) {
      let smallest = i;
      const l = i * 2 + 1;
      const r = i * 2 + 2;
      if (l < n && this.items[l].priority < this.items[smallest].priority) smallest = l;
      if (r < n && this.items[r].priority < this.items[smallest].priority) smallest = r;
      if (smallest === i) break;
      [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
      i = smallest;
    }
  }
}

// Find a valid road path on the hex grid between two points (used when building roads)
export function findRoadPath(state, startX, startY, endX, endY, faction, maxSteps = 40) {
  const { map } = state;
  const startIdx = map.idx(startX, startY);
  const endIdx = map.idx(endX, endY);
  if (startIdx === endIdx) return null;

  const open = new MinHeap();
  const gScore = new Map();
  const cameFrom = new Map();

  gScore.set(startIdx, 0);
  open.push(startIdx, gridDist(startX, startY, endX, endY));

  while (open.size > 0) {
    const curr = open.pop();
    if (curr === endIdx) {
      // Reconstruct path of {x, y}
      const path = [];
      let c = curr;
      while (c !== undefined) {
        path.push({ x: c % map.width, y: Math.floor(c / map.width) });
        c = cameFrom.get(c);
      }
      path.reverse();
      return path;
    }

    const currG = gScore.get(curr);
    if (currG > maxSteps) continue;

    const cx = curr % map.width;
    const cy = Math.floor(curr / map.width);
    const nbs = getNeighbors(cx, cy, map.width, map.height);

    for (const nb of nbs) {
      const ni = map.idx(nb.x, nb.y);
      if (ni !== endIdx) {
        if (map.owner[ni] !== faction) continue;
        if (!isPassableLand(map, nb.x, nb.y)) continue;
        if (state.buildingAt.has(ni)) continue;
        if (isTileUnderBuilding(state, nb.x, nb.y)) continue; // Never route roads behind/under building footprints!
        if (state.flagAt.has(ni)) continue; // Roads connect flag-to-flag, don't pass through intermediate flags
        if (state.roadVertexCount.get(ni) > 0) continue; // Don't cross existing roads without a flag
        const obj = map.objectType[ni];
        if (isTree(obj) || obj === OBJECT_TYPE.GRANITE || obj === OBJECT_TYPE.WHEAT) continue;
      } else {
        // Endpoint can be an existing flag or valid land for a new flag
        if (map.owner[ni] !== faction) continue;
        if (!isPassableLand(map, nb.x, nb.y)) continue;
        if (state.buildingAt.has(ni)) continue;
        if (!state.flagAt.has(ni) && isTileUnderBuilding(state, nb.x, nb.y)) continue;
        if (map.objectType[ni] === OBJECT_TYPE.WHEAT) continue;
      }

      // Slope penalty (prefer flatter roads, just like S2)
      const slope = Math.abs(map.elevation[ni] - map.elevation[curr]);
      if (slope > 3.2) continue;
      const stepCost = 1 + slope * 0.35;
      const tentativeG = currG + stepCost;

      if (tentativeG < (gScore.get(ni) ?? Infinity)) {
        cameFrom.set(ni, curr);
        gScore.set(ni, tentativeG);
        open.push(ni, tentativeG + gridDist(nb.x, nb.y, endX, endY));
      }
    }
  }
  return null;
}

// Find shortest path across the FLAG & ROAD GRAPH (used by goods routing, workers, builders, soldiers!)
// Returns { flags: [flagId, ...], roads: [roadId, ...], cost } or null
export function findFlagPath(state, startFlagId, targetFlagId, faction) {
  if (startFlagId === targetFlagId) {
    return { flags: [startFlagId], roads: [], cost: 0 };
  }
  const startFlag = state.flags.get(startFlagId);
  const targetFlag = state.flags.get(targetFlagId);
  if (!startFlag || !targetFlag) return null;

  const open = new MinHeap();
  const gScore = new Map();
  const prev = new Map(); // flagId -> { fromFlagId, roadId }

  gScore.set(startFlagId, 0);
  open.push(startFlagId, gridDist(startFlag.x, startFlag.y, targetFlag.x, targetFlag.y));

  while (open.size > 0) {
    const currId = open.pop();
    if (currId === targetFlagId) {
      const flags = [];
      const roads = [];
      let c = currId;
      while (c !== undefined) {
        flags.push(c);
        const p = prev.get(c);
        if (p) {
          roads.push(p.roadId);
          c = p.fromFlagId;
        } else {
          break;
        }
      }
      flags.reverse();
      roads.reverse();
      return { flags, roads, cost: gScore.get(targetFlagId) };
    }

    const currFlag = state.flags.get(currId);
    if (!currFlag) continue;
    const currG = gScore.get(currId);

    for (const roadId of currFlag.roads) {
      const road = state.roads.get(roadId);
      if (!road || road.faction !== faction) continue;
      const nextId = road.flagA === currId ? road.flagB : road.flagA;
      const nextFlag = state.flags.get(nextId);
      if (!nextFlag || nextFlag.faction !== faction) continue;

      // Slight penalty for congested flags or roads without a carrier yet
      const congestionPenalty = nextFlag.goods.length >= 6 ? 6 : nextFlag.goods.length * 0.4;
      const carrierPenalty = road.carrierId ? 0 : 2.5;
      const edgeCost = road.path.length + congestionPenalty + carrierPenalty;
      const tentativeG = currG + edgeCost;

      if (tentativeG < (gScore.get(nextId) ?? Infinity)) {
        gScore.set(nextId, tentativeG);
        prev.set(nextId, { fromFlagId: currId, roadId });
        open.push(nextId, tentativeG + gridDist(nextFlag.x, nextFlag.y, targetFlag.x, targetFlag.y));
      }
    }
  }
  return null;
}

// Find off-road walking path on the hex grid (for Woodcutters, Quarriers, Farmers, Geologists, Scouts, Attacking Soldiers)
export function findGridPath(state, startX, startY, endX, endY, opts = {}) {
  const { map } = state;
  const maxNodes = opts.maxNodes || 450;
  const allowEnemy = opts.allowEnemy ?? true;
  const faction = opts.faction;
  const startIdx = map.idx(startX, startY);
  const endIdx = map.idx(endX, endY);
  if (startIdx === endIdx) return [{ x: startX, y: startY }];

  const open = new MinHeap();
  const gScore = new Map();
  const cameFrom = new Map();
  gScore.set(startIdx, 0);
  open.push(startIdx, gridDist(startX, startY, endX, endY));

  let visited = 0;
  while (open.size > 0 && visited < maxNodes) {
    const curr = open.pop();
    visited++;

    if (curr === endIdx) {
      const path = [];
      let c = curr;
      while (c !== undefined) {
        path.push({ x: c % map.width, y: Math.floor(c / map.width) });
        c = cameFrom.get(c);
      }
      path.reverse();
      return path;
    }

    const cx = curr % map.width;
    const cy = Math.floor(curr / map.width);
    const currG = gScore.get(curr);
    const nbs = getNeighbors(cx, cy, map.width, map.height);

    for (const nb of nbs) {
      const ni = map.idx(nb.x, nb.y);
      if (ni !== endIdx) {
        if (!isPassableLand(map, nb.x, nb.y)) continue;
        if (!allowEnemy && faction !== undefined && map.owner[ni] !== faction && map.owner[ni] !== -1) continue;
        if (state.buildingAt.has(ni)) continue;
      } else {
        if (isWaterTerrain(map.terrain[ni])) continue;
      }

      const slope = Math.abs(map.elevation[ni] - map.elevation[curr]);
      const stepCost = 1 + slope * 0.25 + (state.roadVertexCount.get(ni) > 0 ? -0.2 : 0);
      const tentativeG = currG + Math.max(0.5, stepCost);

      if (tentativeG < (gScore.get(ni) ?? Infinity)) {
        cameFrom.set(ni, curr);
        gScore.set(ni, tentativeG);
        open.push(ni, tentativeG + gridDist(nb.x, nb.y, endX, endY));
      }
    }
  }
  return null;
}

// Convert a flag path into concrete vertex waypoints along the road segments
export function expandFlagPathToWaypoints(state, flagPath) {
  if (!flagPath || flagPath.flags.length === 0) return [];
  const waypoints = [];
  const firstFlag = state.flags.get(flagPath.flags[0]);
  if (!firstFlag) return [];
  waypoints.push({ x: firstFlag.x, y: firstFlag.y });

  for (let i = 0; i < flagPath.roads.length; i++) {
    const road = state.roads.get(flagPath.roads[i]);
    const fromId = flagPath.flags[i];
    if (!road) continue;
    const pts = road.flagA === fromId ? road.path : [...road.path].reverse();
    for (let j = 1; j < pts.length; j++) {
      waypoints.push({ x: pts[j].x, y: pts[j].y });
    }
  }
  return waypoints;
}
