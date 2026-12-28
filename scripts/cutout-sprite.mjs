#!/usr/bin/env node
// Pure-Node + macOS sips transparent PNG sprite cutout & downscaler for Settlers II v2!
// Usage: node scripts/cutout-sprite.mjs <input.jpg|png> <output.png> <white|grass> <maxWidth>

import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const [, , inPath, outPath, mode = 'white', maxWidthArg = '420'] = process.argv;
if (!inPath || !outPath) {
  console.error('Usage: node scripts/cutout-sprite.mjs <input> <output.png> <white|grass> <maxWidth>');
  process.exit(1);
}
const maxWidth = Number(maxWidthArg) || 420;

// 1. Convert input image via built-in macOS `sips` to uncompressed BMP in /tmp
const tmpBmp = `/tmp/settlers_cutout_${process.pid}_${Date.now()}.bmp`;
execFileSync('sips', ['-s', 'format', 'bmp', inPath, '--out', tmpBmp], { stdio: 'ignore' });
const buf = fs.readFileSync(tmpBmp);
fs.unlinkSync(tmpBmp);

// Parse BMP header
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
    pixels[di] = buf[si + 2];     // R
    pixels[di + 1] = buf[si + 1]; // G
    pixels[di + 2] = buf[si];     // B
    pixels[di + 3] = bytesPerPx === 4 ? buf[si + 3] : 255;
  }
}

function isBg(i, x, y) {
  const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
  if (mode === 'white') {
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC > 224 && (maxC - minC) < 26;
  }
  // Meadow grass, dry golden grass wisps & cast shadow on grass (Concept 2 exterior)
  if (mode === 'grass_hq') {
    // Protect the castle's solid base walls & exterior ivy from being eaten by the grass flood-fill!
    const nx = x / W, ny = y / H;
    const inBase =
      ny > 0.48 && ny < 0.88 &&
      (ny < 0.65 + (nx - 0.11) * 0.56) &&
      (ny < 0.875 - (nx - 0.43) * 0.48) &&
      nx > 0.11 && nx < 0.89;
    if (inBase) return false;
    // Trim far-right standalone flag & trailing dirt tail cleanly
    if (nx > 0.78 && ny > 0.70) return true;
    if (ny > 0.865) return true;
  }
  const gMinusB = g - b;
  const gMinusR = g - r;
  return (
    (gMinusB > 14 && gMinusR > -10 && g > 52) ||
    (gMinusB > 11 && gMinusR > 4 && g <= 125)
  );
}

// 2. Flood-fill from all 4 borders so interior green ivy / white plaster is NEVER removed!
const visited = new Uint8Array(W * H);
const queue = new Int32Array(W * H);
let head = 0, tail = 0;

function seed(x, y) {
  const p = y * W + x;
  if (!visited[p] && isBg(p * 4, x, y)) {
    visited[p] = 1;
    queue[tail++] = p;
  }
}
for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }

while (head < tail) {
  const p = queue[head++];
  const x = p % W, y = (p - x) / W;
  if (x > 0) { const n = p - 1; if (!visited[n] && isBg(n * 4, x - 1, y)) { visited[n] = 1; queue[tail++] = n; } }
  if (x < W - 1) { const n = p + 1; if (!visited[n] && isBg(n * 4, x + 1, y)) { visited[n] = 1; queue[tail++] = n; } }
  if (y > 0) { const n = p - W; if (!visited[n] && isBg(n * 4, x, y - 1)) { visited[n] = 1; queue[tail++] = n; } }
  if (y < H - 1) { const n = p + W; if (!visited[n] && isBg(n * 4, x, y + 1)) { visited[n] = 1; queue[tail++] = n; } }
}

// 3. Soft 1px edge anti-aliasing & fringe cleanup (plus largest-component speck removal for grass mode!)
const alpha = new Uint8Array(W * H);
for (let p = 0; p < W * H; p++) alpha[p] = visited[p] ? 0 : 255;

