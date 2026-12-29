#!/usr/bin/env node
// Flagstead — Imported Tree Base & 16-Frame Calm Whisper-Subtle Wind Strip Builder
// Reads high-detail transparent PNGs from:
//   - "images to import/{birch,oak,pine}.png" (+ sunlit autumn oak variant)
//   - "assets/_staging/palm_cutout.png" (matching storybook-medieval coastal palm)
// Renders seamless 16-frame outer-tip branch-rustle wind strips with:
//   - 100% locked trunks & roots (0 px movement)
//   - Whisper-subtle outer-tip motion (ampX = 0.55..1.05 px, ampY = 0.05..0.14 px, rot = 0.22..0.42°)
//   - Calm-pause cubic breeze curve so branches rest gently between soft rustles (zero seasickness!)

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'images to import');
const PALM_SRC = path.join(ROOT, 'assets/_staging/palm_cutout.png');
const OUT_DIR = path.join(ROOT, 'assets/nature');
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/trees_imported_verify.png';
const GRASS_PATH = path.join(ROOT, 'assets/terrain/grass.png');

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
    const ro = y * stride;
    const ft = raw[ro];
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

function trimImage(img, alphaThresh = 12, padPx = 12) {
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
  minX = Math.max(0, minX - padPx);
  minY = Math.max(0, minY - padPx);
  maxX = Math.min(w - 1, maxX + padPx);
  maxY = Math.min(h - 1, maxY + padPx);
  const nw = maxX - minX + 1;
  const nh = maxY - minY + 1;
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
  const sxScale = sw / dstW;
  const syScale = sh / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = dy * syScale;
    const y1 = (dy + 1) * syScale;
    const iy0 = Math.max(0, Math.floor(y0));
    const iy1 = Math.min(sh - 1, Math.ceil(y1) - 1);
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = dx * sxScale;
      const x1 = (dx + 1) * sxScale;
      const ix0 = Math.max(0, Math.floor(x0));
      const ix1 = Math.min(sw - 1, Math.ceil(x1) - 1);
      let pr = 0, pg = 0, pb = 0, pa = 0, wSum = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (wx <= 0) continue;
          const wt = wx * wy;
          const si = (sy * sw + sx) * 4;
          const a = rgba[si + 3] / 255;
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
      if (ny > 0.72 && Math.abs(nx - 0.5) < 0.16) continue;
      const isFoliage = g > r * 0.88 && g > b * 1.15 && (g - b) > 12;
      if (!isFoliage) continue;

      const greenness = clamp01(((g - b) / Math.max(1, g)) * 1.45) * clamp01((g - r * 0.84) / 30);
      if (greenness <= 0.01) continue;

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const wave =
        Math.sin(nx * 9.5 + ny * 6.2) * 0.5 +
        Math.sin(nx * 17.3 - ny * 11.1 + 1.4) * 0.3 +
        Math.sin(ny * 5.0 + 0.7) * 0.2;
      const sunBias = clamp01((lum - 0.18) / 0.52);
      const t = clamp01(0.48 + wave * 0.38 + sunBias * 0.22 - ny * 0.14);

      let tr, tg, tb;
      if (t < 0.34) {
        const u = t / 0.34;
        tr = 112 + u * 62; tg = 42 + u * 32; tb = 24;
      } else if (t < 0.68) {
        const u = (t - 0.34) / 0.34;
        tr = 174 + u * 42; tg = 74 + u * 52; tb = 24 + u * 4;
      } else {
        const u = (t - 0.68) / 0.32;
        tr = 216 + u * 18; tg = 126 + u * 52; tb = 28 + u * 14;
      }

      const shade = clamp01(0.36 + lum * 1.18);
      const mix = greenness * 0.96;
      out[i] = clamp255(r + (tr * shade - r) * mix);
      out[i + 1] = clamp255(g + (tg * shade - g) * mix);
      out[i + 2] = clamp255(b + (tb * shade - b) * mix);
    }
  }
  return { width: w, height: h, rgba: out };
}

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
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let lock = 0;
      if (species === 'birch') {
        if (ny > 0.65) lock = smoothstep(0.65, 0.72, ny);
        if (sat < 0.27 && lum > 0.30 && nx > 0.33 && nx < 0.68 && ny > 0.18) {
          lock = Math.max(lock, smoothstep(0.27, 0.15, sat) * 0.98);
        }
        if (ny > 0.50 && Math.abs(nx - 0.50) < 0.11 && sat < 0.34) {
          lock = Math.max(lock, smoothstep(0.11, 0.06, Math.abs(nx - 0.50)));
        }
      } else if (species === 'oak' || species === 'autumn') {
        if (ny > 0.68) lock = smoothstep(0.68, 0.76, ny);
        const isBrownBark = r > g * 1.03 && b < g * 0.92 && (r - b) > 12;
        if (isBrownBark && ny > 0.28) {
          if (species === 'autumn') {
            const core = smoothstep(0.24, 0.10, Math.abs(nx - 0.50)) * smoothstep(0.36, 0.56, ny);
            lock = Math.max(lock, core);
          } else {
            lock = Math.max(lock, smoothstep(0.03, 0.10, (r - g) / Math.max(1, r)) * 0.95);
          }
        }
      } else if (species === 'pine') {
        if (ny > 0.75) lock = smoothstep(0.75, 0.82, ny);
        if (Math.abs(nx - 0.50) < 0.09 && ny > 0.68) {
          lock = Math.max(lock, smoothstep(0.09, 0.04, Math.abs(nx - 0.50)) * smoothstep(0.68, 0.75, ny));
        }
      } else if (species === 'palm') {
        // Lock the entire ringed palm trunk, roots & coconut cluster!
        if (ny > 0.44) lock = smoothstep(0.44, 0.50, ny);
        const isBrown = r > g * 1.05 && b < g * 0.88 && (r - b) > 18;
        if (isBrown && ny > 0.36) lock = Math.max(lock, 0.98);
      }
      mask[y * w + x] = clamp01(lock);
    }
  }
  return mask;
}

