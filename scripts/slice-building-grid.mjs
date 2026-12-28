#!/usr/bin/env node
// Pure-Node + macOS sips building sprite-sheet slicer, white-background remover, and downscaler.
// Usage: node scripts/slice-building-grid.mjs <input.jpg> <2x2|1x3> <type1:maxW> <type2:maxW> <type3:maxW> [type4:maxW]

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const [, , inPath, layout, ...targets] = process.argv;
if (!inPath || (layout !== '2x2' && layout !== '1x3') || targets.length < (layout === '2x2' ? 4 : 3)) {
  console.error('Usage: node scripts/slice-building-grid.mjs <input.jpg> <2x2|1x3> <type1:maxW> <type2:maxW> <type3:maxW> [type4:maxW]');
  process.exit(1);
}

const specs = targets.slice(0, layout === '2x2' ? 4 : 3).map((t) => {
  const [name, mw] = t.split(':');
  return { name, maxW: Number(mw) || 320 };
});

// 1. Convert input image via macOS `sips` to uncompressed BMP in /tmp
const tmpBmp = `/tmp/grid_${process.pid}_${Date.now()}.bmp`;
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
  return minC > 222 && (maxC - minC) < 28;
}

// 2. Find interior gutter split lines by counting non-white ink pixels
const colInk = new Int32Array(W);
const rowInk = new Int32Array(H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isWhiteBg(y * W + x)) {
      colInk[x]++;
      rowInk[y]++;
    }
  }
}

function findMinRange(arr, lo, hi) {
  let bestIdx = Math.floor((lo + hi) * 0.5);
  let bestVal = Infinity;
  for (let i = lo; i <= hi; i++) {
    if (arr[i] < bestVal) {
      bestVal = arr[i];
      bestIdx = i;
    }
  }
  return bestIdx;
}

let splitX = Math.floor(W * 0.5);
let splitY = Math.floor(H * 0.5);
let splitX1 = Math.floor(W / 3);
let splitX2 = Math.floor((W * 2) / 3);

if (layout === '2x2') {
  splitX = findMinRange(colInk, Math.floor(W * 0.38), Math.floor(W * 0.62));
  splitY = findMinRange(rowInk, Math.floor(H * 0.38), Math.floor(H * 0.62));
} else {
  splitX1 = findMinRange(colInk, Math.floor(W * 0.24), Math.floor(W * 0.42));
  splitX2 = findMinRange(colInk, Math.floor(W * 0.58), Math.floor(W * 0.76));
}

// 3. Flood-fill white background from all 4 borders AND interior gutter split lines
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
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }
if (layout === '2x2') {
  for (let y = 0; y < H; y++) seed(splitX, y);
  for (let x = 0; x < W; x++) seed(x, splitY);
} else {
  for (let y = 0; y < H; y++) { seed(splitX1, y); seed(splitX2, y); }
}

