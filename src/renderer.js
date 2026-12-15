import {
  ELEV_SCALE,
  FACTION,
  FACTION_INFO,
  OBJECT_TYPE,
  SITE_TYPE,
  TERRAIN,
  TILE_H,
  TILE_W,
  getMineRichnessLevel,
  getNeighbors,
  gridToWorld,
} from './constants.js';
import { isTree, isWaterTerrain } from './mapGen.js';
import {
  drawBuilding,
  drawBush,
  drawFlag,
  drawGranite,
  drawNatureDecor,
  drawProspectSign,
  drawSettler,
  drawSiteIndicator,
  drawTree,
  drawWaterFish,
  drawWheat,
  drawWildlife,
} from './sprites.js?v=12';

// Base RGB colors for each biome terrain type (rich natural Settlers II palette)
const TERRAIN_RGB = {
  [TERRAIN.WATER]:      [44, 126, 184],
  [TERRAIN.DEEP_WATER]: [22, 72, 132],
  [TERRAIN.SAND]:       [216, 196, 138],
  [TERRAIN.GRASS]:      [96, 152, 64],
  [TERRAIN.MEADOW]:     [116, 170, 72],
  [TERRAIN.MOUNTAIN]:   [134, 126, 118],
  [TERRAIN.SNOW]:       [236, 242, 248],
  [TERRAIN.SWAMP]:      [72, 102, 68],
  [TERRAIN.DESERT]:     [222, 188, 114],
  [TERRAIN.DRYLAND]:    [164, 150, 90],
  [TERRAIN.HIGHLAND]:   [82, 124, 68],
};

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export function getInterpolatedWorldPos(map, fx, fy) {
  const x0 = Math.max(0, Math.min(map.width - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(map.height - 1, Math.floor(fy)));
  const x1 = Math.min(map.width - 1, x0 + 1);
  const y1 = Math.min(map.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const e00 = map.elevation[map.idx(x0, y0)];
  const e10 = map.elevation[map.idx(x1, y0)];
  const e01 = map.elevation[map.idx(x0, y1)];
  const e11 = map.elevation[map.idx(x1, y1)];
  const elev = (e00 * (1 - tx) + e10 * tx) * (1 - ty) + (e01 * (1 - tx) + e11 * tx) * ty;

  // Interpolate odd-row horizontal stagger smoothly
  const rowShift0 = (y0 & 1) * 0.5;
  const rowShift1 = (y1 & 1) * 0.5;
  const rowShift = rowShift0 * (1 - ty) + rowShift1 * ty;

  return {
    wx: (fx + rowShift) * TILE_W,
    wy: fy * TILE_H - elev * ELEV_SCALE,
  };
}

export function worldToScreen(camera, wx, wy, canvasW, canvasH) {
  return {
    sx: (wx - camera.x) * camera.zoom + canvasW * 0.5,
    sy: (wy - camera.y) * camera.zoom + canvasH * 0.5,
  };
}

export function screenToWorld(camera, sx, sy, canvasW, canvasH) {
  return {
    wx: (sx - canvasW * 0.5) / camera.zoom + camera.x,
    wy: (sy - canvasH * 0.5) / camera.zoom + camera.y,
  };
}

// Accurate vertex & monumental-building picking accounting for terrain elevation!
export function pickVertex(state, camera, sx, sy, canvasW, canvasH) {
  const { map } = state;
  const { wx, wy } = screenToWorld(camera, sx, sy, canvasW, canvasH);

  const approxY = Math.round(wy / TILE_H);
  const approxX = Math.round(wx / TILE_W);

  let best = null;
  let bestScore = (TILE_W * 0.64) ** 2;

  const minY = Math.max(0, approxY - 3);
  const maxY = Math.min(map.height - 1, approxY + 6);
  const minX = Math.max(0, approxX - 4);
  const maxX = Math.min(map.width - 1, approxX + 4);

  // First check exact vertices & flags (so entrance flags right in front of buildings stay crisp & clickable!)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = map.idx(x, y);
      const pos = gridToWorld(x, y, map.elevation[i]);
      const hasFlag = state.flagAt.has(i);
      const targetY = hasFlag ? pos.wy - 8 : pos.wy;
      const dx = wx - pos.wx;
      const dy = wy - targetY;
      const dSq = dx * dx + dy * dy * (hasFlag ? 1.15 : 1.45) - (hasFlag ? 120 : 0);
      if (dSq < bestScore) {
        bestScore = dSq;
        best = { x, y, idx: i };
      }
    }
  }

  // If click wasn't directly on a flag/vertex, also check monumental building silhouettes!
  if (!best || !state.flagAt.has(best.idx)) {
    let bldBest = best;
    let bldScore = best ? bestScore : (TILE_W * 1.38) ** 2;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = map.idx(x, y);
        if (!state.buildingAt.has(i)) continue;
        const pos = gridToWorld(x, y, map.elevation[i]);
        const dx = wx - (pos.wx - 10);
        const dy = wy - (pos.wy - 42);
        const dSq = dx * dx * 0.72 + dy * dy * 0.85;
        if (dSq < bldScore && dSq < (TILE_W * 1.35) ** 2) {
          bldScore = dSq;
          bldBest = { x, y, idx: i };
        }
      }
    }
    best = bldBest;
  }

  return best;
}