function samplePremul(rgba, w, h, fx, fy) {
  if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) return [0, 0, 0, 0];
  const cx = Math.max(0, Math.min(w - 1.001, fx));
  const cy = Math.max(0, Math.min(h - 1.001, fy));
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const tx = cx - x0, ty = cy - y0;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty, w11 = tx * ty;
  const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
  const a00 = rgba[i00 + 3] / 255, a10 = rgba[i10 + 3] / 255;
  const a01 = rgba[i01 + 3] / 255, a11 = rgba[i11 + 3] / 255;
  return [
    rgba[i00] * a00 * w00 + rgba[i10] * a10 * w10 + rgba[i01] * a01 * w01 + rgba[i11] * a11 * w11,
    rgba[i00 + 1] * a00 * w00 + rgba[i10 + 1] * a10 * w10 + rgba[i01 + 1] * a01 * w01 + rgba[i11 + 1] * a11 * w11,
    rgba[i00 + 2] * a00 * w00 + rgba[i10 + 2] * a10 * w10 + rgba[i01 + 2] * a01 * w01 + rgba[i11 + 2] * a11 * w11,
    a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11,
  ];
}

// Gentle visible outer-tip branch clusters (ampX = 2.4..3.8 px, ampY = 0.25..0.55 px, rot = 0.55..0.95°)
// Distinct per-branch phases create natural rustling while trunks & roots stay strictly locked (0 px)!
const CLUSTER_SPECS = {
  birch: [
    { cx: 0.50, cy: 0.13, rx: 0.17, ry: 0.11, px: 0.50, py: 0.26, ampX: 2.50, ampY: 0.28, rotDeg: 0.65, phase: 0.00 },
    { cx: 0.66, cy: 0.22, rx: 0.14, ry: 0.10, px: 0.54, py: 0.30, ampX: 2.95, ampY: 0.36, rotDeg: 0.78, phase: 1.15 },
    { cx: 0.34, cy: 0.21, rx: 0.14, ry: 0.10, px: 0.46, py: 0.29, ampX: 2.85, ampY: 0.34, rotDeg: 0.74, phase: 2.30 },
    { cx: 0.27, cy: 0.36, rx: 0.14, ry: 0.11, px: 0.41, py: 0.38, ampX: 3.30, ampY: 0.42, rotDeg: 0.85, phase: 3.45 },
    { cx: 0.74, cy: 0.36, rx: 0.14, ry: 0.11, px: 0.59, py: 0.40, ampX: 3.20, ampY: 0.40, rotDeg: 0.82, phase: 4.50 },
    { cx: 0.26, cy: 0.53, rx: 0.14, ry: 0.13, px: 0.40, py: 0.48, ampX: 3.60, ampY: 0.48, rotDeg: 0.90, phase: 5.45 },
    { cx: 0.72, cy: 0.53, rx: 0.14, ry: 0.13, px: 0.59, py: 0.48, ampX: 3.45, ampY: 0.46, rotDeg: 0.86, phase: 0.72 },
  ],
  oak: [
    { cx: 0.49, cy: 0.16, rx: 0.19, ry: 0.11, px: 0.49, py: 0.30, ampX: 2.40, ampY: 0.26, rotDeg: 0.58, phase: 0.20 },
    { cx: 0.30, cy: 0.21, rx: 0.14, ry: 0.10, px: 0.43, py: 0.33, ampX: 2.75, ampY: 0.32, rotDeg: 0.66, phase: 1.35 },
    { cx: 0.68, cy: 0.22, rx: 0.15, ry: 0.10, px: 0.56, py: 0.34, ampX: 2.85, ampY: 0.34, rotDeg: 0.70, phase: 2.48 },
    { cx: 0.18, cy: 0.35, rx: 0.13, ry: 0.11, px: 0.35, py: 0.40, ampX: 3.25, ampY: 0.40, rotDeg: 0.80, phase: 3.60 },
    { cx: 0.17, cy: 0.50, rx: 0.13, ry: 0.11, px: 0.34, py: 0.49, ampX: 3.05, ampY: 0.42, rotDeg: 0.76, phase: 4.72 },
    { cx: 0.81, cy: 0.38, rx: 0.13, ry: 0.11, px: 0.64, py: 0.42, ampX: 3.15, ampY: 0.38, rotDeg: 0.78, phase: 5.58 },
    { cx: 0.76, cy: 0.53, rx: 0.14, ry: 0.11, px: 0.61, py: 0.52, ampX: 2.95, ampY: 0.40, rotDeg: 0.72, phase: 0.90 },
  ],
  pine: [
    { cx: 0.50, cy: 0.13, rx: 0.13, ry: 0.09, px: 0.50, py: 0.24, ampX: 2.60, ampY: 0.25, rotDeg: 0.72, phase: 0.00 },
    { cx: 0.40, cy: 0.26, rx: 0.11, ry: 0.07, px: 0.49, py: 0.24, ampX: 2.40, ampY: 0.26, rotDeg: 0.56, phase: 1.05 },
    { cx: 0.60, cy: 0.26, rx: 0.11, ry: 0.07, px: 0.51, py: 0.24, ampX: 2.40, ampY: 0.26, rotDeg: 0.56, phase: 2.15 },
    { cx: 0.34, cy: 0.37, rx: 0.13, ry: 0.07, px: 0.49, py: 0.35, ampX: 2.65, ampY: 0.30, rotDeg: 0.64, phase: 3.18 },
    { cx: 0.66, cy: 0.37, rx: 0.13, ry: 0.07, px: 0.51, py: 0.35, ampX: 2.65, ampY: 0.30, rotDeg: 0.64, phase: 4.22 },
    { cx: 0.29, cy: 0.48, rx: 0.15, ry: 0.08, px: 0.49, py: 0.46, ampX: 2.95, ampY: 0.36, rotDeg: 0.72, phase: 5.10 },
    { cx: 0.71, cy: 0.48, rx: 0.15, ry: 0.08, px: 0.51, py: 0.46, ampX: 2.95, ampY: 0.36, rotDeg: 0.72, phase: 0.58 },
    { cx: 0.24, cy: 0.60, rx: 0.17, ry: 0.08, px: 0.48, py: 0.57, ampX: 3.20, ampY: 0.40, rotDeg: 0.76, phase: 1.65 },
    { cx: 0.76, cy: 0.60, rx: 0.17, ry: 0.08, px: 0.52, py: 0.57, ampX: 3.20, ampY: 0.40, rotDeg: 0.76, phase: 2.82 },
    { cx: 0.21, cy: 0.71, rx: 0.16, ry: 0.08, px: 0.44, py: 0.67, ampX: 2.85, ampY: 0.36, rotDeg: 0.66, phase: 3.92 },
    { cx: 0.79, cy: 0.71, rx: 0.16, ry: 0.08, px: 0.56, py: 0.67, ampX: 2.85, ampY: 0.36, rotDeg: 0.66, phase: 5.45 },
  ],
  palm: [
    // Graceful independent outer frond tips — trunk & coconuts strictly locked!
    { cx: 0.34, cy: 0.14, rx: 0.18, ry: 0.12, px: 0.50, py: 0.28, ampX: 3.30, ampY: 0.40, rotDeg: 0.85, phase: 0.00 },
    { cx: 0.66, cy: 0.14, rx: 0.18, ry: 0.12, px: 0.52, py: 0.28, ampX: 3.20, ampY: 0.38, rotDeg: 0.82, phase: 1.40 },
    { cx: 0.18, cy: 0.28, rx: 0.18, ry: 0.12, px: 0.44, py: 0.32, ampX: 3.80, ampY: 0.54, rotDeg: 0.95, phase: 2.75 },
    { cx: 0.82, cy: 0.28, rx: 0.18, ry: 0.12, px: 0.58, py: 0.32, ampX: 3.70, ampY: 0.52, rotDeg: 0.92, phase: 4.10 },
    { cx: 0.22, cy: 0.44, rx: 0.16, ry: 0.14, px: 0.42, py: 0.36, ampX: 3.45, ampY: 0.46, rotDeg: 0.88, phase: 5.20 },
    { cx: 0.76, cy: 0.44, rx: 0.16, ry: 0.14, px: 0.56, py: 0.36, ampX: 3.45, ampY: 0.46, rotDeg: 0.86, phase: 0.85 },
  ],
};

