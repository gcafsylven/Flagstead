#!/usr/bin/env node
// Pure-Node + /usr/bin/sips HD PNG Asset Generator for Settlers II v2
// Generates Retina terrain textures, seamless PNG road textures & brushes,
// organic grass-edged homestead dirt yard decals, per-building cast PNG shadows,
// shared unit/tree/flag/ground PNG shadows, FX sprites, build-site emblems, and nature props.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ARTIFACT_DIR = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67';
const RAW_GRASS_JPG = path.join(ARTIFACT_DIR, 'v2_grass_tile_raw_1797354652289.jpg');
const CONCEPT1_JPG = path.join(ARTIFACT_DIR, 'concept1_worn_yard_gravel_1797411854609.jpg');
const ROAD_SHEET_JPG = path.join(ARTIFACT_DIR, 'v2_hd_roads_sheet_1797411333081.jpg');

// ---------------------------------------------------------------------------
// Pure-Node PNG Parser & Writer
// ---------------------------------------------------------------------------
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
  fs.mkdirSync(path.dirname(filepath), { recursive: true });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * stride + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  fs.writeFileSync(filepath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]));
}

function loadPNG(filepath) {
  return parsePNG(fs.readFileSync(filepath));
}

function loadJPGviaSips(jpgPath, tmpName) {
  if (!fs.existsSync(jpgPath)) {
    throw new Error(`Missing HD source image: ${jpgPath}`);
  }
  const tmpPath = `/tmp/hd_src_${tmpName}_${process.pid}.png`;
  execFileSync('/usr/bin/sips', ['-s', 'format', 'png', jpgPath, '--out', tmpPath], { stdio: 'ignore' });
  const img = loadPNG(tmpPath);
  fs.unlinkSync(tmpPath);
  return img;
}

// ---------------------------------------------------------------------------
// Image Processing Primitives & Filters
// ---------------------------------------------------------------------------
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (u) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};

function createCanvasBuf(width, height) {
  return { width, height, rgba: new Uint8ClampedArray(width * height * 4) };
}

function cropImage(src, x0, y0, w, h) {
  const out = createCanvasBuf(w, h);
  for (let y = 0; y < h; y++) {
    const sy = Math.max(0, Math.min(src.height - 1, y0 + y));
    for (let x = 0; x < w; x++) {
      const sx = Math.max(0, Math.min(src.width - 1, x0 + x));
      const si = (sy * src.width + sx) * 4;
      const di = (y * w + x) * 4;
      out.rgba[di] = src.rgba[si];
      out.rgba[di + 1] = src.rgba[si + 1];
      out.rgba[di + 2] = src.rgba[si + 2];
      out.rgba[di + 3] = src.rgba[si + 3];
    }
  }
  return out;
}

function sampleBilinear(img, fx, fy) {
  const w = img.width, h = img.height, d = img.rgba;
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = fx - x0, ty = fy - y0;
  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  return [
    d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11,
    d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11,
    d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11,
    d[i00 + 3] * w00 + d[i10 + 3] * w10 + d[i01 + 3] * w01 + d[i11 + 3] * w11,
  ];
}

// Area-averaged crisp downsampling (box integration for minification, bilinear fallback)
function downsampleCrisp(src, dstW, dstH) {
  const out = createCanvasBuf(dstW, dstH);
  const scaleX = src.width / dstW;
  const scaleY = src.height / dstH;
  if (scaleX <= 1.2 && scaleY <= 1.2) {
    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        const [r, g, b, a] = sampleBilinear(src, (x + 0.5) * scaleX - 0.5, (y + 0.5) * scaleY - 0.5);
        const di = (y * dstW + x) * 4;
        out.rgba[di] = clamp255(r);
        out.rgba[di + 1] = clamp255(g);
        out.rgba[di + 2] = clamp255(b);
        out.rgba[di + 3] = clamp255(a);
      }
    }
    return out;
  }
  for (let y = 0; y < dstH; y++) {
    const sy0 = Math.max(0, y * scaleY);
    const sy1 = Math.min(src.height, (y + 1) * scaleY);
    const iy0 = Math.floor(sy0), iy1 = Math.min(src.height - 1, Math.floor(sy1 - 1e-6));
    for (let x = 0; x < dstW; x++) {
      const sx0 = Math.max(0, x * scaleX);
      const sx1 = Math.min(src.width, (x + 1) * scaleX);
      const ix0 = Math.floor(sx0), ix1 = Math.min(src.width - 1, Math.floor(sx1 - 1e-6));
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, wSum = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const wt = wx * wy;
          const si = (sy * src.width + sx) * 4;
          const a = src.rgba[si + 3];
          rSum += src.rgba[si] * a * wt;
          gSum += src.rgba[si + 1] * a * wt;
          bSum += src.rgba[si + 2] * a * wt;
          aSum += a * wt;
          wSum += wt;
        }
      }
      const di = (y * dstW + x) * 4;
      const aAvg = wSum > 0 ? aSum / wSum : 0;
      if (aAvg > 0.5) {
        out.rgba[di] = clamp255(rSum / aSum);
        out.rgba[di + 1] = clamp255(gSum / aSum);
        out.rgba[di + 2] = clamp255(bSum / aSum);
        out.rgba[di + 3] = clamp255(aAvg);
      }
    }
  }
  return out;
}

function unsharpMask(img, amount = 0.28) {
  const { width: w, height: h, rgba: d } = img;
  const src = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h, yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const i = (y * w + x) * 4;
      if (src[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        const blur = (
          src[(ym * w + x) * 4 + c] +
          src[(yp * w + x) * 4 + c] +
          src[(y * w + xm) * 4 + c] +
          src[(y * w + xp) * 4 + c] +
          src[i + c] * 2
        ) / 6;
        d[i + c] = clamp255(src[i + c] + (src[i + c] - blur) * amount);
      }
    }
  }
  return img;
}

function meanRGB(img) {
  let r = 0, g = 0, b = 0, n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    r += img.rgba[i * 4];
    g += img.rgba[i * 4 + 1];
    b += img.rgba[i * 4 + 2];
  }
  return [r / n, g / n, b / n];
}

// Contrast-preserving blend of two pixel values around channel mean
function contrastBlendChannel(v1, v2, s, mean) {
  const w1 = 1 - s;
  const w2 = s;
  const norm = Math.hypot(w1, w2) || 1;
  return clamp255(mean + (w1 * (v1 - mean) + w2 * (v2 - mean)) / norm);
}

// Make a seamless WxH texture from a larger (W+M)x(H+M) patch via toroidal overlap blending
function makeSeamlessTileFromPatch(patch, W, H, M) {
  const [mr, mg, mb] = meanRGB(patch);
  const means = [mr, mg, mb];
  // Pass 1: Blend horizontally -> intermediate W x (H+M)
  const hH = H + M;
  const horiz = createCanvasBuf(W, hH);
  for (let y = 0; y < hH; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * patch.width + x) * 4;
      const di = (y * W + x) * 4;
      if (x < M) {
        const s = smoothstep(x / M);
        const wi = (y * patch.width + (x + W)) * 4;
        for (let c = 0; c < 3; c++) {
          horiz.rgba[di + c] = contrastBlendChannel(patch.rgba[wi + c], patch.rgba[si + c], s, means[c]);
        }
      } else {
        horiz.rgba[di] = patch.rgba[si];
        horiz.rgba[di + 1] = patch.rgba[si + 1];
        horiz.rgba[di + 2] = patch.rgba[si + 2];
      }
      horiz.rgba[di + 3] = 255;
    }
  }
  // Pass 2: Blend vertically -> final W x H
  const out = createCanvasBuf(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      const di = (y * W + x) * 4;
      if (y < M) {
        const s = smoothstep(y / M);
        const wi = ((y + H) * W + x) * 4;
        for (let c = 0; c < 3; c++) {
          out.rgba[di + c] = contrastBlendChannel(horiz.rgba[wi + c], horiz.rgba[si + c], s, means[c]);
        }
      } else {
        out.rgba[di] = horiz.rgba[si];
        out.rgba[di + 1] = horiz.rgba[si + 1];
        out.rgba[di + 2] = horiz.rgba[si + 2];
      }
      out.rgba[di + 3] = 255;
    }
  }
  return out;
}

