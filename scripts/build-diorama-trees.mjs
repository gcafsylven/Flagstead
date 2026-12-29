#!/usr/bin/env node
// Flagstead — Cohesive 3D Sculpted Diorama Woodland Asset Builder
// Uses Apple Vision cutouts lifted from assets/_staging/mockup_forest.png
// (stored in assets/_staging/diorama_candidates/) to build:
//   - assets/nature/tree_pine.png      + 16f wind strip
//   - assets/nature/tree_oak.png       + 16f wind strip
//   - assets/nature/tree_autumn.png    + 16f wind strip (warm terracotta/amber recolor of oak)
//   - assets/nature/tree_birch.png     + 16f wind strip (sunlit lime-green sculpted 3D deciduous tree)
//   - assets/nature/bush.png
//   - assets/nature/bush_autumn.png
//   - assets/nature/berries.png        (3D-shaded crimson berry clusters on bush.png)
//   - assets/shadows/shadow_canopy.png (rich dark forest-shadow 128x64)
//   - assets/shadows/shadow_ground.png (rich dark forest-shadow 96x48)
//   - Diagnostic contact sheet in scratch/diorama_trees_verify.png

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const CAND_DIR = path.join(ROOT, 'assets/_staging/diorama_candidates');
const OUT_NATURE = path.join(ROOT, 'assets/nature');
const OUT_SHADOWS = path.join(ROOT, 'assets/shadows');
const GRASS_PATH = path.join(ROOT, 'assets/terrain/grass.png');
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/diorama_trees_verify.png';

const FRAMES = 16;
const PAD_X = 8;
const PAD_TOP = 6;

// --- Pure-Node PNG Reader & Writer ---
function parsePNG(buf) {
  let pos = 8, width = 0, height = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  const bpp = colorType === 6 ? 4 : colorType === 3 ? 1 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp + 1;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const prev = new Uint8Array(width * bpp);
  const cur = new Uint8Array(width * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const ro = y * stride, ft = raw[ro];
    for (let i = 0; i < width * bpp; i++) {
      const x = raw[ro + 1 + i];
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = x;
      if (ft === 1) v = (x + a) & 255;
      else if (ft === 2) v = (x + b) & 255;
      else if (ft === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (ft === 4) v = (x + paeth(a, b, c)) & 255;
      cur[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp, di = (y * width + x) * 4;
      rgba[di] = cur[si];
      rgba[di + 1] = cur[si + 1];
      rgba[di + 2] = cur[si + 2];
      rgba[di + 3] = bpp === 4 ? cur[si + 3] : 255;
    }
    prev.set(cur);
  }
  return { width, height, rgba };
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const tb = Buffer.from(type, 'ascii');
  const l = Buffer.alloc(4); l.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([tb, data]);
  const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([l, body, cr]);
}
function writePNG(fp, w, h, rgba) {
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const st = w * 4 + 1;
  const raw = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) {
    raw[y * st] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * st + 1);
  }
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ih),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]));
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function keepMainComponent(img, anchorX = 0.5, anchorY = 0.55) {
  const { width: w, height: h, rgba } = img;
  const out = new Uint8ClampedArray(rgba);
  const visited = new Uint8Array(w * h);
  const sx = Math.max(0, Math.min(w - 1, Math.round(w * anchorX)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(h * anchorY)));
  // Find nearest opaque pixel to anchor
  let best = -1, bestD = 1e9;
  for (let y = Math.max(0, sy - 30); y <= Math.min(h - 1, sy + 30); y++) {
    for (let x = Math.max(0, sx - 30); x <= Math.min(w - 1, sx + 30); x++) {
      const i = y * w + x;
      if (out[i * 4 + 3] > 60) {
        const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
  }
  if (best < 0) return { width: w, height: h, rgba: out };
  const q = [best];
  visited[best] = 1;
  let head = 0;
  while (head < q.length) {
    const idx = q[head++];
    const cx = idx % w, cy = (idx / w) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (visited[ni] || out[ni * 4 + 3] < 24) continue;
        visited[ni] = 1;
        q.push(ni);
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (!visited[i]) out[i * 4 + 3] = 0;
  }
  return { width: w, height: h, rgba: out };
}

function decontaminateEdgeGrass(img) {
  // Very subtle grass-edge decontamination on semi-transparent border pixels only
  const { width: w, height: h, rgba } = img;
  const out = new Uint8ClampedArray(rgba);
  const bgR = 106, bgG = 142, bgB = 50;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = out[i + 3];
      if (a <= 4 || a >= 235) continue;
      const af = a / 255;
      // Blend weakly toward decontaminated foreground (avoids harsh clipping on leaves)
      const mix = (1 - af) * 0.45;
      const dr = clamp255((out[i] - bgR * (1 - af)) / Math.max(0.25, af));
      const dg = clamp255((out[i + 1] - bgG * (1 - af)) / Math.max(0.25, af));
      const db = clamp255((out[i + 2] - bgB * (1 - af)) / Math.max(0.25, af));
      out[i] = clamp255(out[i] * (1 - mix) + dr * mix);
      out[i + 1] = clamp255(out[i + 1] * (1 - mix) + dg * mix);
      out[i + 2] = clamp255(out[i + 2] * (1 - mix) + db * mix);
    }
  }
  return { width: w, height: h, rgba: out };
}

function trimImage(img, alphaThresh = 16, padPx = 4) {
  const { width: w, height: h, rgba } = img;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > alphaThresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return img;
  minX = Math.max(0, minX - padPx);
  minY = Math.max(0, minY - padPx);
  maxX = Math.min(w - 1, maxX + padPx);
  maxY = Math.min(h - 1, maxY + padPx);
  const nw = maxX - minX + 1, nh = maxY - minY + 1;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const so = ((minY + y) * w + minX) * 4;
    out.set(rgba.subarray(so, so + nw * 4), y * nw * 4);
  }
  return { width: nw, height: nh, rgba: out };
}

