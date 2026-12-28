// Organic PNG-stamped dirt & weathered stone roads + road placement preview.

import { FACTION, gridToWorld } from '../constants.js';
import { getBuildingDoorOffset } from '../buildingSprites.js';
import { getRoadAssets, onWorldSpritesUpdated } from '../worldSprites.js';

let roadCacheSig = '';
onWorldSpritesUpdated(() => {
  roadCacheSig = '';
});

let roadLayerCanvas = null;
let roadMaskCanvas = null;

function appendBezierSamples(out, p0, ctrl, p1, step) {
  const approxLen = Math.hypot(ctrl.x - p0.x, ctrl.y - p0.y) + Math.hypot(p1.x - ctrl.x, p1.y - ctrl.y);
  const segs = Math.max(2, Math.ceil(approxLen / step));
  for (let s = 1; s <= segs; s++) {
    const t = s / segs;
    const mt = 1 - t;
    out.push({
      x: mt * mt * p0.x + 2 * mt * t * ctrl.x + t * t * p1.x,
      y: mt * mt * p0.y + 2 * mt * t * ctrl.y + t * t * p1.y,
    });
  }
}

function appendLineSamples(out, a, b, step) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const segs = Math.max(1, Math.ceil(len / step));
  for (let s = 1; s <= segs; s++) {
    const t = s / segs;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
}

function sampleSmoothRoadPoints(pts, cornerRadius = 12, step = 2.8) {
  if (pts.length < 2) return pts;
  const out = [{ x: pts[0].x, y: pts[0].y }];
  let cur = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];
    const d1 = Math.hypot(pCurr.x - pPrev.x, pCurr.y - pPrev.y);
    const d2 = Math.hypot(pNext.x - pCurr.x, pNext.y - pCurr.y);
    if (d1 < 0.01 || d2 < 0.01) {
      appendLineSamples(out, cur, pCurr, step);
      cur = pCurr;
      continue;
    }
    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    const ax = pCurr.x - ((pCurr.x - pPrev.x) / d1) * r;
    const ay = pCurr.y - ((pCurr.y - pPrev.y) / d1) * r;
    const bx = pCurr.x + ((pNext.x - pCurr.x) / d2) * r;
    const by = pCurr.y + ((pNext.y - pCurr.y) / d2) * r;
    appendLineSamples(out, cur, { x: ax, y: ay }, step);
    appendBezierSamples(out, { x: ax, y: ay }, pCurr, { x: bx, y: by }, step);
    cur = { x: bx, y: by };
  }
  appendLineSamples(out, cur, pts[pts.length - 1], step);
  return out;
}

function stampRoadPass(maskCtx, layerCtx, paths, stampImg, texImg, baseW, tileScale, layerAlpha, dpr, camera, canvasW, canvasH, bounds) {
  if (paths.length === 0) return;
  const cw = maskCtx.canvas.width;
  const ch = maskCtx.canvas.height;

  maskCtx.save();
  maskCtx.setTransform(1, 0, 0, 1, 0, 0);
  maskCtx.clearRect(0, 0, cw, ch);

  // Match exact world-to-device transform of main viewport
  maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  maskCtx.translate(canvasW * 0.5, canvasH * 0.5);
  maskCtx.scale(camera.zoom, camera.zoom);
  maskCtx.translate(-camera.x, -camera.y);

  for (const item of paths) {
    const samples = sampleSmoothRoadPoints(item.pts, 12, 2.8);
    maskCtx.globalAlpha = item.alpha;
    for (let k = 0; k < samples.length; k++) {
      const pt = samples[k];
      // Deterministic organic brush angle & width variation so edges look naturally trampled/stony
      const h = (Math.imul(Math.round(pt.x * 3), 374761393) + Math.imul(Math.round(pt.y * 3), 668265263)) >>> 0;
      const u1 = ((h >>> 8) & 255) / 255;
      const u2 = ((h >>> 16) & 255) / 255;
      const w = baseW * (0.93 + u1 * 0.14);
      const ang = u2 * Math.PI * 2;
      maskCtx.save();
      maskCtx.translate(pt.x, pt.y);
      maskCtx.rotate(ang);
      maskCtx.drawImage(stampImg, -w * 0.5, -w * 0.5, w, w);
      maskCtx.restore();
    }
  }

  maskCtx.globalAlpha = 1.0;
  maskCtx.globalCompositeOperation = 'source-in';
  const pat = maskCtx.createPattern(texImg, 'repeat');
  if (pat) {
    if (typeof DOMMatrix !== 'undefined' && pat.setTransform) {
      pat.setTransform(new DOMMatrix().scale(tileScale, tileScale));
    }
    maskCtx.fillStyle = pat;
    maskCtx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  }
  maskCtx.restore();

  layerCtx.save();
  layerCtx.setTransform(1, 0, 0, 1, 0, 0);
  layerCtx.globalAlpha = layerAlpha;
  layerCtx.drawImage(maskCtx.canvas, 0, 0);
  layerCtx.restore();
}