// Fast seeded PRNG
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Quilt small clean patches (varied 180-deg orientations) into a seamless WxH tile via variance-preserving toroidal splatting
function quiltSeamlessFromPatches(patches, W, H, seed = 101) {
  const rng = makeRng(seed);
  // Global mean across patches
  let mr = 0, mg = 0, mb = 0;
  for (const p of patches) {
    const [r, g, b] = meanRGB(p);
    mr += r; mg += g; mb += b;
  }
  mr /= patches.length; mg /= patches.length; mb /= patches.length;

  // Normalize each patch mean to global mean and build 2 non-kaleidoscope rotational variants (0 & 180 deg)
  const variants = [];
  for (const p of patches) {
    const [pr, pg, pb] = meanRGB(p);
    const dr = mr - pr, dg = mg - pg, db = mb - pb;
    for (let rot = 0; rot < 2; rot++) {
      const v = createCanvasBuf(p.width, p.height);
      for (let y = 0; y < p.height; y++) {
        const sy = rot ? p.height - 1 - y : y;
        for (let x = 0; x < p.width; x++) {
          const sx = rot ? p.width - 1 - x : x;
          const si = (sy * p.width + sx) * 4;
          const di = (y * p.width + x) * 4;
          v.rgba[di] = clamp255(p.rgba[si] + dr);
          v.rgba[di + 1] = clamp255(p.rgba[si + 1] + dg);
          v.rgba[di + 2] = clamp255(p.rgba[si + 2] + db);
          v.rgba[di + 3] = 255;
        }
      }
      variants.push(v);
    }
  }

  const totalPixels = W * H;
  const acR = new Float32Array(totalPixels);
  const acG = new Float32Array(totalPixels);
  const acB = new Float32Array(totalPixels);
  const w2Sum = new Float32Array(totalPixels);

  const splat = (vp, ox, oy) => {
    const pw = vp.width, ph = vp.height;
    const hpw = pw * 0.5, hph = ph * 0.5;
    for (let py = 0; py < ph; py++) {
      const ny = (py - hph + 0.5) / hph;
      for (let px = 0; px < pw; px++) {
        const nx = (px - hpw + 0.5) / hpw;
        const rad = Math.hypot(nx, ny);
        if (rad >= 1.0) continue;
        const w = 0.5 * (1 + Math.cos(Math.PI * rad));
        if (w <= 0.001) continue;
        const tx = (ox + px) % W;
        const ty = (oy + py) % H;
        const idx = ty * W + tx;
        const si = (py * pw + px) * 4;
        acR[idx] += w * (vp.rgba[si] - mr);
        acG[idx] += w * (vp.rgba[si + 1] - mg);
        acB[idx] += w * (vp.rgba[si + 2] - mb);
        w2Sum[idx] += w * w;
      }
    }
  };

  // Stratified jittered grid covers every pixel seamlessly without any mirror symmetry
  const stepX = Math.max(8, Math.floor(patches[0].width * 0.38));
  const stepY = Math.max(8, Math.floor(patches[0].height * 0.38));
  const nxGrid = Math.ceil(W / stepX);
  const nyGrid = Math.ceil(H / stepY);
  for (let gy = 0; gy < nyGrid; gy++) {
    for (let gx = 0; gx < nxGrid; gx++) {
      const vp = variants[Math.floor(rng() * variants.length)];
      const ox = Math.floor((gx + rng()) * stepX) % W;
      const oy = Math.floor((gy + rng()) * stepY) % H;
      splat(vp, ox, oy);
    }
  }
  // Additional uniformly random placements for rich multi-scale natural variation
  for (let k = 0; k < 140; k++) {
    const vp = variants[Math.floor(rng() * variants.length)];
    const ox = Math.floor(rng() * W);
    const oy = Math.floor(rng() * H);
    splat(vp, ox, oy);
  }

  const out = createCanvasBuf(W, H);
  for (let idx = 0; idx < totalPixels; idx++) {
    const norm = Math.sqrt(w2Sum[idx]) || 1;
    const di = idx * 4;
    out.rgba[di] = clamp255(mr + acR[idx] / norm);
    out.rgba[di + 1] = clamp255(mg + acG[idx] / norm);
    out.rgba[di + 2] = clamp255(mb + acB[idx] / norm);
    out.rgba[di + 3] = 255;
  }
  return out;
}

// Separable box blur on Float32Array (repeated 3x = smooth Gaussian)
function boxBlurFloat(field, w, h, radius) {
  if (radius < 1) return field;
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const inv = 1 / (radius * 2 + 1);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    const row = y * w;
    for (let x = -radius; x <= radius; x++) {
      acc += field[row + Math.max(0, Math.min(w - 1, x))];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc * inv;
      const xOut = Math.max(0, x - radius);
      const xIn = Math.min(w - 1, x + radius + 1);
      acc += field[row + xIn] - field[row + xOut];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -radius; y <= radius; y++) {
      acc += tmp[Math.max(0, Math.min(h - 1, y)) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = acc * inv;
      const yOut = Math.max(0, y - radius);
      const yIn = Math.min(h - 1, y + radius + 1);
      acc += tmp[yIn * w + x] - tmp[yOut * w + x];
    }
  }
  return dst;
}

function gaussianBlurFloat(field, w, h, radius, passes = 3) {
  let cur = field;
  for (let p = 0; p < passes; p++) cur = boxBlurFloat(cur, w, h, radius);
  return cur;
}

// ---------------------------------------------------------------------------
// 2x Supersampled Painterly Rasterizer Helpers (for Props, Signs, Effects)
// ---------------------------------------------------------------------------
function makeSupersampled(w, h) {
  const S = 2;
  const buf = createCanvasBuf(w * S, h * S);
  const W = w * S, H = h * S;
  function blendPx(x, y, r, g, b, a) {
    if (x < 0 || x >= W || y < 0 || y >= H || a <= 0) return;
    const i = (y * W + x) * 4;
    const sa = a / 255;
    const da = buf.rgba[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa < 1e-4) return;
    buf.rgba[i] = clamp255((r * sa + buf.rgba[i] * da * (1 - sa)) / oa);
    buf.rgba[i + 1] = clamp255((g * sa + buf.rgba[i + 1] * da * (1 - sa)) / oa);
    buf.rgba[i + 2] = clamp255((b * sa + buf.rgba[i + 2] * da * (1 - sa)) / oa);
    buf.rgba[i + 3] = clamp255(oa * 255);
  }
  function fillEllipse(cx, cy, rx, ry, colFn) {
    const X = cx * S, Y = cy * S, RX = rx * S, RY = ry * S;
    const x0 = Math.max(0, Math.floor(X - RX - 2)), x1 = Math.min(W - 1, Math.ceil(X + RX + 2));
    const y0 = Math.max(0, Math.floor(Y - RY - 2)), y1 = Math.min(H - 1, Math.ceil(Y + RY + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = (px - X) / RX, dy = (py - Y) / RY;
        const d = Math.hypot(dx, dy);
        if (d <= 1.05) {
          const cov = clamp01((1.05 - d) * 4.5);
          const [r, g, b, a] = colFn(dx, dy, px / S, py / S);
          blendPx(px, py, r, g, b, a * cov);
        }
      }
    }
  }
  function drawSeg(x1, y1, x2, y2, rad, colFn) {
    const X1 = x1 * S, Y1 = y1 * S, X2 = x2 * S, Y2 = y2 * S, R = rad * S;
    const minX = Math.max(0, Math.floor(Math.min(X1, X2) - R - 2));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(X1, X2) + R + 2));
    const minY = Math.max(0, Math.floor(Math.min(Y1, Y2) - R - 2));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(Y1, Y2) + R + 2));
    const vx = X2 - X1, vy = Y2 - Y1;
    const len2 = vx * vx + vy * vy || 1;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = clamp01(((px - X1) * vx + (py - Y1) * vy) / len2);
        const cx = X1 + vx * t, cy = Y1 + vy * t;
        const dist = Math.hypot(px - cx, py - cy);
        if (dist <= R + 1) {
          const cov = clamp01((R + 1 - dist));
          const nx = (px - cx) / Math.max(1, R);
          const [r, g, b, a] = colFn(t, nx, px / S, py / S);
          blendPx(px, py, r, g, b, a * cov);
        }
      }
    }
  }
  function fillPoly(pts, colFn) {
    const P = pts.map(([x, y]) => [x * S, y * S]);
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (const [x, y] of P) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    minX = Math.max(0, Math.floor(minX)); maxX = Math.min(W - 1, Math.ceil(maxX));
    minY = Math.max(0, Math.floor(minY)); maxY = Math.min(H - 1, Math.ceil(maxY));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        let inside = false;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [xi, yi] = P[i], [xj, yj] = P[j];
          if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-6) + xi)) {
            inside = !inside;
          }
        }
        if (inside) {
          const [r, g, b, a] = colFn(px / S, py / S);
          blendPx(px, py, r, g, b, a);
        }
      }
    }
  }
  function finish() {
    return downsampleCrisp(buf, w, h);
  }
  return { fillEllipse, drawSeg, fillPoly, blendPx, finish, S };
}

// ---------------------------------------------------------------------------
// Load Raw HD Sources
// ---------------------------------------------------------------------------
console.log('[v2-assets] Converting HD sources...');
const rawGrass = loadJPGviaSips(RAW_GRASS_JPG, 'grass');
const concept1 = loadJPGviaSips(CONCEPT1_JPG, 'concept1');
const roadSheet = loadJPGviaSips(ROAD_SHEET_JPG, 'roadsheet');
const treeOakPng = loadPNG('assets/nature/tree_oak.png');
const treePinePng = loadPNG('assets/nature/tree_pine.png');
const granitePng = loadPNG('assets/nature/granite.png');
const flagBluePng = loadPNG('assets/flags/flag_blue.png');

// Clean enclosed near-white background holes inside tree foliage & branches
function cleanTreeWhitePockets(img, outPath) {
  const W = img.width, H = img.height, d = img.rgba;
  const rm = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (d[i * 4 + 3] < 20) continue;
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    if (mn >= 202 && (mx - mn) <= 24) rm[i] = 1;
  }
  for (let i = 0; i < W * H; i++) {
    if (rm[i]) {
      d[i * 4] = 0; d[i * 4 + 1] = 0; d[i * 4 + 2] = 0; d[i * 4 + 3] = 0;
    }
  }
  // Soften 1px neighbor white fringe
  const alphaSnap = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) alphaSnap[i] = d[i * 4 + 3];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      if (alphaSnap[p] < 20) continue;
      const zN = (alphaSnap[p - 1] < 20) + (alphaSnap[p + 1] < 20) + (alphaSnap[p - W] < 20) + (alphaSnap[p + W] < 20);
      if (zN > 0) {
        const i = p * 4;
        const mn = Math.min(d[i], d[i + 1], d[i + 2]), mx = Math.max(d[i], d[i + 1], d[i + 2]);
        if (mn >= 190 && (mx - mn) <= 22) {
          d[i + 3] = clamp255(d[i + 3] * 0.35);
          d[i] = clamp255(d[i] * 0.72);
          d[i + 1] = clamp255(d[i + 1] * 0.78);
          d[i + 2] = clamp255(d[i + 2] * 0.70);
        }
      }
    }
  }
  writePNG(outPath, W, H, d);
}
console.log('[v2-assets] Cleaning enclosed white background holes on tree sprites...');
cleanTreeWhitePockets(treeOakPng, 'assets/nature/tree_oak.png');
cleanTreeWhitePockets(treePinePng, 'assets/nature/tree_pine.png');

// ---------------------------------------------------------------------------
// 1. TERRAIN PNGs (512x512 Retina Grass + Sand/Dryland + Rock)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating HD Terrain PNGs...');
// Downsample 860x860 interior of 1024x1024 raw grass -> 608x608, then blend 96px toroidal border -> 512x512
const grassCrop = cropImage(rawGrass, 82, 82, 860, 860);
const grassScaled = downsampleCrisp(grassCrop, 608, 608);
const grassTile = unsharpMask(makeSeamlessTileFromPatch(grassScaled, 512, 512, 96), 0.28);
writePNG('assets/terrain/grass.png', 512, 512, grassTile.rgba);