function buildWindStrip(species, base2x, baseOutW, baseOutH) {
  const workW = base2x.width;
  const workH = base2x.height;
  const scaleFactor = workW / baseOutW;
  const padX2 = Math.round(PAD_X * scaleFactor);
  const padTop2 = Math.round(PAD_TOP * scaleFactor);
  const cellW2 = workW + padX2 * 2;
  const cellH2 = workH + padTop2;

  const outCellW = baseOutW + PAD_X * 2;
  const outCellH = baseOutH + PAD_TOP;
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
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      const si = (y * workW + x) * 4;
      const a = base2x.rgba[si + 3] / 255;
      if (a <= 0) continue;
      const shade = 1 - totalMoveMask[y * workW + x] * 0.10;
      const di = ((y + padTop2) * cellW2 + (x + padX2)) * 4;
      underlay[di] = base2x.rgba[si] * shade * a;
      underlay[di + 1] = base2x.rgba[si + 1] * shade * a;
      underlay[di + 2] = base2x.rgba[si + 2] * shade * a;
      underlay[di + 3] = a;
    }
  }

  const trunkOverlay = new Float32Array(cellW2 * cellH2 * 4);
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      const m = trunkMask[y * workW + x];
      if (m <= 0.01) continue;
      const si = (y * workW + x) * 4;
      const a = (base2x.rgba[si + 3] / 255) * m;
      if (a <= 0) continue;
      const di = ((y + padTop2) * cellW2 + (x + padX2)) * 4;
      trunkOverlay[di] = base2x.rgba[si] * a;
      trunkOverlay[di + 1] = base2x.rgba[si + 1] * a;
      trunkOverlay[di + 2] = base2x.rgba[si + 2] * a;
      trunkOverlay[di + 3] = a;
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
      // Calm-pause cubic breeze curve: rests quietly between soft rustles (zero seasick wave!)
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
          const di = (y * cellW2 + x) * 4;
          const inv = 1 - sa;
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
    if (f === 0 || f === 4 || f === 8 || f === 12) previewFrames[f] = down;

    const stripW = outCellW * FRAMES;
    for (let y = 0; y < outCellH; y++) {
      const so = y * outCellW * 4;
      const dOff = (y * stripW + f * outCellW) * 4;
      stripRGBA.set(down.rgba.subarray(so, so + outCellW * 4), dOff);
    }
  }

  return { strip: { width: outCellW * FRAMES, height: outCellH, rgba: stripRGBA }, outCellW, outCellH, previewFrames };
}

