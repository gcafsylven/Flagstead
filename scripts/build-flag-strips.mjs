#!/usr/bin/env node
// Pure-Node + macOS sips transparent PNG cutout & 6-frame gentle cloth-wave animator for Road Flags.
// Usage: node scripts/build-flag-strips.mjs <raw_sheet.jpg>

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const [, , inPath] = process.argv;
if (!inPath) {
  console.error('Usage: node scripts/build-flag-strips.mjs <raw_sheet.jpg>');
  process.exit(1);
}

// 1. Convert input image via macOS `sips` to uncompressed BMP in /tmp
const tmpBmp = `/tmp/flags_${process.pid}_${Date.now()}.bmp`;
execFileSync('/usr/bin/sips', ['-s', 'format', 'bmp', inPath, '--out', tmpBmp], { stdio: 'ignore' });
const buf = fs.readFileSync(tmpBmp);
fs.unlinkSync(tmpBmp);

const pixelOffset = buf.readUInt32LE(10);
const W = buf.readInt32LE(18);
const rawH = buf.readInt32LE(22);
const H = Math.abs(rawH);
const topDown = rawH < 0;
const bpp = buf.readUInt16LE(28);
const bytesPerPx = bpp / 8;
const rowStride = Math.ceil((W * bytesPerPx) / 4) * 4;

const pixels = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  const srcY = topDown ? y : H - 1 - y;
  const srcRow = pixelOffset + srcY * rowStride;
  for (let x = 0; x < W; x++) {
    const si = srcRow + x * bytesPerPx;
    const di = (y * W + x) * 4;
    pixels[di] = buf[si + 2];
    pixels[di + 1] = buf[si + 1];
    pixels[di + 2] = buf[si];
    pixels[di + 3] = bytesPerPx === 4 ? buf[si + 3] : 255;
  }
}

function isWhiteBg(p) {
  const i = p * 4;
  const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  return minC > 220 && (maxC - minC) < 30;
}

// 2. Find vertical white gutter near center (0.38*W .. 0.62*W)
const colInk = new Int32Array(W);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isWhiteBg(y * W + x)) colInk[x]++;
  }
}
let splitX = Math.floor(W * 0.5);
let minInk = Infinity;
for (let x = Math.floor(W * 0.38); x <= Math.floor(W * 0.62); x++) {
  if (colInk[x] < minInk) {
    minInk = colInk[x];
    splitX = x;
  }
}

// 3. Flood-fill white background from all 4 outer borders AND along x = splitX
const isBg = new Uint8Array(W * H);
const queue = new Int32Array(W * H);
let head = 0, tail = 0;

function seed(x, y) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const p = y * W + x;
  if (!isBg[p] && isWhiteBg(p)) {
    isBg[p] = 1;
    queue[tail++] = p;
  }
}

for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); seed(splitX, y); }

while (head < tail) {
  const p = queue[head++];
  const x = p % W, y = (p - x) / W;
  if (x > 0) { const n = p - 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (x < W - 1) { const n = p + 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y > 0) { const n = p - W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y < H - 1) { const n = p + W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
}

// 4. 1px soft edge de-fringe + remove tiny noise components (< 300 px)
const alpha = new Uint8Array(W * H);
for (let p = 0; p < W * H; p++) alpha[p] = isBg[p] ? 0 : 255;

const softAlpha = new Uint8Array(alpha);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const p = y * W + x;
    if (alpha[p] === 255) {
      const bgN = (alpha[p - 1] === 0 ? 1 : 0) + (alpha[p + 1] === 0 ? 1 : 0) +
                  (alpha[p - W] === 0 ? 1 : 0) + (alpha[p + W] === 0 ? 1 : 0);
      if (bgN > 0) {
        softAlpha[p] = Math.max(45, 255 - bgN * 48);
        const i = p * 4;
        pixels[i] = Math.max(0, pixels[i] - 16);
        pixels[i + 1] = Math.max(0, pixels[i + 1] - 16);
        pixels[i + 2] = Math.max(0, pixels[i + 2] - 16);
      }
    }
  }
}