// Warm sandy earth from verified 0%-green clean Concept 1 dirt yards
const dirtP1 = cropImage(concept1, 862, 424, 54, 34);
const dirtP2 = cropImage(concept1, 495, 650, 56, 36);
const sandTex = quiltSeamlessFromPatches([dirtP1, dirtP2], 256, 256, 202);
writePNG('assets/terrain/sand_tex.png', 256, 256, sandTex.rgba);

// Craggy mountain rock texture from granite.png + roadSheet stone surface (zero flag poles!)
const rockPatches = [];
const gCrop = createCanvasBuf(56, 56);
for (let y = 0; y < 56; y++) {
  for (let x = 0; x < 56; x++) {
    const sx = Math.round(granitePng.width * 0.30 + (x / 56) * granitePng.width * 0.40);
    const sy = Math.round(granitePng.height * 0.30 + (y / 56) * granitePng.height * 0.40);
    const si = (sy * granitePng.width + sx) * 4;
    const di = (y * 56 + x) * 4;
    gCrop.rgba[di] = granitePng.rgba[si];
    gCrop.rgba[di + 1] = granitePng.rgba[si + 1];
    gCrop.rgba[di + 2] = granitePng.rgba[si + 2];
    gCrop.rgba[di + 3] = 255;
  }
}
rockPatches.push(gCrop);
rockPatches.push(cropImage(roadSheet, 310, 535, 96, 80));
const rockTex = quiltSeamlessFromPatches(rockPatches, 256, 256, 303);
writePNG('assets/terrain/rock_tex.png', 256, 256, rockTex.rgba);

// ---------------------------------------------------------------------------
// 2. ROAD TEXTURE PNGs & RAGGED-EDGE BRUSH STAMPS (Fine Dirt -> Gray Dirt)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating Fine Dirt & Gray Upgraded Dirt Road PNGs...');
// Downsample dirt patches so soil grain & pebbles look crisp and fine-grained (never oversized!)
const dirtSmall = [dirtP1, dirtP2].map((p) =>
  downsampleCrisp(p, Math.max(26, Math.round(p.width * 0.72)), Math.max(20, Math.round(p.height * 0.72)))
);
const gravelRaw = quiltSeamlessFromPatches(dirtSmall, 256, 256, 404);
// Tone rich warm earthy brown-tan (~164, 134, 90) so brown dirt blends organically with sunlit grass
const [gmr, gmg, gmb] = meanRGB(gravelRaw);
const grainRng = makeRng(909);
for (let i = 0; i < 256 * 256; i++) {
  const o = i * 4;
  const grain = (grainRng() - 0.5) * 9;
  gravelRaw.rgba[o] = clamp255(gravelRaw.rgba[o] + (164 - gmr) + grain);
  gravelRaw.rgba[o + 1] = clamp255(gravelRaw.rgba[o + 1] + (134 - gmg) + grain);
  gravelRaw.rgba[o + 2] = clamp255(gravelRaw.rgba[o + 2] + (90 - gmb) + grain);
}
unsharpMask(gravelRaw, 0.25);
writePNG('assets/roads/gravel_road_tex.png', 256, 256, gravelRaw.rgba);

// Gray upgraded dirt road (derived directly from gravelRaw -> weathered crushed-stone gray dirt, ZERO large paving bricks!)
const stoneTex = createCanvasBuf(256, 256);
let lumSum = 0;
const lumBuf = new Float32Array(256 * 256);
for (let i = 0; i < 256 * 256; i++) {
  const o = i * 4;
  const l = gravelRaw.rgba[o] * 0.30 + gravelRaw.rgba[o + 1] * 0.56 + gravelRaw.rgba[o + 2] * 0.14;
  lumBuf[i] = l;
  lumSum += l;
}
const meanLum = lumSum / (256 * 256);
for (let i = 0; i < 256 * 256; i++) {
  const o = i * 4;
  const gLum = 142 + (lumBuf[i] - meanLum) * 1.25;
  stoneTex.rgba[o] = clamp255(gLum * 1.01);
  stoneTex.rgba[o + 1] = clamp255(gLum * 1.01);
  stoneTex.rgba[o + 2] = clamp255(gLum * 0.99);
  stoneTex.rgba[o + 3] = 255;
}
writePNG('assets/roads/stone_road_tex.png', 256, 256, stoneTex.rgba);

// Road verge texture: dark mossy trampled grass/soil transition
const vergeTex = createCanvasBuf(256, 256);
for (let y = 0; y < 256; y++) {
  for (let x = 0; x < 256; x++) {
    const gi = ((y * 2) * 512 + (x * 2)) * 4;
    const di = (y * 256 + x) * 4;
    vergeTex.rgba[di] = clamp255((grassTile.rgba[gi] * 0.56 + gravelRaw.rgba[di] * 0.44) * 0.68);
    vergeTex.rgba[di + 1] = clamp255((grassTile.rgba[gi + 1] * 0.58 + gravelRaw.rgba[di + 1] * 0.42) * 0.70);
    vergeTex.rgba[di + 2] = clamp255((grassTile.rgba[gi + 2] * 0.56 + gravelRaw.rgba[di + 2] * 0.44) * 0.65);
    vergeTex.rgba[di + 3] = 255;
  }
}
writePNG('assets/roads/road_verge_tex.png', 256, 256, vergeTex.rgba);

// Organic ragged-edge PNG brush stamps (64x64 white alpha masks driven by grass/stone texture!)
function buildOrganicStamp(size, coreR, modSrc, wobbleAmp, outPath) {
  const buf = createCanvasBuf(size, size);
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half + 0.5) / (half - 1);
      const dy = (y - half + 0.5) / (half - 1);
      const ang = Math.atan2(dy, dx);
      const r = Math.hypot(dx, dy);
      const texX = (x * 4) % modSrc.width;
      const texY = (y * 4) % modSrc.height;
      const ti = (texY * modSrc.width + texX) * 4;
      const lum = (modSrc.rgba[ti] + modSrc.rgba[ti + 1] + modSrc.rgba[ti + 2]) / (3 * 255);
      const wave = wobbleAmp * (
        0.55 * Math.sin(ang * 5 + 0.7) +
        0.45 * Math.cos(ang * 9 - 1.3) +
        (lum - 0.5) * 1.4
      );
      const re = r + wave;
      let a = 0;
      if (re <= coreR) a = 1;
      else if (re < 0.98) a = 1 - smoothstep((re - coreR) / (0.98 - coreR));
      const di = (y * size + x) * 4;
      buf.rgba[di] = 255;
      buf.rgba[di + 1] = 255;
      buf.rgba[di + 2] = 255;
      buf.rgba[di + 3] = clamp255(a * 255);
    }
  }
  writePNG(outPath, size, size, buf.rgba);
}
buildOrganicStamp(64, 0.52, grassTile, 0.14, 'assets/roads/road_stamp_dirt.png');
buildOrganicStamp(64, 0.54, grassTile, 0.13, 'assets/roads/road_stamp_stone.png');

// ---------------------------------------------------------------------------
// 3. HOMESTEAD DIRT/GRAVEL BUILDING YARD PNG DECALS (assets/ground/*.png)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating HD Homestead Ground Yard Decals...');
function buildYardDecal(W, H, outPath, seed) {
  const buf = createCanvasBuf(W, H);
  const cx = W * 0.5, cy = H * 0.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / (W * 0.48);
      const dy = (y - cy) / (H * 0.47);
      const ang = Math.atan2(dy, dx);
      const rawR = Math.hypot(dx, dy);

      const gx = (x + seed * 37) % grassTile.width;
      const gy = (y + seed * 53) % grassTile.height;
      const gi = (gy * grassTile.width + gx) * 4;
      const grassLum = (grassTile.rgba[gi] * 0.3 + grassTile.rgba[gi + 1] * 0.55 + grassTile.rgba[gi + 2] * 0.15) / 255;

      const sx = (x + seed * 19) % gravelRaw.width;
      const sy = (y + seed * 29) % gravelRaw.height;
      const si = (sy * gravelRaw.width + sx) * 4;

      const wobble = 0.08 * Math.sin(ang * 4 + seed) + 0.05 * Math.cos(ang * 7 - seed * 0.7) + (grassLum - 0.44) * 0.28;
      const r = rawR + wobble;
      if (r >= 0.98) continue;

      let alpha = 1;
      if (r > 0.42) {
        alpha = 1 - smoothstep((r - 0.42) / 0.56);
      }
      // Subtle organic tuft breakup in outer rim using grass blades
      if (r > 0.55) {
        const tuft = clamp01((grassLum - 0.25) * 2.1);
        alpha *= (0.45 + 0.55 * (1 - tuft));
      }

      // Slightly darker compacted earth under center wall base, slight mossy blend at fringe
      const coreShade = r < 0.45 ? 0.85 + 0.15 * (r / 0.45) : 1.0;
      const edgeGrassMix = r > 0.58 ? clamp01((r - 0.58) / 0.40) * 0.34 : 0;

      const di = (y * W + x) * 4;
      buf.rgba[di] = clamp255((gravelRaw.rgba[si] * (1 - edgeGrassMix) + grassTile.rgba[gi] * edgeGrassMix) * coreShade);
      buf.rgba[di + 1] = clamp255((gravelRaw.rgba[si + 1] * (1 - edgeGrassMix) + grassTile.rgba[gi + 1] * edgeGrassMix) * coreShade);
      buf.rgba[di + 2] = clamp255((gravelRaw.rgba[si + 2] * (1 - edgeGrassMix) + grassTile.rgba[gi + 2] * edgeGrassMix) * coreShade);
      buf.rgba[di + 3] = clamp255(alpha * 222);
    }
  }
  writePNG(outPath, W, H, buf.rgba);
}
buildYardDecal(256, 148, 'assets/ground/yard_small.png', 11);
buildYardDecal(320, 184, 'assets/ground/yard_medium.png', 23);
buildYardDecal(416, 240, 'assets/ground/yard_large.png', 37);