export function renderWorld(ctx, state, camera, uiState, canvasW, canvasH) {
  const { map } = state;
  const time = state.time;

  // Clear deep ocean backdrop
  ctx.fillStyle = '#18426b';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.translate(canvasW * 0.5, canvasH * 0.5);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Visible world bounds for culling
  const halfW = (canvasW * 0.5) / camera.zoom + TILE_W * 2;
  const halfH = (canvasH * 0.5) / camera.zoom + TILE_H * 5;
  const minWx = camera.x - halfW;
  const maxWx = camera.x + halfW;
  const minWy = camera.y - halfH;
  const maxWy = camera.y + halfH;

  const startX = Math.max(0, Math.floor(minWx / TILE_W) - 2);
  const endX = Math.min(map.width - 2, Math.ceil(maxWx / TILE_W) + 2);
  const startY = Math.max(0, Math.floor(minWy / TILE_H) - 2);
  const endY = Math.min(map.height - 2, Math.ceil((maxWy + 14 * ELEV_SCALE) / TILE_H) + 3);

  // 1. RENDER SUNLIT TRIANGULAR TERRAIN MESH (Classic Settlers II Gouraud Relief!)
  for (let y = startY; y <= endY; y++) {
    const isOdd = (y & 1) === 1;
    for (let x = startX; x <= endX; x++) {
      if (!isOdd) {
        // Downward triangle: (x,y), (x+1,y), (x,y+1)
        drawTerrainTriangle(ctx, state, x, y, x + 1, y, x, y + 1, time);
        // Upward triangle: (x+1,y), (x+1,y+1), (x,y+1)
        drawTerrainTriangle(ctx, state, x + 1, y, x + 1, y + 1, x, y + 1, time);
      } else {
        // Downward triangle: (x,y), (x+1,y), (x+1,y+1)
        drawTerrainTriangle(ctx, state, x, y, x + 1, y, x + 1, y + 1, time);
        // Upward triangle: (x,y), (x+1,y+1), (x,y+1)
        drawTerrainTriangle(ctx, state, x, y, x + 1, y + 1, x, y + 1, time);
      }
    }
  }

  // 2. RENDER TERRITORY BORDER STONES & FRONTIER LINE
  renderTerritoryBorders(ctx, state, startX, endX + 1, startY, endY + 1);

  // 3. RENDER ROADS (Dirt & Upgraded Cobblestone)
  renderRoads(ctx, state);

  // 4. RENDER INTERACTIVE ROAD BUILDING PREVIEW
  if (uiState.roadMode && uiState.roadPreviewPath && uiState.roadPreviewPath.length >= 2) {
    renderRoadPreview(ctx, state, uiState.roadPreviewPath, uiState.roadPreviewValid);
  }

  // 5. RENDER BUILD SITE INDICATORS (when toggled on)
  if (uiState.showSites) {
    for (let y = startY; y <= endY + 1; y++) {
      for (let x = startX; x <= endX + 1; x++) {
        if (!map.inBounds(x, y)) continue;
        const i = map.idx(x, y);
        const site = map.siteCache[i];
        if (site === SITE_TYPE.NONE) continue;
        // Always show flag dots on roads (so splitting roads is obvious), hide open grass dots when zoomed far out
        const onRoad = (state.roadVertexCount.get(i) || 0) > 0;
        if (site === SITE_TYPE.FLAG && !onRoad && camera.zoom < 0.72) continue;
        const pos = gridToWorld(x, y, map.elevation[i]);
        const isHov = uiState.hoverVertex && uiState.hoverVertex.x === x && uiState.hoverVertex.y === y;
        const mineRichness = site === SITE_TYPE.MINE ? getMineRichnessLevel(map.mineralAmount[i]) : 0;
        drawSiteIndicator(ctx, pos.wx, pos.wy, site, isHov, mineRichness);
      }
    }
  }

  // 6. HOVER VERTEX HIGHLIGHT RING
  if (uiState.hoverVertex) {
    const hv = uiState.hoverVertex;
    const pos = gridToWorld(hv.x, hv.y, map.elevation[hv.idx]);
    ctx.strokeStyle = uiState.roadMode ? '#ffe166' : 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.wx, pos.wy, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 7. Y-SORTED WORLD OBJECTS (Trees, Granite, Wheat, Signs, Buildings, Flags, Settlers)
  const drawList = [];

  for (let y = startY; y <= endY + 1; y++) {
    for (let x = startX; x <= endX + 1; x++) {
      if (!map.inBounds(x, y)) continue;
      const i = map.idx(x, y);
      const vis = state.revealAllMap ? 2 : map.explored[i];
      if (vis === 0) continue;

      const pos = gridToWorld(x, y, map.elevation[i]);
      // Visible fish shoals rippling & leaping on coastal waters!
      if (map.fishAmount && map.fishAmount[i] > 0 && isWaterTerrain(map.terrain[i])) {
        drawWaterFish(ctx, pos.wx, pos.wy, map.fishAmount[i], time, i);
      }
      const obj = map.objectType[i];
      if (obj !== OBJECT_TYPE.NONE) {
        const yOff = obj === OBJECT_TYPE.WHEAT ? -4 : 0;
        drawList.push({ sortY: pos.wy + yOff, kind: 'obj', obj, stage: map.objectStage[i], wx: pos.wx, wy: pos.wy, seed: i });
      }
      if (map.signMineral[i] !== 0) {
        drawList.push({ sortY: pos.wy + 1, kind: 'sign', mineral: map.signMineral[i], size: map.signSize[i], wx: pos.wx, wy: pos.wy });
      }

      const bldId = state.buildingAt.get(i);
      if (bldId) {
        const bld = state.buildings.get(bldId);
        if (bld && (vis >= 1 || bld.faction === FACTION.PLAYER)) {
          drawList.push({ sortY: pos.wy + 2, kind: 'building', bld, wx: pos.wx, wy: pos.wy });
        }
      }

      const flagId = state.flagAt.get(i);
      if (flagId) {
        const flag = state.flags.get(flagId);
        if (flag && (vis >= 1 || flag.faction === FACTION.PLAYER)) {
          drawList.push({ sortY: pos.wy + 3, kind: 'flag', flag, wx: pos.wx, wy: pos.wy });
        }
      }
    }
  }

  // Add visible settlers
  for (const s of state.settlers.values()) {
    if (s.state === 'inside_building' || s.state === 'child_studying') continue;
    const gx = Math.round(s.x);
    const gy = Math.round(s.y);
    if (gx < startX - 2 || gx > endX + 3 || gy < startY - 2 || gy > endY + 3) continue;
    if (map.inBounds(gx, gy)) {
      const vis = state.revealAllMap ? 2 : map.explored[map.idx(gx, gy)];
      if (s.faction !== FACTION.PLAYER && vis < 2) continue;
    }
    const pos = getInterpolatedWorldPos(map, s.x, s.y);
    let rWx = pos.wx;
    let rWy = pos.wy;
    // Stage outdoor workers & builders cleanly beside/in-front-of their target so tools strike the trunk/rock/scaffolding!
    if (s.state === 'outdoor_working' && (s.workSub === 'chop' || s.workSub === 'quarry')) {
      rWx -= 13;
      rWy += 3;
    } else if (s.state === 'building') {
      rWx -= 16;
      rWy += 24;
    } else if (
      (s.role === 'carrier' || s.role === 'donkey') &&
      s.waypoints &&
      s.waypointIdx < s.waypoints.length
    ) {
      // Parallel road lanes so human carriers and pack donkeys pass side-by-side instead of overlapping!
      const lane = s.role === 'donkey' ? 3.2 : -2.6;
      rWx += lane * 0.75;
      rWy += lane * 0.55;
    }
    drawList.push({ sortY: rWy + 4, kind: 'settler', s, wx: rWx, wy: rWy });
  }

  // Add visible ground & water wildlife (deer, rabbits, ducks, butterflies)
  const skyBirds = [];
  if (state.wildlife) {
    for (const a of state.wildlife) {
      const gx = Math.round(a.x);
      const gy = Math.round(a.y);
      if (gx < startX - 3 || gx > endX + 4 || gy < startY - 3 || gy > endY + 4) continue;
      if (map.inBounds(gx, gy)) {
        const vis = state.revealAllMap ? 2 : map.explored[map.idx(gx, gy)];
        if (vis < 1) continue;
      }
      const pos = getInterpolatedWorldPos(map, a.x, a.y);
      if (a.kind === 'bird' || a.kind === 'seagull' || a.kind === 'eagle') {
        skyBirds.push({ a, wx: pos.wx, wy: pos.wy });
      } else {
        drawList.push({ sortY: pos.wy + 2.5, kind: 'wildlife', a, wx: pos.wx, wy: pos.wy });
      }
    }
  }

  drawList.sort((a, b) => a.sortY - b.sortY);

  for (const item of drawList) {
    if (item.kind === 'obj') {
      if (isTree(item.obj)) drawTree(ctx, item.wx, item.wy, item.obj, item.stage, time, item.seed);
      else if (item.obj === OBJECT_TYPE.GRANITE) drawGranite(ctx, item.wx, item.wy, item.stage);
      else if (item.obj === OBJECT_TYPE.WHEAT) drawWheat(ctx, item.wx, item.wy, item.stage, time, item.seed);
      else if (item.obj === OBJECT_TYPE.BUSH) drawBush(ctx, item.wx, item.wy);
      else drawNatureDecor(ctx, item.wx, item.wy, item.obj, time, item.seed);
    } else if (item.kind === 'sign') {
      drawProspectSign(ctx, item.wx, item.wy, item.mineral, item.size);
    } else if (item.kind === 'building') {
      const sel = uiState.selected && uiState.selected.type === 'building' && uiState.selected.id === item.bld.id;
      drawBuilding(ctx, item.wx, item.wy, item.bld, time, sel);
    } else if (item.kind === 'flag') {
      const sel =
        (uiState.selected && uiState.selected.type === 'flag' && uiState.selected.id === item.flag.id) ||
        (uiState.roadMode && uiState.roadStartFlagId === item.flag.id);
      drawFlag(ctx, item.wx, item.wy, item.flag, time, sel);
    } else if (item.kind === 'settler') {
      drawSettler(ctx, item.wx, item.wy, item.s, time);
    } else if (item.kind === 'wildlife') {
      drawWildlife(ctx, item.wx, item.wy, item.a, time);
    }
  }

  // 8. VISUAL EFFECTS (Smoke, Sparks, Sword Clash, Promotion Popups)
  renderEffects(ctx, state);

  // 9. HIGH-FLYING SOARING BIRDS (drawn above trees & rooftops!)
  for (const b of skyBirds) {
    drawWildlife(ctx, b.wx, b.wy, b.a, time);
  }

  ctx.restore();
}

function drawTerrainTriangle(ctx, state, x1, y1, x2, y2, x3, y3, time) {
  const { map } = state;
  const i1 = map.idx(x1, y1);
  const i2 = map.idx(x2, y2);
  const i3 = map.idx(x3, y3);

  const v1 = state.revealAllMap ? 2 : map.explored[i1];
  const v2 = state.revealAllMap ? 2 : map.explored[i2];
  const v3 = state.revealAllMap ? 2 : map.explored[i3];

  const p1 = gridToWorld(x1, y1, map.elevation[i1]);
  const p2 = gridToWorld(x2, y2, map.elevation[i2]);
  const p3 = gridToWorld(x3, y3, map.elevation[i3]);

  // Fully unexplored Fog of War!
  if (v1 === 0 && v2 === 0 && v3 === 0) {
    ctx.fillStyle = '#181c22';
    ctx.beginPath();
    ctx.moveTo(p1.wx, p1.wy);
    ctx.lineTo(p2.wx, p2.wy);
    ctx.lineTo(p3.wx, p3.wy);
    ctx.closePath();
    ctx.fill();
    return;
  }

  const t1 = map.terrain[i1];
  const t2 = map.terrain[i2];
  const t3 = map.terrain[i3];

  // Blend terrain RGB across the 3 vertices
  const c1 = TERRAIN_RGB[t1];
  const c2 = TERRAIN_RGB[t2];
  const c3 = TERRAIN_RGB[t3];
  let r = (c1[0] + c2[0] + c3[0]) / 3;
  let g = (c1[1] + c2[1] + c3[1]) / 3;
  let b = (c1[2] + c2[2] + c3[2]) / 3;

  // Directional sunlight shading from NW! (Gives crisp Settlers 2 3D hills)
  const e1 = map.elevation[i1];
  const e2 = map.elevation[i2];
  const e3 = map.elevation[i3];
  const slopeX = (e2 - e1) * 0.7;
  const slopeY = (e3 - (e1 + e2) * 0.5) * 0.85;
  let light = 1.0 - slopeX * 0.11 - slopeY * 0.13;

  // Subtle tile-to-tile organic texture variation
  const jitter = (((x1 * 73 + y1 * 151 + x2 * 37) & 15) - 7.5) * 0.008;
  light = Math.max(0.55, Math.min(1.36, light + jitter));

  // Animated water shimmer (coastal shallows & deep ocean)
  if (isWaterTerrain(t1) && isWaterTerrain(t2) && isWaterTerrain(t3)) {
    const wave = Math.sin(time * 2.1 + x1 * 0.7 + y1 * 0.9) * 9;
    r += wave * 0.4;
    g += wave * 0.8;
    b += wave * 1.1;
  }

  // Fog dimming for explored-but-not-currently-visible triangles
  const avgVis = (v1 + v2 + v3) / 3;
  const fogFactor = avgVis < 0.7 ? 0.35 : avgVis < 1.65 ? 0.68 : 1.0;

  r = clamp255(r * light * fogFactor);
  g = clamp255(g * light * fogFactor);
  b = clamp255(b * light * fogFactor);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.beginPath();
  ctx.moveTo(p1.wx, p1.wy);
  ctx.lineTo(p2.wx, p2.wy);
  ctx.lineTo(p3.wx, p3.wy);
  ctx.closePath();
  ctx.fill();

  // Tiny subtle stroke matching fill prevents hairline anti-alias gaps between triangles
  ctx.strokeStyle = `rgb(${r},${g},${b})`;
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

function renderTerritoryBorders(ctx, state, startX, endX, startY, endY) {
  const { map } = state;
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      if (!map.inBounds(x, y)) continue;
      const i = map.idx(x, y);
      const own = map.owner[i];
      if (own === -1) continue;
      const vis = state.revealAllMap ? 2 : map.explored[i];
      if (vis === 0) continue;

      const nbs = getNeighbors(x, y, map.width, map.height);
      let isBorder = false;
      for (const nb of nbs) {
        const ni = map.idx(nb.x, nb.y);
        if (map.owner[ni] !== own && !isWaterTerrain(map.terrain[ni])) {
          isBorder = true;
          break;
        }
      }
      if (!isBorder) continue;

      const pos = gridToWorld(x, y, map.elevation[i]);
      const fInfo = FACTION_INFO[own];

      // Classic Settlers II colored Roman boundary stone!
      ctx.fillStyle = '#332d26';
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy + 1, 5.2, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d9d4c7';
      ctx.fillRect(pos.wx - 2.6, pos.wy - 7, 5.2, 7.5);
      ctx.fillStyle = fInfo.color;
      ctx.fillRect(pos.wx - 2.6, pos.wy - 7, 5.2, 3.6);
      ctx.strokeStyle = '#29231d';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(pos.wx - 2.6, pos.wy - 7, 5.2, 7.5);
    }
  }
}

