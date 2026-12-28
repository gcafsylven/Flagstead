#!/usr/bin/env node
// Slice the hand-painted 3x3 medieval worker hat sheet into crisp transparent PNGs
// under assets/humans/hats/ and write a 3x diagnostic contact sheet mounted on the
// actual Style-4 villager head so fit, scale & angle can be verified visually.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHEET_IN = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/medieval_worker_hats_sheet_1798479437224.jpg';
const OUT_DIR = path.join(ROOT, 'assets/humans/hats');
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/hats_verify.png';

const HATS = [
  { key: 'builder',  row: 0, col: 0, tunic: '#c27b2b', width: 9.4,  anchorX: 0.50, anchorY: 0.76 },
  { key: 'woodsman', row: 0, col: 1, tunic: '#559e38', width: 10.6, anchorX: 0.50, anchorY: 0.74 },
  { key: 'miner',    row: 0, col: 2, tunic: '#4c5561', width: 9.8,  anchorX: 0.48, anchorY: 0.72 },
  { key: 'straw',    row: 1, col: 0, tunic: '#c98c30', width: 12.2, anchorX: 0.50, anchorY: 0.68 },
  { key: 'baker',    row: 1, col: 1, tunic: '#dfd7c5', width: 8.8,  anchorX: 0.50, anchorY: 0.78 },
  { key: 'smith',    row: 1, col: 2, tunic: '#873528', width: 9.2,  anchorX: 0.48, anchorY: 0.72 },
  { key: 'fisher',   row: 2, col: 0, tunic: '#297ca3', width: 10.6, anchorX: 0.50, anchorY: 0.62 },
  { key: 'scholar',  row: 2, col: 1, tunic: '#7a3fa8', width: 10.2, anchorX: 0.50, anchorY: 0.66 },
  { key: 'kerchief', row: 2, col: 2, tunic: '#c95a49', width: 9.6,  anchorX: 0.46, anchorY: 0.54 },
];

// --- Pure-Node PNG Helpers ---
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

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

// Decode JPEG via macOS sips -> BMP
function readSheet(jp) {
  const tmpBmp = `/tmp/flagstead_hats_${process.pid}.bmp`;
  execFileSync('sips', ['-s', 'format', 'bmp', jp, '--out', tmpBmp], { stdio: 'ignore' });
  const buf = fs.readFileSync(tmpBmp);
  fs.unlinkSync(tmpBmp);
  const off = buf.readUInt32LE(10);
  const W = buf.readInt32LE(18);
  const rawH = buf.readInt32LE(22);
  const H = Math.abs(rawH);
  const topDown = rawH < 0;
  const bpp = buf.readUInt16LE(28);
  const bpx = bpp / 8;
  const stride = Math.ceil((W * bpx) / 4) * 4;
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const sy = topDown ? y : H - 1 - y;
    const ro = off + sy * stride;
    for (let x = 0; x < W; x++) {
      const si = ro + x * bpx, di = (y * W + x) * 4;
      rgba[di] = buf[si + 2]; rgba[di + 1] = buf[si + 1]; rgba[di + 2] = buf[si]; rgba[di + 3] = 255;
    }
  }
  return { width: W, height: H, rgba };
}

function floodCutoutWhite(rgba, w, h) {
  const isWhite = (p) => {
    const i = p * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    return minC > 224 && (maxC - minC) < 28;
  };
  const vis = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (x, y) => {
    const p = y * w + x;
    if (!vis[p] && isWhite(p)) { vis[p] = 1; q[tail++] = p; }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (head < tail) {
    const p = q[head++];
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x + 1 < w) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < h) push(x, y + 1);
  }
  const out = new Uint8ClampedArray(rgba);
  for (let p = 0; p < w * h; p++) {
    if (vis[p]) { out[p * 4 + 3] = 0; continue; }
    // Feather & defringe immediate 1px boundary against white background
    const x = p % w, y = (p / w) | 0;
    let adjBg = 0;
    if (x > 0 && vis[p - 1]) adjBg++;
    if (x + 1 < w && vis[p + 1]) adjBg++;
    if (y > 0 && vis[p - w]) adjBg++;
    if (y + 1 < h && vis[p + w]) adjBg++;
    if (adjBg > 0) {
      const i = p * 4;
      const lum = (out[i] + out[i + 1] + out[i + 2]) / 3;
      if (lum > 185) {
        const a = Math.max(0, Math.min(1, (244 - lum) / 68));
        out[i + 3] = clamp255(a * 255);
      }
    }
  }
  return out;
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

function trim(rgba, w, h, pad = 4) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const nw = maxX - minX + 1, nh = maxY - minY + 1;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const so = ((minY + y) * w + minX) * 4;
    out.set(rgba.subarray(so, so + nw * 4), y * nw * 4);
  }
  return { width: nw, height: nh, rgba: out };
}

function blitScaled(dst, dw, dh, src, dx, dy, tw, th) {
  const scaled = downsamplePremul(src, Math.max(1, Math.round(tw)), Math.max(1, Math.round(th)));
  const ox = Math.round(dx), oy = Math.round(dy);
  for (let y = 0; y < scaled.height; y++) {
    const py = oy + y; if (py < 0 || py >= dh) continue;
    for (let x = 0; x < scaled.width; x++) {
      const px = ox + x; if (px < 0 || px >= dw) continue;
      const si = (y * scaled.width + x) * 4;
      const sa = scaled.rgba[si + 3] / 255;
      if (sa <= 0.004) continue;
      const di = (py * dw + px) * 4;
      const inv = 1 - sa;
      dst[di] = clamp255(scaled.rgba[si] * sa + dst[di] * inv);
      dst[di + 1] = clamp255(scaled.rgba[si + 1] * sa + dst[di + 1] * inv);
      dst[di + 2] = clamp255(scaled.rgba[si + 2] * sa + dst[di + 2] * inv);
      dst[di + 3] = 255;
    }
  }
}