// ---------------------------------------------------------------------------
// 4. PER-BUILDING GROUND-CONTACT DIRT SKIRTS & VISIBLE CAST SHADOW PNGs (ALL 31)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating Building Ground-Contact Dirt & Cast Shadows (all 31 buildings)...');
const bldManifestPath = 'assets/buildings/manifest.json';
const bldManifest = JSON.parse(fs.readFileSync(bldManifestPath, 'utf8'));

const LARGE_YARDS = new Set(['headquarters', 'fortress', 'farm', 'pigfarm', 'donkeyfarm']);
const MEDIUM_YARDS = new Set([
  'storehouse', 'sawmill', 'mill', 'bakery', 'brewery', 'slaughterhouse',
  'smelter', 'armory', 'metalworks', 'mint', 'school', 'guardhouse',
]);

function trimAndWriteMask(field, W, H, boxLeft, boxTop, S, drawW, outPath, rgbOrFn) {
  let minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (field[y * W + x] >= 0.01) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) { minX = 0; maxX = W - 1; minY = 0; maxY = H - 1; }
  const tw = maxX - minX + 1, th = maxY - minY + 1;
  const buf = createCanvasBuf(tw, th);
  for (let y = 0; y < th; y++) {
    const fy = minY + y;
    for (let x = 0; x < tw; x++) {
      const fx = minX + x;
      const a = field[fy * W + fx];
      if (a < 0.01) continue;
      const [r, g, b] = typeof rgbOrFn === 'function' ? rgbOrFn(fx, fy, a) : rgbOrFn;
      const di = (y * tw + x) * 4;
      buf.rgba[di] = clamp255(r);
      buf.rgba[di + 1] = clamp255(g);
      buf.rgba[di + 2] = clamp255(b);
      buf.rgba[di + 3] = clamp255(a * 255);
    }
  }
  writePNG(outPath, tw, th, buf.rgba);
  return {
    x: Number(((boxLeft + minX / S) / drawW).toFixed(4)),
    y: Number(((boxTop + minY / S) / drawW).toFixed(4)),
    w: Number(((tw / S) / drawW).toFixed(4)),
    h: Number(((th / S) / drawW).toFixed(4)),
  };
}

let bldSeed = 11;
for (const [type, cfg] of Object.entries(bldManifest.buildings)) {
  bldSeed += 17;
  const baseImg = loadPNG(cfg.base);

  // Clean outer white border fringe along the bottom wall/foundation edge (skip mill sails)
  if (type !== 'mill') {
    const Wb = baseImg.width, Hb = baseImg.height, db = baseImg.rgba;
    const aSnap = new Uint8Array(Wb * Hb);
    for (let i = 0; i < Wb * Hb; i++) aSnap[i] = db[i * 4 + 3];
    let dirtyBase = false;
    for (let y = Math.floor(Hb * 0.40); y < Hb - 1; y++) {
      for (let x = 1; x < Wb - 1; x++) {
        const p = y * Wb + x;
        if (aSnap[p] < 20) continue;
        const i = p * 4;
        const mn = Math.min(db[i], db[i + 1], db[i + 2]), mx = Math.max(db[i], db[i + 1], db[i + 2]);
        if (mn >= 218 && (mx - mn) <= 18) {
          let nearTrans = false;
          for (let oy = -2; oy <= 2 && !nearTrans; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              const np = (y + oy) * Wb + (x + ox);
              if (np >= 0 && np < Wb * Hb && aSnap[np] < 40) { nearTrans = true; break; }
            }
          }
          if (nearTrans) {
            db[i] = 0; db[i + 1] = 0; db[i + 2] = 0; db[i + 3] = 0;
            dirtyBase = true;
          }
        }
      }
    }
    if (dirtyBase) writePNG(cfg.base, Wb, Hb, db);
  }

  const drawW = cfg.width || 120;
  const drawH = drawW * (baseImg.height / Math.max(1, baseImg.width));
  const anchorX = cfg.anchorX ?? 0.5;
  const anchorY = cfg.anchorY ?? 0.75;

  const S = 1.25; // pixels per world unit
  const sw = Math.max(8, Math.round(drawW * S));
  const sh = Math.max(8, Math.round(drawH * S));
  const smallBase = downsampleCrisp(baseImg, sw, sh);

  const ax = sw * anchorX;
  const ay = sh * anchorY;

  let globalMaxY = 0;
  const colBotY = new Int32Array(sw).fill(-1);
  for (let py = 0; py < sh; py++) {
    for (let px = 0; px < sw; px++) {
      if (smallBase.rgba[(py * sw + px) * 4 + 3] >= 75) {
        if (py > globalMaxY) globalMaxY = py;
        if (py > colBotY[px]) colBotY[px] = py;
      }
    }
  }

  const boxLeft = -drawW * 0.78;
  const boxTop = -drawW * 0.48;
  const boxW = drawW * 1.85;
  const boxH = drawW * 1.12;
  const bufW = Math.ceil(boxW * S);
  const bufH = Math.ceil(boxH * S);

  // Mark lower ground-contact pixels of building in buffer coords
  const groundCore = new Uint8Array(bufW * bufH);
  const contactList = [];
  for (let py = 0; py < sh; py++) {
    if (py < globalMaxY - sw * 0.34) continue;
    for (let px = 0; px < sw; px++) {
      if (smallBase.rgba[(py * sw + px) * 4 + 3] < 75) continue;
      if (py < colBotY[px] - Math.round(14 * S)) continue;
      const wxPx = px - ax;
      const wyPx = (py - ay) * 0.48 + 2.0 * S;
      const bx = Math.round(wxPx - boxLeft * S);
      const by = Math.round(wyPx - boxTop * S);
      if (bx >= 0 && bx < bufW && by >= 0 && by < bufH && !groundCore[by * bufW + bx]) {
        groundCore[by * bufW + bx] = 1;
        contactList.push([bx, by]);
      }
    }
  }

  // Compute isometric ground distance outward from groundCore (2:1 ground aspect -> Y scaled by 1/0.56)
  const distWorld = new Float32Array(bufW * bufH).fill(999);
  const rxWin = Math.ceil(16 * S), ryWin = Math.ceil(10 * S);
  for (const [cx, cy] of contactList) {
    const x0 = Math.max(0, cx - rxWin), x1 = Math.min(bufW - 1, cx + rxWin);
    const y0 = Math.max(0, cy - ryWin), y1 = Math.min(bufH - 1, cy + ryWin);
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / 0.56;
      for (let x = x0; x <= x1; x++) {
        const dw = Math.hypot(x - cx, dy) / S;
        const idx = y * bufW + x;
        if (dw < distWorld[idx]) distWorld[idx] = dw;
      }
    }
  }

  // A) Per-building ground-contact dirt skirt hugged tightly around base walls & front yard
  const maxDirt = type.endsWith('_mine') ? 6.5 : type === 'well' ? 7.0 : (type === 'headquarters' || type === 'fortress') ? 11.5 : 9.5;
  const dirtField = new Float32Array(bufW * bufH);
  for (let y = 0; y < bufH; y++) {
    for (let x = 0; x < bufW; x++) {
      const dw = distWorld[y * bufW + x];
      if (dw > maxDirt + 3.0) continue;
      const gx = (x + bldSeed * 19) % grassTile.width;
      const gy = (y + bldSeed * 29) % grassTile.height;
      const gi = (gy * grassTile.width + gx) * 4;
      const grassLum = (grassTile.rgba[gi] * 0.3 + grassTile.rgba[gi + 1] * 0.55 + grassTile.rgba[gi + 2] * 0.15) / 255;
      const dMod = dw + (grassLum - 0.44) * 3.6 + 1.2 * Math.sin(x * 0.18 + y * 0.22 + bldSeed);
      if (dMod >= maxDirt) continue;
      let a = dMod <= maxDirt * 0.36 ? 1.0 : 1.0 - smoothstep((dMod - maxDirt * 0.36) / (maxDirt * 0.64));
      if (dMod > maxDirt * 0.48) {
        const tuft = clamp01((grassLum - 0.26) * 2.0);
        a *= (0.48 + 0.52 * (1 - tuft));
      }
      dirtField[y * bufW + x] = a * 0.88;
    }
  }

  const dirtRelPath = `assets/buildings/${type}/dirt.png`;
  cfg.dirt = dirtRelPath;
  cfg.dirtBox = trimAndWriteMask(dirtField, bufW, bufH, boxLeft, boxTop, S, drawW, dirtRelPath, (fx, fy) => {
    const sx = (fx + bldSeed * 13) % gravelRaw.width;
    const sy = (fy + bldSeed * 23) % gravelRaw.height;
    const si = (sy * gravelRaw.width + sx) * 4;
    const gx = (fx + bldSeed * 19) % grassTile.width;
    const gy = (fy + bldSeed * 29) % grassTile.height;
    const gi = (gy * grassTile.width + gx) * 4;
    const dw = distWorld[fy * bufW + fx];
    const shade = dw < 2.4 ? 0.84 : 1.0;
    const gMix = dw > maxDirt * 0.55 ? clamp01((dw - maxDirt * 0.55) / (maxDirt * 0.45)) * 0.28 : 0;
    return [
      (gravelRaw.rgba[si] * (1 - gMix) + grassTile.rgba[gi] * gMix) * shade,
      (gravelRaw.rgba[si + 1] * (1 - gMix) + grassTile.rgba[gi + 1] * gMix) * shade,
      (gravelRaw.rgba[si + 2] * (1 - gMix) + grassTile.rgba[gi + 2] * gMix) * shade,
    ];
  });

  // B) Stronger directional NW -> SE cast shadow + ground-contact AO rim
  const castField = new Float32Array(bufW * bufH);
  for (let py = 0; py < sh; py++) {
    for (let px = 0; px < sw; px++) {
      const a = smallBase.rgba[(py * sw + px) * 4 + 3] / 255;
      if (a < 0.08) continue;
      const refY = colBotY[px] > 0 ? Math.min(globalMaxY, Math.max(ay, colBotY[px])) : ay;
      const hAbove = Math.max(0, refY - py);
      const strength = 0.56 * Math.exp(-hAbove / (sh * 1.15));
      const wxPx = (px - ax) + hAbove * 0.56;
      const wyPx = (py - ay) * 0.48 + hAbove * 0.25 + 3.2 * S;
      const bx = Math.round(wxPx - boxLeft * S);
      const by = Math.round(wyPx - boxTop * S);
      if (bx >= 1 && bx < bufW - 1 && by >= 1 && by < bufH - 1) {
        const val = a * strength;
        for (let oy = 0; oy <= 1; oy++) {
          for (let ox = 0; ox <= 1; ox++) {
            const idx = (by + oy) * bufW + (bx + ox);
            if (val > castField[idx]) castField[idx] = val;
          }
        }
      }
    }
  }
  const blurredCast = gaussianBlurFloat(castField, bufW, bufH, 3, 3);
  const shadowCombined = new Float32Array(bufW * bufH);
  for (let i = 0; i < shadowCombined.length; i++) {
    const dw = distWorld[i];
    const aoA = dw <= 5.5 ? 0.62 * (1 - smoothstep(dw / 5.5)) : 0;
    shadowCombined[i] = Math.min(0.72, Math.max(aoA, blurredCast[i]) + aoA * blurredCast[i] * 0.14);
  }
  const finalShadowAlpha = gaussianBlurFloat(shadowCombined, bufW, bufH, 1, 2);

  const shadowRelPath = `assets/buildings/${type}/shadow.png`;
  cfg.shadow = shadowRelPath;
  cfg.shadowBox = trimAndWriteMask(finalShadowAlpha, bufW, bufH, boxLeft, boxTop, S, drawW, shadowRelPath, [10, 22, 7]);
  cfg.yard = LARGE_YARDS.has(type) ? 'large' : MEDIUM_YARDS.has(type) ? 'medium' : 'small';
}
fs.writeFileSync(bldManifestPath, JSON.stringify(bldManifest, null, 2) + '\n');