function downsamplePremul(src, dstW, dstH) {
  const { width: sw, height: sh, rgba } = src;
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sxScale = sw / dstW, syScale = sh / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = dy * syScale, y1 = (dy + 1) * syScale;
    const iy0 = Math.max(0, Math.floor(y0)), iy1 = Math.min(sh - 1, Math.ceil(y1) - 1);
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = dx * sxScale, x1 = (dx + 1) * sxScale;
      const ix0 = Math.max(0, Math.floor(x0)), ix1 = Math.min(sw - 1, Math.ceil(x1) - 1);
      let pr = 0, pg = 0, pb = 0, pa = 0, wSum = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (wx <= 0) continue;
          const wt = wx * wy, si = (sy * sw + sx) * 4, a = rgba[si + 3] / 255;
          pr += rgba[si] * a * wt;
          pg += rgba[si + 1] * a * wt;
          pb += rgba[si + 2] * a * wt;
          pa += a * wt;
          wSum += wt;
        }
      }
      const di = (dy * dstW + dx) * 4;
      const avgA = wSum > 0 ? pa / wSum : 0;
      if (pa > 1e-6 && avgA > 1 / 510) {
        out[di] = clamp255(pr / pa);
        out[di + 1] = clamp255(pg / pa);
        out[di + 2] = clamp255(pb / pa);
        out[di + 3] = clamp255(avgA * 255);
      }
    }
  }
  return { width: dstW, height: dstH, rgba: out };
}

function fitToBox(img, maxW, maxH) {
  const scale = Math.min(maxW / img.width, maxH / img.height);
  return {
    outW: Math.round(img.width * scale),
    outH: Math.round(img.height * scale),
    base2x: downsamplePremul(img, Math.round(img.width * scale * 2), Math.round(img.height * scale * 2)),
  };
}

function samplePremul(rgba, w, h, fx, fy) {
  if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) return [0, 0, 0, 0];
  const cx = Math.max(0, Math.min(w - 1.001, fx));
  const cy = Math.max(0, Math.min(h - 1.001, fy));
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const tx = cx - x0, ty = cy - y0;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
  const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4, i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
  const a00 = rgba[i00 + 3] / 255, a10 = rgba[i10 + 3] / 255, a01 = rgba[i01 + 3] / 255, a11 = rgba[i11 + 3] / 255;
  return [
    rgba[i00] * a00 * w00 + rgba[i10] * a10 * w10 + rgba[i01] * a01 * w01 + rgba[i11] * a11 * w11,
    rgba[i00 + 1] * a00 * w00 + rgba[i10 + 1] * a10 * w10 + rgba[i01 + 1] * a01 * w01 + rgba[i11 + 1] * a11 * w11,
    rgba[i00 + 2] * a00 * w00 + rgba[i10 + 2] * a10 * w10 + rgba[i01 + 2] * a01 * w01 + rgba[i11 + 2] * a11 * w11,
    a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11,
  ];
}

// --- Clean the diagonal pine overlap from oak_left_cut.png ---
function cleanOakCutout(raw) {
  const { width: w, height: h, rgba } = raw;
  const out = new Uint8ClampedArray(rgba);
  // Diagonal boundary cleanly separating the right-most oak crown from the neighboring pine tree:
  // Above y=135: keep up to x=319; between y=135..265: diagonal inward from x=286 -> x=254;
  // below y=265: trim far right > 258 so only oak trunk & roots remain
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (out[i + 3] === 0) continue;
      let maxX = w;
      if (y < 135) {
        maxX = 282;
      } else if (y >= 135 && y < 210) {
        maxX = 282 - ((y - 135) / 75) * 15;
      } else if (y >= 210 && y < 275) {
        maxX = 267 - ((y - 210) / 65) * 15;
      } else if (y >= 275) {
        maxX = 250;
      }
      if (x > maxX) {
        out[i + 3] = 0;
        continue;
      }
      // Trim tiny bottom-center orange bush tip touching y > 322
      const r = out[i], g = out[i + 1], b = out[i + 2];
      if (y > 320 && x > 105 && x < 215 && r > g * 1.15 && r > b * 2.0) {
        out[i + 3] = 0;
      }
      // Trim cool teal pine tip peeking just inside diagonal edge
      if (x > 254 && y > 130 && g > r * 1.18 && b > r * 0.62) {
        out[i + 3] = 0;
      }
    }
  }
  return trimImage(decontaminateEdgeGrass(keepMainComponent({ width: w, height: h, rgba: out }, 0.45, 0.50)), 18, 4);
}

// --- Recolor sculpted oak into warm terracotta-harmonizing autumn amber/russet/ochre ---
function recolorAutumn(img) {
  const { width: w, height: h, rgba } = img;
  const out = new Uint8ClampedArray(rgba);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const i = (y * w + x) * 4;
      if (out[i + 3] < 8) continue;
      const r = out[i], g = out[i + 1], b = out[i + 2];
      // Strictly protect the warm brown gnarled trunk & flared roots!
      if (ny > 0.67 && Math.abs(nx - 0.51) < 0.25) continue;
      const isBrownBark = r > g * 1.07 && b < g * 0.85 && (r - b) > 18 && ny > 0.42 && Math.abs(nx - 0.51) < 0.16;
      if (isBrownBark) continue;
      const isFoliage = g >= r * 0.86 && g > b * 1.15 && (g - b) > 10;
      if (!isFoliage) continue;

      const greenness = clamp01(((g - b) / Math.max(1, g)) * 1.45) * clamp01((g - r * 0.80) / 30);
      if (greenness <= 0.01) continue;

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Match warm burnt-amber, terracotta russet, and golden-ochre hues directly from bush_aut_cut.png
      const wave =
        Math.sin(nx * 8.5 + ny * 5.8) * 0.45 +
        Math.sin(nx * 15.7 - ny * 10.3 + 1.2) * 0.30 +
        Math.sin(ny * 4.5 + 0.5) * 0.25;
      const sunBias = clamp01((lum - 0.15) / 0.46);
      const t = clamp01(0.46 + wave * 0.26 + sunBias * 0.36 - ny * 0.16);

      let tr, tg, tb;
      if (t < 0.32) {
        const u = t / 0.32;
        tr = 86 + u * 62; tg = 36 + u * 30; tb = 16 + u * 6;
      } else if (t < 0.68) {
        const u = (t - 0.32) / 0.36;
        tr = 148 + u * 56; tg = 66 + u * 48; tb = 22 + u * 8;
      } else {
        const u = (t - 0.68) / 0.32;
        tr = 204 + u * 28; tg = 114 + u * 48; tb = 30 + u * 16;
      }

      const shade = clamp01(0.32 + lum * 1.55);
      const mix = greenness * 0.96;
      out[i] = clamp255(r + (tr * shade - r) * mix);
      out[i + 1] = clamp255(g + (tg * shade - g) * mix);
      out[i + 2] = clamp255(b + (tb * shade - b) * mix);
    }
  }
  return { width: w, height: h, rgba: out };
}

