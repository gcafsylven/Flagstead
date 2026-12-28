#!/usr/bin/env node
// Pure-Node + macOS sips articulated animation strip pipeline for Settlers II wild animals.
// Cuts out 4x 2x2 storybook clay-diorama sprite sheets with white-fur-safe alpha matting,
// segments limbs/wings cleanly, and synthesizes silky-smooth multi-frame strips + diagnostic sheets.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAGING_DIR = path.join(ROOT, 'assets/_staging/wild_animals');
const CUTOUT_DIR = path.join(STAGING_DIR, 'cutouts');
const OUT_DIR = path.join(ROOT, 'assets/animals');
const ARTIFACT_SCRATCH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch';

fs.mkdirSync(CUTOUT_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(ARTIFACT_SCRATCH, { recursive: true });

const PROBE_ONLY = process.argv.includes('--probe');

// ---------------------------------------------------------------------------
// PNG + BMP helpers (zero external dependencies)
// ---------------------------------------------------------------------------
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
  fs.mkdirSync(path.dirname(fp), { recursive: true });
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
function parsePNG(buf) {
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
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
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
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
function loadImageAsRGBA(filePath) {
  if (filePath.endsWith('.png')) {
    return parsePNG(fs.readFileSync(filePath));
  }
  const tmpBmp = `/tmp/wild_${process.pid}_${Math.random().toString(36).slice(2)}.bmp`;
  execFileSync('/usr/bin/sips', ['-s', 'format', 'bmp', filePath, '--out', tmpBmp], { stdio: 'ignore' });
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
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const srcY = topDown ? y : H - 1 - y;
    const srcRow = pixelOffset + srcY * rowStride;
    for (let x = 0; x < W; x++) {
      const si = srcRow + x * bytesPerPx;
      const di = (y * W + x) * 4;
      rgba[di] = buf[si + 2];
      rgba[di + 1] = buf[si + 1];
      rgba[di + 2] = buf[si];
      rgba[di + 3] = bytesPerPx === 4 ? buf[si + 3] : 255;
    }
  }
  return { width: W, height: H, rgba };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function cubicWeight(x) {
  const a = -0.5;
  const t = Math.abs(x);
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
    const sy = iy + m;
    if (sy < 0 || sy >= h) continue;
    const wy = cubicWeight(m - ty);
    for (let n = -1; n <= 2; n++) {
      const sx = ix + n;
      if (sx < 0 || sx >= w) continue;
      const wt = cubicWeight(n - tx) * wy;
      const si = (sy * w + sx) * 4;
      const a = d[si + 3] / 255;
      rA += d[si] * a * wt;
      gA += d[si + 1] * a * wt;
      bA += d[si + 2] * a * wt;
      aA += a * wt;
    }
  }
  const aOut = clamp01(aA);
  if (aOut <= 0.004) return [0, 0, 0, 0];
  return [
    clamp255(rA / Math.max(aA, 1e-4)),
    clamp255(gA / Math.max(aA, 1e-4)),
    clamp255(bA / Math.max(aA, 1e-4)),
    aOut,
  ];
}

function downscalePremul(img, targetW, targetH) {
  const out = new Uint8ClampedArray(targetW * targetH * 4);
  const sx = img.width / targetW;
  const sy = img.height / targetH;
  for (let y = 0; y < targetH; y++) {
    const y0 = y * sy, y1 = (y + 1) * sy;
    const iy0 = Math.max(0, Math.floor(y0)), iy1 = Math.min(img.height - 1, Math.floor(y1));
    for (let x = 0; x < targetW; x++) {
      const x0 = x * sx, x1 = (x + 1) * sx;
      const ix0 = Math.max(0, Math.floor(x0)), ix1 = Math.min(img.width - 1, Math.floor(x1));
      let rA = 0, gA = 0, bA = 0, aA = 0, wSum = 0;
      for (let py = iy0; py <= iy1; py++) {
        const wy = Math.max(0, Math.min(py + 1, y1) - Math.max(py, y0));
        if (wy <= 0) continue;
        for (let px = ix0; px <= ix1; px++) {
          const wx = Math.max(0, Math.min(px + 1, x1) - Math.max(px, x0));
          if (wx <= 0) continue;
          const wt = wx * wy;
          const si = (py * img.width + px) * 4;
          const a = img.rgba[si + 3] / 255;
          rA += img.rgba[si] * a * wt;
          gA += img.rgba[si + 1] * a * wt;
          bA += img.rgba[si + 2] * a * wt;
          aA += a * wt;
          wSum += wt;
        }
      }
      const di = (y * targetW + x) * 4;
      if (wSum > 0 && aA > 1e-4) {
        const aOut = clamp01(aA / wSum);
        out[di] = clamp255(rA / aA);
        out[di + 1] = clamp255(gA / aA);
        out[di + 2] = clamp255(bA / aA);
        out[di + 3] = clamp255(aOut * 255);
      }
    }
  }
  return { width: targetW, height: targetH, rgba: out };
}

function fitToBox(img, maxW, maxH) {
  const s = Math.min(maxW / img.width, maxH / img.height);
  const nw = Math.max(1, Math.round(img.width * s));
  const nh = Math.max(1, Math.round(img.height * s));
  return downscalePremul(img, nw, nh);
}

// ---------------------------------------------------------------------------
// Sheet Definitions
// ---------------------------------------------------------------------------
const SHEETS = [
  {
    file: 'sheet1_woodland.jpg',
    cells: [
      { name: 'stag', tight: true },
      { name: 'deer', tight: true },
      { name: 'fox', tight: true },
      { name: 'boar', tight: false },
    ],
  },
  {
    file: 'sheet2_meadow.jpg',
    cells: [
      { name: 'sheep', tight: true },
      { name: 'rabbit', tight: true },
      { name: 'frog', tight: false },
      { name: 'butterfly', tight: false },
    ],
  },
  {
    file: 'sheet3_water_sky.jpg',
    cells: [
      { name: 'duck', tight: false },
      { name: 'swan', tight: true },
      { name: 'bird', tight: false },
      { name: 'seagull', tight: true },
    ],
  },
  {
    file: 'sheet4_eagle_grazing.jpg',
    cells: [
      { name: 'eagle', tight: true },
      { name: 'stag_graze', tight: true },
      { name: 'deer_graze', tight: true },
      { name: 'sheep_graze', tight: true },
    ],
  },
];

// ---------------------------------------------------------------------------
// Cutout & 2x2 Slicer (White-Fur-Safe Floodfill + Matte Defringing)
// ---------------------------------------------------------------------------
function sliceAndCutout(sheetDef) {
  const fullPath = path.join(STAGING_DIR, sheetDef.file);
  const sheet = loadImageAsRGBA(fullPath);
  const { width: W, height: H, rgba } = sheet;

  const isBgInk = (p) => {
    const i = p * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mn > 235 && (mx - mn) < 20;
  };
  const colInk = new Int32Array(W);
  const rowInk = new Int32Array(H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isBgInk(y * W + x)) { colInk[x]++; rowInk[y]++; }
    }
  }
  const minIn = (arr, lo, hi) => {
    let best = Math.floor((lo + hi) * 0.5), bv = Infinity;
    for (let i = lo; i <= hi; i++) if (arr[i] < bv) { bv = arr[i]; best = i; }
    return best;
  };
  const splitX = minIn(colInk, Math.floor(W * 0.38), Math.floor(W * 0.62));
  const splitY = minIn(rowInk, Math.floor(H * 0.38), Math.floor(H * 0.62));

  const rects = [
    [0, 0, splitX, splitY],
    [splitX, 0, W, splitY],
    [0, splitY, splitX, H],
    [splitX, splitY, W, H],
  ];

  const results = {};
  for (let ci = 0; ci < 4; ci++) {
    const spec = sheetDef.cells[ci];
    const [x0, y0, x1, y1] = rects[ci];
    const cw = x1 - x0, ch = y1 - y0;
    const pixels = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      const si = ((y0 + y) * W + x0) * 4;
      pixels.set(rgba.subarray(si, si + cw * 4), y * cw * 4);
    }

    const minThresh = spec.tight ? 243 : 235;
    const spreadThresh = spec.tight ? 14 : 20;
    const isWhite = (p) => {
      const i = p * 4;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
      return mn >= minThresh && (mx - mn) <= spreadThresh;
    };

    const isBg = new Uint8Array(cw * ch);
    const q = new Int32Array(cw * ch);
    let head = 0, tail = 0;
    const seed = (x, y) => {
      if (x < 0 || x >= cw || y < 0 || y >= ch) return;
      const p = y * cw + x;
      if (!isBg[p] && isWhite(p)) { isBg[p] = 1; q[tail++] = p; }
    };
    for (let x = 0; x < cw; x++) { seed(x, 0); seed(x, ch - 1); }
    for (let y = 0; y < ch; y++) { seed(0, y); seed(cw - 1, y); }
    while (head < tail) {
      const p = q[head++];
      const x = p % cw, y = (p - x) / cw;
      seed(x - 1, y); seed(x + 1, y); seed(x, y - 1); seed(x, y + 1);
    }

    // Measure tight bbox of foreground so interior pocket cleaning knows relative y
    let bMinX = cw, bMinY = ch, bMaxX = -1, bMaxY = -1;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (!isBg[y * cw + x]) {
          if (x < bMinX) bMinX = x; if (x > bMaxX) bMaxX = x;
          if (y < bMinY) bMinY = y; if (y > bMaxY) bMaxY = y;
        }
      }
    }
    const bh = Math.max(1, bMaxY - bMinY + 1);

    // Clean small pure-white pockets between legs / antlers / wing notches (never eyes/spots!)
    const visited = new Uint8Array(cw * ch);
    for (let y = bMinY; y <= bMaxY; y++) {
      const ry = (y - bMinY) / bh;
      for (let x = bMinX; x <= bMaxX; x++) {
        const p = y * cw + x;
        if (isBg[p] || visited[p]) continue;
        const i = p * 4;
        const mn = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
        const mx = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
        if (mn < 248 || (mx - mn) > 7) continue;
        // Flood pocket
        const comp = [];
        let chd = 0;
        comp.push(p); visited[p] = 1;
        let pMinY = y, pMaxY = y;
        while (chd < comp.length) {
          const cp = comp[chd++];
          const cx = cp % cw, cy = (cp - cx) / cw;
          if (cy < pMinY) pMinY = cy; if (cy > pMaxY) pMaxY = cy;
          const nbrs = [cp - 1, cp + 1, cp - cw, cp + cw];
          for (const np of nbrs) {
            if (np < 0 || np >= cw * ch || isBg[np] || visited[np]) continue;
            const nx = np % cw;
            if (Math.abs(nx - cx) > 1) continue;
            const ni = np * 4;
            const nmn = Math.min(pixels[ni], pixels[ni + 1], pixels[ni + 2]);
            const nmx = Math.max(pixels[ni], pixels[ni + 1], pixels[ni + 2]);
            if (nmn >= 246 && (nmx - nmn) <= 9) {
              visited[np] = 1; comp.push(np);
            }
          }
        }
        const compRy = (pMinY - bMinY) / bh;
        // Only remove substantial exterior-gap pockets in lower leg gaps (ry > 0.62) or antlers (ry < 0.30)
        const allowZone = (comp.length >= 24 && compRy > 0.60) ||
          ((spec.name === 'stag' || spec.name === 'stag_graze') && comp.length >= 16 && compRy < 0.30);
        if (allowZone && spec.name !== 'swan' && spec.name !== 'sheep' && spec.name !== 'sheep_graze' && spec.name !== 'seagull') {
          for (const cp of comp) isBg[cp] = 1;
        }
      }
    }

    // Distance-to-bg edge feathering & white-matte defringing (eliminates white halo!)
    const alpha = new Float32Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const p = y * cw + x;
        if (isBg[p]) { alpha[p] = 0; continue; }
        // Check 4-neighbors for bg proximity
        let adjBg = 0;
        if (x > 0 && isBg[p - 1]) adjBg++;
        if (x < cw - 1 && isBg[p + 1]) adjBg++;
        if (y > 0 && isBg[p - cw]) adjBg++;
        if (y < ch - 1 && isBg[p + cw]) adjBg++;
        let adjBg2 = 0;
        if (adjBg === 0) {
          for (let dy = -2; dy <= 2; dy++) {
            const ny = y + dy; if (ny < 0 || ny >= ch) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx; if (nx < 0 || nx >= cw) continue;
              if (isBg[ny * cw + nx]) { adjBg2 = 1; break; }
            }
            if (adjBg2) break;
          }
        }
        const i = p * 4;
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const spread = mx - mn;
        if (adjBg > 0) {
          // Soft white-matte alpha estimate for 1px boundary
          if (lum > 185 && spread < 40) {
            const a = clamp01((248 - lum) / (248 - 170) + spread * 0.012);
            alpha[p] = Math.min(0.95, Math.max(0.08, a));
            if (a > 0.08) {
              pixels[i] = clamp255((r - (1 - a) * 255) / a);
              pixels[i + 1] = clamp255((g - (1 - a) * 255) / a);
              pixels[i + 2] = clamp255((b - (1 - a) * 255) / a);
            }
          } else {
            alpha[p] = 0.92;
          }
        } else if (adjBg2 > 0 && lum > 226 && spread < 22 && !spec.tight) {
          const a = clamp01((250 - lum) / 28);
          alpha[p] = Math.max(0.55, a);
          pixels[i] = clamp255((r - (1 - alpha[p]) * 255) / alpha[p]);
          pixels[i + 1] = clamp255((g - (1 - alpha[p]) * 255) / alpha[p]);
          pixels[i + 2] = clamp255((b - (1 - alpha[p]) * 255) / alpha[p]);
        } else {
          alpha[p] = 1;
        }
      }
    }

    // Apply alpha and crop tightly with 4px pad
    let minX = cw, minY = ch, maxX = -1, maxY = -1;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const p = y * cw + x;
        const a = clamp255(alpha[p] * 255);
        pixels[p * 4 + 3] = a;
        if (a > 24) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 4;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(cw - 1, maxX + pad); maxY = Math.min(ch - 1, maxY + pad);
    const ow = maxX - minX + 1, oh = maxY - minY + 1;
    const out = new Uint8ClampedArray(ow * oh * 4);
    for (let y = 0; y < oh; y++) {
      const si = ((minY + y) * cw + minX) * 4;
      out.set(pixels.subarray(si, si + ow * 4), y * ow * 4);
    }
    results[spec.name] = { width: ow, height: oh, rgba: out };
    writePNG(path.join(CUTOUT_DIR, `${spec.name}.png`), ow, oh, out);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Canvas / Layer Compositing Helpers
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  return { width: w, height: h, rgba: new Uint8ClampedArray(w * h * 4) };
}