// Shared World Shadow PNGs (forest-moss tint rgb(10, 24, 8))
console.log('[v2-assets] Generating Shared Shadow PNGs...');
function writeShadowEllipsePNG(w, h, peakAlpha, seCastStrength, outPath) {
  const f = new Float32Array(w * h);
  const cx = w * 0.48, cy = h * 0.50;
  const rx = w * 0.36, ry = h * 0.34;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const rMain = Math.hypot((x - cx) / rx, (y - cy) / ry);
      let a = rMain < 1 ? peakAlpha * (1 - smoothstep(rMain)) : 0;
      if (seCastStrength > 0) {
        const rCast = Math.hypot((x - (cx + w * 0.14)) / (rx * 0.88), (y - (cy + h * 0.08)) / (ry * 0.78));
        if (rCast < 1) {
          a = Math.max(a, peakAlpha * seCastStrength * (1 - smoothstep(rCast)));
        }
      }
      f[y * w + x] = a;
    }
  }
  const b = gaussianBlurFloat(f, w, h, 3, 3);
  const out = createCanvasBuf(w, h);
  for (let i = 0; i < w * h; i++) {
    out.rgba[i * 4] = 10;
    out.rgba[i * 4 + 1] = 24;
    out.rgba[i * 4 + 2] = 8;
    out.rgba[i * 4 + 3] = clamp255(b[i] * 255);
  }
  writePNG(outPath, w, h, out.rgba);
}
writeShadowEllipsePNG(64, 36, 0.52, 0.55, 'assets/shadows/shadow_unit.png');
writeShadowEllipsePNG(72, 42, 0.48, 0.35, 'assets/shadows/shadow_ground.png');

// Canopy dappled shadow projected from real oak tree silhouette
{
  const w = 96, h = 56;
  const oakS = downsampleCrisp(treeOakPng, 56, Math.round(56 * treeOakPng.height / treeOakPng.width));
  const f = new Float32Array(w * h);
  for (let py = 0; py < Math.round(oakS.height * 0.72); py++) {
    for (let px = 0; px < oakS.width; px++) {
      const a = oakS.rgba[(py * oakS.width + px) * 4 + 3] / 255;
      if (a < 0.2) continue;
      const tx = Math.round(w * 0.24 + px * 0.88);
      const ty = Math.round(h * 0.18 + py * 0.55);
      if (tx >= 0 && tx < w && ty >= 0 && ty < h) {
        f[ty * w + tx] = Math.max(f[ty * w + tx], a * 0.44);
      }
    }
  }
  const b = gaussianBlurFloat(f, w, h, 4, 3);
  const out = createCanvasBuf(w, h);
  for (let i = 0; i < w * h; i++) {
    out.rgba[i * 4] = 10;
    out.rgba[i * 4 + 1] = 24;
    out.rgba[i * 4 + 2] = 8;
    out.rgba[i * 4 + 3] = clamp255(b[i] * 255);
  }
  writePNG('assets/shadows/shadow_canopy.png', w, h, out.rgba);
}

// Flag shadow PNG (pole base at x=16, y=14 -> anchorX=0.222, anchorY=0.318)
{
  const w = 72, h = 44;
  const f = new Float32Array(w * h);
  const bx = 16, by = 14;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Socket dot
      const rDot = Math.hypot((x - bx) / 5.5, (y - by) / 3.0);
      let a = rDot < 1 ? 0.52 * (1 - smoothstep(rDot)) : 0;
      // Diagonal NW -> SE pole shadow from (16,14) to (46,29)
      const vx = 30, vy = 15, len2 = vx * vx + vy * vy;
      const t = clamp01(((x - bx) * vx + (y - by) * vy) / len2);
      const px = bx + vx * t, py = by + vy * t;
      const dLine = Math.hypot(x - px, y - py);
      if (dLine < 2.4) {
        a = Math.max(a, 0.34 * (1 - smoothstep(dLine / 2.4)));
      }
      // Fluttering pennant cast shadow at tip (46, 29)
      const rFlag = Math.hypot((x - 46) / 11, (y - 29) / 5.5);
      if (rFlag < 1) {
        a = Math.max(a, 0.24 * (1 - smoothstep(rFlag)));
      }
      f[y * w + x] = a;
    }
  }
  const b = gaussianBlurFloat(f, w, h, 2, 2);
  const out = createCanvasBuf(w, h);
  for (let i = 0; i < w * h; i++) {
    out.rgba[i * 4] = 10;
    out.rgba[i * 4 + 1] = 24;
    out.rgba[i * 4 + 2] = 8;
    out.rgba[i * 4 + 3] = clamp255(b[i] * 255);
  }
  writePNG('assets/shadows/shadow_flag.png', w, h, out.rgba);
}

// ---------------------------------------------------------------------------
// 5. FX & SELECTION RING PNGs (assets/fx/*.png)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating FX & Hover Ring PNGs...');
// Wispy turbulent smoke puff
{
  const w = 64, h = 64;
  const f = new Float32Array(w * h);
  const lobes = [
    [32, 32, 16, 0.58], [24, 28, 13, 0.44], [40, 30, 12, 0.42],
    [30, 40, 11, 0.38], [36, 23, 10, 0.36],
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (const [lx, ly, lr, la] of lobes) {
        const r = Math.hypot(x - lx, y - ly) / lr;
        if (r < 1) a = Math.max(a, la * (1 - smoothstep(r)));
      }
      f[y * w + x] = a;
    }
  }
  const b = gaussianBlurFloat(f, w, h, 4, 3);
  const out = createCanvasBuf(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const shade = 238 - (y / h) * 14;
      out.rgba[i * 4] = clamp255(shade);
      out.rgba[i * 4 + 1] = clamp255(shade - 3);
      out.rgba[i * 4 + 2] = clamp255(shade - 10);
      out.rgba[i * 4 + 3] = clamp255(b[i] * 255);
    }
  }
  writePNG('assets/fx/smoke_puff.png', w, h, out.rgba);
}

function writeHoverRingPNG(rgb, peak, outPath) {
  const w = 96, h = 54;
  const f = new Float32Array(w * h);
  const cx = w * 0.5, cy = h * 0.5, rx = 38, ry = 19;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = Math.hypot((x - cx) / rx, (y - cy) / ry);
      const ringDist = Math.abs(r - 0.88);
      let a = 0;
      if (ringDist < 0.16) a = peak * (1 - smoothstep(ringDist / 0.16));
      if (r < 0.88) a = Math.max(a, peak * 0.14 * (1 - smoothstep(r / 0.88)));
      f[y * w + x] = a;
    }
  }
  const b = gaussianBlurFloat(f, w, h, 2, 2);
  const out = createCanvasBuf(w, h);
  for (let i = 0; i < w * h; i++) {
    out.rgba[i * 4] = rgb[0];
    out.rgba[i * 4 + 1] = rgb[1];
    out.rgba[i * 4 + 2] = rgb[2];
    out.rgba[i * 4 + 3] = clamp255(b[i] * 255);
  }
  writePNG(outPath, w, h, out.rgba);
}
writeHoverRingPNG([255, 246, 206], 0.82, 'assets/fx/hover_ring.png');
writeHoverRingPNG([255, 222, 102], 0.94, 'assets/fx/hover_ring_road.png');

// ---------------------------------------------------------------------------
// 6. MINIATURE PNG BUILD-SITE EMBLEMS (assets/sites/*.png)
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating PNG Build-Site Icons...');
function compositeOver(dst, src, dx, dy, alphaMul = 1.0, warmTint = 0) {
  for (let y = 0; y < src.height; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= dst.width) continue;
      const si = (y * src.width + x) * 4;
      const sa = (src.rgba[si + 3] / 255) * alphaMul;
      if (sa <= 0.004) continue;
      const di = (ty * dst.width + tx) * 4;
      const da = dst.rgba[di + 3] / 255;
      const oa = sa + da * (1 - sa);
      let sr = src.rgba[si], sg = src.rgba[si + 1], sb = src.rgba[si + 2];
      if (warmTint > 0) {
        sr = sr * (1 - warmTint) + 235 * warmTint;
        sg = sg * (1 - warmTint) + 215 * warmTint;
        sb = sb * (1 - warmTint) + 165 * warmTint;
      }
      dst.rgba[di] = clamp255((sr * sa + dst.rgba[di] * da * (1 - sa)) / oa);
      dst.rgba[di + 1] = clamp255((sg * sa + dst.rgba[di + 1] * da * (1 - sa)) / oa);
      dst.rgba[di + 2] = clamp255((sb * sa + dst.rgba[di + 2] * da * (1 - sa)) / oa);
      dst.rgba[di + 3] = clamp255(oa * 255);
    }
  }
}

