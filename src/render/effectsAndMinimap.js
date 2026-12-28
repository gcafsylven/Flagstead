// Visual effects (smoke, sparks, clash, floating text) and interactive minimap renderer.

import { FACTION, FACTION_INFO, OBJECT_TYPE, TERRAIN, TILE_H, TILE_W, gridToWorld } from '../constants.js';
import { isTree } from '../mapGen.js';
import { drawFxSprite } from '../worldSprites.js';
import { getInterpolatedWorldPos, screenToWorld } from '../renderer.js';
import { TERRAIN_RGB, clamp255 } from './terrainRenderer.js';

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
        const sz = (4 + t * 7) * 2.4;
        const a = Math.max(0, (1 - t) * 0.72);
        if (!drawFxSprite(ctx, 'smoke_puff', rx, ry, sz, sz, a, ang + t)) {
          ctx.fillStyle = e.color || `rgba(220, 215, 205, ${1 - t})`;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(rx, ry, 4 + t * 6, 0, Math.PI * 2);
          ctx.fill();
        }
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

// Cached offscreen minimap terrain raster (rebuilt only on fog/border/map/growth change!)
let minimapTerrainCanvas = null;
let minimapTerrainImg = null;
let minimapCacheKey = '';
let minimapLastBuildMs = 0;

export function renderMinimap(ctx, state, camera, mainW, mainH) {
  const { map } = state;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const now = performance.now();
  const key = `${w}x${h},${state.fogVersion || 0},${state.borderVersion || 0},${state.revealAllMap ? 1 : 0}`;
  const mapChanged = !minimapTerrainCanvas || minimapTerrainCanvas._mapRef !== map;
  const growthRefresh = now - minimapLastBuildMs > 1200;

  if (mapChanged || key !== minimapCacheKey || growthRefresh) {
    if (!minimapTerrainCanvas || minimapTerrainCanvas.width !== w || minimapTerrainCanvas.height !== h) {
      minimapTerrainCanvas = document.createElement('canvas');
      minimapTerrainCanvas.width = w;
      minimapTerrainCanvas.height = h;
      minimapTerrainImg = minimapTerrainCanvas.getContext('2d').createImageData(w, h);
    }
    const data = minimapTerrainImg.data;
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

        const t = map.terrain[i];
        const base = TERRAIN_RGB[t];
        let r = base[0];
        let g = base[1];
        let b = base[2];

        if (isTree(map.objectType[i])) {
          r *= 0.62;
          g *= 0.78;
          b *= 0.6;
        }

        if (t !== TERRAIN.WATER && t !== TERRAIN.DEEP_WATER) {
          const elev = map.elevation[i];
          const eL = gx > 0 ? map.elevation[map.idx(gx - 1, gy)] : elev;
          const eR = gx < map.width - 1 ? map.elevation[map.idx(gx + 1, gy)] : elev;
          const eU = gy > 0 ? map.elevation[map.idx(gx, gy - 1)] : elev;
          const eD = gy < map.height - 1 ? map.elevation[map.idx(gx, gy + 1)] : elev;
          const lit = (eR - eL) * 0.46 + (eD - eU) * 0.58;
          const rel = Math.max(0.74, Math.min(1.22, 1 + lit * 0.13));
          r *= rel;
          g *= rel;
          b *= rel;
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
    minimapTerrainCanvas.getContext('2d').putImageData(minimapTerrainImg, 0, 0);
    minimapTerrainCanvas._mapRef = map;
    minimapCacheKey = key;
    minimapLastBuildMs = now;
  }

  ctx.drawImage(minimapTerrainCanvas, 0, 0);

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

export { renderEffects };