// --- Blit helper with optional flip, scale, tint, and directional brightness ---
function blitScaled(dst, dw, dh, src, cx, cy, scaleX, scaleY, opts = {}) {
  const flipX = opts.flipX ? -1 : 1;
  const sw = src.width, sh = src.height;
  const hw = Math.abs(sw * scaleX) * 0.5;
  const hh = Math.abs(sh * scaleY) * 0.5;
  const x0 = Math.max(0, Math.floor(cx - hw - 1));
  const x1 = Math.min(dw - 1, Math.ceil(cx + hw + 1));
  const y0 = Math.max(0, Math.floor(cy - hh - 1));
  const y1 = Math.min(dh - 1, Math.ceil(cy + hh + 1));
  const bright = opts.bright ?? 1.0;
  const rMul = opts.rMul ?? 1.0;
  const gMul = opts.gMul ?? 1.0;
  const bMul = opts.bMul ?? 1.0;
  const alphaMul = opts.alphaMul ?? 1.0;
  const bottomDark = opts.bottomDark ?? 0.0;

  for (let y = y0; y <= y1; y++) {
    const sy = ((y - cy) / scaleY) + sh * 0.5;
    if (sy < -0.5 || sy > sh - 0.5) continue;
    const ny = clamp01(sy / sh);
    for (let x = x0; x <= x1; x++) {
      const sx = (((x - cx) * flipX) / scaleX) + sw * 0.5;
      if (sx < -0.5 || sx > sw - 0.5) continue;
      const [pr, pg, pb, sa0] = samplePremul(src.rgba, sw, sh, sx, sy);
      const sa = sa0 * alphaMul;
      if (sa <= 0.004) continue;
      const shade = bright * (1 - bottomDark * smoothstep(0.45, 1.0, ny));
      const sr = clamp255((pr / sa0) * shade * rMul);
      const sg = clamp255((pg / sa0) * shade * gMul);
      const sb = clamp255((pb / sa0) * shade * bMul);
      const di = (y * dw + x) * 4;
      const da = dst[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0.001) continue;
      dst[di] = clamp255((sr * sa + dst[di] * da * (1 - sa)) / outA);
      dst[di + 1] = clamp255((sg * sa + dst[di + 1] * da * (1 - sa)) / outA);
      dst[di + 2] = clamp255((sb * sa + dst[di + 2] * da * (1 - sa)) / outA);
      dst[di + 3] = clamp255(outA * 255);
    }
  }
}

// --- Extract a single sculpted lime-green leaf dome from birch_tight_cut.png ---
function extractDome(src, yMaxFrac) {
  const { width: w, height: h, rgba } = src;
  const maxY = Math.floor(h * yMaxFrac);
  const out = new Uint8ClampedArray(w * maxY * 4);
  for (let y = 0; y < maxY; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = (y * w + x) * 4;
      // Only take upper sculpted green leaf pixels (exclude any brown trunk below dome)
      const r = rgba[si], g = rgba[si + 1], b = rgba[si + 2], a = rgba[si + 3];
      if (a < 20) continue;
      const fadeBottom = y > maxY - 12 ? (maxY - y) / 12 : 1;
      out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = clamp255(a * fadeBottom);
    }
  }
  return trimImage({ width: w, height: maxY, rgba: out }, 20, 2);
}

// --- Build cohesive sculpted sunlit chartreuse-lime deciduous tree (tree_birch) ---
// Uses the exact 10/10 Vision-cutout trunk, roots, and front leaf mound from birch_tight_cut.png
// stacked with sculpted 3D leaf mounds from birch_tight_cut + bush_bc_cut matching the exact mockup silhouette!
function buildSunlitDeciduousTree() {
  const tightRaw = parsePNG(fs.readFileSync(path.join(CAND_DIR, 'birch_tight_cut.png')));
  // Clean off the stray right-side shadow leaf protrusion (x > 195)
  const tightCleanRgba = new Uint8ClampedArray(tightRaw.rgba);
  for (let y = 0; y < tightRaw.height; y++) {
    for (let x = 0; x < tightRaw.width; x++) {
      const i = (y * tightRaw.width + x) * 4;
      if (x > 194 || (x > 176 && y < 225)) tightCleanRgba[i + 3] = 0;
    }
  }
  const baseUnit = trimImage(
    decontaminateEdgeGrass(keepMainComponent({ width: tightRaw.width, height: tightRaw.height, rgba: tightCleanRgba }, 0.45, 0.72)),
    20,
    2
  );
  // Extract the clean sculpted lime-green leaf mound from the top of baseUnit
  const moundLime = extractDome(baseUnit, 0.56);

  // Also grab a slightly broader sunlit sculpted mound from bush_bc_cut.png (re-warmed to chartreuse-lime)
  const bushSrc = trimImage(decontaminateEdgeGrass(keepMainComponent(parsePNG(fs.readFileSync(path.join(CAND_DIR, 'bush_bc_cut.png'))), 0.5, 0.5)), 20, 2);

  // Build canvas in 2x-ish working resolution
  const W = 280, H = 370;
  const rgba = new Uint8ClampedArray(W * H * 4);

  // Layer 1 (back / deep canopy shadow puffs for rich 3D depth)
  blitScaled(rgba, W, H, bushSrc, 142, 132, 0.76, 0.78, { bright: 0.72, rMul: 0.90, gMul: 1.06, bMul: 0.92, bottomDark: 0.25 });
  blitScaled(rgba, W, H, bushSrc, 96, 174, 0.62, 0.66, { flipX: true, bright: 0.70, rMul: 0.88, gMul: 1.05, bMul: 0.92, bottomDark: 0.28 });
  blitScaled(rgba, W, H, bushSrc, 186, 168, 0.66, 0.68, { bright: 0.66, rMul: 0.86, gMul: 1.02, bMul: 0.95, bottomDark: 0.30 });

  // Layer 2 (real Vision-cutout trunk + flared roots + lower sculpted hero dome!)
  blitScaled(rgba, W, H, baseUnit, 140, 260, 0.98, 0.98, { bright: 1.0, bottomDark: 0.0 });

  // Layer 3 (sculpted mid-crown rounded leaf clusters — matching sunlit top-left illumination!)
  blitScaled(rgba, W, H, moundLime, 78, 198, 0.78, 0.80, { flipX: true, bright: 0.97, rMul: 0.98, gMul: 1.03, bMul: 0.94, bottomDark: 0.22 });
  blitScaled(rgba, W, H, moundLime, 200, 194, 0.74, 0.78, { bright: 0.88, rMul: 0.93, gMul: 1.00, bMul: 0.95, bottomDark: 0.28 });
  blitScaled(rgba, W, H, moundLime, 138, 166, 0.86, 0.86, { flipX: true, bright: 1.04, rMul: 1.01, gMul: 1.04, bMul: 0.94, bottomDark: 0.20 });

  // Layer 4 (upper sunlit chartreuse-lime clusters)
  blitScaled(rgba, W, H, moundLime, 86, 120, 0.75, 0.77, { bright: 1.04, rMul: 1.03, gMul: 1.05, bMul: 0.92, bottomDark: 0.22 });
  blitScaled(rgba, W, H, moundLime, 192, 118, 0.69, 0.73, { flipX: true, bright: 0.93, rMul: 0.97, gMul: 1.02, bMul: 0.94, bottomDark: 0.26 });
  blitScaled(rgba, W, H, moundLime, 138, 76, 0.78, 0.80, { bright: 1.06, rMul: 1.04, gMul: 1.06, bMul: 0.92, bottomDark: 0.24 });

  // Small crisp sunlit accent puffs tucked into shoulder transitions
  blitScaled(rgba, W, H, moundLime, 112, 98, 0.56, 0.58, { flipX: true, bright: 1.07, rMul: 1.04, gMul: 1.06, bMul: 0.92, bottomDark: 0.18 });
  blitScaled(rgba, W, H, moundLime, 166, 102, 0.52, 0.54, { bright: 0.98, rMul: 0.99, gMul: 1.03, bMul: 0.94, bottomDark: 0.22 });

  // Re-stamp lower hero dome + trunk front cleanly so the trunk transition is razor-sharp!
  blitScaled(rgba, W, H, baseUnit, 140, 260, 0.98, 0.98, { bright: 1.0, bottomDark: 0.0 });

  return trimImage({ width: W, height: H, rgba }, 18, 4);
}