const sheet = readSheet(SHEET_IN);
console.log(`Loaded hat sheet: ${sheet.width}x${sheet.height}`);
const cw = Math.floor(sheet.width / 3);
const ch = Math.floor(sheet.height / 3);
const builtHats = {};

for (const hat of HATS) {
  const x0 = hat.col * cw, y0 = hat.row * ch;
  const cellRGBA = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const so = ((y0 + y) * sheet.width + x0) * 4;
    cellRGBA.set(sheet.rgba.subarray(so, so + cw * 4), y * cw * 4);
  }
  const cut = floodCutoutWhite(cellRGBA, cw, ch);
  const tr = trim(cut, cw, ch, 4);
  const maxDim = 96;
  const scale = Math.min(maxDim / tr.width, maxDim / tr.height);
  const out = downsamplePremul(tr, Math.round(tr.width * scale), Math.round(tr.height * scale));
  const fp = path.join(OUT_DIR, `hat_${hat.key}.png`);
  writePNG(fp, out.width, out.height, out.rgba);
  builtHats[hat.key] = out;
  console.log(`  Wrote assets/humans/hats/hat_${hat.key}.png (${out.width}x${out.height})`);
}

// Build 3x diagnostic contact sheet: each hat mounted on the real Style-4 villager frame 0!
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/world_manifest.json'), 'utf8'));
const vDef = manifest.humans.villager;
const walkStrip = parsePNG(fs.readFileSync(path.join(ROOT, vDef.walkStrip)));
const walkTunic = parsePNG(fs.readFileSync(path.join(ROOT, vDef.walkTunic)));
const vcw = Math.floor(walkStrip.width / vDef.frames);
const vch = walkStrip.height;
const anc = vDef.headAnchors.walk[0];

const cols = 3, rows = 3, tileW = 190, tileH = 190;
const sw = cols * tileW, sh = rows * tileH;
const sheetOut = new Uint8ClampedArray(sw * sh * 4);
// Warm sunlit meadow backdrop
for (let i = 0; i < sw * sh * 4; i += 4) {
  sheetOut[i] = 104; sheetOut[i + 1] = 136; sheetOut[i + 2] = 66; sheetOut[i + 3] = 255;
}

for (let idx = 0; idx < HATS.length; idx++) {
  const hat = HATS[idx];
  const r = Math.floor(idx / cols), c = idx % cols;
  const cx = c * tileW + tileW / 2;
  const cy = r * tileH + tileH - 22;

  // Tint villager frame 0 with role's tunicHex
  const rv = parseInt(hat.tunic.slice(1, 3), 16);
  const gv = parseInt(hat.tunic.slice(3, 5), 16);
  const bv = parseInt(hat.tunic.slice(5, 7), 16);
  const vFrame = new Uint8ClampedArray(vcw * vch * 4);
  for (let y = 0; y < vch; y++) {
    for (let x = 0; x < vcw; x++) {
      const si = (y * walkStrip.width + x) * 4;
      const di = (y * vcw + x) * 4;
      const m = walkTunic.rgba[si + 3] / 255;
      if (m > 0.05) {
        const lum = (0.299 * walkStrip.rgba[si] + 0.587 * walkStrip.rgba[si + 1] + 0.114 * walkStrip.rgba[si + 2]) / 145;
        vFrame[di] = clamp255(walkStrip.rgba[si] * (1 - m) + Math.min(255, rv * lum) * m);
        vFrame[di + 1] = clamp255(walkStrip.rgba[si + 1] * (1 - m) + Math.min(255, gv * lum) * m);
        vFrame[di + 2] = clamp255(walkStrip.rgba[si + 2] * (1 - m) + Math.min(255, bv * lum) * m);
      } else {
        vFrame[di] = walkStrip.rgba[si]; vFrame[di + 1] = walkStrip.rgba[si + 1]; vFrame[di + 2] = walkStrip.rgba[si + 2];
      }
      vFrame[di + 3] = walkStrip.rgba[si + 3];
    }
  }

  const drawH = vDef.height * 4.2;
  const drawW = (drawH * vcw) / vch;
  const dx = cx - drawW * vDef.anchorX;
  const dy = cy - drawH * vDef.anchorY;
  blitScaled(sheetOut, sw, sh, { width: vcw, height: vch, rgba: vFrame }, dx, dy, drawW, drawH);

  // Mount hat at exact in-game headAnchor!
  const hi = builtHats[hat.key];
  const hw = hat.width * (drawH / vDef.height);
  const hh = hw * (hi.height / Math.max(1, hi.width));
  const hx = dx + anc.x * drawW - hw * hat.anchorX;
  const hy = dy + anc.y * drawH - hh * hat.anchorY;
  blitScaled(sheetOut, sw, sh, hi, hx, hy, hw, hh);
}

writePNG(VERIFY_PATH, sw, sh, sheetOut);
console.log(`Wrote diagnostic contact sheet: ${VERIFY_PATH}`);