if (mode === 'grass' || mode === 'grass_hq') {
  // Keep only foreground components >= 8000 px (removes every stray exterior grass island cleanly!)
  const compId = new Int32Array(W * H);
  const compQueue = new Int32Array(W * H);
  let cid = 0;
  for (let start = 0; start < W * H; start++) {
    if (alpha[start] === 0 || compId[start] !== 0) continue;
    cid++;
    let ch = 0, ct = 0;
    compId[start] = cid;
    compQueue[ct++] = start;
    while (ch < ct) {
      const p = compQueue[ch++];
      const x = p % W, y = (p - x) / W;
      if (x > 0 && alpha[p - 1] && !compId[p - 1]) { compId[p - 1] = cid; compQueue[ct++] = p - 1; }
      if (x < W - 1 && alpha[p + 1] && !compId[p + 1]) { compId[p + 1] = cid; compQueue[ct++] = p + 1; }
      if (y > 0 && alpha[p - W] && !compId[p - W]) { compId[p - W] = cid; compQueue[ct++] = p - W; }
      if (y < H - 1 && alpha[p + W] && !compId[p + W]) { compId[p + W] = cid; compQueue[ct++] = p + W; }
    }
    if (ct < 8000) {
      for (let k = 0; k < ct; k++) alpha[compQueue[k]] = 0;
    }
  }
}

const softAlpha = new Uint8Array(alpha);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const p = y * W + x;
    if (alpha[p] === 255) {
      const bgN = (alpha[p - 1] === 0 ? 1 : 0) + (alpha[p + 1] === 0 ? 1 : 0) + (alpha[p - W] === 0 ? 1 : 0) + (alpha[p + W] === 0 ? 1 : 0);
      if (bgN > 0) {
        softAlpha[p] = Math.max(45, 255 - bgN * 48);
        const i = p * 4;
        if (mode === 'white') {
          pixels[i] = Math.max(0, pixels[i] - 18);
          pixels[i + 1] = Math.max(0, pixels[i + 1] - 18);
          pixels[i + 2] = Math.max(0, pixels[i + 2] - 18);
        } else if (pixels[i + 1] > pixels[i]) {
          pixels[i + 1] = (pixels[i + 1] + pixels[i]) >> 1;
        }
      }
    }
  }
}

let minX = W, minY = H, maxX = 0, maxY = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const p = y * W + x;
    const a = softAlpha[p];
    const i = p * 4;
    pixels[i + 3] = a;
    if (a === 0) {
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0;
    } else if (a > 30) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
}

const pad = 6;
minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
const cropW = Math.max(1, maxX - minX + 1);
const cropH = Math.max(1, maxY - minY + 1);

// 4. Area-averaged box downscale to target maxWidth (super crisp, zero aliasing!)
const scale = cropW > maxWidth ? maxWidth / cropW : 1;
const outW = Math.max(1, Math.round(cropW * scale));
const outH = Math.max(1, Math.round(cropH * scale));
const outRgba = new Uint8ClampedArray(outW * outH * 4);

for (let oy = 0; oy < outH; oy++) {
  const sy0 = minY + (oy / scale);
  const sy1 = minY + ((oy + 1) / scale);
  const iy0 = Math.max(0, Math.floor(sy0)), iy1 = Math.min(H - 1, Math.ceil(sy1) - 1);
  for (let ox = 0; ox < outW; ox++) {
    const sx0 = minX + (ox / scale);
    const sx1 = minX + ((ox + 1) / scale);
    const ix0 = Math.max(0, Math.floor(sx0)), ix1 = Math.min(W - 1, Math.ceil(sx1) - 1);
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
    const di = (oy * outW + ox) * 4;
    if (sa > 0 && cnt > 0) {
      outRgba[di] = Math.round(sr / sa);
      outRgba[di + 1] = Math.round(sg / sa);
      outRgba[di + 2] = Math.round(sb / sa);
      outRgba[di + 3] = Math.round(sa / cnt);
    }
  }
}

// 5. Pure-Node PNG encoder
function writePNG(filepath, width, height, rgba) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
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

writePNG(outPath, outW, outH, outRgba);
console.log(`Saved ${outPath} (${outW}x${outH} from ${cropW}x${cropH})`);