// --- Add proportionally small 3D-shaded crimson berry clusters to sculpted green bush ---
function buildBerryBush(bushImg) {
  const { width: w, height: h, rgba } = bushImg;
  const out = new Uint8ClampedArray(rgba);
  // 5 tasteful woodland berry clusters nestled across the sculpted mounds
  const clusters = [
    [0.34, 0.34], [0.56, 0.26], [0.68, 0.44], [0.46, 0.55], [0.24, 0.56],
    [0.62, 0.65], [0.35, 0.68],
  ];
  const rBerry = Math.max(2.6, Math.min(w, h) * 0.025);
  for (const [cxN, cyN] of clusters) {
    const cx = cxN * w, cy = cyN * h;
    // Skip if base pixel is transparent
    if (out[(Math.round(cy) * w + Math.round(cx)) * 4 + 3] < 180) continue;
    const offsets = [[-rBerry * 1.1, rBerry * 0.45], [rBerry * 1.0, rBerry * 0.6], [0, -rBerry * 0.65]];
    for (const [ox, oy] of offsets) {
      const bx = cx + ox, by = cy + oy;
      // Soft contact AO shadow directly under each berry
      for (let y = Math.floor(by - rBerry * 1.6); y <= Math.ceil(by + rBerry * 1.8); y++) {
        if (y < 0 || y >= h) continue;
        for (let x = Math.floor(bx - rBerry * 1.6); x <= Math.ceil(bx + rBerry * 1.6); x++) {
          if (x < 0 || x >= w) continue;
          const i = (y * w + x) * 4;
          if (out[i + 3] < 120) continue;
          const dSh = Math.hypot(x - (bx + rBerry * 0.3), y - (by + rBerry * 0.45)) / (rBerry * 1.25);
          if (dSh < 1) {
            const k = 1 - (1 - dSh * dSh) * 0.34;
            out[i] = clamp255(out[i] * k);
            out[i + 1] = clamp255(out[i + 1] * k);
            out[i + 2] = clamp255(out[i + 2] * k);
          }
        }
      }
      // 3D glossy crimson berry
      for (let y = Math.floor(by - rBerry - 1); y <= Math.ceil(by + rBerry + 1); y++) {
        if (y < 0 || y >= h) continue;
        for (let x = Math.floor(bx - rBerry - 1); x <= Math.ceil(bx + rBerry + 1); x++) {
          if (x < 0 || x >= w) continue;
          const i = (y * w + x) * 4;
          if (out[i + 3] < 120) continue;
          const dx = (x - bx) / rBerry, dy = (y - by) / rBerry;
          const d = Math.hypot(dx, dy);
          if (d > 1.05) continue;
          const a = clamp01((1.05 - d) / 0.22);
          const nz = Math.sqrt(Math.max(0, 1 - d * d));
          const diff = clamp01(-0.42 * dx - 0.48 * dy + 0.77 * nz);
          const spec = Math.pow(clamp01(-0.42 * dx - 0.48 * dy + 0.90 * nz), 10) * 0.62;
          const br = clamp255(112 + diff * 124 + spec * 180);
          const bg = clamp255(18 + diff * 26 + spec * 155);
          const bb = clamp255(22 + diff * 22 + spec * 145);
          out[i] = clamp255(out[i] * (1 - a) + br * a);
          out[i + 1] = clamp255(out[i + 1] * (1 - a) + bg * a);
          out[i + 2] = clamp255(out[i + 2] * (1 - a) + bb * a);
        }
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

// --- Rich dark woodland ground shadows (zero washed-out grey!) ---
function writeShadowOval(fp, w, h, peakAlpha) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ny = ((y + 0.5) / h) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const nx = ((x + 0.5) / w) * 2 - 1;
      const d = Math.hypot(nx, ny);
      if (d >= 1) continue;
      // Smooth cubic-Gaussian blend from solid shaded core to invisible outer feather
      const t = 1 - d;
      const falloff = t * t * (3 - 2 * t) * Math.exp(-d * d * 0.85);
      const di = (y * w + x) * 4;
      rgba[di] = 12;
      rgba[di + 1] = 26;
      rgba[di + 2] = 8;
      rgba[di + 3] = clamp255(peakAlpha * falloff * 255);
    }
  }
  writePNG(fp, w, h, rgba);
  console.log(`  Wrote ${path.relative(ROOT, fp)} (${w}x${h}, peakAlpha=${peakAlpha})`);
}

// --- 16-Frame Calm Whisper-Subtle Outer-Branch Wind Strip ---
function buildTrunkMask(species, img) {
  const { width: w, height: h, rgba } = img;
  const mask = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 8) continue;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      let lock = 0;
      if (species === 'pine') {
        if (ny > 0.78) lock = smoothstep(0.78, 0.85, ny);
        if (Math.abs(nx - 0.50) < 0.11 && ny > 0.70) {
          lock = Math.max(lock, smoothstep(0.11, 0.05, Math.abs(nx - 0.50)) * smoothstep(0.70, 0.78, ny));
        }
      } else {
        // Oak, Autumn, AND new warm-brown-bark Birch all lock brown trunk & flared roots!
        if (ny > 0.70) lock = smoothstep(0.70, 0.78, ny);
        const isBrownBark = r > g * 1.04 && b < g * 0.90 && (r - b) > 14;
        if (isBrownBark && ny > 0.34) {
          const core = smoothstep(0.24, 0.10, Math.abs(nx - 0.50)) * smoothstep(0.42, 0.62, ny);
          lock = Math.max(lock, core);
        }
      }
      mask[y * w + x] = clamp01(lock);
    }
  }
  return mask;
}