function blendPixel(dst, idx, r, g, b, a) {
  if (a <= 0.002) return;
  const da = dst[idx + 3] / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0.002) return;
  dst[idx] = clamp255((r * a + dst[idx] * da * (1 - a)) / outA);
  dst[idx + 1] = clamp255((g * a + dst[idx + 1] * da * (1 - a)) / outA);
  dst[idx + 2] = clamp255((b * a + dst[idx + 2] * da * (1 - a)) / outA);
  dst[idx + 3] = clamp255(outA * 255);
}

// Draw src onto dst with affine transform: pivot (px, py) in src maps to (tx, ty) in dst,
// rotated by angle (rad), scaled by (sx, sy), optional brightness mult & alpha mult.
function blitTransformed(dst, src, px, py, tx, ty, angle = 0, sx = 1, sy = 1, shade = 1, alphaMul = 1, warpFn = null) {
  const cos = Math.cos(-angle), sin = Math.sin(-angle);
  const invSx = 1 / sx, invSy = 1 / sy;
  // Compute conservative dst bbox
  const corners = [
    [0, 0], [src.width, 0], [0, src.height], [src.width, src.height],
  ];
  const fcos = Math.cos(angle), fsin = Math.sin(angle);
  let x0 = dst.width, y0 = dst.height, x1 = -1, y1 = -1;
  for (const [cx, cy] of corners) {
    const lx = (cx - px) * sx, ly = (cy - py) * sy;
    const dx = tx + lx * fcos - ly * fsin;
    const dy = ty + lx * fsin + ly * fcos;
    if (dx < x0) x0 = dx; if (dx > x1) x1 = dx;
    if (dy < y0) y0 = dy; if (dy > y1) y1 = dy;
  }
  const ix0 = Math.max(0, Math.floor(x0 - 8));
  const iy0 = Math.max(0, Math.floor(y0 - 8));
  const ix1 = Math.min(dst.width - 1, Math.ceil(x1 + 8));
  const iy1 = Math.min(dst.height - 1, Math.ceil(y1 + 8));

  for (let y = iy0; y <= iy1; y++) {
    const dy = y - ty;
    for (let x = ix0; x <= ix1; x++) {
      const dx = x - tx;
      let fx = (dx * cos - dy * sin) * invSx + px;
      let fy = (dx * sin + dy * cos) * invSy + py;
      if (warpFn) {
        const w = warpFn(fx, fy);
        fx = w[0]; fy = w[1];
      }
      if (fx < -1 || fy < -1 || fx > src.width || fy > src.height) continue;
      const [r, g, b, a] = sampleBicubic(src, fx, fy);
      if (a <= 0.008) continue;
      blendPixel(
        dst.rgba, (y * dst.width + x) * 4,
        clamp255(r * shade), clamp255(g * shade), clamp255(b * shade),
        a * alphaMul
      );
    }
  }
}

function packStrip(frames) {
  const fw = frames[0].width, fh = frames[0].height;
  const out = makeCanvas(fw * frames.length, fh);
  for (let f = 0; f < frames.length; f++) {
    const fr = frames[f];
    for (let y = 0; y < fh; y++) {
      const dstOff = (y * out.width + f * fw) * 4;
      const srcOff = y * fw * 4;
      out.rgba.set(fr.rgba.subarray(srcOff, srcOff + fw * 4), dstOff);
    }
  }
  return out;
}

// Find lowest opaque pixel row (alpha >= minAlpha) in a frame canvas
function findLowestOpaqueY(canvas, minAlpha = 120) {
  const { width: w, height: h, rgba } = canvas;
  for (let y = h - 1; y >= 0; y--) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (rgba[rowOff + x * 4 + 3] >= minAlpha) return y;
    }
  }
  return -1;
}

// Vertically shift a frame in-place so its lowest opaque pixel touches exact targetY (0px hover!)
function snapLowestPixelToY(canvas, targetY, minAlpha = 120) {
  const lowY = findLowestOpaqueY(canvas, minAlpha);
  if (lowY < 0) return 0;
  const dy = Math.round(targetY - lowY);
  if (dy === 0) return 0;
  const { width: w, height: h, rgba } = canvas;
  const next = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= h) continue;
    next.set(rgba.subarray(sy * w * 4, (sy + 1) * w * 4), y * w * 4);
  }
  canvas.rgba.set(next);
  return dy;
}

