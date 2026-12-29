// Smooth Retina-cached terrain chunks, biome blending, and territory borders.

import {
  ELEV_SCALE,
  FACTION,
  FACTION_INFO,
  TERRAIN,
  TILE_H,
  TILE_W,
  getNeighbors,
  gridToWorld,
} from '../constants.js';
import { isTree, isWaterTerrain } from '../mapGen.js';
import { drawNatureSprite, getTerrainImage, getTerrainPattern, onWorldSpritesUpdated } from '../worldSprites.js';

// Base RGB colors for each biome terrain type (rich natural Flagstead palette)
export const TERRAIN_RGB = {
  [TERRAIN.WATER]:      [44, 126, 184],
  [TERRAIN.DEEP_WATER]: [22, 72, 132],
  [TERRAIN.SAND]:       [216, 196, 138],
  [TERRAIN.GRASS]:      [96, 134, 62],
  [TERRAIN.MEADOW]:     [116, 150, 70],
  [TERRAIN.MOUNTAIN]:   [134, 126, 118],
  [TERRAIN.SNOW]:       [236, 242, 248],
  [TERRAIN.SWAMP]:      [72, 102, 68],
  [TERRAIN.DESERT]:     [222, 188, 114],
  [TERRAIN.DRYLAND]:    [164, 150, 90],
  [TERRAIN.HIGHLAND]:   [82, 124, 68],
};

// Pre-baked soft feathered radial stamps for smooth, organic, zero-triangle terrain blending!
let terrainStamps = null;

function makeSoftStamp(rgb, coreAlpha, midStop = 0.45, midAlpha = null, grain = 0, texImg = null, texScale = 0.5) {
  if (typeof document === 'undefined') return null;
  const sz = texImg ? 256 : 64;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d');
  const [r, gr, b] = rgb;
  const mA = midAlpha !== null ? midAlpha : coreAlpha * 0.58;
  const grad = g.createRadialGradient(sz / 2, sz / 2, sz * 0.08, sz / 2, sz / 2, sz / 2 - 1);
  grad.addColorStop(0, `rgba(${r},${gr},${b},${coreAlpha})`);
  grad.addColorStop(midStop, `rgba(${r},${gr},${b},${mA})`);
  grad.addColorStop(0.84, `rgba(${r},${gr},${b},${coreAlpha * 0.14})`);
  grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);

  if (texImg) {
    const pat = g.createPattern(texImg, 'repeat');
    if (pat) {
      if (typeof DOMMatrix !== 'undefined' && pat.setTransform) {
        pat.setTransform(new DOMMatrix().scale(texScale, texScale));
      }
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = pat;
      g.fillRect(0, 0, sz, sz);
      // Tint subtly toward biome hue so SAND / DESERT / DRYLAND / MOUNTAIN stay distinct
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(${r},${gr},${b},0.10)`;
      g.fillRect(0, 0, sz, sz);
      g.globalCompositeOperation = 'source-over';
      return c;
    }
  }

  // Optional subtle mineral/sand speckle baked directly into fallback stamp
  if (grain > 0) {
    let seed = (r * 73 + gr * 151 + b * 37) >>> 0;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 42; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * (sz * 0.35);
      const x = sz / 2 + Math.cos(ang) * dist;
      const y = sz / 2 + Math.sin(ang) * dist;
      g.fillStyle = rng() < 0.5
        ? `rgba(255,250,235,${grain})`
        : `rgba(30,25,18,${grain})`;
      g.beginPath();
      g.arc(x, y, 0.9 + rng() * 1.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

function makeGaussianStamp(rgb, coreAlpha) {
  if (typeof document === 'undefined') return null;
  const sz = 64;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d');
  const [r, gr, b] = rgb;
  const grad = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2 - 1);
  grad.addColorStop(0.0,  `rgba(${r},${gr},${b},${coreAlpha})`);
  grad.addColorStop(0.22, `rgba(${r},${gr},${b},${coreAlpha * 0.87})`);
  grad.addColorStop(0.44, `rgba(${r},${gr},${b},${coreAlpha * 0.58})`);
  grad.addColorStop(0.66, `rgba(${r},${gr},${b},${coreAlpha * 0.28})`);
  grad.addColorStop(0.85, `rgba(${r},${gr},${b},${coreAlpha * 0.09})`);
  grad.addColorStop(1.0,  `rgba(${r},${gr},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);
  return c;
}

function getTerrainStamps() {
  if (terrainStamps) return terrainStamps;
  const swampImg = getTerrainImage('swamp');
  const drylandImg = getTerrainImage('dryland');
  const sandImg = getTerrainImage('sand');
  const rockImg = getTerrainImage('rock');
  const snowImg = getTerrainImage('snow');
  terrainStamps = {
    meadowTint:           makeGaussianStamp([206, 232, 112], 0.36),
    highlandTint:         makeGaussianStamp([122, 166, 116], 0.40),
    [TERRAIN.SWAMP]:      makeSoftStamp([56, 86, 56],    0.84, 0.52, 0.52, 0.04, swampImg, 0.44),
    [TERRAIN.DRYLAND]:    makeSoftStamp([168, 142, 82],  0.86, 0.52, 0.54, 0.04, drylandImg, 0.44),
    [TERRAIN.DESERT]:     makeSoftStamp([218, 184, 112], 0.96, 0.56, 0.72, 0.06, sandImg, 0.46),
    [TERRAIN.SAND]:       makeSoftStamp([214, 192, 134], 0.94, 0.54, 0.66, 0.05, sandImg, 0.44),
    [TERRAIN.MOUNTAIN]:   makeSoftStamp([124, 118, 110], 0.98, 0.58, 0.76, 0.08, rockImg, 0.44),
    [TERRAIN.SNOW]:       makeSoftStamp([234, 242, 248], 0.98, 0.56, 0.76, 0.02, snowImg, 0.46),
    [TERRAIN.WATER]:      makeSoftStamp([42, 126, 182],  0.98, 0.58, 0.78),
    [TERRAIN.DEEP_WATER]: makeSoftStamp([20, 72, 132],   1.00, 0.62, 0.85),
    sunLight:             makeGaussianStamp([255, 248, 198], 0.44),
    hillShadow:           makeGaussianStamp([88, 108, 82],   0.56),
    crestGlow:            makeGaussianStamp([255, 252, 215], 0.24),
    valleyAO:             makeGaussianStamp([112, 130, 102], 0.34),
    earthPatch:           makeGaussianStamp([168, 148, 114], 0.38),
    mossPatch:            makeGaussianStamp([126, 154, 102], 0.34),
    sunMeadow:            makeGaussianStamp([216, 224, 118], 0.30),
    forestFloor:          makeGaussianStamp([118, 108, 82],  0.48),
    fogDim:               makeSoftStamp([14, 18, 24],   0.46, 0.58, 0.30),
    fogBlack:             makeSoftStamp([20, 24, 30],   1.00, 0.68, 0.94),
  };
  return terrainStamps;
}

export function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}