const CLUSTER_SPECS = {
  birch: [
    { cx: 0.50, cy: 0.15, rx: 0.19, ry: 0.12, px: 0.50, py: 0.28, ampX: 2.15, ampY: 0.24, rotDeg: 0.52, phase: 0.00 },
    { cx: 0.30, cy: 0.26, rx: 0.15, ry: 0.11, px: 0.44, py: 0.34, ampX: 2.50, ampY: 0.30, rotDeg: 0.62, phase: 1.25 },
    { cx: 0.70, cy: 0.26, rx: 0.15, ry: 0.11, px: 0.56, py: 0.34, ampX: 2.45, ampY: 0.30, rotDeg: 0.60, phase: 2.45 },
    { cx: 0.25, cy: 0.48, rx: 0.15, ry: 0.12, px: 0.41, py: 0.46, ampX: 2.85, ampY: 0.36, rotDeg: 0.72, phase: 3.60 },
    { cx: 0.75, cy: 0.48, rx: 0.15, ry: 0.12, px: 0.59, py: 0.46, ampX: 2.75, ampY: 0.34, rotDeg: 0.68, phase: 4.80 },
    { cx: 0.50, cy: 0.42, rx: 0.17, ry: 0.12, px: 0.50, py: 0.48, ampX: 2.10, ampY: 0.22, rotDeg: 0.46, phase: 0.85 },
  ],
  oak: [
    { cx: 0.49, cy: 0.16, rx: 0.20, ry: 0.11, px: 0.49, py: 0.30, ampX: 2.05, ampY: 0.22, rotDeg: 0.48, phase: 0.20 },
    { cx: 0.28, cy: 0.24, rx: 0.15, ry: 0.10, px: 0.42, py: 0.35, ampX: 2.45, ampY: 0.28, rotDeg: 0.58, phase: 1.40 },
    { cx: 0.71, cy: 0.24, rx: 0.15, ry: 0.10, px: 0.57, py: 0.35, ampX: 2.50, ampY: 0.30, rotDeg: 0.62, phase: 2.55 },
    { cx: 0.19, cy: 0.42, rx: 0.14, ry: 0.12, px: 0.36, py: 0.44, ampX: 2.90, ampY: 0.36, rotDeg: 0.72, phase: 3.70 },
    { cx: 0.81, cy: 0.42, rx: 0.14, ry: 0.12, px: 0.64, py: 0.44, ampX: 2.85, ampY: 0.36, rotDeg: 0.70, phase: 4.95 },
    { cx: 0.24, cy: 0.56, rx: 0.14, ry: 0.10, px: 0.38, py: 0.52, ampX: 2.55, ampY: 0.32, rotDeg: 0.60, phase: 0.90 },
    { cx: 0.76, cy: 0.54, rx: 0.14, ry: 0.10, px: 0.61, py: 0.52, ampX: 2.55, ampY: 0.32, rotDeg: 0.60, phase: 5.55 },
  ],
  pine: [
    { cx: 0.50, cy: 0.14, rx: 0.13, ry: 0.09, px: 0.50, py: 0.24, ampX: 2.25, ampY: 0.22, rotDeg: 0.60, phase: 0.00 },
    { cx: 0.39, cy: 0.28, rx: 0.12, ry: 0.07, px: 0.49, py: 0.26, ampX: 2.15, ampY: 0.24, rotDeg: 0.48, phase: 1.15 },
    { cx: 0.61, cy: 0.28, rx: 0.12, ry: 0.07, px: 0.51, py: 0.26, ampX: 2.15, ampY: 0.24, rotDeg: 0.48, phase: 2.25 },
    { cx: 0.32, cy: 0.42, rx: 0.14, ry: 0.08, px: 0.49, py: 0.39, ampX: 2.50, ampY: 0.28, rotDeg: 0.58, phase: 3.30 },
    { cx: 0.68, cy: 0.42, rx: 0.14, ry: 0.08, px: 0.51, py: 0.39, ampX: 2.50, ampY: 0.28, rotDeg: 0.58, phase: 4.35 },
    { cx: 0.27, cy: 0.56, rx: 0.16, ry: 0.08, px: 0.48, py: 0.53, ampX: 2.85, ampY: 0.34, rotDeg: 0.66, phase: 5.20 },
    { cx: 0.73, cy: 0.56, rx: 0.16, ry: 0.08, px: 0.52, py: 0.53, ampX: 2.85, ampY: 0.34, rotDeg: 0.66, phase: 0.65 },
    { cx: 0.23, cy: 0.70, rx: 0.16, ry: 0.08, px: 0.44, py: 0.66, ampX: 2.65, ampY: 0.32, rotDeg: 0.60, phase: 1.85 },
    { cx: 0.77, cy: 0.70, rx: 0.16, ry: 0.08, px: 0.56, py: 0.66, ampX: 2.65, ampY: 0.32, rotDeg: 0.60, phase: 3.00 },
  ],
};

