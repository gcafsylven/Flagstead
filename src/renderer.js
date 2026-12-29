// World camera transforms, vertex picking, and layered scene orchestration.
// Terrain, roads, and effects/minimap live in src/render/*.js.

import {
  BUILDING_DEFS,
  ELEV_SCALE,
  FACTION,
  FACTION_INFO,
  OBJECT_TYPE,
  SITE_TYPE,
  TILE_H,
  TILE_W,
  getMineRichnessLevel,
  gridToWorld,
} from './constants.js';
import { hasMatchingMineSign, isTree, isWaterTerrain } from './mapGen.js';
import { getBuildingDoorOffset, drawPngBuildingGhost } from './buildingSprites.js';
import {
  drawBuilding,
  drawBuildingArchitecture,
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
} from './sprites.js';
import { drawFxSprite } from './worldSprites.js';
import { renderSmoothTerrain, renderTerritoryBorders } from './render/terrainRenderer.js';
import { renderRoadPreview, renderRoads } from './render/roadRenderer.js';
import { renderEffects, renderMinimap } from './render/effectsAndMinimap.js';

export { renderMinimap };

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
const placementGlow = {};
function getPlacementGlow(ok) {
  if (placementGlow[ok]) return placementGlow[ok];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  const rgb = ok ? '90, 240, 110' : '240, 70, 60';
  rg.addColorStop(0, `rgba(${rgb}, ${ok ? 0.3 : 0.1})`);
  rg.addColorStop(0.6, `rgba(${rgb}, ${ok ? 0.18 : 0.06})`);
  rg.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  placementGlow[ok] = c;
  return c;
}