function blitOver(dst, dw, dh, src, sw, sh, ox, oy) {
  for (let y = 0; y < sh; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= dh) continue;
    for (let x = 0; x < sw; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= dw) continue;
      const si = (y * sw + x) * 4;
      const sa = src[si + 3] / 255;
      if (sa <= 0) continue;
      const di = (dy * dw + dx) * 4;
      const inv = 1 - sa;
      dst[di] = clamp255(src[si] * sa + dst[di] * inv);
      dst[di + 1] = clamp255(src[si + 1] * sa + dst[di + 1] * inv);
      dst[di + 2] = clamp255(src[si + 2] * sa + dst[di + 2] * inv);
      dst[di + 3] = 255;
    }
  }
}

const SPECIES_PLAN = [
  { key: 'tree_birch', species: 'birch', fp: path.join(SRC_DIR, 'birch.png'), maxW: 192, maxH: 224 },
  { key: 'tree_oak', species: 'oak', fp: path.join(SRC_DIR, 'oak.png'), maxW: 224, maxH: 218 },
  { key: 'tree_pine', species: 'pine', fp: path.join(SRC_DIR, 'pine.png'), maxW: 178, maxH: 242 },
  { key: 'tree_autumn', species: 'autumn', fp: path.join(SRC_DIR, 'oak.png'), maxW: 224, maxH: 218 },
  { key: 'tree_palm', species: 'palm', fp: PALM_SRC, maxW: 198, maxH: 236 },
];