function drawStoneMedallionBase(buf, cx, cy, rx, ry, goldRim = false) {
  // Soft forest-moss shadow under plinth
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const rSh = Math.hypot((x - (cx + 1.5)) / (rx + 4.5), (y - (cy + 3.2)) / (ry + 3.2));
      if (rSh < 1) {
        const a = 0.42 * (1 - smoothstep(rSh));
        const di = (y * buf.width + x) * 4;
        buf.rgba[di] = 10; buf.rgba[di + 1] = 24; buf.rgba[di + 2] = 8;
        buf.rgba[di + 3] = Math.max(buf.rgba[di + 3], clamp255(a * 255));
      }
    }
  }
  // Carved limestone medallion textured from rockTex
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const r = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (r <= 1.03) {
        const ti = (((y * 2) % rockTex.height) * rockTex.width + ((x * 2) % rockTex.width)) * 4;
        const rim = r > 0.85;
        let nr = rockTex.rgba[ti] * 1.12, ng = rockTex.rgba[ti + 1] * 1.10, nb = rockTex.rgba[ti + 2] * 1.05;
        const nwShade = 1.08 - ((x - cx) / rx + (y - cy) / ry) * 0.14;
        nr *= nwShade; ng *= nwShade; nb *= nwShade;
        if (rim) {
          if (goldRim) { nr = 205; ng = 166; nb = 82; }
          else { nr *= 0.65; ng *= 0.64; nb *= 0.60; }
        }
        const sa = r > 0.96 ? 1 - smoothstep((r - 0.96) / 0.07) : 0.92;
        const di = (y * buf.width + x) * 4;
        const da = buf.rgba[di + 3] / 255;
        const oa = sa + da * (1 - sa);
        buf.rgba[di] = clamp255((nr * sa + buf.rgba[di] * da * (1 - sa)) / oa);
        buf.rgba[di + 1] = clamp255((ng * sa + buf.rgba[di + 1] * da * (1 - sa)) / oa);
        buf.rgba[di + 2] = clamp255((nb * sa + buf.rgba[di + 2] * da * (1 - sa)) / oa);
        buf.rgba[di + 3] = clamp255(oa * 255);
      }
    }
  }
}

// site_flag.png (warm parchment-gold miniature pennant)
{
  const w = 48, h = 48;
  const buf = createCanvasBuf(w, h);
  const fTiny = downsampleCrisp(flagBluePng, 26, Math.round(26 * flagBluePng.height / flagBluePng.width));
  // Hue-shift blue flag banner pixels to warm antique gold/ivory
  for (let i = 0; i < fTiny.rgba.length; i += 4) {
    if (fTiny.rgba[i + 3] < 20) continue;
    const r = fTiny.rgba[i], g = fTiny.rgba[i + 1], b = fTiny.rgba[i + 2];
    if (b > r * 1.18 && b > 80) {
      fTiny.rgba[i] = clamp255(b * 1.15);
      fTiny.rgba[i + 1] = clamp255(b * 0.94);
      fTiny.rgba[i + 2] = clamp255(b * 0.42);
    }
  }
  drawStoneMedallionBase(buf, 20, 38, 8.5, 4.2, false);
  compositeOver(buf, fTiny, 11, 4, 0.96, 0);
  writePNG('assets/sites/site_flag.png', w, h, buf.rgba);
}

function buildBuildingSiteEmblem(bldType, w, h, rx, ry, iconW, goldRim, extraGems = 0) {
  const buf = createCanvasBuf(w, h);
  const srcBld = loadPNG(bldManifest.buildings[bldType].base);
  const tinyH = Math.round(iconW * srcBld.height / srcBld.width);
  const tiny = downsampleCrisp(srcBld, iconW, tinyH);
  drawStoneMedallionBase(buf, w * 0.5, h * 0.74, rx, ry, goldRim);
  compositeOver(buf, tiny, Math.round((w - iconW) * 0.5), Math.round(h * 0.78 - tinyH), 0.95, 0.14);

  if (extraGems > 0) {
    const gemXs = extraGems === 3 ? [w * 0.5 - 10, w * 0.5, w * 0.5 + 10]
      : extraGems === 2 ? [w * 0.5 - 6, w * 0.5 + 6] : [w * 0.5];
    const gy = Math.round(h * 0.18);
    for (const gx of gemXs) {
      for (let y = gy - 5; y <= gy + 5; y++) {
        for (let x = Math.floor(gx) - 5; x <= Math.ceil(gx) + 5; x++) {
          if (x < 0 || x >= w || y < 0 || y >= h) continue;
          const dist = Math.hypot(x - gx, y - gy);
          if (dist <= 3.6) {
            const hl = Math.max(0, 1 - Math.hypot(x - (gx - 1), y - (gy - 1)) / 3.2);
            const r = extraGems === 3 ? 250 : extraGems === 2 ? 125 : 190;
            const g = extraGems === 3 ? 198 : extraGems === 2 ? 192 : 200;
            const b = extraGems === 3 ? 58 : extraGems === 2 ? 232 : 210;
            const rim = dist > 2.6 ? 0.38 : 1.0;
            const cov = clamp01((3.6 - dist) * 1.4);
            const di = (y * w + x) * 4;
            buf.rgba[di] = clamp255((r + hl * 60) * rim);
            buf.rgba[di + 1] = clamp255((g + hl * 55) * rim);
            buf.rgba[di + 2] = clamp255((b + hl * 45) * rim);
            buf.rgba[di + 3] = Math.max(buf.rgba[di + 3], clamp255(cov * 255));
          }
        }
      }
    }
  }
  return buf;
}

writePNG('assets/sites/site_small.png', 68, 68, buildBuildingSiteEmblem('woodcutter', 68, 68, 19, 9.5, 42, false).rgba);
writePNG('assets/sites/site_medium.png', 76, 76, buildBuildingSiteEmblem('bakery', 76, 76, 22, 11, 48, false).rgba);
writePNG('assets/sites/site_large.png', 88, 88, buildBuildingSiteEmblem('fortress', 88, 88, 26, 13, 58, true).rgba);
for (let g = 0; g <= 3; g++) {
  writePNG(`assets/sites/site_mine_${g}.png`, 72, 72, buildBuildingSiteEmblem('gold_mine', 72, 72, 20, 10, 44, g === 3, g).rgba);
}

// ---------------------------------------------------------------------------
// 7. PNG NATURE PROPS, ALL TREE VARIANTS & TERRITORY BORDER STONES
// ---------------------------------------------------------------------------
console.log('[v2-assets] Generating HD Nature Props, Tree Variants & Border Stones...');

// Tree Autumn variant (amber/burnt-orange/golden foliage, untouched bark)
{
  const aut = createCanvasBuf(treeOakPng.width, treeOakPng.height);
  aut.rgba.set(treeOakPng.rgba);
  for (let i = 0; i < aut.rgba.length; i += 4) {
    if (aut.rgba[i + 3] < 20) continue;
    const r = aut.rgba[i], g = aut.rgba[i + 1], b = aut.rgba[i + 2];
    if (g > r * 1.03 && g > b * 1.12) {
      const lum = g * 0.65 + r * 0.35;
      const shift = Math.sin((i / 4) * 0.013) * 18;
      aut.rgba[i] = clamp255(lum * 1.48 + 24 + shift);
      aut.rgba[i + 1] = clamp255(lum * 0.92 + shift * 0.5);
      aut.rgba[i + 2] = clamp255(b * 0.55 + 12);
    }
  }
  writePNG('assets/nature/tree_autumn.png', aut.width, aut.height, aut.rgba);
}

// Tree Birch variant (clean natural painted trunk bark — zero stripes — with sunlit fresh foliage)
{
  const bir = createCanvasBuf(treeOakPng.width, treeOakPng.height);
  bir.rgba.set(treeOakPng.rgba);
  const H = bir.height, W = bir.width;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (bir.rgba[i + 3] < 20) continue;
      const r = bir.rgba[i], g = bir.rgba[i + 1], b = bir.rgba[i + 2];
      if (y > H * 0.62 && r > g * 1.08 && g > b * 1.08) {
        // Gently warm & lighten natural bark without any stripe artifacts
        bir.rgba[i] = clamp255(r * 1.10);
        bir.rgba[i + 1] = clamp255(g * 1.12);
        bir.rgba[i + 2] = clamp255(b * 1.10);
      } else if (g > r * 1.04 && g > b * 1.15) {
        // Bright spring sunlit birch foliage
        bir.rgba[i] = clamp255(r * 1.06 + 8);
        bir.rgba[i + 1] = clamp255(g * 1.12 + 6);
        bir.rgba[i + 2] = clamp255(b * 0.95);
      }
    }
  }
  writePNG('assets/nature/tree_birch.png', bir.width, bir.height, bir.rgba);
}

