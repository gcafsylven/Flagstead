#!/usr/bin/env node
// Pure-Node multi-stage granite outcrop builder derived directly from the hand-painted
// assets/nature/granite.png sprite! Preserves 100% of the rich painted limestone facets,
// warm sunlight, crevices & moss while making Stage 6 significantly taller & pointier,
// and cleanly shrinking/quarrying down through Stages 5 -> 4 -> 3 -> 2 -> 1 (low rubble).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets/nature');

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
  fs.writeFileSync(fp, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ih),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]));
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
function cubicW(x) {
  const a = -0.5, t = Math.abs(x);
  if (t <= 1) return (a + 2) * t * t * t - (a + 3) * t * t + 1;
  if (t < 2) return a * t * t * t - 5 * a * t * t + 8 * a * t - 4 * a;
  return 0;
}
function sampleBicubic(img, fx, fy) {
  const { width: w, height: h, rgba: d } = img;
  if (fx < -1 || fy < -1 || fx > w || fy > h) return [0, 0, 0, 0];
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  let rA = 0, gA = 0, bA = 0, aA = 0;
  for (let m = -1; m <= 2; m++) {
    const sy = iy + m; if (sy < 0 || sy >= h) continue;
    const wy = cubicW(m - ty);
    for (let n = -1; n <= 2; n++) {
      const sx = ix + n; if (sx < 0 || sx >= w) continue;
      const wt = cubicW(n - tx) * wy;
      const si = (sy * w + sx) * 4, a = d[si + 3] / 255;
      rA += d[si] * a * wt; gA += d[si + 1] * a * wt; bA += d[si + 2] * a * wt; aA += a * wt;
    }
  }
  const aOut = clamp01(aA);
  if (aOut <= 0.004) return [0, 0, 0, 0];
  return [clamp255(rA / Math.max(aA, 1e-4)), clamp255(gA / Math.max(aA, 1e-4)), clamp255(bA / Math.max(aA, 1e-4)), aOut];
}

const base = parsePNG(fs.readFileSync(path.join(OUT_DIR, 'granite.png')));
console.log(`Loaded painted base granite.png: ${base.width}x${base.height}`);

// Sculpt natural taller, pointier crag profile from the painted limestone boulder!
// Upper rock pinches gracefully inward toward the main peak (x ≈ 0.44) and stretches taller!
const STAGES = [
  { stage: 6, heightMul: 1.56, widthMul: 1.00, pinch: 0.48, topLift: 0.24, sun: 1.06 },
  { stage: 5, heightMul: 1.34, widthMul: 0.94, pinch: 0.36, topLift: 0.16, sun: 1.03 },
  { stage: 4, heightMul: 1.12, widthMul: 0.88, pinch: 0.24, topLift: 0.08, sun: 1.00 },
  { stage: 3, heightMul: 0.88, widthMul: 0.80, pinch: 0.12, topLift: 0.02, sun: 0.98 },
  { stage: 2, heightMul: 0.64, widthMul: 0.68, pinch: 0.04, topLift: 0.00, sun: 0.96 },
  { stage: 1, heightMul: 0.42, widthMul: 0.56, pinch: 0.00, topLift: 0.00, sun: 0.94 },
];

for (const st of STAGES) {
  const peakBoost = 1.0 + st.topLift * 0.65;
  const outW = Math.round(base.width * Math.max(1.0, st.widthMul) + 4);
  const outH = Math.round(base.height * st.heightMul * peakBoost + 10);
  const rgba = new Uint8ClampedArray(outW * outH * 4);
  const peakX = base.width * 0.44;
  const baseLineOut = outH - 2;
  const bodyH = base.height * st.heightMul;

  for (let y = 0; y < outH; y++) {
    // Bottom-anchored normalized height v (0 = ground, 1 = un-boosted top)
    const vOut = (baseLineOut - y) / Math.max(1, bodyH);
    if (vOut < 0 || vOut > peakBoost + 0.04) continue;

    for (let x = 0; x < outW; x++) {
      // Normalized horizontal offset around peak axis
      const uRel = (x - outW * 0.48) / (base.width * st.widthMul);
      // Taper upper silhouette inward gracefully so granite_6 forms a dramatic pointy crag!
      const taper = 1.0 - st.pinch * Math.pow(clamp01(vOut), 1.35);
      const srcX = base.width * 0.48 + (uRel * base.width) / Math.max(0.28, taper);
      // Slight central crest peak lift so the ridge rises sharper in the center than the shoulders!
      const centerBump = Math.exp(-Math.pow((srcX - peakX) / (base.width * 0.28), 2));
      const heightLocal = 1.0 + st.topLift * (centerBump - 0.35) * clamp01(vOut);
      const srcY = base.height - 1 - (vOut / heightLocal) * (base.height - 1);

      const [r, g, b, a] = sampleBicubic(base, srcX, srcY);
      if (a <= 0.02) continue;

      // Subtle sunlit highlight toward peak so tall spires catch daylight beautifully!
      const lit = st.sun * (0.94 + vOut * 0.14);
      const di = (y * outW + x) * 4;
      rgba[di] = clamp255(r * lit);
      rgba[di + 1] = clamp255(g * lit);
      rgba[di + 2] = clamp255(b * lit);
      rgba[di + 3] = clamp255(a * 255);
    }
  }

  const fp = path.join(OUT_DIR, `granite_${st.stage}.png`);
  writePNG(fp, outW, outH, rgba);
  console.log(`Wrote assets/nature/granite_${st.stage}.png (${outW}x${outH})`);
}