export function pickVertex(state, camera, sx, sy, canvasW, canvasH, preferGround = false) {
  const { map } = state;
  const { wx, wy } = screenToWorld(camera, sx, sy, canvasW, canvasH);

  const approxY = Math.round(wy / TILE_H);
  const approxX = Math.round(wx / TILE_W);

  let best = null;
  let bestScore = (TILE_W * 0.64) ** 2;

  const minY = Math.max(0, approxY - 3);
  const maxY = Math.min(map.height - 1, approxY + 9);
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

  // If click wasn't directly on a flag or road vertex, also check monumental building silhouettes!
  if (!preferGround && (!best || (!state.flagAt.has(best.idx) && !(state.roadVertexCount.get(best.idx) > 0)))) {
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
  const endY = Math.min(map.height - 2, Math.ceil((maxWy + 15 * ELEV_SCALE) / TILE_H) + 3);

  // 1. RENDER SMOOTH ORGANIC TERRAIN (Seamless grass texture + soft biome blends + velvet hill shading!)
  renderSmoothTerrain(ctx, state, startX, endX, startY, endY, time);

  // 2. RENDER TERRITORY BORDER STONES & FRONTIER LINE
  renderTerritoryBorders(ctx, state, startX, endX + 1, startY, endY + 1);

  // 3. RENDER ROADS (100% PNG-Stamped Organic Gravel Paths & Stone Cobble Roads!)
  renderRoads(ctx, state, camera, canvasW, canvasH, minWx, maxWx, minWy, maxWy);

  // 4. RENDER INTERACTIVE ROAD BUILDING PREVIEW
  if (uiState.roadMode && uiState.roadPreviewPath && uiState.roadPreviewPath.length >= 2) {
    renderRoadPreview(ctx, state, uiState.roadPreviewPath, uiState.roadPreviewValid);
  }

  // 5a. PLACEMENT OVERLAY: transparent micro-dots, green = can build here, red = cannot
  if (uiState.placeType && BUILDING_DEFS[uiState.placeType]) {
    const pdef = BUILDING_DEFS[uiState.placeType];
    const gOk = getPlacementGlow(true);
    const gNo = getPlacementGlow(false);
    const gw = TILE_W * 1.45;
    const gh = TILE_H * 1.9;
    for (let y = startY; y <= endY + 1; y++) {
      for (let x = startX; x <= endX + 1; x++) {
        if (!map.inBounds(x, y)) continue;
        const i = map.idx(x, y);
        if (map.owner[i] !== FACTION.PLAYER || isWaterTerrain(map.terrain[i])) continue;
        const site = map.siteCache[i];
        const ok = pdef.size === SITE_TYPE.MINE
          ? site === SITE_TYPE.MINE && hasMatchingMineSign(map, i, uiState.placeType)
          : site >= pdef.size && site <= SITE_TYPE.LARGE;
        const pos = gridToWorld(x, y, map.elevation[i]);
        ctx.drawImage(ok ? gOk : gNo, pos.wx - gw / 2, pos.wy - gh / 2, gw, gh);
      }
    }
  }

  // 5. RENDER BUILD SITE INDICATORS (when toggled on)
  if (uiState.showSites && !uiState.placeType) {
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

  // 6. HOVER VERTEX HIGHLIGHT PNG DECAL
  if (uiState.hoverVertex) {
    const hv = uiState.hoverVertex;
    const pos = gridToWorld(hv.x, hv.y, map.elevation[hv.idx]);
    const fxKey = uiState.roadMode ? 'hover_ring_road' : 'hover_ring';
    if (!drawFxSprite(ctx, fxKey, pos.wx, pos.wy + 0.5, 30, 16, 0.94)) {
      ctx.strokeStyle = uiState.roadMode ? '#ffe166' : 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.wx, pos.wy, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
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
        let ox = pos.wx;
        let oy = pos.wy;
        if (isTree(obj) || obj === OBJECT_TYPE.BUSH || obj === OBJECT_TYPE.BERRIES) {
          // Deterministic organic placement jitter so forests read as natural groves instead of a rigid grid
          const jh = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
          ox += (((jh & 255) / 255) * 2 - 1) * 5.5;
          oy += ((((jh >>> 8) & 255) / 255) * 2 - 1) * 3.0;
        }
        const yOff = obj === OBJECT_TYPE.WHEAT ? -4 : 0;
        drawList.push({ sortY: oy + yOff, kind: 'obj', obj, stage: map.objectStage[i], wx: ox, wy: oy, seed: i });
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

  // Doorstep approach lines (building tile -> flag) used to steer workers to the front door
  const nearBuildings = [];
  for (const bld of state.buildings.values()) {
    if (bld.type === 'headquarters') continue;
    const fl = state.flags.get(bld.flagId);
    if (!fl) continue;
    const bp = gridToWorld(bld.x, bld.y, map.elevation[map.idx(bld.x, bld.y)]);
    if (bp.wx < minWx - 80 || bp.wx > maxWx + 80 || bp.wy < minWy - 80 || bp.wy > maxWy + 120) continue;
    const fp = gridToWorld(fl.x, fl.y, map.elevation[map.idx(fl.x, fl.y)]);
    const o = getBuildingDoorOffset(bld.type);
    nearBuildings.push({ bx: bp.wx, by: bp.wy, fx: fp.wx, fy: fp.wy, dx: fp.wx + o.dx, dy: fp.wy + o.dy });
  }

  // Add visible settlers
  for (const s of state.settlers.values()) {
    if (s.state === 'inside_building' || s.state === 'child_studying' || s.exitDelay > 0) continue;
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
    // Final approach: walk straight from the entrance flag up to the building's front door
    {
      for (const b of nearBuildings) {
        const ex = b.fx - b.bx;
        const ey = b.fy - b.by;
        const len2 = ex * ex + ey * ey;
        const t = ((rWx - b.bx) * ex + (rWy - b.by) * ey) / len2; // 0 at building, 1 at flag
        if (t < -0.02 || t > 1.02) continue;
        const px = b.bx + ex * t;
        const py = b.by + ey * t;
        const ddx = rWx - px;
        const ddy = rWy - py;
        const dSq = ddx * ddx + ddy * ddy;
        if (dSq > 49) continue;
        const w = dSq > 16 ? Math.max(0, (7 - Math.sqrt(dSq)) / 3) : 1;
        const u = Math.max(0, Math.min(1, 1 - t)); // 0 at flag, 1 at building
        const tx = b.fx + (b.dx - b.fx) * u;
        const ty = b.fy + (b.dy - b.fy) * u;
        rWx += (tx - rWx) * w;
        rWy += (ty - rWy) * w;
        break;
      }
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
      else if (item.obj === OBJECT_TYPE.BUSH) drawBush(ctx, item.wx, item.wy, item.seed);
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

  // 7b. GHOST PREVIEW of the building being placed (grey, transparent) on the hovered spot
  if (uiState.placeType && uiState.hoverVertex && BUILDING_DEFS[uiState.placeType]) {
    const hv = uiState.hoverVertex;
    const hi = map.idx(hv.x, hv.y);
    const pdef = BUILDING_DEFS[uiState.placeType];
    const s = map.siteCache[hi];
    const ok = pdef.size === SITE_TYPE.MINE
      ? s === SITE_TYPE.MINE && hasMatchingMineSign(map, hi, uiState.placeType)
      : s >= pdef.size && s <= SITE_TYPE.LARGE;
    if (map.owner[hi] === FACTION.PLAYER) {
      const pos = gridToWorld(hv.x, hv.y, map.elevation[hi]);
      ctx.save();
      try {
        ctx.translate(pos.wx, pos.wy);
        if (!drawPngBuildingGhost(ctx, uiState.placeType, ok)) {
          ctx.globalAlpha = ok ? 0.55 : 0.3;
          ctx.filter = 'grayscale(1) brightness(1.1)';
          drawBuildingArchitecture(ctx, uiState.placeType, FACTION_INFO[FACTION.PLAYER], time, false, false);
        }
      } catch (e) {
        // ghost preview must never break the render loop
      }
      ctx.restore();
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