// =========================================================================
// RETINA 2x CHUNKED OFFSCREEN TERRAIN CACHE (60 FPS smooth zero-triangle HD grass!)
// Bakes each 512x512 world-unit chunk at 1024x1024 Retina pixel resolution.
// =========================================================================
const CHUNK_SIZE = 512;
const CHUNK_SCALE = 1.5;
const MAX_CACHED_CHUNKS = 96;
let cachedMapRef = null;
let cachedGrassReady = false;
const terrainChunkCache = new Map(); // "cx,cy" -> { canvas, fogHash, fogVersion, lastUsed }

onWorldSpritesUpdated(() => {
  terrainStamps = null;
  terrainChunkCache.clear();
});

function getChunkFogHash(map, revealAll, vStartX, vEndX, vStartY, vEndY) {
  if (revealAll) return -1;
  let h = 2166136261 >>> 0;
  for (let y = vStartY; y <= vEndY; y++) {
    for (let x = vStartX; x <= vEndX; x++) {
      h = Math.imul(h ^ map.explored[map.idx(x, y)], 16777619) >>> 0;
    }
  }
  return h;
}

// Exact vertical-shear affine warp mapping flat world (u, v) onto displaced 3D triangle (u, Y).
// Expands clip polygon slightly outward (0.65 px) so neighboring triangles never show 1px hairline seams.
function drawDisplacedTriangle(cctx, u0, v0, y0, u1, v1, y1, u2, v2, y2, fillStyle) {
  const du1 = u1 - u0;
  const dv1 = v1 - v0;
  const dY1 = y1 - y0;
  const du2 = u2 - u0;
  const dv2 = v2 - v0;
  const dY2 = y2 - y0;
  const det = du1 * dv2 - du2 * dv1;
  if (Math.abs(det) < 1e-4) return;
  const b = (dY1 * dv2 - dY2 * dv1) / det;
  const d = (du1 * dY2 - du2 * dY1) / det;
  if (d <= 0.02) return; // Back-facing slope occluded behind a crest
  const f = y0 - b * u0 - d * v0;

  const cx = (u0 + u1 + u2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const expand = (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * 0.65, y + (dy / len) * 0.65];
  };
  const [p0x, p0y] = expand(u0, y0);
  const [p1x, p1y] = expand(u1, y1);
  const [p2x, p2y] = expand(u2, y2);

  // Fast flat-triangle path: skip save/clip/transform/restore when all 3 vertices share elevation!
  const dy0 = y0 - v0;
  if (Math.abs(dy0 - (y1 - v1)) < 1e-4 && Math.abs(dy0 - (y2 - v2)) < 1e-4) {
    cctx.beginPath();
    cctx.moveTo(p0x, p0y);
    cctx.lineTo(p1x, p1y);
    cctx.lineTo(p2x, p2y);
    cctx.closePath();
    cctx.fillStyle = fillStyle;
    cctx.fill();
    return;
  }

  const minU = Math.min(u0, u1, u2);
  const maxU = Math.max(u0, u1, u2);
  const minV = Math.min(v0, v1, v2);
  const maxV = Math.max(v0, v1, v2);

  cctx.save();
  cctx.beginPath();
  cctx.moveTo(p0x, p0y);
  cctx.lineTo(p1x, p1y);
  cctx.lineTo(p2x, p2y);
  cctx.closePath();
  cctx.clip();
  cctx.transform(1, b, 0, d, 0, f);
  cctx.fillStyle = fillStyle;
  cctx.fillRect(minU - 3, minV - 3, maxU - minU + 6, maxV - minV + 6);
  cctx.restore();
}