function buildWindStrip(species, base2x, baseOutW, baseOutH) {
  const workW = base2x.width, workH = base2x.height;
  const scaleFactor = workW / baseOutW;
  const padX2 = Math.round(PAD_X * scaleFactor);
  const padTop2 = Math.round(PAD_TOP * scaleFactor);
  const cellW2 = workW + padX2 * 2, cellH2 = workH + padTop2;

  const outCellW = baseOutW + PAD_X * 2, outCellH = baseOutH + PAD_TOP;
  const stripRGBA = new Uint8ClampedArray(outCellW * FRAMES * outCellH * 4);

  const trunkMask = buildTrunkMask(species, base2x);
  const specs = CLUSTER_SPECS[species === 'autumn' ? 'oak' : species];

  const totalMoveMask = new Float32Array(workW * workH);
  const clusterLayers = specs.map((sp) => {
    const cx = sp.cx * workW, cy = sp.cy * workH;
    const rx = sp.rx * workW, ry = sp.ry * workH;
    const layer = new Uint8ClampedArray(workW * workH * 4);
    for (let y = 0; y < workH; y++) {
      const dy = (y - cy) / ry;
      if (Math.abs(dy) >= 1) continue;
      for (let x = 0; x < workW; x++) {
        const dx = (x - cx) / rx;
        const d = Math.hypot(dx, dy);
        if (d >= 1) continue;
        const feather = 0.5 * (1 + Math.cos(Math.PI * smoothstep(0.28, 1.0, d)));
        const idx = y * workW + x;
        const w = feather * (1 - trunkMask[idx]);
        if (w <= 0.004) continue;
        const pi = idx * 4;
        const a = base2x.rgba[pi + 3];
        if (a < 2) continue;
        layer[pi] = base2x.rgba[pi];
        layer[pi + 1] = base2x.rgba[pi + 1];
        layer[pi + 2] = base2x.rgba[pi + 2];
        layer[pi + 3] = clamp255(a * w);
        if (w > totalMoveMask[idx]) totalMoveMask[idx] = w;
      }
    }
    return { sp, layer, px: sp.px * workW + padX2, py: sp.py * workH + padTop2 };
  });

  const underlay = new Float32Array(cellW2 * cellH2 * 4);
  const trunkOverlay = new Float32Array(cellW2 * cellH2 * 4);
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      const idx = y * workW + x, si = idx * 4, a = base2x.rgba[si + 3] / 255;
      if (a <= 0) continue;
      const shade = 1 - totalMoveMask[idx] * 0.09;
      const di = ((y + padTop2) * cellW2 + (x + padX2)) * 4;
      underlay[di] = base2x.rgba[si] * shade * a;
      underlay[di + 1] = base2x.rgba[si + 1] * shade * a;
      underlay[di + 2] = base2x.rgba[si + 2] * shade * a;
      underlay[di + 3] = a;
      const m = trunkMask[idx];
      if (m > 0.01) {
        const ta = a * m;
        trunkOverlay[di] = base2x.rgba[si] * ta;
        trunkOverlay[di + 1] = base2x.rgba[si + 1] * ta;
        trunkOverlay[di + 2] = base2x.rgba[si + 2] * ta;
        trunkOverlay[di + 3] = ta;
      }
    }
  }

  const frameBuf = new Float32Array(cellW2 * cellH2 * 4);
  const frameOut = new Uint8ClampedArray(cellW2 * cellH2 * 4);
  const previewFrames = {};
  for (let f = 0; f < FRAMES; f++) {
    const theta = (2 * Math.PI * f) / FRAMES;
    frameBuf.set(underlay);
    for (const cl of clusterLayers) {
      const { sp, layer, px, py } = cl;
      const pulse = Math.sin(theta + sp.phase);
      const gust = pulse * pulse * pulse * 0.85 + 0.15 * Math.sin(2 * theta + sp.phase * 1.7);
      const dyPulse = Math.sin(theta + sp.phase * 1.3);
      const dx = gust * sp.ampX * scaleFactor;
      const dy = dyPulse * sp.ampY * scaleFactor;
      const ang = gust * ((sp.rotDeg * Math.PI) / 180);
      const cosA = Math.cos(-ang), sinA = Math.sin(-ang);
      const bx0 = Math.max(0, Math.floor((sp.cx - sp.rx) * workW + padX2 + dx - 8));
      const bx1 = Math.min(cellW2 - 1, Math.ceil((sp.cx + sp.rx) * workW + padX2 + dx + 8));
      const by0 = Math.max(0, Math.floor((sp.cy - sp.ry) * workH + padTop2 + dy - 8));
      const by1 = Math.min(cellH2 - 1, Math.ceil((sp.cy + sp.ry) * workH + padTop2 + dy + 8));
      for (let y = by0; y <= by1; y++) {
        const wy = y - dy - py;
        for (let x = bx0; x <= bx1; x++) {
          const wx = x - dx - px;
          const sx = wx * cosA - wy * sinA + px - padX2;
          const sy = wx * sinA + wy * cosA + py - padTop2;
          const [sr, sg, sb, sa] = samplePremul(layer, workW, workH, sx, sy);
          if (sa <= 0.004) continue;
          const di = (y * cellW2 + x) * 4, inv = 1 - sa;
          frameBuf[di] = sr + frameBuf[di] * inv;
          frameBuf[di + 1] = sg + frameBuf[di + 1] * inv;
          frameBuf[di + 2] = sb + frameBuf[di + 2] * inv;
          frameBuf[di + 3] = sa + frameBuf[di + 3] * inv;
        }
      }
    }
    for (let i = 0; i < frameBuf.length; i += 4) {
      const ta = trunkOverlay[i + 3];
      if (ta > 0.004) {
        const inv = 1 - ta;
        frameBuf[i] = trunkOverlay[i] + frameBuf[i] * inv;
        frameBuf[i + 1] = trunkOverlay[i + 1] + frameBuf[i + 1] * inv;
        frameBuf[i + 2] = trunkOverlay[i + 2] + frameBuf[i + 2] * inv;
        frameBuf[i + 3] = ta + frameBuf[i + 3] * inv;
      }
      const a = frameBuf[i + 3];
      if (a > 0.004) {
        frameOut[i] = clamp255(frameBuf[i] / a);
        frameOut[i + 1] = clamp255(frameBuf[i + 1] / a);
        frameOut[i + 2] = clamp255(frameBuf[i + 2] / a);
        frameOut[i + 3] = clamp255(a * 255);
      } else {
        frameOut[i] = frameOut[i + 1] = frameOut[i + 2] = frameOut[i + 3] = 0;
      }
    }
    const down = downsamplePremul({ width: cellW2, height: cellH2, rgba: frameOut }, outCellW, outCellH);
    if (f === 4 || f === 12) previewFrames[f] = down;
    const stripW = outCellW * FRAMES;
    for (let y = 0; y < outCellH; y++) {
      stripRGBA.set(down.rgba.subarray(y * outCellW * 4, (y + 1) * outCellW * 4), (y * stripW + f * outCellW) * 4);
    }
  }
  return { strip: { width: outCellW * FRAMES, height: outCellH, rgba: stripRGBA }, outCellW, outCellH, previewFrames };
}

