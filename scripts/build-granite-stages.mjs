#!/usr/bin/env node
// Pure-Node multi-stage granite mountain outcrop builder derived directly from the
// hand-painted isometric mountain sprite (assets/_staging/granite_mountain_cutout.png)!
// Generates 6 shrinking quarry stages (granite_6 -> granite_1) with a soft feathered
// earthy dirt/gravel scree collar and contact shadow baked beneath the base so every
// outcrop blends naturally into HD grass, meadow, highland, and dryland.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_PATH = path.join(ROOT, 'assets/_staging/granite_mountain_cutout.png');
const OUT_DIR = path.join(ROOT, 'assets/nature');
const GRASS_PATH = path.join(ROOT, 'assets/terrain/grass.png');
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/granite_mountains_verify.png';

function parsePNG(buf) {
  let pos = 8, width = 0, height = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp + 1;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const prev = new Uint8Array(width * bpp), cur = new Uint8Array(width * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const ro = y * stride, ft = raw[ro];
    for (let i = 0; i < width * bpp; i++) {
      const x = raw[ro + 1 + i];
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = x;
      if (ft === 1) v = (x + a) & 255;
      else if (ft === 2) v = (x + b) & 255;
      else if (ft === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (ft === 4) v = (x + paeth(a, b, c)) & 255;
      cur[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp, di = (y * width + x) * 4;
      rgba[di] = cur[si]; rgba[di + 1] = cur[si + 1]; rgba[di + 2] = cur[si + 2];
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
const smoothstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function downsamplePremul(src, dstW, dstH) {
  const { width: sw, height: sh, rgba } = src;
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sxS = sw / dstW, syS = sh / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = dy * syS, y1 = (dy + 1) * syS;
    const iy0 = Math.max(0, Math.floor(y0)), iy1 = Math.min(sh - 1, Math.ceil(y1) - 1);
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = dx * sxS, x1 = (dx + 1) * sxS;
      const ix0 = Math.max(0, Math.floor(x0)), ix1 = Math.min(sw - 1, Math.ceil(x1) - 1);
      let pr = 0, pg = 0, pb = 0, pa = 0, ws = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          const wt = wx * wy;
          const si = (sy * sw + sx) * 4, a = rgba[si + 3] / 255;
          pr += rgba[si] * a * wt; pg += rgba[si + 1] * a * wt; pb += rgba[si + 2] * a * wt; pa += a * wt; ws += wt;
        }
      }
      const di = (dy * dstW + dx) * 4;
      const avgA = ws > 0 ? pa / ws : 0;
      if (pa > 1e-6 && avgA > 1 / 510) {
        out[di] = clamp255(pr / pa); out[di + 1] = clamp255(pg / pa); out[di + 2] = clamp255(pb / pa);
        out[di + 3] = clamp255(avgA * 255);
      }
    }
  }
  return { width: dstW, height: dstH, rgba: out };
}

function samplePremul(rgba, w, h, fx, fy) {
  if (fx < 0 || fy < 0 || fx >= w - 1 || fy >= h - 1) return [0, 0, 0, 0];
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
  const i00 = (y0 * w + x0) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
  const a00 = rgba[i00 + 3] / 255, a10 = rgba[i10 + 3] / 255, a01 = rgba[i01 + 3] / 255, a11 = rgba[i11 + 3] / 255;
  return [
    rgba[i00] * a00 * w00 + rgba[i10] * a10 * w10 + rgba[i01] * a01 * w01 + rgba[i11] * a11 * w11,
    rgba[i00 + 1] * a00 * w00 + rgba[i10 + 1] * a10 * w10 + rgba[i01 + 1] * a01 * w01 + rgba[i11 + 1] * a11 * w11,
    rgba[i00 + 2] * a00 * w00 + rgba[i10 + 2] * a10 * w10 + rgba[i01 + 2] * a01 * w01 + rgba[i11 + 2] * a11 * w11,
    a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11,
  ];
}

const master = parsePNG(fs.readFileSync(SRC_PATH));
console.log(`Loaded granite mountain master: ${master.width}x${master.height}`);

// Copy a crisp 220px version to assets/nature/granite.png as the canonical base
const baseScale = 220 / master.width;
const canon = downsamplePremul(master, 220, Math.round(master.height * baseScale));
writePNG(path.join(OUT_DIR, 'granite.png'), canon.width, canon.height, canon.rgba);
console.log(`Updated assets/nature/granite.png (${canon.width}x${canon.height})`);

// 6 quarry stages: dramatic miniature mountain peak -> terraced crag -> lower mound -> rubble
const STAGES = [
  { stage: 6, rockW: 218, hMul: 1.12, wMul: 1.00, dirtAlpha: 0.72, shadAlpha: 0.42 },
  { stage: 5, rockW: 196, hMul: 0.96, wMul: 0.96, dirtAlpha: 0.68, shadAlpha: 0.39 },
  { stage: 4, rockW: 170, hMul: 0.80, wMul: 0.92, dirtAlpha: 0.64, shadAlpha: 0.36 },
  { stage: 3, rockW: 146, hMul: 0.64, wMul: 0.86, dirtAlpha: 0.58, shadAlpha: 0.32 },
  { stage: 2, rockW: 118, hMul: 0.48, wMul: 0.78, dirtAlpha: 0.50, shadAlpha: 0.28 },
  { stage: 1, rockW: 88,  hMul: 0.32, wMul: 0.70, dirtAlpha: 0.42, shadAlpha: 0.22 },
];

const stageImgs = [];
for (const st of STAGES) {
  const padX = Math.round(st.rockW * 0.20);
  const padTop = 8;
  const padBot = Math.round(st.rockW * 0.14);
  const rockH = Math.round((master.height / master.width) * st.rockW * st.hMul);
  const outW = st.rockW + padX * 2;
  const outH = rockH + padTop + padBot;
  const buf = new Float32Array(outW * outH * 4); // premul RGBA

  // Ground ellipse center (sits under the rock's wide isometric diamond foot)
  const cx = outW * 0.50;
  const cy = outH - padBot - rockH * 0.16;
  const dirtRx = st.rockW * 0.59;
  const dirtRy = st.rockW * 0.28;
  const shadRx = st.rockW * 0.54;
  const shadRy = st.rockW * 0.24;

  // 1. Feathered earthy dirt/gravel scree collar + soft ground contact shadow (shifts SE away from upper-left sun)
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const n1 = vnoise(x * 0.085 + st.stage * 3.1, y * 0.085 + 1.7);
      const n2 = vnoise(x * 0.24 + 7.4, y * 0.24 + st.stage * 2.3);
      const jitter = (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.11;

      const dDirt = Math.hypot((x - cx) / dirtRx, (y - (cy + rockH * 0.05)) / dirtRy) + jitter;
      const aDirt = st.dirtAlpha * (1 - smoothstep(0.45, 1.06, dDirt));

      const dShad = Math.hypot((x - (cx + st.rockW * 0.08)) / shadRx, (y - (cy + rockH * 0.08)) / shadRy) + jitter * 0.45;
      const aShad = st.shadAlpha * (1 - smoothstep(0.32, 1.05, dShad));

      let pr = 0, pg = 0, pb = 0, pa = 0;
      if (aDirt > 0.004) {
        // Warm mossy-brown earth & crushed limestone gravel scree speckled organically
        const pebble = vnoise(x * 0.45 + 11, y * 0.45 + 5);
        const dr = 110 + (n2 - 0.5) * 28 + (pebble > 0.76 ? 26 : 0);
        const dg = 98 + (n2 - 0.5) * 24 + (pebble > 0.76 ? 24 : 0);
        const db = 74 + (n2 - 0.5) * 20 + (pebble > 0.76 ? 20 : 0);
        pr = dr * aDirt; pg = dg * aDirt; pb = db * aDirt; pa = aDirt;
      }
      if (aShad > 0.004) {
        const inv = 1 - aShad;
        pr = 18 * aShad + pr * inv;
        pg = 24 * aShad + pg * inv;
        pb = 14 * aShad + pb * inv;
        pa = aShad + pa * inv;
      }
      if (pa > 0.003) {
        const di = (y * outW + x) * 4;
        buf[di] = pr; buf[di + 1] = pg; buf[di + 2] = pb; buf[di + 3] = pa;
      }
    }
  }

  // 2. Hand-painted granite mountain scaled & subtly squatted per stage (with darker mossy grounding at foot)
  const rockTopY = outH - padBot - rockH;
  for (let y = rockTopY; y < outH - padBot + 4; y++) {
    const ny = (y - rockTopY) / Math.max(1, rockH);
    const sy = ny * (master.height - 1);
    if (sy < 0 || sy > master.height - 1) continue;
    for (let x = padX; x < outW - padX; x++) {
      const nx = (x - padX) / Math.max(1, st.rockW);
      const sx = nx * (master.width - 1);
      const [sr, sg, sb, sa] = samplePremul(master.rgba, master.width, master.height, sx, sy);
      if (sa <= 0.01) continue;
      // Subtle ambient occlusion + mossy warmth right along the lowest ground contact rim
      const baseAO = 1 - smoothstep(0.76, 1.0, ny) * 0.22;
      const topSun = 1 + (1 - clamp01(ny)) * 0.04;
      const di = (y * outW + x) * 4;
      const inv = 1 - sa;
      buf[di] = sr * baseAO * topSun + buf[di] * inv;
      buf[di + 1] = sg * (baseAO + 0.01) * topSun + buf[di + 1] * inv;
      buf[di + 2] = sb * baseAO * topSun + buf[di + 2] * inv;
      buf[di + 3] = sa + buf[di + 3] * inv;
    }
  }

  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = buf[i + 3];
    if (a > 0.004) {
      out[i] = clamp255(buf[i] / a);
      out[i + 1] = clamp255(buf[i + 1] / a);
      out[i + 2] = clamp255(buf[i + 2] / a);
      out[i + 3] = clamp255(a * 255);
    }
  }

  const fp = path.join(OUT_DIR, `granite_${st.stage}.png`);
  writePNG(fp, outW, outH, out);
  stageImgs.push({ stage: st.stage, w: outW, h: outH, rgba: out });
  console.log(`Wrote assets/nature/granite_${st.stage}.png (${outW}x${outH})`);
}