// ---------------------------------------------------------------------------
// Quadruped Leg Auto-Segmentation Probe & Builder
// ---------------------------------------------------------------------------
function analyzeQuadrupedLegs(img, bellyFrac) {
  const { width: W, height: H, rgba } = img;
  const yStart = Math.floor(H * bellyFrac);
  const yBandEnd = Math.floor(H * (bellyFrac + 0.14));
  // Horizontal occupancy near the upper legs (just below belly)
  const colCount = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let c = 0;
    for (let y = yStart; y < Math.min(H, yBandEnd); y++) {
      if (rgba[(y * W + x) * 4 + 3] > 60) c++;
    }
    colCount[x] = c;
  }
  // Find contiguous runs of leg pixels
  const minRun = Math.max(3, Math.round(W * 0.02));
  const runs = [];
  let inRun = false, rs = 0;
  for (let x = 0; x < W; x++) {
    const active = colCount[x] >= 2;
    if (active && !inRun) { inRun = true; rs = x; }
    else if (!active && inRun) {
      if (x - rs >= minRun) runs.push([rs, x - 1]);
      inRun = false;
    }
  }
  if (inRun && W - rs >= minRun) runs.push([rs, W - 1]);
  return runs;
}

// Find connected pixel clusters in lower region for clean leg separation
function findLegMasks(img, cfg) {
  const { width: W, height: H, rgba } = img;
  const yCut = Math.floor(H * cfg.legTopY);
  const yHoof = Math.floor(H * (cfg.legBotY ?? 0.99));

  // Scan horizontal leg runs at probeY (where all 4 legs are cleanly separated)
  const probeY = Math.floor(H * cfg.probeY);
  const band = Math.max(3, Math.floor(H * 0.025));
  const occ = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    let c = 0;
    for (let y = probeY - band; y <= probeY + band; y++) {
      if (y >= 0 && y < H && rgba[(y * W + x) * 4 + 3] > 80) c++;
    }
    if (c >= 2) occ[x] = 1;
  }
  const runs = [];
  let s = -1;
  for (let x = 0; x < W; x++) {
    if (occ[x] && s < 0) s = x;
    else if (!occ[x] && s >= 0) {
      if (x - s >= 3) runs.push({ x0: s, x1: x - 1, cx: (s + x - 1) * 0.5 });
      s = -1;
    }
  }
  if (s >= 0 && W - s >= 3) runs.push({ x0: s, x1: W - 1, cx: (s + W - 1) * 0.5 });

  return { yCut, yHoof, probeY, runs };
}

// Build a clean quadruped walk (8 frames) + living idle (6 frames)
function buildQuadruped(name, rawImg, cfg) {
  // Normalize hero height while keeping generous animation padding
  const targetH = cfg.normH;
  const hero = fitToBox(rawImg, Math.round(targetH * 1.6), targetH);
  const W = hero.width, H = hero.height;

  const cellW = Math.round(W + cfg.padX * 2);
  const cellH = Math.round(H + cfg.padTop + cfg.padBot);
  const offX = Math.floor((cellW - W) * 0.5);
  const offY = cfg.padTop;

  // Define 4 leg masks using cfg.legBoxes (in normalized coords [x0, y0, x1, y1, pivotX, pivotY, phase, isNear])
  const legDefs = cfg.legs;
  const legMask = new Int8Array(W * H).fill(-1);
  const legImgs = legDefs.map(() => makeCanvas(W, H));

  // Assign pixels inside leg polygons/boxes below socket line to nearest matching leg
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      if (hero.rgba[si + 3] < 8) continue;
      const nx = x / W;
      let bestIdx = -1, bestDist = Infinity;
      for (let li = 0; li < legDefs.length; li++) {
        const l = legDefs[li];
        if (nx >= l.x0 && nx <= l.x1 && ny >= l.y0 && ny <= l.y1) {
          // Distance from leg centerline (linearly interpolated from pivotX to footX)
          const t = clamp01((ny - l.pivotY) / Math.max(0.05, l.footY - l.pivotY));
          const cx = lerp(l.pivotX, l.footX, t);
          const d = Math.abs(nx - cx);
          if (d < bestDist) { bestDist = d; bestIdx = li; }
        }
      }
      if (bestIdx >= 0) {
        legMask[y * W + x] = bestIdx;
      }
    }
  }

  // Create body layer (everything NOT cleanly below the leg seam, keeping soft socket overlap!)
  const body = makeCanvas(W, H);
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      const si = p * 4;
      const a = hero.rgba[si + 3];
      if (a < 4) continue;
      const li = legMask[p];
      if (li < 0) {
        body.rgba.set(hero.rgba.subarray(si, si + 4), si);
      } else {
        const l = legDefs[li];
        // Soft socket fade at top of each leg so NO gap opens when leg rotates
        const keepBody = 1 - smoothstep(l.y0, l.y0 + 0.11, ny);
        if (keepBody > 0.02) {
          body.rgba[si] = hero.rgba[si];
          body.rgba[si + 1] = hero.rgba[si + 1];
          body.rgba[si + 2] = hero.rgba[si + 2];
          body.rgba[si + 3] = clamp255(a * keepBody);
        }
        // Copy pixel into leg layer with subtle top feathering
        const legAlpha = smoothstep(l.y0 - 0.025, l.y0 + 0.065, ny);
        if (legAlpha > 0.02) {
          const ld = legImgs[li].rgba;
          ld[si] = hero.rgba[si];
          ld[si + 1] = hero.rgba[si + 1];
          ld[si + 2] = hero.rgba[si + 2];
          ld[si + 3] = clamp255(a * legAlpha);
        }
      }
    }
  }

  // Helper: draw one leg with realistic upper-thigh swing + knee lift bend on forward recovery
  function drawLeg(dst, li, swingAng, kneeBend, liftPx, bobY, bodyPitch) {
    const l = legDefs[li];
    const px = l.pivotX * W;
    const py = l.pivotY * H;
    // Slight hip shift due to body pitch/bob
    const bCx = W * 0.5, bCy = H * 0.5;
    const rdx = px - bCx, rdy = py - bCy;
    const tx = offX + bCx + rdx * Math.cos(bodyPitch) - rdy * Math.sin(bodyPitch);
    const ty = offY + bCy + rdx * Math.sin(bodyPitch) + rdy * Math.cos(bodyPitch) + bobY - liftPx;
    const shade = l.near ? 1.0 : 0.92;
    const kneeY = lerp(l.pivotY, l.footY, 0.52) * H;
    const legH = Math.max(10, (l.footY - l.pivotY) * H);
    const warp = (fx, fy) => {
      if (fy <= kneeY || Math.abs(kneeBend) < 0.002) return [fx, fy];
      const u = clamp01((fy - kneeY) / (legH * 0.48));
      // Inverse map lower shin backward smoothly as knee lifts
      return [fx + kneeBend * u * u * legH * 0.28, fy];
    };
    blitTransformed(dst, legImgs[li], px, py, tx, ty, swingAng, 1, 1, shade, 1, warp);
  }

  // 8-frame diagonal trot walk cycle (GROUND-LOCKED: stance hooves NEVER hover!)
  const groundY = offY + H - 1;
  const walkFrames = [];
  const WALK_N = 8;
  let maxHoverErr = 0;
  for (let f = 0; f < WALK_N; f++) {
    const phi = (f / WALK_N) * Math.PI * 2;
    const canvas = makeCanvas(cellW, cellH);
    // Natural hip dip when stance legs spread fore/aft so hooves stay planted on the ground!
    const bobY = Math.abs(Math.sin(phi)) * (cfg.hipDrop ?? 2.2);
    const bodyPitch = Math.sin(phi * 2) * (cfg.pitchAmp ?? 0.025);
    const headNod = Math.sin(phi * 2 - 0.5) * (cfg.headAmp ?? 2.4);
    const tailWag = Math.sin(phi + 0.4) * (cfg.tailAmp ?? 4.5);

    const legState = (l) => {
      const lp = phi + l.phase;
      // Screen Y points DOWN: rotating (0, +1) by -fwd moves hoof RIGHT (forward)
      const fwd = Math.sin(lp);
      const swingAng = -fwd * (cfg.strideAmp ?? 0.34);
      // Lift hoof ONLY during forward recovery half-cycle (cos(lp) > 0)
      const liftPhase = Math.max(0, Math.cos(lp));
      const liftPx = liftPhase * (cfg.liftAmp ?? 3.6);
      const kneeBend = liftPhase * (cfg.kneeAmp ?? 0.68);
      return { swingAng, kneeBend, liftPx };
    };

    // Draw FAR legs first (behind body)
    for (let li = 0; li < legDefs.length; li++) {
      if (legDefs[li].near) continue;
      const st = legState(legDefs[li]);
      drawLeg(canvas, li, st.swingAng, st.kneeBend, st.liftPx, bobY, bodyPitch);
    }

    // Draw torso/head/tail with gentle head bob & lively tail wave
    const bodyWarp = (fx, fy) => {
      const nx = fx / W, ny = fy / H;
      const headW = smoothstep(cfg.headStartX ?? 0.62, 0.88, nx) * (1 - smoothstep(0.55, 0.78, ny));
      const tailW = (1 - smoothstep(0.08, cfg.tailEndX ?? 0.28, nx)) * smoothstep(0.18, 0.65, ny);
      return [
        fx + tailW * tailWag * 0.25,
        fy - headW * headNod - tailW * tailWag * 0.85,
      ];
    };
    blitTransformed(canvas, body, W * 0.5, H * 0.5, offX + W * 0.5, offY + H * 0.5 + bobY, bodyPitch, 1, 1, 1, 1, bodyWarp);

    // Draw NEAR legs in front of body
    for (let li = 0; li < legDefs.length; li++) {
      if (!legDefs[li].near) continue;
      const st = legState(legDefs[li]);
      drawLeg(canvas, li, st.swingAng, st.kneeBend, st.liftPx, bobY, bodyPitch);
    }

    // Hard ground-contact snap: lowest stance hoof MUST touch exact groundY (0px hover!)
    snapLowestPixelToY(canvas, groundY, 120);
    const err = Math.abs(groundY - findLowestOpaqueY(canvas, 120));
    if (err > maxHoverErr) maxHoverErr = err;
    walkFrames.push(canvas);
  }

  // 6-frame living idle (feet 100% planted; gentle breathing, ear flick, tail swish)
  const idleFrames = [];
  const IDLE_N = 6;
  for (let f = 0; f < IDLE_N; f++) {
    const phi = (f / IDLE_N) * Math.PI * 2;
    const canvas = makeCanvas(cellW, cellH);
    const breath = Math.sin(phi);
    const earTwitch = f === 2 ? -2.2 : f === 3 ? 1.1 : 0;
    const tailSwish = Math.sin(phi * 1.0) * (cfg.idleTailAmp ?? 2.8);
    const headTilt = Math.sin(phi - 0.6) * (cfg.idleHeadAmp ?? 1.5);

    const idleWarp = (fx, fy) => {
      const nx = fx / W, ny = fy / H;
      const torsoMask = smoothstep(0.18, 0.42, nx) * (1 - smoothstep(0.75, 0.92, nx)) * (1 - smoothstep(0.55, 0.72, ny));
      const headMask = smoothstep(cfg.headStartX ?? 0.62, 0.86, nx) * (1 - smoothstep(0.55, 0.76, ny));
      const earMask = headMask * (1 - smoothstep(0.16, 0.34, ny));
      const tailMask = (1 - smoothstep(0.06, cfg.tailEndX ?? 0.28, nx)) * smoothstep(0.18, 0.65, ny);
      return [
        fx + earMask * earTwitch * 0.45 + tailMask * tailSwish * 0.2,
        fy - torsoMask * breath * 1.7 - headMask * headTilt - tailMask * tailSwish * 0.7,
      ];
    };
    blitTransformed(canvas, hero, W * 0.5, H, offX + W * 0.5, groundY + 1, 0, 1, 1, 1, 1, idleWarp);
    snapLowestPixelToY(canvas, groundY, 120);
    const err = Math.abs(groundY - findLowestOpaqueY(canvas, 120));
    if (err > maxHoverErr) maxHoverErr = err;
    idleFrames.push(canvas);
  }

  if (maxHoverErr > 1) {
    throw new Error(`Quadruped ${name} exceeded ground hover tolerance: ${maxHoverErr}px`);
  }

  return {
    walk: packStrip(walkFrames),
    idle: packStrip(idleFrames),
    frames: WALK_N,
    idleFrames: IDLE_N,
    cellW,
    cellH,
    anchorX: 0.5,
    // Contact-footprint center (far/near hooves span ~4-6px in 3/4 view)
    anchorY: (groundY - 4) / cellH,
    maxHoverErr,
    bodyW: W,
    bodyH: H,
  };
}