const sourceCache = new Map();
const verifyRows = [];

for (const item of SPECIES_PLAN) {
  if (!sourceCache.has(item.fp)) {
    console.log(`Reading ${item.fp}...`);
    const parsed = parsePNG(fs.readFileSync(item.fp));
    sourceCache.set(item.fp, trimImage(parsed, 12, 12));
  }
  const trimmed = sourceCache.get(item.fp);
  const scale = Math.min(item.maxW / trimmed.width, item.maxH / trimmed.height);
  const outW = Math.round(trimmed.width * scale);
  const outH = Math.round(trimmed.height * scale);

  let base2x = downsamplePremul(trimmed, outW * 2, outH * 2);
  if (item.species === 'autumn') {
    base2x = recolorAutumn(base2x);
  }
  const baseOut = downsamplePremul(base2x, outW, outH);

  const basePath = path.join(OUT_DIR, `${item.key}.png`);
  writePNG(basePath, outW, outH, baseOut.rgba);
  console.log(`  Wrote ${path.relative(ROOT, basePath)} (${outW}x${outH})`);

  const { strip, outCellW, outCellH, previewFrames } = buildWindStrip(item.species, base2x, outW, outH);
  const stripPath = path.join(OUT_DIR, `${item.key}_wind_strip.png`);
  writePNG(stripPath, strip.width, strip.height, strip.rgba);
  console.log(`  Wrote ${path.relative(ROOT, stripPath)} (${FRAMES}f, cell=${outCellW}x${outCellH})`);

  verifyRows.push({ key: item.key, base: baseOut, previewFrames });
}

