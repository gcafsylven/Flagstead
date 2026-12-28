#!/usr/bin/env node
// Pure-Node + macOS sips HD road segment & feathered hub PNG builder.
// Usage: node scripts/build-road-sprites.mjs <raw_sheet.jpg>

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const [, , inPath] = process.argv;
if (!inPath) {
  console.error('Usage: node scripts/build-road-sprites.mjs <raw_sheet.jpg>');
  process.exit(1);
}

// 1. Convert input image via macOS `sips` to uncompressed BMP in /tmp
const tmpBmp = `/tmp/roads_${process.pid}_${Date.now()}.bmp`;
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
  return minC > 218 && (maxC - minC) < 30;
}

// 2. Find horizontal white gutter splitY in [0.38*H .. 0.62*H]
const rowInk = new Int32Array(H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isWhiteBg(y * W + x)) rowInk[y]++;
  }
}
let splitY = Math.floor(H * 0.5);
let minInk = Infinity;
for (let y = Math.floor(H * 0.38); y <= Math.floor(H * 0.62); y++) {
  if (rowInk[y] < minInk) {
    minInk = rowInk[y];
    splitY = y;
  }
}

// 3. Flood-fill white background from all 4 borders AND along y = splitY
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

for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); seed(x, splitY); }
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }

while (head < tail) {
  const p = queue[head++];
  const x = p % W, y = (p - x) / W;
  if (x > 0) { const n = p - 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (x < W - 1) { const n = p + 1; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y > 0) { const n = p - W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
  if (y < H - 1) { const n = p + W; if (!isBg[n] && isWhiteBg(n)) { isBg[n] = 1; queue[tail++] = n; } }
}

// 4. 1px soft edge de-fringe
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

function processRoadBand(name, yRange0, yRange1) {
  let minX = W, minY = yRange1, maxX = -1, maxY = -1;
  for (let y = yRange0; y < yRange1; y++) {
    for (let x = 0; x < W; x++) {
      if (pixels[(y * W + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error(`Road band "${name}" is empty in rows [${yRange0}..${yRange1})`);
  }

  // Trim outer 12% off left and right to strip any illustrated end-caps
  const bandW = maxX - minX + 1;
  const cropX0 = Math.round(minX + bandW * 0.12);
  const cropX1 = Math.round(maxX - bandW * 0.12);
  const cropW = Math.max(1, cropX1 - cropX0 + 1);

  let bandMinY = yRange1, bandMaxY = -1;
  for (let y = minY; y <= maxY; y++) {
    for (let x = cropX0; x <= cropX1; x++) {
      if (pixels[(y * W + x) * 4 + 3] > 30) {
        if (y < bandMinY) bandMinY = y;
        if (y > bandMaxY) bandMaxY = y;
      }
    }
  }
  const cropH = Math.max(1, bandMaxY - bandMinY + 1);

  // Resample to 256x64 segment sprite with premultiplied alpha
  const segW = 256, segH = 64;
  const segRgba = new Uint8ClampedArray(segW * segH * 4);
  const scaleX = segW / cropW;
  const scaleY = segH / cropH;

  for (let oy = 0; oy < segH; oy++) {
    const sy0 = bandMinY + oy / scaleY;
    const sy1 = bandMinY + (oy + 1) / scaleY;
    const iy0 = Math.max(bandMinY, Math.floor(sy0)), iy1 = Math.min(bandMaxY, Math.ceil(sy1) - 1);
    for (let ox = 0; ox < segW; ox++) {
      const sx0 = cropX0 + ox / scaleX;
      const sx1 = cropX0 + (ox + 1) / scaleX;
      const ix0 = Math.max(cropX0, Math.floor(sx0)), ix1 = Math.min(cropX1, Math.ceil(sx1) - 1);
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
      const di = (oy * segW + ox) * 4;
      if (sa > 0 && cnt > 0) {
        segRgba[di] = Math.round(sr / sa);
        segRgba[di + 1] = Math.round(sg / sa);
        segRgba[di + 2] = Math.round(sb / sa);
        segRgba[di + 3] = Math.round(sa / cnt);
      }
    }
  }

  // Smooth top/bottom 8px soft edge fade + horizontal 10px end-feather (for seamless segment overlap)
  for (let oy = 0; oy < segH; oy++) {
    let vMask = 1;
    if (oy < 8) vMask = Math.sin(((oy + 0.5) / 8) * (Math.PI * 0.5));
    else if (oy > segH - 9) vMask = Math.sin((((segH - 1 - oy) + 0.5) / 8) * (Math.PI * 0.5));

    for (let ox = 0; ox < segW; ox++) {
      let hMask = 1;
      if (ox < 10) hMask = Math.sin(((ox + 0.5) / 10) * (Math.PI * 0.5));
      else if (ox > segW - 11) hMask = Math.sin((((segW - 1 - ox) + 0.5) / 10) * (Math.PI * 0.5));

      const di = (oy * segW + ox) * 4;
      segRgba[di + 3] = Math.round(segRgba[di + 3] * vMask * hMask);
    }
  }

  // Build matching 96x96 feathered organic junction hub from central 96x64 texture
  const hubSz = 96;
  const hubRgba = new Uint8ClampedArray(hubSz * hubSz * 4);
  const centerX0 = Math.round((segW - hubSz) * 0.5);

  for (let y = 0; y < hubSz; y++) {
    const sy = Math.min(segH - 1, Math.max(0, Math.round((y / (hubSz - 1)) * (segH - 1))));
    for (let x = 0; x < hubSz; x++) {
      const sx = centerX0 + x;
      const si = (sy * segW + sx) * 4;
      const dx = x - 47.5;
      const dy = y - 47.5;
      const r = Math.hypot(dx, dy) / 46.5;
      const ang = Math.atan2(dy, dx);
      const rEff = r + 0.06 * Math.sin(ang * 7) * Math.cos(ang * 5);
      const mask = rEff <= 0.52 ? 1 : rEff >= 1.0 ? 0 : 0.5 * (1 + Math.cos(((rEff - 0.52) / 0.48) * Math.PI));

      const di = (y * hubSz + x) * 4;
      hubRgba[di] = segRgba[si];
      hubRgba[di + 1] = segRgba[si + 1];
      hubRgba[di + 2] = segRgba[si + 2];
      // Boost alpha inside core slightly if original outer rows tapered
      const coreBoost = segRgba[si + 3] > 0 && mask > 0.6 ? Math.max(segRgba[si + 3], 215) : segRgba[si + 3];
      hubRgba[di + 3] = Math.round(coreBoost * mask);
    }
  }

  const outDir = path.join('assets', 'roads');
  fs.mkdirSync(outDir, { recursive: true });
  const segPath = path.join(outDir, `${name}.png`);
  const hubPath = path.join(outDir, `${name}_hub.png`);
  writePNG(segPath, segW, segH, segRgba);
  writePNG(hubPath, hubSz, hubSz, hubRgba);
  return { name, cropX0, cropX1, bandMinY, bandMaxY, segPath, hubPath };
}

const gMeta = processRoadBand('grass_path', 0, splitY);
const sMeta = processRoadBand('stone_road', splitY, H);
console.log(JSON.stringify({ splitY, grass_path: gMeta, stone_road: sMeta }, null, 2));