// ---------------------------------------------------------------------------
// Dedicated Grazing Animation (6 frames, matched to standing species scale!)
// ---------------------------------------------------------------------------
function buildGrazing(rawImg, refWalkInfo, cfg) {
  const targetH = Math.round(refWalkInfo.bodyH * (cfg.heightRatio ?? 0.86));
  const hero = fitToBox(rawImg, Math.round(refWalkInfo.bodyW * 1.45), targetH);
  const W = hero.width, H = hero.height;
  const cellW = Math.round(W + cfg.padX * 2);
  const cellH = Math.round(H + cfg.padTop + cfg.padBot);
  const offX = Math.floor((cellW - W) * 0.5);
  const offY = cfg.padTop;

  const groundY = offY + H - 1;
  let maxHoverErr = 0;
  const frames = [];
  const N = 6;
  for (let f = 0; f < N; f++) {
    const phi = (f / N) * Math.PI * 2;
    const canvas = makeCanvas(cellW, cellH);
    const nibbleY = Math.sin(phi * 2) * 2.2 + Math.sin(phi) * 1.4;
    const nibbleX = Math.sin(phi * 2 - 0.5) * 1.2;
    const breath = Math.sin(phi) * 1.3;
    const tailSwish = Math.sin(phi + 0.8) * 2.6;
    const earFlick = f === 4 ? 1.8 : 0;

    const warp = (fx, fy) => {
      const nx = fx / W, ny = fy / H;
      const headMask = smoothstep(cfg.headStartX ?? 0.55, 0.82, nx) * smoothstep(0.10, 0.45, ny);
      const neckStay = (1 - smoothstep(0.55, 0.72, ny)) * 0.4 + 0.6;
      const earMask = smoothstep(cfg.headStartX ?? 0.60, 0.85, nx) * (1 - smoothstep(0.45, 0.65, ny));
      const torsoMask = smoothstep(0.15, 0.40, nx) * (1 - smoothstep(0.55, 0.78, nx)) * (1 - smoothstep(0.45, 0.65, ny));
      const tailMask = (1 - smoothstep(0.05, 0.25, nx)) * smoothstep(0.12, 0.58, ny);
      return [
        fx - headMask * nibbleX,
        fy - headMask * neckStay * nibbleY - torsoMask * breath - tailMask * tailSwish * 0.75 + earMask * earFlick,
      ];
    };
    blitTransformed(canvas, hero, W * 0.5, H, offX + W * 0.5, groundY + 1, 0, 1, 1, 1, 1, warp);
    snapLowestPixelToY(canvas, groundY, 120);
    const err = Math.abs(groundY - findLowestOpaqueY(canvas, 120));
    if (err > maxHoverErr) maxHoverErr = err;
    frames.push(canvas);
  }
  return {
    strip: packStrip(frames),
    frames: N,
    cellW,
    cellH,
    anchorX: 0.5,
    anchorY: (groundY - 4) / cellH,
    maxHoverErr,
  };
}

// ---------------------------------------------------------------------------
// Hoppers: Rabbit & Frog (8-frame squash-stretch-leap + 6-frame breathing idle)
// ---------------------------------------------------------------------------
function buildHopper(rawImg, cfg) {
  const hero = fitToBox(rawImg, cfg.normW, cfg.normH);
  const W = hero.width, H = hero.height;
  const padX = Math.round(W * 0.24);
  const padTop = Math.round(H * 0.42);
  const padBot = Math.round(H * 0.10);
  const cellW = W + padX * 2;
  const cellH = H + padTop + padBot;
  const groundY = padTop + H;
  const cx = cellW * 0.5;

  // 8-frame crisp, grounded squash-stretch-leap cycle (matches sim hopPhase 0..1 1:1!)
  const hopPoses = [
    { sx: 1.07, sy: 0.90, rot: 0.06,  lift: 0.00, earLag: 1.8, grounded: true },  // 0: planted anticipation crouch
    { sx: 1.12, sy: 0.85, rot: 0.10,  lift: 0.00, earLag: 3.0, grounded: true },  // 1: deep springy coil
    { sx: 0.94, sy: 1.10, rot: -0.18, lift: 0.07, earLag: -1.8, grounded: false }, // 2: crisp takeoff launch
    { sx: 1.04, sy: 0.98, rot: -0.10, lift: 0.15, earLag: -2.8, grounded: false }, // 3: rising arc
    { sx: 1.08, sy: 0.94, rot: 0.02,  lift: 0.18, earLag: -1.2, grounded: false }, // 4: natural snappy apex
    { sx: 0.98, sy: 1.04, rot: 0.14,  lift: 0.09, earLag: 1.6, grounded: false },  // 5: descending paws-forward
    { sx: 1.08, sy: 0.88, rot: 0.08,  lift: 0.00, earLag: 2.6, grounded: true },  // 6: grounded landing cushion
    { sx: 1.02, sy: 0.98, rot: 0.02,  lift: 0.00, earLag: 0.6, grounded: true },  // 7: grounded recovery settle
  ];
  let maxHoverErr = 0;
  const walkFrames = hopPoses.map((p) => {
    const canvas = makeCanvas(cellW, cellH);
    const warp = (fx, fy) => {
      const ny = fy / H, nx = fx / W;
      const earW = cfg.hasEars ? (1 - smoothstep(0.20, 0.42, ny)) * smoothstep(0.22, 0.65, nx) : 0;
      const hindW = (1 - smoothstep(0.25, 0.55, nx)) * smoothstep(0.55, 0.95, ny);
      const kickX = p.lift > 0.04 ? -p.lift * W * 0.24 * hindW : 0;
      return [fx + earW * p.earLag - kickX, fy + earW * Math.abs(p.earLag) * 0.35];
    };
    blitTransformed(canvas, hero, W * 0.5, H, cx, groundY - p.lift * H, p.rot, p.sx, p.sy, 1, 1, warp);
    if (p.grounded) {
      snapLowestPixelToY(canvas, groundY - 1, 120);
      const err = Math.abs((groundY - 1) - findLowestOpaqueY(canvas, 120));
      if (err > maxHoverErr) maxHoverErr = err;
    }
    return canvas;
  });

  // 6-frame living idle (breathing + rabbit ear wiggle / frog throat pulse)
  const idleFrames = [];
  for (let f = 0; f < 6; f++) {
    const phi = (f / 6) * Math.PI * 2;
    const canvas = makeCanvas(cellW, cellH);
    const breath = Math.sin(phi);
    const warp = (fx, fy) => {
      const nx = fx / W, ny = fy / H;
      if (cfg.hasEars) {
        const earW = (1 - smoothstep(0.18, 0.40, ny)) * smoothstep(0.25, 0.60, nx);
        const noseW = smoothstep(0.75, 0.95, nx) * smoothstep(0.32, 0.55, ny) * (1 - smoothstep(0.55, 0.70, ny));
        const wiggle = (f === 2 ? -3.0 : f === 3 ? 1.8 : Math.sin(phi) * 0.8);
        return [fx + earW * wiggle, fy - (1 - smoothstep(0.45, 0.85, ny)) * breath * 1.4 + noseW * Math.sin(phi * 3) * 0.9];
      }
      // Frog throat-sac pulse!
      const throatW = smoothstep(0.50, 0.78, nx) * smoothstep(0.42, 0.68, ny) * (1 - smoothstep(0.70, 0.90, ny));
      const puff = Math.max(0, Math.sin(phi * 2)) * 2.2;
      return [fx - throatW * puff, fy - (1 - smoothstep(0.45, 0.88, ny)) * breath * 1.3 - throatW * puff * 0.5];
    };
    blitTransformed(canvas, hero, W * 0.5, H, cx, groundY, 0, 1, 1, 1, 1, warp);
    snapLowestPixelToY(canvas, groundY - 1, 120);
    const err = Math.abs((groundY - 1) - findLowestOpaqueY(canvas, 120));
    if (err > maxHoverErr) maxHoverErr = err;
    idleFrames.push(canvas);
  }

  return {
    walk: packStrip(walkFrames),
    idle: packStrip(idleFrames),
    frames: 8,
    idleFrames: 6,
    cellW,
    cellH,
    anchorX: 0.5,
    anchorY: (groundY - 3) / cellH,
    maxHoverErr,
  };
}