function drawShadowOn(dst, dw, dh, cx, cy, rx, ry, peakAlpha) {
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(dh - 1, Math.ceil(cy + ry)); y++) {
    const ny = (y - cy) / ry;
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(dw - 1, Math.ceil(cx + rx)); x++) {
      const nx = (x - cx) / rx;
      const d = Math.hypot(nx, ny);
      if (d >= 1) continue;
      const t = 1 - d;
      const a = peakAlpha * t * t * (3 - 2 * t) * Math.exp(-d * d * 0.85);
      const di = (y * dw + x) * 4, inv = 1 - a;
      dst[di] = clamp255(12 * a + dst[di] * inv);
      dst[di + 1] = clamp255(26 * a + dst[di + 1] * inv);
      dst[di + 2] = clamp255(8 * a + dst[di + 2] * inv);
    }
  }
}

function blitOver(dst, dw, dh, src, sw, sh, ox, oy, flipX = false, scale = 1.0) {
  const tw = Math.round(sw * scale), th = Math.round(sh * scale);
  for (let y = 0; y < th; y++) {
    const dy = Math.round(oy + y);
    if (dy < 0 || dy >= dh) continue;
    const sy = Math.min(sh - 1, Math.floor(y / scale));
    for (let x = 0; x < tw; x++) {
      const dx = Math.round(ox + x);
      if (dx < 0 || dx >= dw) continue;
      const sx = flipX ? sw - 1 - Math.min(sw - 1, Math.floor(x / scale)) : Math.min(sw - 1, Math.floor(x / scale));
      const si = (sy * sw + sx) * 4;
      const sa = src[si + 3] / 255;
      if (sa <= 0) continue;
      const di = (dy * dw + dx) * 4, inv = 1 - sa;
      dst[di] = clamp255(src[si] * sa + dst[di] * inv);
      dst[di + 1] = clamp255(src[si + 1] * sa + dst[di + 1] * inv);
      dst[di + 2] = clamp255(src[si + 2] * sa + dst[di + 2] * inv);
      dst[di + 3] = 255;
    }
  }
}

console.log('Building rich woodland ground shadows...');
writeShadowOval(path.join(OUT_SHADOWS, 'shadow_canopy.png'), 128, 64, 0.44);
writeShadowOval(path.join(OUT_SHADOWS, 'shadow_ground.png'), 96, 48, 0.38);

console.log('Processing sculpted 3D diorama trees...');
const pineSrc = trimImage(decontaminateEdgeGrass(keepMainComponent(parsePNG(fs.readFileSync(path.join(CAND_DIR, 'pine_clean_cut.png'))), 0.5, 0.60)), 18, 4);
const oakSrc = cleanOakCutout(parsePNG(fs.readFileSync(path.join(CAND_DIR, 'oak_left_cut.png'))));
const autumnSrc = recolorAutumn(oakSrc);
const birchSrc = buildSunlitDeciduousTree();

const treeSpecs = [
  { key: 'tree_pine', species: 'pine', src: pineSrc, maxW: 192, maxH: 236 },
  { key: 'tree_birch', species: 'birch', src: birchSrc, maxW: 206, maxH: 230 },
  { key: 'tree_oak', species: 'oak', src: oakSrc, maxW: 224, maxH: 220 },
  { key: 'tree_autumn', species: 'autumn', src: autumnSrc, maxW: 216, maxH: 220 },
];

const treeResults = [];
for (const item of treeSpecs) {
  const { outW, outH, base2x } = fitToBox(item.src, item.maxW, item.maxH);
  const baseOut = downsamplePremul(base2x, outW, outH);
  writePNG(path.join(OUT_NATURE, `${item.key}.png`), outW, outH, baseOut.rgba);
  console.log(`  Wrote assets/nature/${item.key}.png (${outW}x${outH})`);

  const wind = buildWindStrip(item.species, base2x, outW, outH);
  writePNG(path.join(OUT_NATURE, `${item.key}_wind_strip.png`), wind.strip.width, wind.strip.height, wind.strip.rgba);
  console.log(`  Wrote assets/nature/${item.key}_wind_strip.png (${FRAMES}f, cell=${wind.outCellW}x${wind.outCellH})`);
  treeResults.push({ key: item.key, base: baseOut, previewFrames: wind.previewFrames });
}

console.log('Processing sculpted 3D diorama bushes...');
const bushGreenRaw = trimImage(decontaminateEdgeGrass(keepMainComponent(parsePNG(fs.readFileSync(path.join(CAND_DIR, 'bush_bc_cut.png'))), 0.5, 0.55)), 18, 4);
const bushAutRaw = trimImage(decontaminateEdgeGrass(keepMainComponent(parsePNG(fs.readFileSync(path.join(CAND_DIR, 'bush_aut_cut.png'))), 0.5, 0.55)), 18, 4);
const berriesRaw = buildBerryBush(bushGreenRaw);

const bushResults = [];
for (const b of [
  { key: 'bush', src: bushGreenRaw },
  { key: 'bush_autumn', src: bushAutRaw },
  { key: 'berries', src: berriesRaw },
]) {
  const { outW, outH, base2x } = fitToBox(b.src, 128, 104);
  const out = downsamplePremul(base2x, outW, outH);
  writePNG(path.join(OUT_NATURE, `${b.key}.png`), outW, outH, out.rgba);
  console.log(`  Wrote assets/nature/${b.key}.png (${outW}x${outH})`);
  bushResults.push({ key: b.key, base: out });
}