function renderRoads(ctx, state, camera, canvasW, canvasH, minWx, maxWx, minWy, maxWy) {
  const { map } = state;
  const roadAssets = getRoadAssets();
  const pad = 110;

  if (!roadAssets) {
    return;
  }

  const devW = ctx.canvas.width;
  const devH = ctx.canvas.height;
  const dpr = devW / Math.max(1, canvasW);

  if (!roadLayerCanvas) {
    roadLayerCanvas = document.createElement('canvas');
    roadMaskCanvas = document.createElement('canvas');
  }
  if (roadLayerCanvas.width !== devW || roadLayerCanvas.height !== devH) {
    roadLayerCanvas.width = devW;
    roadLayerCanvas.height = devH;
    roadMaskCanvas.width = devW;
    roadMaskCanvas.height = devH;
    roadCacheSig = '';
  }

  let upgradedSum = 0;
  let trafficBucket = 0;
  for (const r of state.roads.values()) {
    if (r.isUpgraded) upgradedSum += r.id;
    trafficBucket += Math.min(8, r.trafficCount || 0);
  }
  const sig = `${Math.round(camera.x * 4)},${Math.round(camera.y * 4)},${camera.zoom.toFixed(4)},${devW}x${devH},${state.roads.size},${state.buildings.size},${upgradedSum},${trafficBucket},${state.revealAllMap ? 1 : 0}`;

  if (sig !== roadCacheSig) {
    const inView = (x, y) => x >= minWx - pad && x <= maxWx + pad && y >= minWy - pad && y <= maxWy + pad;
    const grassPaths = [];
    const stonePaths = [];

    // 1. Doorstep entrance spurs so every road cleanly meets each building's front door!
    for (const bld of state.buildings.values()) {
      if (!state.revealAllMap && map.explored[map.idx(bld.x, bld.y)] === 0 && bld.faction !== FACTION.PLAYER) continue;
      const flag = state.flags.get(bld.flagId);
      if (!flag) continue;

      const bldPos = gridToWorld(bld.x, bld.y, map.elevation[map.idx(bld.x, bld.y)]);
      const flagPos = gridToWorld(flag.x, flag.y, map.elevation[map.idx(flag.x, flag.y)]);
      if (!inView(bldPos.wx, bldPos.wy) && !inView(flagPos.wx, flagPos.wy)) continue;

      const isStone =
        bld.type === 'headquarters' ||
        bld.type === 'fortress' ||
        [...flag.roads].some((rid) => state.roads.get(rid)?.isUpgraded);

      const dOff = getBuildingDoorOffset(bld.type);
      const doorX = bld.type === 'headquarters'
        ? bldPos.wx + (flagPos.wx - bldPos.wx) * 0.62
        : flagPos.wx + dOff.dx;
      const doorY = bld.type === 'headquarters'
        ? bldPos.wy + (flagPos.wy - bldPos.wy) * 0.58
        : flagPos.wy + dOff.dy;

      const target = isStone ? stonePaths : grassPaths;
      target.push({ pts: [{ x: doorX, y: doorY }, { x: flagPos.wx, y: flagPos.wy }], alpha: 1.0 });
    }

    // 2. Visible roads separated into gravel footpaths and weathered stone roads
    for (const road of state.roads.values()) {
      if (road.path.length < 2) continue;
      const first = road.path[0];
      if (!state.revealAllMap && map.explored[map.idx(first.x, first.y)] === 0) continue;

      const pts = [];
      let anyInView = false;
      for (let k = 0; k < road.path.length; k++) {
        const pt = road.path[k];
        const pos = gridToWorld(pt.x, pt.y, map.elevation[map.idx(pt.x, pt.y)]);
        if (inView(pos.wx, pos.wy)) anyInView = true;
        pts.push({ x: pos.wx, y: pos.wy });
      }
      if (!anyInView) continue;

      if (road.isUpgraded) {
        stonePaths.push({ pts, alpha: 1.0 });
      } else {
        const alpha = Math.min(1.0, 0.84 + (road.trafficCount || 0) * 0.02);
        grassPaths.push({ pts, alpha });
      }
    }

    const layerCtx = roadLayerCanvas.getContext('2d');
    const maskCtx = roadMaskCanvas.getContext('2d');
    layerCtx.save();
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, devW, devH);
    layerCtx.restore();

    const bounds = { minX: minWx - pad, minY: minWy - pad, maxX: maxWx + pad, maxY: maxWy + pad };
    const allPaths = [...grassPaths, ...stonePaths];

    // Pass 1: Soft organic mossy-earth verge under all roads so grass blends naturally into road edges
    stampRoadPass(maskCtx, layerCtx, allPaths, roadAssets.dirtStampImg, roadAssets.vergeImg, 15.0, 0.25, 0.46, dpr, camera, canvasW, canvasH, bounds);
    // Pass 2: Fine-grained PNG brown dirt roads
    stampRoadPass(maskCtx, layerCtx, grassPaths, roadAssets.dirtStampImg, roadAssets.gravelImg, 10.8, 0.23, 1.0, dpr, camera, canvasW, canvasH, bounds);
    // Pass 3: Fine-grained weathered gray upgraded dirt roads
    stampRoadPass(maskCtx, layerCtx, stonePaths, roadAssets.dirtStampImg, roadAssets.stoneImg, 11.8, 0.23, 1.0, dpr, camera, canvasW, canvasH, bounds);

    roadCacheSig = sig;
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(roadLayerCanvas, 0, 0);
  ctx.restore();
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

  // Highlight automatic junction flags where this road connects to or crosses existing roads!
  if (valid) {
    for (let k = 1; k < path.length; k++) {
      const pt = path[k];
      const pi = map.idx(pt.x, pt.y);
      if (!state.flagAt.has(pi) && (state.roadVertexCount.get(pi) || 0) > 0) {
        const pos = gridToWorld(pt.x, pt.y, map.elevation[pi]);
        ctx.fillStyle = 'rgba(45, 120, 224, 0.90)';
        ctx.strokeStyle = 'rgba(255, 232, 110, 0.96)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pos.wx, pos.wy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export { renderRoadPreview, renderRoads };