// ---------------------------------------------------------------------------
// Waterfowl: Duck & Swan (8-frame buoyant swimming glide + neck sway)
// ---------------------------------------------------------------------------
function buildWaterfowl(rawImg, cfg) {
  const hero = fitToBox(rawImg, cfg.normW, cfg.normH);
  const W = hero.width, H = hero.height;
  const padX = Math.round(W * 0.14);
  const padTop = Math.round(H * 0.14);
  const padBot = Math.round(H * 0.12);
  const cellW = W + padX * 2;
  const cellH = H + padTop + padBot;
  const cx = cellW * 0.5, cy = padTop + H * 0.5;

  const frames = [];
  const N = 8;
  for (let f = 0; f < N; f++) {
    const phi = (f / N) * Math.PI * 2;
    const canvas = makeCanvas(cellW, cellH);
    const bob = Math.sin(phi) * (cfg.bobAmp ?? 2.8);
    const rock = Math.sin(phi - 0.6) * (cfg.rockAmp ?? 0.036);
    const neckGlide = Math.sin(phi) * (cfg.neckAmp ?? 3.2);
    const tailWag = Math.sin(phi + 1.2) * (cfg.tailAmp ?? 2.2);
    const warp = (fx, fy) => {
      const nx = fx / W, ny = fy / H;
      const neckW = smoothstep(cfg.neckX ?? 0.55, 0.80, nx) * (1 - smoothstep(0.55, 0.82, ny));
      const tailW = (1 - smoothstep(0.08, 0.30, nx)) * smoothstep(0.25, 0.72, ny);
      return [fx - neckW * neckGlide, fy - neckW * Math.cos(phi) * 1.1 - tailW * tailWag];
    };
    blitTransformed(canvas, hero, W * 0.5, H * 0.5, cx, cy + bob, rock, 1, 1, 1, 1, warp);
    frames.push(canvas);
  }
  return {
    walk: packStrip(frames),
    frames: N,
    cellW,
    cellH,
    anchorX: 0.5,
    anchorY: (padTop + H * 0.86) / cellH,
  };
}

// ---------------------------------------------------------------------------
// Flying Birds: Songbird (8f), Seagull (12f), Eagle (12f)
// Splits into Far Wing, Near Wing, and Body along the clean V-wing shoulder roots!
// ---------------------------------------------------------------------------
function buildBird(rawImg, cfg) {
  const hero = fitToBox(rawImg, cfg.normW, cfg.normH);
  const W = hero.width, H = hero.height;
  // Generous vertical padding so full downward wingbeat never clips!
  const padX = Math.round(W * 0.16);
  const padTop = Math.round(H * 0.14);
  const padBot = Math.round(H * 0.62);
  const cellW = W + padX * 2;
  const cellH = H + padTop + padBot;
  const offX = padX, offY = padTop;

  // Segment Far Wing, Near Wing, and Body+Tail cleanly
  const farWing = makeCanvas(W, H);
  const nearWing = makeCanvas(W, H);
  const body = makeCanvas(W, H);

  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      const a = hero.rgba[si + 3];
      if (a < 4) continue;
      const nx = x / W;

      // Soft dividing line above torso back (wingRootY curves slightly along x)
      const rootY = cfg.rootY(nx);
      const isAboveRoot = ny < rootY;
      // Split between Far Wing (right/front upper wing) and Near Wing (left/back upper wing)
      const splitX = cfg.wingSplitX(ny);
      const isFar = nx > splitX;

      if (isAboveRoot) {
        const dst = isFar ? farWing : nearWing;
        const wFade = 1 - smoothstep(rootY - 0.06, rootY + 0.02, ny);
        dst.rgba[si] = hero.rgba[si];
        dst.rgba[si + 1] = hero.rgba[si + 1];
        dst.rgba[si + 2] = hero.rgba[si + 2];
        dst.rgba[si + 3] = clamp255(a * wFade);
      }
      // Keep body solid below root line with smooth overlap so shoulder hinge never splits
      const bKeep = smoothstep(rootY - 0.08, rootY + 0.015, ny);
      if (bKeep > 0.02) {
        body.rgba[si] = hero.rgba[si];
        body.rgba[si + 1] = hero.rgba[si + 1];
        body.rgba[si + 2] = hero.rgba[si + 2];
        body.rgba[si + 3] = clamp255(a * bKeep);
      }
    }
  }

  // Wing flap scale curve: t=0 is raised V (source art), t=1 is full downstroke
  const N = cfg.frames;
  const flapCurve = cfg.flapCurve; // array of length N with flap value [-0.1..1.0]
  const frames = [];

  for (let f = 0; f < N; f++) {
    const fl = flapCurve[f]; // 0 = source raised V, 0.50 = flat glide, 1.0 = deep downstroke below belly
    const canvas = makeCanvas(cellW, cellH);
    const bodyLift = (0.45 - fl) * (cfg.bodyBob ?? 5.5);
    const bodyPitch = (fl - 0.45) * 0.05;

    // Vertical scale sweeps cleanly past horizontal downward below the belly!
    const nearSy = lerp(1.0, -0.90, fl);
    const farSy = lerp(1.0, -0.76, fl);
    // Keep mirrored downstroke wings sweeping downward cleanly (avoid rotating flat backward into tail)
    const nearRot = lerp(0.0, -0.22, fl);
    const farRot = lerp(0.0, 0.14, fl);
    const nearShade = lerp(1.0, 0.92, Math.max(0, fl - 0.45));
    const farShade = lerp(0.96, 0.84, Math.max(0, fl - 0.35));

    // Gentle feather flex lag near wingtips during fast transitions
    const nextFl = flapCurve[(f + 1) % N];
    const vel = nextFl - fl;
    const tipWarp = (rootPxX, rootPxY, sign) => (fx, fy) => {
      const dist = Math.hypot(fx - rootPxX, fy - rootPxY) / (H * 0.55);
      return [fx + dist * dist * vel * 9 * sign, fy];
    };

    const farPx = cfg.farPivot[0] * W, farPy = cfg.farPivot[1] * H;
    const nearPx = cfg.nearPivot[0] * W, nearPy = cfg.nearPivot[1] * H;

    // Avoid razor-thin singularity right at sy === 0 during glide transition
    const safeSy = (v) => Math.abs(v) < 0.22 ? (v < 0 ? -0.22 : 0.22) : v;

    // Far wing behind torso
    blitTransformed(canvas, farWing, farPx, farPy, offX + farPx, offY + farPy + bodyLift, farRot, 1.0, safeSy(farSy), farShade, 1, tipWarp(farPx, farPy, 1));
    // Body + tail
    blitTransformed(canvas, body, W * 0.5, H * 0.65, offX + W * 0.5, offY + H * 0.65 + bodyLift, bodyPitch, 1, 1, 1, 1);
    // Near wing in front of torso
    blitTransformed(canvas, nearWing, nearPx, nearPy, offX + nearPx, offY + nearPy + bodyLift, nearRot, 1.02, safeSy(nearSy), nearShade, 1, tipWarp(nearPx, nearPy, -1));

    frames.push(canvas);
  }

  return {
    walk: packStrip(frames),
    frames: N,
    cellW,
    cellH,
    anchorX: 0.5,
    anchorY: (offY + H * 0.68) / cellH,
  };
}