// Diagnostic contact sheet on tiled HD grass (Stages 6 -> 1)
const grass = fs.existsSync(GRASS_PATH) ? parsePNG(fs.readFileSync(GRASS_PATH)) : null;
const cw = 320, ch = 290, sw = cw * 3, sh = ch * 2;
const sheet = new Uint8ClampedArray(sw * sh * 4);
for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    const di = (y * sw + x) * 4;
    if (grass) {
      const gi = ((y % grass.height) * grass.width + (x % grass.width)) * 4;
      sheet[di] = grass.rgba[gi]; sheet[di + 1] = grass.rgba[gi + 1]; sheet[di + 2] = grass.rgba[gi + 2]; sheet[di + 3] = 255;
    } else {
      sheet[di] = 96; sheet[di + 1] = 132; sheet[di + 2] = 60; sheet[di + 3] = 255;
    }
  }
}
stageImgs.forEach((im, idx) => {
  const r = Math.floor(idx / 3), c = idx % 3;
  const ox = c * cw + Math.round((cw - im.w) / 2);
  const oy = r * ch + ch - 26 - im.h;
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      const si = (y * im.w + x) * 4, sa = im.rgba[si + 3] / 255;
      if (sa <= 0) continue;
      const di = ((oy + y) * sw + (ox + x)) * 4, inv = 1 - sa;
      sheet[di] = clamp255(im.rgba[si] * sa + sheet[di] * inv);
      sheet[di + 1] = clamp255(im.rgba[si + 1] * sa + sheet[di + 1] * inv);
      sheet[di + 2] = clamp255(im.rgba[si + 2] * sa + sheet[di + 2] * inv);
      sheet[di + 3] = 255;
    }
  }
});
writePNG(VERIFY_PATH, sw, sh, sheet);
console.log(`Wrote diagnostic contact sheet: ${VERIFY_PATH}`);