function bakeTerrainChunk(state, cx, cy, grassPattern, rockPattern) {
  const { map } = state;
  const stamps = getTerrainStamps();
  const wx0 = cx * CHUNK_SIZE;
  const wy0 = cy * CHUNK_SIZE;
  const pad = 120;

  const vStartX = Math.max(0, Math.floor((wx0 - pad) / TILE_W) - 1);
  const vEndX = Math.min(map.width - 1, Math.ceil((wx0 + CHUNK_SIZE + pad) / TILE_W) + 1);
  const vStartY = Math.max(0, Math.floor((wy0 - pad) / TILE_H) - 1);
  const vEndY = Math.min(map.height - 1, Math.ceil((wy0 + CHUNK_SIZE + pad + 15 * ELEV_SCALE) / TILE_H) + 2);

  const canvas = document.createElement('canvas');
  canvas.width = CHUNK_SIZE * CHUNK_SCALE;
  canvas.height = CHUNK_SIZE * CHUNK_SCALE;
  const cctx = canvas.getContext('2d');

  cctx.save();
  cctx.scale(CHUNK_SCALE, CHUNK_SCALE);
  cctx.translate(-wx0, -wy0);

  // Backdrop base (deep ocean outside coastline)
  cctx.fillStyle = '#18426b';
  cctx.fillRect(wx0, wy0, CHUNK_SIZE, CHUNK_SIZE);

  const grassFill = grassPattern || '#5f8f42';
  const landRx = TILE_W * 0.94;
  const landRy = TILE_H * 1.18;
  const waterRx = TILE_W * 0.98;
  const waterRy = TILE_H * 1.24;
  const shadeRx = TILE_W * 1.12;
  const shadeRy = TILE_H * 1.38;

  const fogPass = [];

  const getVertLit = (gx, gy) => {
    const elev = map.elevation[map.idx(gx, gy)];
    const eL = gx > 0 ? map.elevation[map.idx(gx - 1, gy)] : elev;
    const eR = gx < map.width - 1 ? map.elevation[map.idx(gx + 1, gy)] : elev;
    const eU = gy > 0 ? map.elevation[map.idx(gx, gy - 1)] : elev;
    const eD = gy < map.height - 1 ? map.elevation[map.idx(gx, gy + 1)] : elev;
    // NW sun shines toward SE (+x, +y): lit > 0 sunlit NW slope, lit < 0 shaded SE backslope
    return (eR - eL) * 0.56 + (eD - eU) * 0.78;
  };

  const drawTri = (ax, ay, bx, by, cx2, cy2) => {
    const ia = map.idx(ax, ay);
    const ib = map.idx(bx, by);
    const ic = map.idx(cx2, cy2);
    const ua = (ax + (ay & 1) * 0.5) * TILE_W;
    const va = ay * TILE_H;
    const ya = va - map.elevation[ia] * ELEV_SCALE;
    const ub = (bx + (by & 1) * 0.5) * TILE_W;
    const vb = by * TILE_H;
    const yb = vb - map.elevation[ib] * ELEV_SCALE;
    const uc = (cx2 + (cy2 & 1) * 0.5) * TILE_W;
    const vc = cy2 * TILE_H;
    const yc = vc - map.elevation[ic] * ELEV_SCALE;

    const minX = Math.min(ua, ub, uc);
    const maxX = Math.max(ua, ub, uc);
    const minY = Math.min(ya, yb, yc);
    const maxY = Math.max(ya, yb, yc);
    if (maxX < wx0 - pad || minX > wx0 + CHUNK_SIZE + pad || maxY < wy0 - pad || minY > wy0 + CHUNK_SIZE + pad) {
      return;
    }

    const ta = map.terrain[ia];
    const tb = map.terrain[ib];
    const tc = map.terrain[ic];
    const allWater = isWaterTerrain(ta) && isWaterTerrain(tb) && isWaterTerrain(tc);
    const isMountain = ta === TERRAIN.MOUNTAIN || tb === TERRAIN.MOUNTAIN || tc === TERRAIN.MOUNTAIN;
    let fill = grassFill;
    if (ta === TERRAIN.DEEP_WATER && tb === TERRAIN.DEEP_WATER && tc === TERRAIN.DEEP_WATER) {
      fill = '#144884';
    } else if (allWater) {
      fill = '#2a7eb6';
    } else if (rockPattern && ta === TERRAIN.MOUNTAIN && tb === TERRAIN.MOUNTAIN && tc === TERRAIN.MOUNTAIN) {
      fill = rockPattern;
    }
    drawDisplacedTriangle(cctx, ua, va, ya, ub, vb, yb, uc, vc, yc, fill);

    // True per-triangle 3D directional height shading (crisp Settlers-2 rolling hills & blue-slate mountain valleys!)
    if (!allWater) {
      const litA = getVertLit(ax, ay);
      const litB = getVertLit(bx, by);
      const litC = getVertLit(cx2, cy2);
      const avgLit = (litA + litB + litC) / 3;
      if (Math.abs(litA) > 0.05 || Math.abs(litB) > 0.05 || Math.abs(litC) > 0.05) {
        const shadeCol = isMountain ? [72, 90, 122] : [76, 108, 62];
        const shadeScale = isMountain ? 0.42 : 0.34;
        const sunScale = isMountain ? 0.36 : 0.28;
        // Blend smoothly between dark & bright vertices via linear gradient across the triangle
        const verts = [
          { x: ua, y: ya, l: litA },
          { x: ub, y: yb, l: litB },
          { x: uc, y: yc, l: litC },
        ];
        verts.sort((p, q) => p.l - q.l);
        const vMin = verts[0];
        const vMax = verts[2];
        const cx = (ua + ub + uc) / 3;
        const cy = (ya + yb + yc) / 3;
        const exp = (x, y) => {
          const dx = x - cx, dy = y - cy;
          const len = Math.hypot(dx, dy) || 1;
          return [x + (dx / len) * 0.65, y + (dy / len) * 0.65];
        };
        const [e0x, e0y] = exp(ua, ya);
        const [e1x, e1y] = exp(ub, yb);
        const [e2x, e2y] = exp(uc, yc);

        cctx.beginPath();
        cctx.moveTo(e0x, e0y);
        cctx.lineTo(e1x, e1y);
        cctx.lineTo(e2x, e2y);
        cctx.closePath();

        if (avgLit >= 0) {
          cctx.globalCompositeOperation = 'soft-light';
          const a0 = Math.max(0, Math.min(0.68, vMin.l * sunScale));
          const a1 = Math.max(0, Math.min(0.68, vMax.l * sunScale));
          if (Math.hypot(vMax.x - vMin.x, vMax.y - vMin.y) > 1 && Math.abs(a1 - a0) > 0.02) {
            const g = cctx.createLinearGradient(vMin.x, vMin.y, vMax.x, vMax.y);
            g.addColorStop(0, `rgba(255,250,202,${a0.toFixed(3)})`);
            g.addColorStop(1, `rgba(255,250,202,${a1.toFixed(3)})`);
            cctx.fillStyle = g;
          } else {
            cctx.fillStyle = `rgba(255,250,202,${((a0 + a1) * 0.5).toFixed(3)})`;
          }
          cctx.fill();
        } else {
          cctx.globalCompositeOperation = 'multiply';
          const s0 = Math.max(0, Math.min(0.76, -vMin.l * shadeScale));
          const s1 = Math.max(0, Math.min(0.76, -vMax.l * shadeScale));
          const c0r = Math.round(255 + (shadeCol[0] - 255) * s0);
          const c0g = Math.round(255 + (shadeCol[1] - 255) * s0);
          const c0b = Math.round(255 + (shadeCol[2] - 255) * s0);
          const c1r = Math.round(255 + (shadeCol[0] - 255) * s1);
          const c1g = Math.round(255 + (shadeCol[1] - 255) * s1);
          const c1b = Math.round(255 + (shadeCol[2] - 255) * s1);
          if (Math.hypot(vMax.x - vMin.x, vMax.y - vMin.y) > 1 && Math.abs(s0 - s1) > 0.02) {
            const g = cctx.createLinearGradient(vMin.x, vMin.y, vMax.x, vMax.y);
            g.addColorStop(0, `rgb(${c0r},${c0g},${c0b})`);
            g.addColorStop(1, `rgb(${c1r},${c1g},${c1b})`);
            cctx.fillStyle = g;
          } else {
            cctx.fillStyle = `rgb(${c0r},${c0g},${c0b})`;
          }
          cctx.fill();
        }
        cctx.globalCompositeOperation = 'source-over';
      }
    }
  };

  // Back-to-front row-by-row 3D heightfield rendering:
  // Foreground hill crests physically rise up and occlude valleys, coastlines, and backslopes behind them!
  for (let y = vStartY; y <= vEndY; y++) {
    // 1. Displaced 3D affine-textured triangles spanning row y -> y + 1
    if (y < vEndY) {
      const isEven = (y & 1) === 0;
      for (let x = vStartX; x < vEndX; x++) {
        if (isEven) {
          drawTri(x, y, x + 1, y, x, y + 1);
          drawTri(x + 1, y, x + 1, y + 1, x, y + 1);
        } else {
          drawTri(x, y, x + 1, y + 1, x, y + 1);
          drawTri(x, y, x + 1, y, x + 1, y + 1);
        }
      }
    }

    // 2. Immediately drape feathered biome stamps + Gaussian NW->SE directional hillshading on row y
    for (let x = vStartX; x <= vEndX; x++) {
      const i = map.idx(x, y);
      const vis = state.revealAllMap ? 2 : map.explored[i];
      const elev = map.elevation[i];
      const pos = gridToWorld(x, y, elev);

      if (
        pos.wx + pad < wx0 || pos.wx - pad > wx0 + CHUNK_SIZE ||
        pos.wy + pad < wy0 || pos.wy - pad > wy0 + CHUNK_SIZE
      ) continue;

      if (vis === 0) {
        fogPass.push({ x: pos.wx, y: pos.wy, black: true });
        continue;
      }

      const t = map.terrain[i];
      if (t === TERRAIN.WATER || t === TERRAIN.DEEP_WATER) {
        const st = stamps[t];
        if (st) cctx.drawImage(st, pos.wx - waterRx, pos.wy - waterRy, waterRx * 2, waterRy * 2);
      } else {
        if (t === TERRAIN.MEADOW && stamps.meadowTint) {
          cctx.globalCompositeOperation = 'soft-light';
          cctx.drawImage(stamps.meadowTint, pos.wx - landRx, pos.wy - landRy, landRx * 2, landRy * 2);
          cctx.globalCompositeOperation = 'source-over';
        } else if (t === TERRAIN.HIGHLAND && stamps.highlandTint) {
          cctx.globalCompositeOperation = 'multiply';
          cctx.drawImage(stamps.highlandTint, pos.wx - landRx, pos.wy - landRy, landRx * 2, landRy * 2);
          cctx.globalCompositeOperation = 'source-over';
        } else if (t !== TERRAIN.GRASS && stamps[t]) {
          cctx.drawImage(stamps[t], pos.wx - landRx, pos.wy - landRy, landRx * 2, landRy * 2);
        }
        // Deterministic macro-variation & subtle natural imperfections baked per chunk (0 FPS cost!)
        if (t === TERRAIN.GRASS || t === TERRAIN.MEADOW || t === TERRAIN.HIGHLAND || t === TERRAIN.DRYLAND) {
          let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263);
          h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
          const rVal = (h & 0xffff) / 65536;
          const ox = (((h >>> 16) & 0xff) / 255 - 0.5) * 26;
          const oy = (((h >>> 24) & 0xff) / 255 - 0.5) * 14;
          const macroWave = Math.sin(x * 0.23 + y * 0.17) * 0.5 + Math.cos(x * 0.13 - y * 0.29) * 0.5;

          if (macroWave > 0.32 && stamps.sunMeadow) {
            cctx.globalCompositeOperation = 'soft-light';
            cctx.globalAlpha = Math.min(0.85, (macroWave - 0.30) * 1.15);
            cctx.drawImage(stamps.sunMeadow, pos.wx + ox - landRx * 1.15, pos.wy + oy - landRy * 1.15, landRx * 2.3, landRy * 2.3);
          } else if (macroWave < -0.32 && stamps.mossPatch) {
            cctx.globalCompositeOperation = 'multiply';
            cctx.globalAlpha = Math.min(0.82, (-macroWave - 0.30) * 1.1);
            cctx.drawImage(stamps.mossPatch, pos.wx + ox - landRx * 1.1, pos.wy + oy - landRy * 1.1, landRx * 2.2, landRy * 2.2);
          }
          if (rVal > 0.84 && stamps.earthPatch) {
            cctx.globalCompositeOperation = 'multiply';
            cctx.globalAlpha = 0.58 + (rVal - 0.84) * 2.0;
            cctx.drawImage(stamps.earthPatch, pos.wx + ox - landRx * 0.72, pos.wy + oy - landRy * 0.65, landRx * 1.44, landRy * 1.30);
          }
          if (isTree(map.objectType[i]) && stamps.forestFloor) {
            cctx.globalCompositeOperation = 'multiply';
            cctx.globalAlpha = 0.78;
            cctx.drawImage(stamps.forestFloor, pos.wx - landRx * 0.78, pos.wy - landRy * 0.68, landRx * 1.56, landRy * 1.36);
          }
          cctx.globalCompositeOperation = 'source-over';
          cctx.globalAlpha = 1.0;

          // Subtle hand-painted grass-blade V-tufts, colorful Settlers-2 wildflowers & loam micro-flecks
          if (rVal > 0.12) {
            const specks = rVal > 0.62 ? 6 : rVal > 0.34 ? 4 : 2;
            for (let k = 0; k < specks; k++) {
              const sk = Math.imul(h ^ (k * 2654435761), 1597334677) >>> 0;
              const sx = pos.wx + ((sk & 0xff) / 255 - 0.5) * (TILE_W * 0.92);
              const sy = pos.wy + (((sk >>> 8) & 0xff) / 255 - 0.5) * (TILE_H * 0.95);
              const kind = (sk >>> 16) & 15;
              if (kind < 3) {
                // Crisp sunlit grass-blade V-tuft
                cctx.strokeStyle = 'rgba(148, 186, 78, 0.44)';
                cctx.lineWidth = 0.9;
                cctx.beginPath();
                cctx.moveTo(sx - 1.4, sy - 2.2);
                cctx.lineTo(sx, sy + 0.8);
                cctx.lineTo(sx + 1.5, sy - 1.9);
                cctx.stroke();
              } else if (kind < 5) {
                // Deep emerald under-blade tuft
                cctx.strokeStyle = 'rgba(40, 68, 24, 0.40)';
                cctx.lineWidth = 1.0;
                cctx.beginPath();
                cctx.moveTo(sx - 1.3, sy - 2.0);
                cctx.lineTo(sx, sy + 0.7);
                cctx.lineTo(sx + 1.3, sy - 2.2);
                cctx.stroke();
              } else if (kind < 8) {
                cctx.fillStyle = 'rgba(182, 168, 92, 0.32)'; // dry straw / golden tuft
                cctx.fillRect(sx, sy, 2.0, 1.0);
              } else if (kind === 8) {
                cctx.fillStyle = 'rgba(196, 188, 162, 0.38)'; // minute pebble
                cctx.beginPath();
                cctx.arc(sx, sy, 0.9, 0, Math.PI * 2);
                cctx.fill();
              } else if (kind === 9 || kind === 10) {
                // Tiny Settlers-2 style colorful wildflower blossom!
                const fc = ((sk >>> 24) & 3);
                cctx.fillStyle = fc === 0
                  ? 'rgba(248, 242, 208, 0.82)'   // daisy white
                  : fc === 1
                    ? 'rgba(248, 208, 78, 0.82)'  // buttercup yellow
                    : fc === 2
                      ? 'rgba(240, 148, 178, 0.78)' // soft wild rose pink
                      : 'rgba(186, 152, 232, 0.78)'; // lavender violet
                cctx.beginPath();
                cctx.arc(sx, sy, 1.05, 0, Math.PI * 2);
                cctx.fill();
              } else if (kind === 11) {
                // Tiny green leafy clover tuft
                cctx.fillStyle = 'rgba(54, 96, 36, 0.45)';
                cctx.beginPath();
                cctx.arc(sx, sy, 1.35, 0, Math.PI * 2);
                cctx.fill();
              } else {
                cctx.fillStyle = 'rgba(128, 102, 66, 0.34)'; // warm dry-earth loam speck
                cctx.fillRect(sx, sy, 2.4, 1.3);
              }
            }
          }
        }
        const eL = x > 0 ? map.elevation[map.idx(x - 1, y)] : elev;
        const eR = x < map.width - 1 ? map.elevation[map.idx(x + 1, y)] : elev;
        const eU = y > 0 ? map.elevation[map.idx(x, y - 1)] : elev;
        const eD = y < map.height - 1 ? map.elevation[map.idx(x, y + 1)] : elev;
        // Per-triangle Gouraud shader handles directional slope lighting cleanly; keep subtle crest/valley AO!
        const crest = elev - (eL + eR + eU + eD) * 0.25;
        if (Math.abs(crest) > 0.14) {
          cctx.globalCompositeOperation = crest > 0 ? 'soft-light' : 'multiply';
          cctx.globalAlpha = Math.min(0.75, (Math.abs(crest) - 0.12) * 0.65);
          const st = crest > 0 ? stamps.crestGlow : stamps.valleyAO;
          if (st) cctx.drawImage(st, pos.wx - landRx, pos.wy - landRy, landRx * 2, landRy * 2);
        }
        cctx.globalCompositeOperation = 'source-over';
        cctx.globalAlpha = 1.0;
      }

      if (vis === 1) {
        fogPass.push({ x: pos.wx, y: pos.wy, black: false });
      }
    }
  }

  const fogRx = TILE_W * 1.05;
  const fogRy = TILE_H * 1.35;
  for (const f of fogPass) {
    const st = f.black ? stamps.fogBlack : stamps.fogDim;
    if (st) cctx.drawImage(st, f.x - fogRx, f.y - fogRy, fogRx * 2, fogRy * 2);
  }

  cctx.restore();
  return {
    canvas,
    fogHash: getChunkFogHash(map, state.revealAllMap, vStartX, vEndX, vStartY, vEndY),
    fogVersion: state.fogVersion || 0,
    lastUsed: performance.now(),
  };
}