// ---------------------------------------------------------------------------
// Butterfly: 8-frame joyful wing-hinge flutter
// ---------------------------------------------------------------------------
function buildButterfly(rawImg) {
  const hero = fitToBox(rawImg, 130, 130);
  const W = hero.width, H = hero.height;
  const padX = Math.round(W * 0.16);
  const padY = Math.round(H * 0.16);
  const cellW = W + padX * 2, cellH = H + padY * 2;
  const cx = cellW * 0.5, cy = cellH * 0.5;

  // Butterfly body runs diagonally from lower-left thorax to upper-right head in Sheet 2!
  // Let's split wings along the body axis angle computed from dark thorax pixels
  const leftWing = makeCanvas(W, H);
  const rightWing = makeCanvas(W, H);
  const body = makeCanvas(W, H);

  // Body centerline roughly from (0.37*W, 0.58*H) to (0.58*W, 0.38*H) — vector (+0.21W, -0.20H)
  const bx = W * 0.44, by = H * 0.52;
  const ax = 0.72, ay = -0.69; // unit vector along body toward head
  const nxv = -ay, nyv = ax;   // perpendicular pointing down-right (front wing side)

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      const a = hero.rgba[si + 3];
      if (a < 4) continue;
      const d = (x - bx) * nxv + (y - by) * nyv;
      const along = (x - bx) * ax + (y - by) * ay;
      const isBody = Math.abs(d) < W * 0.055 && along > -H * 0.18 && along < H * 0.28;
      if (isBody) {
        body.rgba.set(hero.rgba.subarray(si, si + 4), si);
      } else if (d < 0) {
        const w = 1 - smoothstep(-W * 0.03, W * 0.03, d);
        leftWing.rgba[si] = hero.rgba[si];
        leftWing.rgba[si + 1] = hero.rgba[si + 1];
        leftWing.rgba[si + 2] = hero.rgba[si + 2];
        leftWing.rgba[si + 3] = clamp255(a * w);
      } else {
        const w = smoothstep(-W * 0.03, W * 0.03, d);
        rightWing.rgba[si] = hero.rgba[si];
        rightWing.rgba[si + 1] = hero.rgba[si + 1];
        rightWing.rgba[si + 2] = hero.rgba[si + 2];
        rightWing.rgba[si + 3] = clamp255(a * w);
      }
    }
  }

  // Rotate wings perpendicular to body axis using a local basis warp
  const N = 8;
  const frames = [];
  for (let f = 0; f < N; f++) {
    const phi = (f / N) * Math.PI * 2;
    const flap = Math.cos(phi); // +1 = wide open, -1 = folded tight
    const openScale = lerp(0.24, 1.04, (flap + 1) * 0.5);
    const bob = -flap * 2.8;
    const canvas = makeCanvas(cellW, cellH);

    const wingScaleWarp = (scalePerp) => (fx, fy) => {
      const dx = fx - bx, dy = fy - by;
      const u = dx * ax + dy * ay;
      const v = (dx * nxv + dy * nyv) / Math.max(0.18, scalePerp);
      return [bx + u * ax + v * nxv, by + u * ay + v * nyv];
    };
    const lShade = lerp(0.84, 1.02, (flap + 1) * 0.5);
    const rShade = lerp(0.88, 1.04, (flap + 1) * 0.5);

    blitTransformed(canvas, leftWing, W * 0.5, H * 0.5, cx, cy + bob, 0, 1, 1, lShade, 1, wingScaleWarp(openScale));
    blitTransformed(canvas, rightWing, W * 0.5, H * 0.5, cx, cy + bob, 0, 1, 1, rShade, 1, wingScaleWarp(openScale));
    blitTransformed(canvas, body, W * 0.5, H * 0.5, cx, cy + bob, 0, 1, 1, 1, 1);

    frames.push(canvas);
  }
  return {
    walk: packStrip(frames),
    frames: N,
    cellW,
    cellH,
    anchorX: 0.5,
    anchorY: 0.5,
  };
}

// ---------------------------------------------------------------------------
// Diagnostic Contact Sheet Renderer (on tiled grass.png + water blue + villager scale ref)
// ---------------------------------------------------------------------------
function drawOnCanvas(dst, src, dx, dy, drawW, drawH) {
  const scaled = downscalePremul(src, Math.max(1, Math.round(drawW)), Math.max(1, Math.round(drawH)));
  const ox = Math.round(dx), oy = Math.round(dy);
  for (let y = 0; y < scaled.height; y++) {
    const ty = oy + y; if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < scaled.width; x++) {
      const tx = ox + x; if (tx < 0 || tx >= dst.width) continue;
      const si = (y * scaled.width + x) * 4;
      const a = scaled.rgba[si + 3] / 255;
      if (a <= 0.01) continue;
      blendPixel(dst.rgba, (ty * dst.width + tx) * 4, scaled.rgba[si], scaled.rgba[si + 1], scaled.rgba[si + 2], a);
    }
  }
}

function cropFrame(strip, totalFrames, idx) {
  const fw = Math.floor(strip.width / totalFrames);
  const fh = strip.height;
  const out = makeCanvas(fw, fh);
  for (let y = 0; y < fh; y++) {
    const si = (y * strip.width + idx * fw) * 4;
    out.rgba.set(strip.rgba.subarray(si, si + fw * 4), y * fw * 4);
  }
  return out;
}

function fillGrassBg(canvas, grassImg) {
  for (let y = 0; y < canvas.height; y++) {
    const gy = y % grassImg.height;
    for (let x = 0; x < canvas.width; x++) {
      const gx = x % grassImg.width;
      const si = (gy * grassImg.width + gx) * 4;
      const di = (y * canvas.width + x) * 4;
      canvas.rgba[di] = grassImg.rgba[si];
      canvas.rgba[di + 1] = grassImg.rgba[si + 1];
      canvas.rgba[di + 2] = grassImg.rgba[si + 2];
      canvas.rgba[di + 3] = 255;
    }
  }
}

function fillRectColor(canvas, x0, y0, w, h, r, g, b, a = 1) {
  for (let y = Math.max(0, y0); y < Math.min(canvas.height, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(canvas.width, x0 + w); x++) {
      blendPixel(canvas.rgba, (y * canvas.width + x) * 4, r, g, b, a);
    }
  }
}

// ---------------------------------------------------------------------------
// Main Execution
// ---------------------------------------------------------------------------
console.log('Slicing and cutting out 4x 2x2 wild animal sprite sheets...');
const cutouts = {};
for (const s of SHEETS) {
  Object.assign(cutouts, sliceAndCutout(s));
}
for (const [k, img] of Object.entries(cutouts)) {
  console.log(`  cutout ${k.padEnd(12)} ${img.width}x${img.height}`);
}

if (PROBE_ONLY) {
  console.log('\nLeg column probes (below belly):');
  for (const [name, bf] of [['stag', 0.62], ['deer', 0.62], ['fox', 0.66], ['boar', 0.68], ['sheep', 0.68]]) {
    const img = cutouts[name];
    const runs = analyzeQuadrupedLegs(img, bf);
    const fmt = runs.map(([a, b]) => `[${(a / img.width).toFixed(2)}..${(b / img.width).toFixed(2)}]`).join(' ');
    console.log(`  ${name.padEnd(8)} (belly=${bf}): ${fmt}`);
  }
  // Probe butterfly dark thorax & bird wing-root y
  for (const name of ['bird', 'seagull', 'eagle']) {
    const img = cutouts[name];
    // Find row with widest foreground & minimum-y trough between wings
    let troughX = Math.floor(img.width * 0.5), bestY = 0;
    for (let x = Math.floor(img.width * 0.30); x < Math.floor(img.width * 0.70); x++) {
      for (let y = 0; y < img.height; y++) {
        if (img.rgba[(y * img.width + x) * 4 + 3] > 80) {
          if (y > bestY) { bestY = y; troughX = x; }
          break;
        }
      }
    }
    console.log(`  ${name.padEnd(8)} wing-valley: x=${(troughX / img.width).toFixed(2)}, y=${(bestY / img.height).toFixed(2)}`);
  }
  process.exit(0);
}

// Per-species calibrated skeletal rigs (measured directly from cutouts above!)
const results = {};

// 1. Quadrupeds (walk 8f + idle 6f) — stronger stride swings & ground-locked hip dip
results.stag = buildQuadruped('stag', cutouts.stag, {
  normH: 170, padX: 30, padTop: 10, padBot: 12,
  strideAmp: 0.34, hipDrop: 2.5, pitchAmp: 0.022, liftAmp: 3.6, kneeAmp: 0.68, headAmp: 2.0, tailAmp: 2.8,
  headStartX: 0.62, tailEndX: 0.16,
  legs: [
    // Far-rear, Far-front, Near-rear, Near-front (diagonal trot!)
    { x0: 0.20, x1: 0.36, y0: 0.61, y1: 1.0, pivotX: 0.25, pivotY: 0.61, footX: 0.29, footY: 0.94, phase: Math.PI, near: false },
    { x0: 0.62, x1: 0.79, y0: 0.62, y1: 1.0, pivotX: 0.66, pivotY: 0.62, footX: 0.70, footY: 0.95, phase: 0, near: false },
    { x0: 0.04, x1: 0.20, y0: 0.61, y1: 1.0, pivotX: 0.14, pivotY: 0.61, footX: 0.08, footY: 0.97, phase: 0, near: true },
    { x0: 0.48, x1: 0.62, y0: 0.62, y1: 1.0, pivotX: 0.56, pivotY: 0.62, footX: 0.55, footY: 0.98, phase: Math.PI, near: true },
  ],
});