// --- Diagnostic Verification Contact Sheet ---
// Row 1: 4 trees with new cast + contact shadows on real game grass
// Row 2: 3 bushes + wind diff strip + mini woodland grove cluster preview!
const grass = fs.existsSync(GRASS_PATH) ? parsePNG(fs.readFileSync(GRASS_PATH)) : null;
const sw = 1120, sh = 660;
const sheet = new Uint8ClampedArray(sw * sh * 4);
for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    const di = (y * sw + x) * 4;
    if (grass) {
      const gi = ((y % grass.height) * grass.width + (x % grass.width)) * 4;
      sheet[di] = grass.rgba[gi]; sheet[di + 1] = grass.rgba[gi + 1]; sheet[di + 2] = grass.rgba[gi + 2]; sheet[di + 3] = 255;
    } else {
      sheet[di] = 98; sheet[di + 1] = 136; sheet[di + 2] = 52; sheet[di + 3] = 255;
    }
  }
}

// Top band: 4 trees on grass with exact two-layer shadows
treeResults.forEach((tr, idx) => {
  const cx = 140 + idx * 270;
  const footY = 275;
  drawShadowOn(sheet, sw, sh, cx + 18, footY - 8, 92, 42, 0.44);
  drawShadowOn(sheet, sw, sh, cx + 5, footY - 12, 42, 20, 0.36);
  blitOver(sheet, sw, sh, tr.base.rgba, tr.base.width, tr.base.height, cx - tr.base.width / 2, footY - tr.base.height * 0.92);
});

// Bottom-left: 3 bushes on grass with grounded shadows
bushResults.forEach((b, idx) => {
  const cx = 100 + idx * 145;
  const footY = 435;
  drawShadowOn(sheet, sw, sh, cx + 10, footY - 4, 52, 24, 0.36);
  blitOver(sheet, sw, sh, b.base.rgba, b.base.width, b.base.height, cx - b.base.width / 2, footY - b.base.height * 0.85);
});

// Bottom-left-lower: amplified |F4 - F12| wind motion diff on dark backing
for (let y = 470; y < 650; y++) {
  for (let x = 20; x < 480; x++) {
    const di = (y * sw + x) * 4;
    sheet[di] = 18; sheet[di + 1] = 22; sheet[di + 2] = 28; sheet[di + 3] = 255;
  }
}
treeResults.forEach((tr, idx) => {
  const a = tr.previewFrames[4], b = tr.previewFrames[12];
  const sc = 0.56;
  const ox = 30 + idx * 110;
  const oy = 640 - Math.round(a.height * sc);
  for (let y = 0; y < Math.round(a.height * sc); y++) {
    const sy = Math.min(a.height - 1, Math.floor(y / sc));
    for (let x = 0; x < Math.round(a.width * sc); x++) {
      const sx = Math.min(a.width - 1, Math.floor(x / sc));
      const si = (sy * a.width + sx) * 4;
      const m = clamp255((Math.abs(a.rgba[si] - b.rgba[si]) + Math.abs(a.rgba[si + 1] - b.rgba[si + 1]) + Math.abs(a.rgba[si + 2] - b.rgba[si + 2]) + Math.abs(a.rgba[si + 3] - b.rgba[si + 3])) * 2.4);
      if (m > 2) {
        const di = ((oy + y) * sw + (ox + x)) * 4;
        sheet[di] = clamp255(m * 1.1); sheet[di + 1] = clamp255(m * 0.78); sheet[di + 2] = clamp255(255 - m * 0.35);
      }
    }
  }
});

// Bottom-right: mock connected woodland grove with varied scale (0.88..1.12), flips, and edge bushes!
const groveItems = [
  { t: treeResults[0], x: 640, y: 430, s: 0.58, f: false },
  { t: treeResults[2], x: 760, y: 420, s: 0.62, f: true },
  { t: treeResults[1], x: 880, y: 435, s: 0.60, f: false },
  { t: treeResults[3], x: 710, y: 490, s: 0.64, f: false },
  { t: treeResults[0], x: 830, y: 505, s: 0.65, f: true },
  { t: treeResults[1], x: 960, y: 500, s: 0.56, f: true },
  { t: treeResults[2], x: 620, y: 540, s: 0.60, f: false },
  { t: treeResults[0], x: 900, y: 575, s: 0.62, f: false },
  { t: treeResults[3], x: 775, y: 585, s: 0.59, f: true },
  { b: bushResults[0], x: 560, y: 565, s: 0.56, f: false },
  { b: bushResults[1], x: 685, y: 605, s: 0.52, f: true },
  { b: bushResults[2], x: 855, y: 615, s: 0.54, f: false },
  { b: bushResults[0], x: 995, y: 545, s: 0.52, f: true },
];
groveItems.sort((p, q) => p.y - q.y);
for (const g of groveItems) {
  if (g.t) {
    drawShadowOn(sheet, sw, sh, g.x + 12 * g.s, g.y - 4 * g.s, 72 * g.s, 32 * g.s, 0.44);
    drawShadowOn(sheet, sw, sh, g.x + 3 * g.s, g.y - 7 * g.s, 32 * g.s, 15 * g.s, 0.36);
    const dw = g.t.base.width * g.s, dh = g.t.base.height * g.s;
    blitOver(sheet, sw, sh, g.t.base.rgba, g.t.base.width, g.t.base.height, g.x - dw / 2, g.y - dh * 0.91, g.f, g.s);
  } else {
    drawShadowOn(sheet, sw, sh, g.x + 6 * g.s, g.y - 2 * g.s, 42 * g.s, 20 * g.s, 0.36);
    const dw = g.b.base.width * g.s, dh = g.b.base.height * g.s;
    blitOver(sheet, sw, sh, g.b.base.rgba, g.b.base.width, g.b.base.height, g.x - dw / 2, g.y - dh * 0.85, g.f, g.s);
  }
}

writePNG(VERIFY_PATH, sw, sh, sheet);
console.log(`Wrote diagnostic sheet: ${VERIFY_PATH} (${sw}x${sh})`);