// Diagnostic contact sheet: Base | F0 | F4 | F8 | F12 | Amplified |F4 - F12| Diff
const grass = fs.existsSync(GRASS_PATH) ? parsePNG(fs.readFileSync(GRASS_PATH)) : null;
const cellW = 248, cellH = 260, cols = 6, rows = verifyRows.length;
const sheetW = cellW * cols, sheetH = cellH * rows;
const sheet = new Uint8ClampedArray(sheetW * sheetH * 4);

for (let r = 0; r < rows; r++) {
  const row = verifyRows[r];
  const oy = r * cellH;
  for (let c = 0; c < cols; c++) {
    const ox = c * cellW;
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        if (c === 5) {
          sheet[di] = 22; sheet[di + 1] = 26; sheet[di + 2] = 32; sheet[di + 3] = 255;
        } else if (grass) {
          const gi = (((oy + y) % grass.height) * grass.width + ((ox + x) % grass.width)) * 4;
          sheet[di] = grass.rgba[gi]; sheet[di + 1] = grass.rgba[gi + 1]; sheet[di + 2] = grass.rgba[gi + 2]; sheet[di + 3] = 255;
        } else {
          sheet[di] = 92; sheet[di + 1] = 128; sheet[di + 2] = 56; sheet[di + 3] = 255;
        }
      }
    }
    if (c === 0) {
      const bx = ox + Math.round((cellW - row.base.width) / 2);
      const by = oy + cellH - 8 - row.base.height;
      blitOver(sheet, sheetW, sheetH, row.base.rgba, row.base.width, row.base.height, bx, by);
    } else if (c <= 4) {
      const fi = [0, 4, 8, 12][c - 1];
      const frm = row.previewFrames[fi];
      const bx = ox + Math.round((cellW - frm.width) / 2);
      const by = oy + cellH - 8 - frm.height;
      blitOver(sheet, sheetW, sheetH, frm.rgba, frm.width, frm.height, bx, by);
    } else {
      const a = row.previewFrames[4], b = row.previewFrames[12];
      const bx = ox + Math.round((cellW - a.width) / 2);
      const by = oy + cellH - 8 - a.height;
      for (let y = 0; y < a.height; y++) {
        for (let x = 0; x < a.width; x++) {
          const si = (y * a.width + x) * 4;
          const m = clamp255(
            (Math.abs(a.rgba[si] - b.rgba[si]) +
              Math.abs(a.rgba[si + 1] - b.rgba[si + 1]) +
              Math.abs(a.rgba[si + 2] - b.rgba[si + 2]) +
              Math.abs(a.rgba[si + 3] - b.rgba[si + 3])) * 2.2
          );
          if (m > 2) {
            const di = ((by + y) * sheetW + (bx + x)) * 4;
            sheet[di] = clamp255(m * 1.15);
            sheet[di + 1] = clamp255(m * 0.78);
            sheet[di + 2] = clamp255(255 - m * 0.35);
            sheet[di + 3] = 255;
          }
        }
      }
    }
  }
}

writePNG(VERIFY_PATH, sheetW, sheetH, sheet);
console.log(`Wrote diagnostic contact sheet: ${VERIFY_PATH} (${sheetW}x${sheetH})`);