// Bush assembled organically from sculpted oak-foliage canopy lobes with natural rounded edges
{
  const w = 56, h = 44;
  const shrubBuf = createCanvasBuf(w, h);
  function softOvalAlpha(img, rxFrac = 0.46, ryFrac = 0.44) {
    const cx = img.width * 0.5, cy = img.height * 0.5;
    const rx = img.width * rxFrac, ry = img.height * ryFrac;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const r = Math.hypot(dx, dy) + 0.1 * Math.sin(Math.atan2(dy, dx) * 7);
        const fade = r <= 0.65 ? 1 : r >= 1.0 ? 0 : 1 - smoothstep((r - 0.65) / 0.35);
        const i = (y * img.width + x) * 4 + 3;
        img.rgba[i] = clamp255(img.rgba[i] * fade);
      }
    }
    return img;
  }
  const fullCanopy = softOvalAlpha(downsampleCrisp(
    cropImage(
      treeOakPng,
      Math.round(treeOakPng.width * 0.18),
      Math.round(treeOakPng.height * 0.12),
      Math.round(treeOakPng.width * 0.64),
      Math.round(treeOakPng.height * 0.46)
    ),
    40,
    28
  ));
  const sideLobe = softOvalAlpha(downsampleCrisp(
    cropImage(
      treeOakPng,
      Math.round(treeOakPng.width * 0.20),
      Math.round(treeOakPng.height * 0.20),
      Math.round(treeOakPng.width * 0.38),
      Math.round(treeOakPng.height * 0.34)
    ),
    24,
    20
  ));
  compositeOver(shrubBuf, sideLobe, 4, 15, 0.94, 0);
  compositeOver(shrubBuf, sideLobe, 28, 16, 0.92, 0);
  compositeOver(shrubBuf, fullCanopy, 8, 7, 1.0, 0);
  writePNG('assets/nature/bush.png', w, h, shrubBuf.rgba);

  // Berries variant: bush studded with ruby/blue berries
  const ber = createCanvasBuf(w, h);
  ber.rgba.set(shrubBuf.rgba);
  for (const [bx, by, c1, c2] of [
    [16, 22, [225, 46, 56], [130, 18, 24]],
    [25, 14, [238, 62, 68], [140, 22, 26]],
    [34, 18, [222, 42, 52], [125, 16, 22]],
    [29, 27, [235, 58, 64], [138, 20, 25]],
    [40, 25, [218, 40, 48], [120, 16, 22]],
  ]) {
    for (let y = by - 3; y <= by + 3; y++) {
      for (let x = bx - 3; x <= bx + 3; x++) {
        const d = Math.hypot(x - bx, y - by);
        if (d <= 2.3) {
          const hl = clamp01(1 - Math.hypot(x - (bx - 0.7), y - (by - 0.7)) / 2.2);
          const di = (y * w + x) * 4;
          ber.rgba[di] = clamp255(c2[0] * (1 - hl) + c1[0] * hl + hl * 45);
          ber.rgba[di + 1] = clamp255(c2[1] * (1 - hl) + c1[1] * hl + hl * 45);
          ber.rgba[di + 2] = clamp255(c2[2] * (1 - hl) + c1[2] * hl + hl * 45);
          ber.rgba[di + 3] = 255;
        }
      }
    }
  }
  writePNG('assets/nature/berries.png', w, h, ber.rgba);
}

// Pebbles & Cairn built directly from scaled granite.png rocks
{
  const peb = createCanvasBuf(52, 34);
  const g1 = downsampleCrisp(granitePng, 22, 16);
  const g2 = downsampleCrisp(granitePng, 16, 12);
  const g3 = downsampleCrisp(granitePng, 12, 9);
  compositeOver(peb, g3, 18, 9, 0.92, 0.05);
  compositeOver(peb, g1, 7, 13, 0.98, 0);
  compositeOver(peb, g2, 28, 15, 0.98, 0.08);
  writePNG('assets/nature/pebbles.png', 52, 34, peb.rgba);

  const crn = createCanvasBuf(48, 52);
  const r0 = downsampleCrisp(granitePng, 30, 18);
  const r1 = downsampleCrisp(granitePng, 22, 14);
  const r2 = downsampleCrisp(granitePng, 16, 11);
  const r3 = downsampleCrisp(granitePng, 11, 8);
  compositeOver(crn, r0, 9, 28, 1, 0);
  compositeOver(crn, r1, 13, 19, 1, 0.05);
  compositeOver(crn, r2, 16, 12, 1, 0.08);
  compositeOver(crn, r3, 19, 6, 1, 0.12);
  writePNG('assets/nature/cairn.png', 48, 52, crn.rgba);
}

// Helper for sampling rock/bark/grass texture inside supersampled painter
function sampleTex(tex, x, y) {
  const tx = ((Math.round(x * 2) % tex.width) + tex.width) % tex.width;
  const ty = ((Math.round(y * 2) % tex.height) + tex.height) % tex.height;
  const i = (ty * tex.width + tx) * 4;
  return [tex.rgba[i], tex.rgba[i + 1], tex.rgba[i + 2]];
}

// Tree Palm PNG (96x112)
{
  const p = makeSupersampled(96, 112);
  // Curved palm trunk with textured bark rings
  for (let t = 0; t <= 1; t += 0.04) {
    const x0 = 44 + t * t * 14, y0 = 104 - t * 68;
    const x1 = 44 + (t + 0.04) * (t + 0.04) * 14, y1 = 104 - (t + 0.04) * 68;
    p.drawSeg(x0, y0, x1, y1, 4.4 - t * 1.4, (st, nx, gx, gy) => {
      const [tr, tg, tb] = sampleTex(gravelRaw, gx * 2, gy * 2);
      const shade = 0.72 - nx * 0.25 + ((Math.round(gy) % 6) < 2 ? -0.14 : 0.06);
      return [tr * 0.65 * shade, tg * 0.48 * shade, tb * 0.34 * shade, 255];
    });
  }
  const tipX = 58, tipY = 36;
  // Coconuts
  p.fillEllipse(tipX - 3, tipY + 4, 3.2, 3.0, (dx, dy) => [88 - dx * 20, 56 - dy * 15, 28, 255]);
  p.fillEllipse(tipX + 3, tipY + 4.5, 3.0, 2.8, (dx, dy) => [78 - dx * 20, 48 - dy * 15, 24, 255]);
  // Lush arching fronds
  const angles = [-2.65, -2.05, -1.35, -0.55, 0.15, 0.72];
  for (let k = 0; k < angles.length; k++) {
    const ang = angles[k];
    const len = 26 + (k % 2) * 5;
    for (let u = 0; u < 1; u += 0.08) {
      const fx = tipX + Math.cos(ang) * len * u;
      const fy = tipY + Math.sin(ang) * len * u * 0.56 + u * u * 11 - u * 4;
      const nx = Math.cos(ang + 0.08) * len * (u + 0.08) + tipX;
      const ny = tipY + Math.sin(ang) * len * (u + 0.08) * 0.56 + (u + 0.08) * (u + 0.08) * 11 - (u + 0.08) * 4;
      const rad = 3.2 * (1 - u * 0.72);
      p.drawSeg(fx, fy, nx, ny, rad, (st, lx, gx, gy) => {
        const [gr, gg, gb] = sampleTex(grassTile, gx * 2, gy * 2);
        const sun = 1.05 - u * 0.2 + (k % 2 === 0 ? 0.1 : -0.08);
        return [gr * 0.85 * sun, gg * 1.08 * sun, gb * 0.72 * sun, 255];
      });
    }
  }
  writePNG('assets/nature/tree_palm.png', 96, 112, p.finish().rgba);
}

// Stump PNG (48x40)
{
  const p = makeSupersampled(48, 40);
  p.fillPoly([[14, 30], [17, 17], [31, 17], [34, 30], [28, 33], [20, 33]], (gx, gy) => {
    const [tr, tg, tb] = sampleTex(gravelRaw, gx * 2, gy * 2);
    const side = (gx - 24) / 10;
    const s = 0.58 - side * 0.18;
    return [tr * 0.58 * s, tg * 0.42 * s, tb * 0.28 * s, 255];
  });
  p.fillEllipse(24, 17, 7.6, 3.6, (dx, dy, gx, gy) => {
    const r = Math.hypot(dx, dy);
    const [tr, tg, tb] = sampleTex(gravelRaw, gx * 2, gy * 2);
    const ring = Math.sin(r * 14) * 10;
    return [clamp255(tr * 1.15 + ring), clamp255(tg * 0.98 + ring), clamp255(tb * 0.74 + ring), 255];
  });
  // Moss tuft on left root
  p.fillEllipse(15, 29, 4.2, 2.6, (dx, dy, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 240]);
  writePNG('assets/nature/stump.png', 48, 40, p.finish().rgba);
}

// Fallen Log PNG (64x38)
{
  const p = makeSupersampled(64, 38);
  p.drawSeg(14, 24, 48, 17, 5.4, (t, nx, gx, gy) => {
    const [tr, tg, tb] = sampleTex(gravelRaw, gx * 2, gy * 2);
    const cyl = 0.62 - nx * 0.22;
    return [tr * 0.56 * cyl, tg * 0.40 * cyl, tb * 0.26 * cyl, 255];
  });
  p.fillEllipse(49, 17, 3.2, 5.2, (dx, dy, gx, gy) => {
    const [tr, tg, tb] = sampleTex(gravelRaw, gx * 2, gy * 2);
    return [clamp255(tr * 1.12), clamp255(tg * 0.96), clamp255(tb * 0.72), 255];
  });
  p.fillEllipse(25, 17, 7.5, 2.8, (dx, dy, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 235]);
  writePNG('assets/nature/fallen_log.png', 64, 38, p.finish().rgba);
}

// Wildflowers PNG (56x38)
{
  const p = makeSupersampled(56, 38);
  const petals = [
    [16, 22, [252, 224, 72]], [24, 15, [246, 244, 236]], [34, 17, [238, 92, 82]],
    [28, 25, [132, 184, 252]], [40, 23, [250, 212, 68]],
  ];
  for (const [fx, fy, col] of petals) {
    p.drawSeg(fx, fy + 8, fx, fy, 1.0, (t, nx, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 240]);
    p.fillEllipse(fx, fy, 3.2, 2.8, (dx, dy) => {
      const r = Math.hypot(dx, dy);
      if (r < 0.38) return [255, 215, 65, 255];
      return [col[0], col[1], col[2], 255];
    });
  }
  writePNG('assets/nature/flowers.png', 56, 38, p.finish().rgba);
}