const compId = new Int32Array(W * H);
const compQ = new Int32Array(W * H);
let cid = 0;
for (let start = 0; start < W * H; start++) {
  if (softAlpha[start] === 0 || compId[start] !== 0) continue;
  cid++;
  let ch = 0, ct = 0;
  compId[start] = cid;
  compQ[ct++] = start;
  while (ch < ct) {
    const p = compQ[ch++];
    const x = p % W, y = (p - x) / W;
    if (x > 0 && softAlpha[p - 1] > 0 && !compId[p - 1]) { compId[p - 1] = cid; compQ[ct++] = p - 1; }
    if (x < W - 1 && softAlpha[p + 1] > 0 && !compId[p + 1]) { compId[p + 1] = cid; compQ[ct++] = p + 1; }
    if (y > 0 && softAlpha[p - W] > 0 && !compId[p - W]) { compId[p - W] = cid; compQ[ct++] = p - W; }
    if (y < H - 1 && softAlpha[p + W] > 0 && !compId[p + W]) { compId[p + W] = cid; compQ[ct++] = p + W; }
  }
  if (ct < 300) {
    for (let k = 0; k < ct; k++) softAlpha[compQ[k]] = 0;
  }
}

for (let p = 0; p < W * H; p++) {
  pixels[p * 4 + 3] = softAlpha[p];
  if (softAlpha[p] === 0) {
    pixels[p * 4] = 0; pixels[p * 4 + 1] = 0; pixels[p * 4 + 2] = 0;
  }
}

