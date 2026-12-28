#!/usr/bin/env node
// Pure-Node transparent PNG enclosed-white-pocket cleaner for building sprites.
// Removes enclosed #FFFFFF holes under open awnings / drying racks while preserving existing alpha.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function parsePNG(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatParts = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const stride = width * bpp + 1;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const prevRow = new Uint8Array(width * bpp);
  const curRow = new Uint8Array(width * bpp);

  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  }

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const fType = raw[rowOff];
    for (let i = 0; i < width * bpp; i++) {
      const x = raw[rowOff + 1 + i];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let val = x;
      if (fType === 1) val = (x + a) & 0xff;
      else if (fType === 2) val = (x + b) & 0xff;
      else if (fType === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (fType === 4) val = (x + paeth(a, b, c)) & 0xff;
      curRow[i] = val;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp;
      const di = (y * width + x) * 4;
      rgba[di] = curRow[si];
      rgba[di + 1] = curRow[si + 1];
      rgba[di + 2] = curRow[si + 2];
      rgba[di + 3] = bpp === 4 ? curRow[si + 3] : 255;
    }
    prevRow.set(curRow);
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
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]));
}

const root = path.join('assets', 'buildings');
const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'base.png')));
const cleanedList = [];

for (const name of dirs) {
  if (name === 'mill') continue; // Preserve bright cream windmill sails
  const filePath = path.join(root, name, 'base.png');
  const { width: W, height: H, rgba: d } = parsePNG(fs.readFileSync(filePath));

  const cand = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (d[i * 4 + 3] < 20) continue;
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const mn = Math.min(r, g, b);
    const mx = Math.max(r, g, b);
    if (mn >= 238 && (mx - mn) <= 14) cand[i] = 1;
  }

  const comp = new Int32Array(W * H);
  const q = new Int32Array(W * H);
  let cid = 0;
  let removedPixels = 0;

  for (let s = 0; s < W * H; s++) {
    if (!cand[s] || comp[s]) continue;
    cid++;
    let h = 0, t = 0;
    comp[s] = cid;
    q[t++] = s;
    let maxY = 0;
    let touchesTrans = false;

    while (h < t) {
      const p = q[h++];
      const x = p % W, y = (p - x) / W;
      if (y > maxY) maxY = y;
      if (x > 0) {
        const n = p - 1;
        if (d[n * 4 + 3] < 40) touchesTrans = true;
        if (cand[n] && !comp[n]) { comp[n] = cid; q[t++] = n; }
      }
      if (x < W - 1) {
        const n = p + 1;
        if (d[n * 4 + 3] < 40) touchesTrans = true;
        if (cand[n] && !comp[n]) { comp[n] = cid; q[t++] = n; }
      }
      if (y > 0) {
        const n = p - W;
        if (d[n * 4 + 3] < 40) touchesTrans = true;
        if (cand[n] && !comp[n]) { comp[n] = cid; q[t++] = n; }
      }
      if (y < H - 1) {
        const n = p + W;
        if (d[n * 4 + 3] < 40) touchesTrans = true;
        if (cand[n] && !comp[n]) { comp[n] = cid; q[t++] = n; }
      }
    }

    if (t >= 35 && maxY > H * 0.36 && (touchesTrans || t >= 85)) {
      for (let k = 0; k < t; k++) {
        const p = q[k];
        d[p * 4 + 3] = 0;
        d[p * 4] = 0; d[p * 4 + 1] = 0; d[p * 4 + 2] = 0;
      }
      removedPixels += t;
    }
  }

  if (removedPixels > 0) {
    // 1px soft edge soften around newly cleared holes
    const alphaSnap = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) alphaSnap[i] = d[i * 4 + 3];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (alphaSnap[p] >= 200) {
          const zN = (alphaSnap[p - 1] === 0 ? 1 : 0) + (alphaSnap[p + 1] === 0 ? 1 : 0) +
                     (alphaSnap[p - W] === 0 ? 1 : 0) + (alphaSnap[p + W] === 0 ? 1 : 0);
          if (zN > 0) {
            const i = p * 4;
            const mn = Math.min(d[i], d[i + 1], d[i + 2]);
            if (mn >= 210) {
              d[i + 3] = Math.max(55, 255 - zN * 52);
              d[i] = Math.max(0, d[i] - 16);
              d[i + 1] = Math.max(0, d[i + 1] - 16);
              d[i + 2] = Math.max(0, d[i + 2] - 16);
            }
          }
        }
      }
    }
    writePNG(filePath, W, H, d);
    cleanedList.push({ name, removedPixels });
  }
}

console.log('Cleaned enclosed white pockets:', JSON.stringify(cleanedList));