// Mushrooms PNG (48x38)
{
  const p = makeSupersampled(48, 38);
  for (const [mx, my, mh, mr, capCol] of [
    [16, 26, 8, 5.2, [205, 52, 42]],
    [28, 28, 10.5, 6.4, [196, 46, 38]],
    [22, 31, 5.5, 3.8, [214, 146, 62]],
  ]) {
    p.drawSeg(mx, my, mx, my - mh, 1.8, (t, nx) => [232 - nx * 24, 220 - nx * 24, 198 - nx * 24, 255]);
    p.fillEllipse(mx, my - mh, mr, mr * 0.62, (dx, dy) => {
      if (dy > 0.35) return [165, 146, 118, 255];
      const spot = Math.hypot(dx + 0.38, dy + 0.25) < 0.22 || Math.hypot(dx - 0.32, dy + 0.35) < 0.18;
      if (spot && capCol[0] > 190 && capCol[1] < 80) return [252, 245, 232, 255];
      const sh = 1.05 - (dx + dy) * 0.22;
      return [clamp255(capCol[0] * sh), clamp255(capCol[1] * sh), clamp255(capCol[2] * sh), 255];
    });
  }
  writePNG('assets/nature/mushrooms.png', 48, 38, p.finish().rgba);
}

// Ferns PNG (54x40)
{
  const p = makeSupersampled(54, 40);
  for (let k = -2; k <= 2; k++) {
    const ang = -Math.PI * 0.5 + k * 0.44;
    const len = 18 - Math.abs(k) * 2.2;
    for (let u = 0; u < 1; u += 0.1) {
      const x1 = 27 + Math.cos(ang) * len * u;
      const y1 = 33 + Math.sin(ang) * len * u * 0.85;
      const x2 = 27 + Math.cos(ang) * len * (u + 0.1);
      const y2 = 33 + Math.sin(ang) * len * (u + 0.1) * 0.85;
      p.drawSeg(x1, y1, x2, y2, 2.6 * (1 - u * 0.65), (t, nx, gx, gy) => {
        const [gr, gg, gb] = sampleTex(grassTile, gx * 2, gy * 2);
        return [clamp255(gr * 0.82), clamp255(gg * 1.12), clamp255(gb * 0.72), 255];
      });
    }
  }
  writePNG('assets/nature/ferns.png', 54, 40, p.finish().rgba);
}

// Reeds PNG (52x52)
{
  const p = makeSupersampled(52, 52);
  for (let k = -2; k <= 2; k++) {
    const rx = 26 + k * 4.8;
    const h = 24 + (k % 2 === 0 ? 4 : 0);
    p.drawSeg(rx, 46, rx + k * 1.4, 46 - h, 1.3, (t, nx, gx, gy) => {
      const [gr, gg, gb] = sampleTex(grassTile, gx * 2, gy * 2);
      return [clamp255(gr * 0.88), clamp255(gg * 1.02), clamp255(gb * 0.70), 255];
    });
    if (k === -1 || k === 1) {
      p.drawSeg(rx + k * 1.0, 46 - h * 0.65, rx + k * 1.3, 46 - h * 0.90, 2.3, (t, nx) => [92 - nx * 18, 52 - nx * 12, 24 - nx * 8, 255]);
    }
  }
  writePNG('assets/nature/reeds.png', 52, 52, p.finish().rgba);
}

// Ruins PNG (72x64, weathered textured stone archway + ivy)
{
  const p = makeSupersampled(72, 64);
  p.fillPoly([[18, 52], [18, 22], [28, 22], [28, 52]], (gx, gy) => {
    const [r, g, b] = sampleTex(rockTex, gx * 2, gy * 2);
    const sh = 1.04 - ((gx - 23) / 10) * 0.14;
    return [clamp255(r * 1.12 * sh), clamp255(g * 1.08 * sh), clamp255(b * 0.98 * sh), 255];
  });
  p.fillPoly([[44, 52], [44, 28], [54, 28], [54, 52]], (gx, gy) => {
    const [r, g, b] = sampleTex(rockTex, gx * 2, gy * 2);
    const sh = 0.96 - ((gx - 49) / 10) * 0.14;
    return [clamp255(r * 1.08 * sh), clamp255(g * 1.04 * sh), clamp255(b * 0.95 * sh), 255];
  });
  p.fillPoly([[16, 22], [36, 12], [56, 28], [44, 28], [36, 20], [28, 22]], (gx, gy) => {
    const [r, g, b] = sampleTex(rockTex, gx * 2, gy * 2);
    return [clamp255(r * 1.14), clamp255(g * 1.10), clamp255(b * 1.00), 255];
  });
  p.fillEllipse(56, 51, 5.5, 3.2, (dx, dy, gx, gy) => [...sampleTex(rockTex, gx * 2, gy * 2), 255]);
  p.fillEllipse(24, 20, 5.2, 4.0, (dx, dy, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 245]);
  p.fillEllipse(48, 27, 4.0, 3.2, (dx, dy, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 245]);
  writePNG('assets/nature/ruins.png', 72, 64, p.finish().rgba);
}

// Milestone PNG (40x48)
{
  const p = makeSupersampled(40, 48);
  p.fillPoly([[14, 40], [14, 18], [20, 14], [26, 18], [26, 40]], (gx, gy) => {
    const [r, g, b] = sampleTex(rockTex, gx * 2, gy * 2);
    const sh = 1.08 - (gx - 20) * 0.025;
    return [clamp255(r * 1.15 * sh), clamp255(g * 1.12 * sh), clamp255(b * 1.02 * sh), 255];
  });
  p.fillEllipse(15, 39, 3.5, 2.2, (dx, dy, gx, gy) => [...sampleTex(grassTile, gx * 2, gy * 2), 235]);
  writePNG('assets/nature/milestone.png', 40, 48, p.finish().rgba);
}

// Bones PNG (56x38)
{
  const p = makeSupersampled(56, 38);
  p.drawSeg(15, 22, 31, 20, 1.5, () => [226, 216, 194, 255]);
  for (let rx = 17; rx <= 27; rx += 4) {
    p.drawSeg(rx, 21, rx - 1, 15, 1.1, () => [234, 224, 202, 255]);
  }
  p.fillEllipse(35, 19, 5.2, 3.4, (dx, dy) => [clamp255(242 - dy * 22), clamp255(234 - dy * 22), clamp255(212 - dy * 20), 255]);
  p.drawSeg(34, 16, 30, 10, 1.3, () => [216, 206, 182, 255]);
  p.drawSeg(37, 16, 43, 12, 1.3, () => [216, 206, 182, 255]);
  writePNG('assets/nature/bones.png', 56, 38, p.finish().rgba);
}

// Cactus PNG (48x58)
{
  const p = makeSupersampled(48, 58);
  p.drawSeg(24, 50, 24, 16, 4.2, (t, nx, gx, gy) => {
    const [gr, gg, gb] = sampleTex(grassTile, gx * 2, gy * 2);
    const rib = 1.05 - nx * 0.25 + (Math.abs(nx) < 0.25 ? 0.12 : 0);
    return [clamp255(gr * 0.62 * rib), clamp255(gg * 0.92 * rib), clamp255(gb * 0.56 * rib), 255];
  });
  p.drawSeg(24, 34, 14, 34, 2.8, () => [52, 114, 58, 255]);
  p.drawSeg(14, 34, 14, 22, 2.8, () => [58, 126, 62, 255]);
  p.drawSeg(24, 29, 33, 29, 2.8, () => [46, 102, 52, 255]);
  p.drawSeg(33, 29, 33, 19, 2.8, () => [54, 118, 58, 255]);
  p.fillEllipse(24, 11, 2.2, 2.0, () => [242, 106, 144, 255]);
  writePNG('assets/nature/cactus.png', 48, 58, p.finish().rgba);
}

// Driftwood PNG (60x36)
{
  const p = makeSupersampled(60, 36);
  p.drawSeg(12, 22, 46, 23, 3.0, (t, nx, gx, gy) => {
    const [r, g, b] = sampleTex(sandTex, gx * 2, gy * 2);
    return [clamp255(r * (0.98 - nx * 0.16)), clamp255(g * (0.94 - nx * 0.16)), clamp255(b * (0.86 - nx * 0.16)), 255];
  });
  p.drawSeg(30, 22, 39, 14, 1.8, () => [186, 174, 152, 255]);
  p.fillEllipse(18, 28, 2.2, 1.6, () => [244, 224, 212, 255]);
  p.fillEllipse(40, 28, 1.9, 1.4, () => [238, 192, 176, 255]);
  writePNG('assets/nature/driftwood.png', 60, 36, p.finish().rgba);
}

// Lilypads PNG (56x36)
{
  const p = makeSupersampled(56, 36);
  for (const [lx, ly, lr] of [[19, 20, 7.2], [35, 22, 6.2], [28, 12, 5.4]]) {
    p.fillEllipse(lx, ly, lr, lr * 0.65, (dx, dy, gx, gy) => {
      if (dx > 0.15 && Math.abs(dy) < 0.25) return [0, 0, 0, 0];
      const [gr, gg, gb] = sampleTex(grassTile, gx * 2, gy * 2);
      return [clamp255(gr * 0.72), clamp255(gg * 1.10), clamp255(gb * 0.74), 245];
    });
  }
  p.fillEllipse(19, 18, 3.2, 2.4, () => [252, 188, 208, 255]);
  p.fillEllipse(19, 18, 1.2, 1.0, () => [255, 224, 82, 255]);
  writePNG('assets/nature/lilypads.png', 56, 36, p.finish().rgba);
}

// Territory Border Stones (Blue & Red, 32x40)
function buildBorderStonePNG(crestRGB, outPath) {
  const p = makeSupersampled(32, 40);
  p.fillPoly([[11, 34], [11, 13], [16, 10], [21, 13], [21, 34]], (gx, gy) => {
    const [r, g, b] = sampleTex(rockTex, gx * 2, gy * 2);
    const sh = 1.08 - (gx - 16) * 0.03;
    if (gy < 21) {
      return [clamp255(crestRGB[0] * sh), clamp255(crestRGB[1] * sh), clamp255(crestRGB[2] * sh), 255];
    }
    return [clamp255(r * 1.15 * sh), clamp255(g * 1.12 * sh), clamp255(b * 1.02 * sh), 255];
  });
  writePNG(outPath, 32, 40, p.finish().rgba);
}
buildBorderStonePNG([54, 118, 212], 'assets/nature/border_stone_blue.png');
buildBorderStonePNG([208, 56, 56], 'assets/nature/border_stone_red.png');

console.log('[v2-assets] All HD PNG assets built and manifests updated successfully!');