// Pure-Node PNG encoder
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function writePNG(filepath, width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    Buffer.from(rgba.buffer, y * width * 4, width * 4).copy(raw, y * stride + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  fs.writeFileSync(filepath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))
  ]));
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function processFlagCell(name, xRange0, xRange1) {
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = xRange0; x < xRange1; x++) {
      if (pixels[(y * W + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error(`Flag cell "${name}" is empty in range [${xRange0}..${xRange1})`);
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const pad = 6;
  const targetH = 128;
  const innerH = targetH - pad * 2;
  const scale = innerH / cropH;
  const innerW = Math.max(1, Math.round(cropW * scale));
  const cellW = innerW + pad * 2;
  const cellH = targetH;

  const baseRgba = new Uint8ClampedArray(cellW * cellH * 4);
  for (let oy = 0; oy < innerH; oy++) {
    const sy0 = minY + (oy / scale);
    const sy1 = minY + ((oy + 1) / scale);
    const iy0 = Math.max(minY, Math.floor(sy0)), iy1 = Math.min(maxY, Math.ceil(sy1) - 1);
    for (let ox = 0; ox < innerW; ox++) {
      const sx0 = minX + (ox / scale);
      const sx1 = minX + ((ox + 1) / scale);
      const ix0 = Math.max(minX, Math.floor(sx0)), ix1 = Math.min(maxX, Math.ceil(sx1) - 1);
      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        for (let sx = ix0; sx <= ix1; sx++) {
          const si = (sy * W + sx) * 4;
          const a = pixels[si + 3];
          sr += pixels[si] * a;
          sg += pixels[si + 1] * a;
          sb += pixels[si + 2] * a;
          sa += a;
          cnt++;
        }
      }
      const di = ((oy + pad) * cellW + (ox + pad)) * 4;
      if (sa > 0 && cnt > 0) {
        baseRgba[di] = Math.round(sr / sa);
        baseRgba[di + 1] = Math.round(sg / sa);
        baseRgba[di + 2] = Math.round(sb / sa);
        baseRgba[di + 3] = Math.round(sa / cnt);
      }
    }
  }

  // Locate wooden pole shaft near y = 0.55*cellH and remove the round stone pedestal
  const sampleY = Math.floor(cellH * 0.55);
  let poleMinX = cellW, poleMaxX = 0;
  for (let x = 0; x < cellW; x++) {
    if (baseRgba[(sampleY * cellW + x) * 4 + 3] > 80) {
      if (x < poleMinX) poleMinX = x;
      if (x > poleMaxX) poleMaxX = x;
    }
  }
  const poleCenter = (poleMinX + poleMaxX) * 0.5;
  const halfPoleW = Math.max(2.8, (poleMaxX - poleMinX) * 0.58);

  const cutY = Math.floor(cellH * 0.70);
  for (let y = cutY; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      if (Math.abs(x - poleCenter) > halfPoleW) {
        const di = (y * cellW + x) * 4;
        baseRgba[di] = 0; baseRgba[di + 1] = 0; baseRgba[di + 2] = 0; baseRgba[di + 3] = 0;
      }
    }
  }

  const endY = Math.floor(cellH * 0.80);
  for (let y = endY; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const di = (y * cellW + x) * 4;
      baseRgba[di] = 0; baseRgba[di + 1] = 0; baseRgba[di + 2] = 0; baseRgba[di + 3] = 0;
    }
  }

  const anchorX = Number((poleCenter / cellW).toFixed(3));
  const anchorY = Number(((endY - 1) / cellH).toFixed(3));
  const poleAttachX = Math.ceil(poleCenter + halfPoleW + 1);

  // Build 6-frame gentle cloth-wave strip
  const frames = 6;
  const stripW = cellW * frames;
  const stripRgba = new Uint8ClampedArray(stripW * cellH * 4);

  function samplePremul(sx, sy) {
    const x0 = Math.floor(sx), y0 = Math.floor(sy);
    const fx = sx - x0, fy = sy - y0;
    const weights = [
      [x0, y0, (1 - fx) * (1 - fy)],
      [x0 + 1, y0, fx * (1 - fy)],
      [x0, y0 + 1, (1 - fx) * fy],
      [x0 + 1, y0 + 1, fx * fy],
    ];
    let sr = 0, sg = 0, sb = 0, sa = 0;
    for (const [px, py, w] of weights) {
      if (px < 0 || px >= cellW || py < 0 || py >= cellH) continue;
      const i = (py * cellW + px) * 4;
      const a = baseRgba[i + 3];
      sr += baseRgba[i] * a * w;
      sg += baseRgba[i + 1] * a * w;
      sb += baseRgba[i + 2] * a * w;
      sa += a * w;
    }
    if (sa <= 0.001) return [0, 0, 0, 0];
    return [sr / sa, sg / sa, sb / sa, sa];
  }

  for (let f = 0; f < frames; f++) {
    const phase = (f / frames) * Math.PI * 2;
    const fOffX = f * cellW;
    for (let dy = 0; dy < cellH; dy++) {
      for (let dx = 0; dx < cellW; dx++) {
        const di = (dy * stripW + (fOffX + dx)) * 4;
        if (dx <= poleAttachX || dy >= 0.72 * cellH) {
          const si = (dy * cellW + dx) * 4;
          stripRgba[di] = baseRgba[si];
          stripRgba[di + 1] = baseRgba[si + 1];
          stripRgba[di + 2] = baseRgba[si + 2];
          stripRgba[di + 3] = baseRgba[si + 3];
        } else {
          const t = Math.min(1, (dx - poleAttachX) / Math.max(1, (cellW - pad) - poleAttachX));
          const weight = t * t * (3 - 2 * t);
          const wave = Math.sin(t * Math.PI * 1.7 - phase);
          const fold = Math.cos(t * Math.PI * 1.7 - phase);
          const srcY = dy - wave * weight * (cellH * 0.030);
          const srcX = dx + fold * weight * (cellW * 0.010);
          const [r, g, b, a] = samplePremul(srcX, srcY);
          const shade = fold * weight * 11;
          if (a > 0) {
            stripRgba[di] = clamp255(r + shade);
            stripRgba[di + 1] = clamp255(g + shade);
            stripRgba[di + 2] = clamp255(b + shade);
            stripRgba[di + 3] = clamp255(a);
          }
        }
      }
    }
  }

  const outDir = path.join('assets', 'flags');
  fs.mkdirSync(outDir, { recursive: true });
  const basePath = path.join(outDir, `flag_${name}.png`);
  const stripPath = path.join(outDir, `flag_${name}_strip.png`);
  writePNG(basePath, cellW, cellH, baseRgba);
  writePNG(stripPath, stripW, cellH, stripRgba);

  return { name, cellW, cellH, stripW, anchorX, anchorY, poleAttachX };
}

const blueMeta = processFlagCell('blue', 0, splitX);
const redMeta = processFlagCell('red', splitX, W);
console.log(JSON.stringify({ splitX, blue: blueMeta, red: redMeta }, null, 2));