function renderRoads(ctx, state) {
  const { map } = state;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const road of state.roads.values()) {
    if (road.path.length < 2) continue;
    // Check visibility
    const first = road.path[0];
    if (!state.revealAllMap && map.explored[map.idx(first.x, first.y)] === 0) continue;

    ctx.beginPath();
    for (let k = 0; k < road.path.length; k++) {
      const pt = road.path[k];
      const pos = gridToWorld(pt.x, pt.y, map.elevation[map.idx(pt.x, pt.y)]);
      if (k === 0) ctx.moveTo(pos.wx, pos.wy);
      else ctx.lineTo(pos.wx, pos.wy);
    }

    if (road.isUpgraded) {
      // Upgraded Roman Via (stone curbs + warm travertine paving stones!)
      ctx.strokeStyle = 'rgba(35, 28, 18, 0.55)';
      ctx.lineWidth = 12.5;
      ctx.stroke();
      ctx.strokeStyle = '#9c9382';
      ctx.lineWidth = 9.8;
      ctx.stroke();
      ctx.strokeStyle = '#d9cfb8';
      ctx.lineWidth = 6.8;
      ctx.stroke();
      ctx.strokeStyle = '#efe7d3';
      ctx.lineWidth = 3.0;
      ctx.setLineDash([4.5, 4.5]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Painterly worn country dirt trail with soft grassy verge & wheel ruts!
      ctx.strokeStyle = 'rgba(54, 68, 34, 0.36)';
      ctx.lineWidth = 11.5;
      ctx.stroke();
      ctx.strokeStyle = '#7d5f3c';
      ctx.lineWidth = 8.4;
      ctx.stroke();
      ctx.strokeStyle = '#c49e6a';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 222, 178, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

function renderRoadPreview(ctx, state, path, valid) {
  const { map } = state;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k < path.length; k++) {
    const pt = path[k];
    const pos = gridToWorld(pt.x, pt.y, map.elevation[map.idx(pt.x, pt.y)]);
    if (k === 0) ctx.moveTo(pos.wx, pos.wy);
    else ctx.lineTo(pos.wx, pos.wy);
  }
  ctx.strokeStyle = valid ? 'rgba(255, 224, 92, 0.9)' : 'rgba(255, 92, 92, 0.85)';
  ctx.lineWidth = 5;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function renderEffects(ctx, state) {
  const { map } = state;
  for (const e of state.effects) {
    const t = e.age / e.duration;
    const gx = Math.max(0, Math.min(map.width - 1, Math.round(e.x)));
    const gy = Math.max(0, Math.min(map.height - 1, Math.round(e.y)));
    const pos = gridToWorld(gx, gy, map.elevation[map.idx(gx, gy)]);

    if (e.type === 'smoke') {
      const count = e.count || 3;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2;
        const rx = pos.wx + Math.cos(ang) * t * 14;
        const ry = pos.wy - 14 - t * 22 + Math.sin(ang) * 5;
        ctx.fillStyle = e.color || `rgba(220, 215, 205, ${1 - t})`;
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.75);
        ctx.beginPath();
        ctx.arc(rx, ry, 4 + t * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (e.type === 'spark') {
      ctx.fillStyle = e.color || '#ffe180';
      ctx.globalAlpha = 1 - t;
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + t * 2;
        ctx.fillRect(pos.wx + Math.cos(a) * t * 12, pos.wy - 8 + Math.sin(a) * t * 8, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
    } else if (e.type === 'clash') {
      ctx.strokeStyle = '#fff5a3';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - t;
      const r = 4 + t * 10;
      ctx.beginPath();
      ctx.moveTo(pos.wx - r, pos.wy - 12 - r * 0.5);
      ctx.lineTo(pos.wx + r, pos.wy - 12 + r * 0.5);
      ctx.moveTo(pos.wx + r, pos.wy - 12 - r * 0.5);
      ctx.lineTo(pos.wx - r, pos.wy - 12 + r * 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.type === 'arrow' && e.toX !== undefined && e.toY !== undefined) {
      // Flying feathered hunter's arrow arcing toward wild deer/rabbit!
      const pFrom = getInterpolatedWorldPos(map, e.x, e.y);
      const pTo = getInterpolatedWorldPos(map, e.toX, e.toY);
      const curX = pFrom.wx + (pTo.wx - pFrom.wx) * t;
      const curY = pFrom.wy - 15 + (pTo.wy - 6 - (pFrom.wy - 15)) * t - Math.sin(t * Math.PI) * 11;
      const dx = pTo.wx - pFrom.wx;
      const dy = pTo.wy - 6 - (pFrom.wy - 15) - Math.cos(t * Math.PI) * 22;
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(ang);
      ctx.strokeStyle = '#6e4720';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(6, 0); ctx.stroke();
      // White fletching feathers & steel arrowhead
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-7, -1.6); ctx.lineTo(-4.2, 0); ctx.lineTo(-7, 1.6); ctx.stroke();
      ctx.fillStyle = '#dce7f2';
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(4.5, -2); ctx.lineTo(4.5, 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (e.type === 'promote' && e.text) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - t) * 1.6);
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(e.text, pos.wx + 1, pos.wy - 28 - t * 22 + 1);
      ctx.fillStyle = e.color || '#ffd94a';
      ctx.fillText(e.text, pos.wx, pos.wy - 28 - t * 22);
      ctx.restore();
    }
  }
}

// Interactive Minimap Renderer
export function renderMinimap(ctx, state, camera, mainW, mainH) {
  const { map } = state;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const gy = Math.min(map.height - 1, Math.floor((py / h) * map.height));
    for (let px = 0; px < w; px++) {
      const gx = Math.min(map.width - 1, Math.floor((px / w) * map.width));
      const i = map.idx(gx, gy);
      const vis = state.revealAllMap ? 2 : map.explored[i];
      const off = (py * w + px) * 4;

      if (vis === 0) {
        data[off] = 20;
        data[off + 1] = 24;
        data[off + 2] = 30;
        data[off + 3] = 255;
        continue;
      }

      const base = TERRAIN_RGB[map.terrain[i]];
      let r = base[0];
      let g = base[1];
      let b = base[2];

      if (isTree(map.objectType[i])) {
        r *= 0.62;
        g *= 0.78;
        b *= 0.6;
      }

      // Tint owned territory subtly
      const own = map.owner[i];
      if (own === FACTION.PLAYER) {
        r = r * 0.72 + 45 * 0.28;
        g = g * 0.72 + 120 * 0.28;
        b = b * 0.72 + 224 * 0.28;
      } else if (own === FACTION.AI) {
        r = r * 0.72 + 217 * 0.28;
        g = g * 0.72 + 56 * 0.28;
        b = b * 0.72 + 56 * 0.28;
      }

      if (vis === 1) {
        r *= 0.62;
        g *= 0.62;
        b *= 0.62;
      }

      data[off] = clamp255(r);
      data[off + 1] = clamp255(g);
      data[off + 2] = clamp255(b);
      data[off + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Draw buildings as bright dots
  for (const b of state.buildings.values()) {
    const vis = state.revealAllMap ? 2 : map.explored[map.idx(b.x, b.y)];
    if (vis === 0 && b.faction !== FACTION.PLAYER) continue;
    const bx = (b.x / map.width) * w;
    const by = (b.y / map.height) * h;
    ctx.fillStyle = b.type === 'headquarters' ? '#ffd94a' : FACTION_INFO[b.faction].light;
    ctx.fillRect(bx - 2, by - 2, b.type === 'headquarters' ? 5 : 3.5, b.type === 'headquarters' ? 5 : 3.5);
  }

  // Camera viewport box
  const worldTotalW = map.width * TILE_W;
  const worldTotalH = map.height * TILE_H;
  const viewW = mainW / camera.zoom;
  const viewH = mainH / camera.zoom;
  const rx = ((camera.x - viewW * 0.5) / worldTotalW) * w;
  const ry = ((camera.y - viewH * 0.5) / worldTotalH) * h;
  const rw = (viewW / worldTotalW) * w;
  const rh = (viewH / worldTotalH) * h;

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(rx, ry, rw, rh);
}