results.deer = buildQuadruped('deer', cutouts.deer, {
  normH: 158, padX: 28, padTop: 10, padBot: 12,
  strideAmp: 0.36, hipDrop: 2.4, pitchAmp: 0.024, liftAmp: 3.8, kneeAmp: 0.72, headAmp: 2.2, tailAmp: 3.6,
  headStartX: 0.62, tailEndX: 0.18,
  legs: [
    { x0: 0.18, x1: 0.34, y0: 0.60, y1: 1.0, pivotX: 0.24, pivotY: 0.60, footX: 0.26, footY: 0.94, phase: Math.PI, near: false },
    { x0: 0.62, x1: 0.79, y0: 0.60, y1: 1.0, pivotX: 0.66, pivotY: 0.60, footX: 0.71, footY: 0.95, phase: 0, near: false },
    { x0: 0.03, x1: 0.18, y0: 0.60, y1: 1.0, pivotX: 0.13, pivotY: 0.60, footX: 0.07, footY: 0.97, phase: 0, near: true },
    { x0: 0.47, x1: 0.62, y0: 0.60, y1: 1.0, pivotX: 0.55, pivotY: 0.60, footX: 0.54, footY: 0.98, phase: Math.PI, near: true },
  ],
});

results.fox = buildQuadruped('fox', cutouts.fox, {
  normH: 132, padX: 28, padTop: 10, padBot: 12,
  strideAmp: 0.38, hipDrop: 2.2, pitchAmp: 0.028, liftAmp: 3.8, kneeAmp: 0.64, headAmp: 2.0, tailAmp: 6.5, idleTailAmp: 4.5,
  headStartX: 0.64, tailEndX: 0.31,
  legs: [
    { x0: 0.26, x1: 0.42, y0: 0.68, y1: 1.0, pivotX: 0.34, pivotY: 0.68, footX: 0.33, footY: 0.95, phase: Math.PI, near: false },
    { x0: 0.72, x1: 0.90, y0: 0.66, y1: 1.0, pivotX: 0.75, pivotY: 0.66, footX: 0.82, footY: 0.94, phase: 0, near: false },
    { x0: 0.38, x1: 0.52, y0: 0.68, y1: 1.0, pivotX: 0.44, pivotY: 0.68, footX: 0.44, footY: 0.96, phase: 0, near: true },
    { x0: 0.57, x1: 0.72, y0: 0.68, y1: 1.0, pivotX: 0.62, pivotY: 0.68, footX: 0.64, footY: 0.98, phase: Math.PI, near: true },
  ],
});

results.boar = buildQuadruped('boar', cutouts.boar, {
  normH: 132, padX: 24, padTop: 10, padBot: 12,
  strideAmp: 0.34, hipDrop: 2.0, pitchAmp: 0.024, liftAmp: 3.2, kneeAmp: 0.52, headAmp: 1.8, tailAmp: 4.2,
  headStartX: 0.66, tailEndX: 0.16,
  legs: [
    { x0: 0.25, x1: 0.41, y0: 0.69, y1: 1.0, pivotX: 0.31, pivotY: 0.69, footX: 0.34, footY: 0.94, phase: Math.PI, near: false },
    { x0: 0.66, x1: 0.83, y0: 0.69, y1: 1.0, pivotX: 0.70, pivotY: 0.69, footX: 0.74, footY: 0.94, phase: 0, near: false },
    { x0: 0.10, x1: 0.25, y0: 0.69, y1: 1.0, pivotX: 0.18, pivotY: 0.69, footX: 0.14, footY: 0.97, phase: 0, near: true },
    { x0: 0.48, x1: 0.66, y0: 0.69, y1: 1.0, pivotX: 0.57, pivotY: 0.69, footX: 0.55, footY: 0.98, phase: Math.PI, near: true },
  ],
});

results.sheep = buildQuadruped('sheep', cutouts.sheep, {
  normH: 132, padX: 24, padTop: 10, padBot: 12,
  strideAmp: 0.32, hipDrop: 1.8, pitchAmp: 0.022, liftAmp: 2.8, kneeAmp: 0.48, headAmp: 1.6, tailAmp: 2.4,
  headStartX: 0.64, tailEndX: 0.13,
  legs: [
    { x0: 0.22, x1: 0.38, y0: 0.69, y1: 1.0, pivotX: 0.29, pivotY: 0.69, footX: 0.28, footY: 0.94, phase: Math.PI, near: false },
    { x0: 0.66, x1: 0.83, y0: 0.69, y1: 1.0, pivotX: 0.71, pivotY: 0.69, footX: 0.74, footY: 0.94, phase: 0, near: false },
    { x0: 0.08, x1: 0.22, y0: 0.69, y1: 1.0, pivotX: 0.17, pivotY: 0.69, footX: 0.14, footY: 0.96, phase: 0, near: true },
    { x0: 0.46, x1: 0.66, y0: 0.69, y1: 1.0, pivotX: 0.56, pivotY: 0.69, footX: 0.55, footY: 0.98, phase: Math.PI, near: true },
  ],
});

// 2. Grazing poses (6f each, scale-matched to standing counterparts!)
const stagGraze = buildGrazing(cutouts.stag_graze, results.stag, { heightRatio: 0.82, padX: 18, padTop: 10, padBot: 10, headStartX: 0.58 });
const deerGraze = buildGrazing(cutouts.deer_graze, results.deer, { heightRatio: 0.80, padX: 18, padTop: 10, padBot: 10, headStartX: 0.58 });
const sheepGraze = buildGrazing(cutouts.sheep_graze, results.sheep, { heightRatio: 0.88, padX: 16, padTop: 10, padBot: 10, headStartX: 0.62 });

// 3. Hoppers (8f hop + 6f idle)
results.rabbit = buildHopper(cutouts.rabbit, { normW: 118, normH: 120, hasEars: true });
results.frog = buildHopper(cutouts.frog, { normW: 118, normH: 104, hasEars: false });

// 4. Waterfowl (8f buoyant swim)
results.duck = buildWaterfowl(cutouts.duck, { normW: 140, normH: 110, bobAmp: 2.6, rockAmp: 0.036, neckAmp: 2.8, neckX: 0.56, tailAmp: 2.0 });
results.swan = buildWaterfowl(cutouts.swan, { normW: 152, normH: 132, bobAmp: 2.8, rockAmp: 0.030, neckAmp: 3.6, neckX: 0.58, tailAmp: 2.2 });

// 5. Flying Birds (8f songbird, 12f seagull, 12f eagle)
results.bird = buildBird(cutouts.bird, {
  normW: 140, normH: 130, frames: 8, bodyBob: 5.5,
  flapCurve: [0.0, 0.22, 0.80, 1.0, 0.96, 0.78, 0.26, 0.06],
  rootY: (nx) => nx < 0.48 ? lerp(0.56, 0.49, clamp01(nx / 0.48)) : lerp(0.49, 0.44, clamp01((nx - 0.48) / 0.52)),
  wingSplitX: (ny) => lerp(0.47, 0.52, ny),
  farPivot: [0.60, 0.46],
  nearPivot: [0.43, 0.50],
});

results.seagull = buildBird(cutouts.seagull, {
  normW: 158, normH: 126, frames: 12, bodyBob: 5.0,
  // 8 smooth flaps + 4 breezy soaring glides!
  flapCurve: [0.0, 0.24, 0.78, 1.0, 0.82, 0.28, 0.08, 0.22, 0.28, 0.32, 0.26, 0.12],
  rootY: (nx) => nx < 0.50 ? lerp(0.62, 0.56, clamp01(nx / 0.50)) : lerp(0.56, 0.52, clamp01((nx - 0.50) / 0.50)),
  wingSplitX: (ny) => lerp(0.50, 0.54, ny),
  farPivot: [0.60, 0.54],
  nearPivot: [0.43, 0.58],
});

results.eagle = buildBird(cutouts.eagle, {
  normW: 176, normH: 142, frames: 12, bodyBob: 6.2,
  // 6 majestic deep wingbeats + 6 soaring glides!
  flapCurve: [0.0, 0.24, 0.82, 1.0, 0.78, 0.28, 0.24, 0.30, 0.34, 0.30, 0.24, 0.10],
  rootY: (nx) => nx < 0.50 ? lerp(0.54, 0.46, clamp01(nx / 0.50)) : lerp(0.46, 0.44, clamp01((nx - 0.50) / 0.50)),
  wingSplitX: (ny) => lerp(0.50, 0.56, ny),
  farPivot: [0.62, 0.46],
  nearPivot: [0.43, 0.49],
});

// 6. Butterfly (8f flutter)
results.butterfly = buildButterfly(cutouts.butterfly);

// Write all strips into assets/animals/
for (const [k, info] of Object.entries(results)) {
  writePNG(path.join(OUT_DIR, `${k}_strip.png`), info.walk.width, info.walk.height, info.walk.rgba);
  if (info.idle) {
    writePNG(path.join(OUT_DIR, `${k}_idle_strip.png`), info.idle.width, info.idle.height, info.idle.rgba);
  }
}
writePNG(path.join(OUT_DIR, 'stag_graze_strip.png'), stagGraze.strip.width, stagGraze.strip.height, stagGraze.strip.rgba);
writePNG(path.join(OUT_DIR, 'deer_graze_strip.png'), deerGraze.strip.width, deerGraze.strip.height, deerGraze.strip.rgba);
writePNG(path.join(OUT_DIR, 'sheep_graze_strip.png'), sheepGraze.strip.width, sheepGraze.strip.height, sheepGraze.strip.rgba);