while (head < tail) {
  const p = queue[head++];
  const x = p % W, y = (p - x) / W;
  if (x > 0) { const n = p - 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (x < W - 1) { const n = p + 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y > 0) { const n = p - W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y < H - 1) { const n = p + W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
}

// 4. Soft edge anti-aliasing & halo removal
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

for (let p = 0; p < W * H; p++) {
  const a = softAlpha[p];
  pixels[p * 4 + 3] = a;
  if (a === 0) {
    pixels[p * 4] = 0;
    pixels[p * 4 + 1] = 0;
    pixels[p * 4 + 2] = 0;
  }
}

// 5. Connected-component assignment to each grid cell (preserves tall spires/sails crossing midlines!)
const cellCount = specs.length;
const cellAssign = new Int8Array(W * H);
cellAssign.fill(-1);

const compId = new Int32Array(W * H);
const compQueue = new Int32Array(W * H);
let cid = 0;

function cellForPoint(cx, cy) {
  if (layout === '2x2') {
    const col = cx < splitX ? 0 : 1;
    const row = cy < splitY ? 0 : 1;
    return row * 2 + col;
  }
  return cx < splitX1 ? 0 : cx < splitX2 ? 1 : 2;
}

for (let start = 0; start < W * H; start++) {
  if (softAlpha[start] === 0 || compId[start] !== 0) continue;
  cid++;
  let ch = 0, ct = 0;
  compId[start] = cid;
  compQueue[ct++] = start;

  let minX = W, maxX = 0, minY = H, maxY = 0;
  let sumX = 0, sumY = 0;

  while (ch < ct) {
    const p = compQueue[ch++];
    const x = p % W, y = (p - x) / W;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    sumX += x;
    sumY += y;

    if (x > 0 && softAlpha[p - 1] > 0 && compId[p - 1] === 0) { compId[p - 1] = cid; compQueue[ct++] = p - 1; }
    if (x < W - 1 && softAlpha[p + 1] > 0 && compId[p + 1] === 0) { compId[p + 1] = cid; compQueue[ct++] = p + 1; }
    if (y > 0 && softAlpha[p - W] > 0 && compId[p - W] === 0) { compId[p - W] = cid; compQueue[ct++] = p - W; }
    if (y < H - 1 && softAlpha[p + W] > 0 && compId[p + W] === 0) { compId[p + W] = cid; compQueue[ct++] = p + W; }
  }

  // Discard tiny noise specks (< 500 px)
  if (ct < 500) {
    for (let k = 0; k < ct; k++) {
      const p = compQueue[k];
      pixels[p * 4 + 3] = 0;
    }
    continue;
  }

  const bboxW = maxX - minX + 1;
  const bboxH = maxY - minY + 1;
  const isCompact = bboxW < 0.60 * W && (layout !== '2x2' || bboxH < 0.62 * H);

  if (isCompact) {
    const targetCell = cellForPoint(sumX / ct, sumY / ct);
    for (let k = 0; k < ct; k++) cellAssign[compQueue[k]] = targetCell;
  } else {
    for (let k = 0; k < ct; k++) {
      const p = compQueue[k];
      const x = p % W, y = (p - x) / W;
      cellAssign[p] = cellForPoint(x, y);
    }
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

// 6. Export each cell to assets/buildings/<type>/base.png
for (let cIdx = 0; cIdx < cellCount; cIdx++) {
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (cellAssign[p] === cIdx && pixels[p * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error(`Cell ${cIdx} (${specs[cIdx].name}) is empty in ${inPath}`);
  }

  const pad = 4;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const { name, maxW } = specs[cIdx];
  const scale = cropW > maxW ? maxW / cropW : 1;
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  const outRgba = new Uint8ClampedArray(outW * outH * 4);

  for (let oy = 0; oy < outH; oy++) {
    const sy0 = minY + (oy / scale);
    const sy1 = minY + ((oy + 1) / scale);
    const iy0 = Math.max(minY, Math.floor(sy0)), iy1 = Math.min(maxY, Math.ceil(sy1) - 1);
    for (let ox = 0; ox < outW; ox++) {
      const sx0 = minX + (ox / scale);
      const sx1 = minX + ((ox + 1) / scale);
      const ix0 = Math.max(minX, Math.floor(sx0)), ix1 = Math.min(maxX, Math.ceil(sx1) - 1);
      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        for (let sx = ix0; sx <= ix1; sx++) {
          const p = sy * W + sx;
          cnt++;
          if (cellAssign[p] !== cIdx) continue;
          const si = p * 4;
          const a = pixels[si + 3];
          sr += pixels[si] * a;
          sg += pixels[si + 1] * a;
          sb += pixels[si + 2] * a;
          sa += a;
        }
      }
      const di = (oy * outW + ox) * 4;
      if (sa > 0 && cnt > 0) {
        outRgba[di] = Math.round(sr / sa);
        outRgba[di + 1] = Math.round(sg / sa);
        outRgba[di + 2] = Math.round(sb / sa);
        outRgba[di + 3] = Math.round(sa / cnt);
      }
    }
  }

  const outDir = path.join('assets', 'buildings', name);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'base.png');
  writePNG(outPath, outW, outH, outRgba);
  console.log(`Saved ${outPath} (${outW}x${outH} from ${cropW}x${cropH})`);
}