function renderSmoothTerrain(ctx, state, startX, endX, startY, endY, time) {
  const { map } = state;
  const grassPattern = getTerrainPattern(ctx, 'grass');
  const rockPattern = getTerrainPattern(ctx, 'rock');
  const grassReady = !!grassPattern;

  // Invalidate cache if a new map was generated or grass.png just finished loading
  if (cachedMapRef !== map || cachedGrassReady !== grassReady) {
    terrainChunkCache.clear();
    cachedMapRef = map;
    cachedGrassReady = grassReady;
  }

  const minWx = Math.max(0, startX * TILE_W - TILE_W);
  const maxWx = Math.min(map.width * TILE_W, (endX + 2) * TILE_W);
  const minWy = Math.max(-15 * ELEV_SCALE, startY * TILE_H - 15 * ELEV_SCALE - TILE_H);
  const maxWy = Math.min(map.height * TILE_H + TILE_H, (endY + 2) * TILE_H);

  const cx0 = Math.floor(minWx / CHUNK_SIZE);
  const cx1 = Math.floor(maxWx / CHUNK_SIZE);
  const cy0 = Math.floor(minWy / CHUNK_SIZE);
  const cy1 = Math.floor(maxWy / CHUNK_SIZE);

  const now = performance.now();
  const curFogVersion = state.fogVersion || 0;
  let rebakedThisFrame = 0;

  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const key = `${cx},${cy}`;
      let entry = terrainChunkCache.get(key);

      if (!entry) {
        entry = bakeTerrainChunk(state, cx, cy, grassPattern, rockPattern);
        terrainChunkCache.set(key, entry);
      } else {
        // O(1) fogVersion check skips scanning ~300 tiles per chunk on every normal frame!
        if (rebakedThisFrame < 2 && entry.fogVersion !== curFogVersion) {
          const wx0 = cx * CHUNK_SIZE;
          const wy0 = cy * CHUNK_SIZE;
          const pad = 120;
          const vSX = Math.max(0, Math.floor((wx0 - pad) / TILE_W) - 1);
          const vEX = Math.min(map.width - 1, Math.ceil((wx0 + CHUNK_SIZE + pad) / TILE_W) + 1);
          const vSY = Math.max(0, Math.floor((wy0 - pad) / TILE_H) - 1);
          const vEY = Math.min(map.height - 1, Math.ceil((wy0 + CHUNK_SIZE + pad + 15 * ELEV_SCALE) / TILE_H) + 2);
          const curHash = getChunkFogHash(map, state.revealAllMap, vSX, vEX, vSY, vEY);
          if (curHash !== entry.fogHash) {
            entry = bakeTerrainChunk(state, cx, cy, grassPattern, rockPattern);
            terrainChunkCache.set(key, entry);
            rebakedThisFrame++;
          } else {
            entry.fogVersion = curFogVersion;
          }
        }
        entry.lastUsed = now;
      }

      ctx.drawImage(entry.canvas, cx * CHUNK_SIZE, cy * CHUNK_SIZE, CHUNK_SIZE + 1, CHUNK_SIZE + 1);
    }
  }

  // LRU eviction if cache grows past limit
  if (terrainChunkCache.size > MAX_CACHED_CHUNKS) {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [k, v] of terrainChunkCache.entries()) {
      if (v.lastUsed < oldestTime) {
        oldestTime = v.lastUsed;
        oldestKey = k;
      }
    }
    if (oldestKey) terrainChunkCache.delete(oldestKey);
  }

  // Lightweight live animated water shimmer (single stroke call!)
  ctx.strokeStyle = 'rgba(205, 240, 255, 0.20)';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = startY; y <= endY + 1; y++) {
    for (let x = startX; x <= endX + 1; x++) {
      if (((x * 7 + y * 13) & 3) !== 0) continue;
      if (!map.inBounds(x, y)) continue;
      const i = map.idx(x, y);
      if (!isWaterTerrain(map.terrain[i])) continue;
      if (!state.revealAllMap && map.explored[i] === 0) continue;
      const pos = gridToWorld(x, y, map.elevation[i]);
      const wave = Math.sin(time * 1.9 + x * 0.7 + y * 0.9);
      const len = 6 + wave * 2.5;
      const wy = pos.wy + wave * 1.8;
      ctx.moveTo(pos.wx - len, wy);
      ctx.lineTo(pos.wx + len, wy);
    }
  }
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
      const stoneKey = own === FACTION.AI ? 'border_stone_red' : 'border_stone_blue';
      if (!drawNatureSprite(ctx, stoneKey, pos.wx, pos.wy, 1.0, 0, i)) {
        const fInfo = FACTION_INFO[own];
        ctx.fillStyle = '#332d26';
        ctx.beginPath();
        ctx.ellipse(pos.wx, pos.wy + 1, 5.2, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fInfo.color;
        ctx.fillRect(pos.wx - 2.6, pos.wy - 7, 5.2, 7.5);
      }
    }
  }
}

export { renderSmoothTerrain, renderTerritoryBorders };