console.log('\nGenerated strips:');
for (const [k, info] of Object.entries(results)) {
  const errStr = info.maxHoverErr !== undefined ? ` maxHoverErr=${info.maxHoverErr}px` : '';
  console.log(`  ${k.padEnd(10)} walk=${info.frames}f (${info.cellW}x${info.cellH}) anchorY=${info.anchorY.toFixed(3)}${errStr}${info.idle ? ` idle=${info.idleFrames}f` : ''}`);
}
console.log(`  stag_graze 6f (${stagGraze.cellW}x${stagGraze.cellH}) anchorY=${stagGraze.anchorY.toFixed(3)} maxHoverErr=${stagGraze.maxHoverErr}px`);
console.log(`  deer_graze 6f (${deerGraze.cellW}x${deerGraze.cellH}) anchorY=${deerGraze.anchorY.toFixed(3)} maxHoverErr=${deerGraze.maxHoverErr}px`);
console.log(`  sheep_grz  6f (${sheepGraze.cellW}x${sheepGraze.cellH}) anchorY=${sheepGraze.anchorY.toFixed(3)} maxHoverErr=${sheepGraze.maxHoverErr}px`);

// ---------------------------------------------------------------------------
// Generate Diagnostic Contact Sheets
// ---------------------------------------------------------------------------
const grassImg = loadImageAsRGBA(path.join(ROOT, 'assets/terrain/grass.png'));
const shadowUnitImg = loadImageAsRGBA(path.join(ROOT, 'assets/shadows/shadow_unit.png'));
const villagerStrip = loadImageAsRGBA(path.join(ROOT, 'assets/humans/villager_walk_strip.png'));
const villagerF0 = cropFrame(villagerStrip, 8, 0);

// Hero Grid (all 13 species + 3 grazing poses + villager scale ref at 2x game scale!)
const GAME_WIDTHS = {
  stag: 35, deer: 31, fox: 28, boar: 29, sheep: 27,
  rabbit: 20, frog: 17, duck: 21, swan: 27,
  butterfly: 17, bird: 23, seagull: 28, eagle: 40,
};
const heroGrid = makeCanvas(980, 620);
fillGrassBg(heroGrid, grassImg);
const heroEntries = [
  { name: 'stag', img: cropFrame(results.stag.walk, 8, 0), w: GAME_WIDTHS.stag, water: false },
  { name: 'stag_graze', img: cropFrame(stagGraze.strip, 6, 0), w: GAME_WIDTHS.stag * 0.96, water: false },
  { name: 'deer', img: cropFrame(results.deer.walk, 8, 0), w: GAME_WIDTHS.deer, water: false },
  { name: 'deer_graze', img: cropFrame(deerGraze.strip, 6, 0), w: GAME_WIDTHS.deer * 0.96, water: false },
  { name: 'fox', img: cropFrame(results.fox.walk, 8, 0), w: GAME_WIDTHS.fox, water: false },
  { name: 'boar', img: cropFrame(results.boar.walk, 8, 0), w: GAME_WIDTHS.boar, water: false },
  { name: 'sheep', img: cropFrame(results.sheep.walk, 8, 0), w: GAME_WIDTHS.sheep, water: false },
  { name: 'sheep_graze', img: cropFrame(sheepGraze.strip, 6, 0), w: GAME_WIDTHS.sheep * 0.96, water: false },
  { name: 'rabbit', img: cropFrame(results.rabbit.walk, 8, 0), w: GAME_WIDTHS.rabbit, water: false },
  { name: 'frog', img: cropFrame(results.frog.walk, 8, 0), w: GAME_WIDTHS.frog, water: false },
  { name: 'duck', img: cropFrame(results.duck.walk, 8, 0), w: GAME_WIDTHS.duck, water: true },
  { name: 'swan', img: cropFrame(results.swan.walk, 8, 0), w: GAME_WIDTHS.swan, water: true },
  { name: 'butterfly', img: cropFrame(results.butterfly.walk, 8, 0), w: GAME_WIDTHS.butterfly, water: false },
  { name: 'bird', img: cropFrame(results.bird.walk, 8, 0), w: GAME_WIDTHS.bird, water: false },
  { name: 'seagull', img: cropFrame(results.seagull.walk, 12, 0), w: GAME_WIDTHS.seagull, water: false },
  { name: 'eagle', img: cropFrame(results.eagle.walk, 12, 0), w: GAME_WIDTHS.eagle, water: false },
];
const SCALE = 2.6;
const cols = 6;
for (let i = 0; i < heroEntries.length; i++) {
  const e = heroEntries[i];
  const col = i % cols, row = Math.floor(i / cols);
  const bx = 24 + col * 155, by = 24 + row * 192;
  if (e.water) fillRectColor(heroGrid, bx - 6, by - 6, 142, 168, 44, 120, 178, 0.92);
  else fillRectColor(heroGrid, bx - 6, by - 6, 142, 168, 0, 0, 0, 0.14);
  const dw = e.w * SCALE;
  const dh = (dw * e.img.height) / e.img.width;
  drawOnCanvas(heroGrid, e.img, bx + 65 - dw * 0.5, by + 135 - dh, dw, dh);
}
// Draw Style-4 villager beside bottom-right for 1:1 scale reference!
{
  const bx = 24 + 4 * 155, by = 24 + 2 * 192;
  fillRectColor(heroGrid, bx - 6, by - 6, 142, 168, 255, 220, 120, 0.18);
  const vh = 25 * 0.95 * SCALE;
  const vw = (vh * villagerF0.width) / villagerF0.height;
  drawOnCanvas(heroGrid, villagerF0, bx + 65 - vw * 0.5, by + 135 - vh, vw, vh);
}
writePNG(path.join(ARTIFACT_SCRATCH, 'wild_animals_hero_grid.png'), heroGrid.width, heroGrid.height, heroGrid.rgba);

// Motion check contact sheet — renders REAL in-game shadow_unit.png under every ground frame
// at the exact (anchorX, anchorY) world contact line so any hover gap is immediately visible!
const motionRows = [
  { name: 'stag', strip: results.stag.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, anchorY: results.stag.anchorY },
  { name: 'deer', strip: results.deer.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, anchorY: results.deer.anchorY },
  { name: 'fox', strip: results.fox.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, anchorY: results.fox.anchorY },
  { name: 'boar', strip: results.boar.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, anchorY: results.boar.anchorY },
  { name: 'sheep', strip: results.sheep.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, anchorY: results.sheep.anchorY },
  { name: 'rabbit', strip: results.rabbit.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, hopper: true, anchorY: results.rabbit.anchorY },
  { name: 'frog', strip: results.frog.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: true, hopper: true, anchorY: results.frog.anchorY },
  { name: 'duck', strip: results.duck.walk, n: 8, picks: [0, 2, 4, 6], water: true, ground: false, anchorY: results.duck.anchorY },
  { name: 'swan', strip: results.swan.walk, n: 8, picks: [0, 2, 4, 6], water: true, ground: false, anchorY: results.swan.anchorY },
  { name: 'butterfly', strip: results.butterfly.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: false, anchorY: results.butterfly.anchorY },
  { name: 'bird', strip: results.bird.walk, n: 8, picks: [0, 2, 4, 6], water: false, ground: false, anchorY: results.bird.anchorY },
  { name: 'seagull', strip: results.seagull.walk, n: 12, picks: [0, 3, 5, 9], water: false, ground: false, anchorY: results.seagull.anchorY },
  { name: 'eagle', strip: results.eagle.walk, n: 12, picks: [0, 3, 5, 8], water: false, ground: false, anchorY: results.eagle.anchorY },
];
const ROW_H = 118, CELL_W = 148;
const mSheet = makeCanvas(CELL_W * 4 + 24, motionRows.length * ROW_H + 16);
fillGrassBg(mSheet, grassImg);
for (let r = 0; r < motionRows.length; r++) {
  const mr = motionRows[r];
  const ry = 8 + r * ROW_H;
  const baselineY = ry + ROW_H - 18;
  if (mr.water) fillRectColor(mSheet, 8, ry, CELL_W * 4 + 8, ROW_H - 4, 44, 120, 178, 0.90);
  else fillRectColor(mSheet, 8, ry, CELL_W * 4 + 8, ROW_H - 4, 0, 0, 0, 0.08);
  if (mr.ground) {
    // Faint horizontal ground reference line aligned to exact world (wx, wy) contact!
    fillRectColor(mSheet, 12, baselineY, CELL_W * 4, 1, 255, 240, 160, 0.28);
  }
  for (let c = 0; c < 4; c++) {
    const fIdx = mr.picks[c];
    const fr = cropFrame(mr.strip, mr.n, fIdx);
    const scale = Math.min((CELL_W - 22) / fr.width, (ROW_H - 22) / fr.height);
    const dw = fr.width * scale, dh = fr.height * scale;
    const cx = 12 + c * CELL_W + CELL_W * 0.5;
    if (mr.ground) {
      let shScale = 1.0;
      if (mr.hopper && fIdx >= 2 && fIdx <= 5) {
        shScale = fIdx === 4 ? 0.72 : 0.84;
      }
      const sw = dw * 0.72 * shScale;
      const sh = dw * 0.28 * shScale;
      drawOnCanvas(mSheet, shadowUnitImg, cx - sw * 0.5, baselineY - 0.5 - sh * 0.5, sw, sh);
      drawOnCanvas(mSheet, fr, cx - dw * 0.5, baselineY - dh * mr.anchorY, dw, dh);
    } else {
      drawOnCanvas(mSheet, fr, cx - dw * 0.5, ry + ROW_H - 12 - dh, dw, dh);
    }
  }
}
writePNG(path.join(ARTIFACT_SCRATCH, 'wild_animals_motion_check.png'), mSheet.width, mSheet.height, mSheet.rgba);
console.log(`\nSaved contact sheets to ${ARTIFACT_SCRATCH}/`);
