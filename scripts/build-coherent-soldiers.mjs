#!/usr/bin/env node
// Flagstead — Coherent Style-4 Figurine Soldier Strip Builder
// Slices 1x4 Walk + 1x4 Fight white-background sheets into clean, baseline-aligned,
// defringed PNG animation strips + royal-blue tunic masks + comparison sheet.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets/humans');
const SCRATCH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch';
fs.mkdirSync(SCRATCH, { recursive: true });

const [walkPath, fightArg] = process.argv.slice(2);
const deriveFight = fightArg === '--derive-fight';
if (!walkPath || !fightArg) {
  console.error('Usage: node scripts/build-coherent-soldiers.mjs <walkSheet.jpg> <fightSheet.jpg | --derive-fight>');
  process.exit(1);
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

function readViaSips(inPath) {
  const tmpBmp = `/tmp/flagstead_soldier_${process.pid}_${Date.now()}.bmp`;
  execFileSync('sips', ['-s', 'format', 'bmp', inPath, '--out', tmpBmp], { stdio: 'ignore' });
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
  const rgba = new Uint8Array(W * H * 4);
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
  return { W, H, rgba };
}

// Auto-detect 4 horizontal character clusters on white background so slightly uneven spacing still slices cleanly!
function findFourCells(sheet) {
  const { W, H, rgba } = sheet;
  const colHasInk = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    let cnt = 0;
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4;
      if (Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) < 220) cnt++;
    }
    if (cnt >= 4) colHasInk[x] = 1;
  }
  const segs = [];
  let inSeg = false, s0 = 0;
  for (let x = 0; x < W; x++) {
    if (colHasInk[x] && !inSeg) { inSeg = true; s0 = x; }
    else if (!colHasInk[x] && inSeg) { inSeg = false; if (x - s0 > 20) segs.push([s0, x - 1]); }
  }
  if (inSeg && W - s0 > 20) segs.push([s0, W - 1]);
  // Merge tiny gaps (< 14px) inside a single character
  const merged = [];
  for (const seg of segs) {
    if (merged.length && seg[0] - merged[merged.length - 1][1] < 14) {
      merged[merged.length - 1][1] = seg[1];
    } else merged.push([...seg]);
  }
  if (merged.length === 4) {
    return merged.map(([a, b]) => [Math.max(0, a - 12), Math.min(W - 1, b + 12)]);
  }
  // Fallback: 4 equal quarters
  const cw = Math.floor(W / 4);
  return [0, 1, 2, 3].map((k) => [k * cw, k === 3 ? W - 1 : (k + 1) * cw - 1]);
}

function cutCleanFigure(sheet, x0, x1) {
  const W = x1 - x0 + 1;
  const H = sheet.H;
  const rgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * sheet.W + (x0 + x)) * 4;
      const di = (y * W + x) * 4;
      rgba[di] = sheet.rgba[si];
      rgba[di + 1] = sheet.rgba[si + 1];
      rgba[di + 2] = sheet.rgba[si + 2];
      rgba[di + 3] = 255;
    }
  }
  const isBg = (p) => {
    const i = p * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const minC = Math.min(r, g, b), maxC = Math.max(r, g, b);
    return minC >= 228 && (maxC - minC) <= 22;
  };
  const visited = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0, tail = 0;
  const seed = (x, y) => {
    const p = y * W + x;
    if (!visited[p] && isBg(p)) { visited[p] = 1; q[tail++] = p; }
  };
  for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
  for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }
  while (head < tail) {
    const p = q[head++];
    const x = p % W, y = (p - x) / W;
    if (x > 0 && !visited[p - 1] && isBg(p - 1)) { visited[p - 1] = 1; q[tail++] = p - 1; }
    if (x < W - 1 && !visited[p + 1] && isBg(p + 1)) { visited[p + 1] = 1; q[tail++] = p + 1; }
    if (y > 0 && !visited[p - W] && isBg(p - W)) { visited[p - W] = 1; q[tail++] = p - W; }
    if (y < H - 1 && !visited[p + W] && isBg(p + W)) { visited[p + W] = 1; q[tail++] = p + W; }
  }
  const alpha = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = visited[p] ? 0 : 255;

  // Enclosed pure-white holes (e.g., between legs / arms / shield)
  const isPureWhite = (p) => {
    const i = p * 4;
    const minC = Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
    const maxC = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
    return minC >= 240 && (maxC - minC) <= 10;
  };
  const seenP = new Uint8Array(W * H);
  for (let st = 0; st < W * H; st++) {
    if (!alpha[st] || seenP[st] || !isPureWhite(st)) continue;
    let ph = 0, pt = 0;
    seenP[st] = 1; q[pt++] = st;
    let sMin = 0, sDiff = 0;
    while (ph < pt) {
      const p = q[ph++];
      const i = p * 4;
      sMin += Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
      sDiff += Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) - Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
      const x = p % W, y = (p - x) / W;
      if (x > 0 && alpha[p - 1] && !seenP[p - 1] && isPureWhite(p - 1)) { seenP[p - 1] = 1; q[pt++] = p - 1; }
      if (x < W - 1 && alpha[p + 1] && !seenP[p + 1] && isPureWhite(p + 1)) { seenP[p + 1] = 1; q[pt++] = p + 1; }
      if (y > 0 && alpha[p - W] && !seenP[p - W] && isPureWhite(p - W)) { seenP[p - W] = 1; q[pt++] = p - W; }
      if (y < H - 1 && alpha[p + W] && !seenP[p + W] && isPureWhite(p + W)) { seenP[p + W] = 1; q[pt++] = p + W; }
    }
    if (pt >= 8 && sMin / pt >= 246 && sDiff / pt <= 6) {
      for (let k = 0; k < pt; k++) alpha[q[k]] = 0;
    }
  }

  // 2-pass anti-aliased edge white-halo decontamination
  let curA = alpha;
  for (let pass = 0; pass < 2; pass++) {
    const nextA = new Uint8Array(curA);
    const th = pass === 0 ? 190 : 210;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (!curA[p]) continue;
        if (curA[p - 1] && curA[p + 1] && curA[p - W] && curA[p + W]) continue;
        const i = p * 4;
        const minC = Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
        const maxC = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
        const lum = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3;
        if (minC > th && (maxC - minC) < 28) {
          const aNew = Math.max(0, Math.min(255, Math.round((245 - lum) * 4.4)));
          nextA[p] = Math.min(nextA[p], aNew);
          if (aNew > 0 && aNew < 255) {
            const f = aNew / 255;
            rgba[i] = Math.max(0, Math.min(255, Math.round((rgba[i] - 255 * (1 - f)) / f)));
            rgba[i + 1] = Math.max(0, Math.min(255, Math.round((rgba[i + 1] - 255 * (1 - f)) / f)));
            rgba[i + 2] = Math.max(0, Math.min(255, Math.round((rgba[i + 2] - 255 * (1 - f)) / f)));
          }
        }
      }
    }
    curA = nextA;
  }
  for (let p = 0; p < W * H; p++) {
    rgba[p * 4 + 3] = curA[p];
    if (!curA[p]) { rgba[p * 4] = rgba[p * 4 + 1] = rgba[p * 4 + 2] = 0; }
  }

  // Tight bounds for height normalization & boot-baseline alignment
  let minX = W, minY = H, maxX = -1, maxY = -1, sumX = 0, cnt = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (rgba[(y * W + x) * 4 + 3] > 32) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        // Weight torso/helmet center (exclude sword tip jutting out)
        if (y < H * 0.65) { sumX += x; cnt++; }
      }
    }
  }
  const tW = maxX - minX + 1, tH = maxY - minY + 1;
  const trimmed = new Uint8Array(tW * tH * 4);
  for (let y = 0; y < tH; y++) {
    for (let x = 0; x < tW; x++) {
      const si = ((minY + y) * W + (minX + x)) * 4;
      const di = (y * tW + x) * 4;
      trimmed[di] = rgba[si]; trimmed[di + 1] = rgba[si + 1]; trimmed[di + 2] = rgba[si + 2]; trimmed[di + 3] = rgba[si + 3];
    }
  }
  return { w: tW, h: tH, rgba: trimmed, bodyCx: cnt ? (sumX / cnt) - minX : tW * 0.5 };
}

function placeIntoCell(fig, cellW, cellH, targetFigH, dyPx = 0) {
  const sc = targetFigH / fig.h;
  const dw = Math.round(fig.w * sc);
  const dh = Math.round(fig.h * sc);
  const scaled = new Uint8Array(dw * dh * 4);
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = dy / sc, sy1 = (dy + 1) / sc;
    const iy0 = Math.floor(sy0), iy1 = Math.min(fig.h - 1, Math.ceil(sy1) - 1);
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = dx / sc, sx1 = (dx + 1) / sc;
      const ix0 = Math.floor(sx0), ix1 = Math.min(fig.w - 1, Math.ceil(sx1) - 1);
      let sr = 0, sg = 0, sb = 0, sa = 0, wt = 0;
      for (let iy = iy0; iy <= iy1; iy++) {
        const wy = Math.min(iy + 1, sy1) - Math.max(iy, sy0);
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = Math.min(ix + 1, sx1) - Math.max(ix, sx0);
          const w = wx * wy;
          const si = (iy * fig.w + ix) * 4;
          const a = fig.rgba[si + 3] / 255;
          sr += fig.rgba[si] * a * w; sg += fig.rgba[si + 1] * a * w; sb += fig.rgba[si + 2] * a * w;
          sa += a * w; wt += w;
        }
      }
      const di = (dy * dw + dx) * 4;
      const oa = sa / Math.max(1e-6, wt);
      if (oa > 1e-4) {
        scaled[di] = Math.min(255, Math.round(sr / sa));
        scaled[di + 1] = Math.min(255, Math.round(sg / sa));
        scaled[di + 2] = Math.min(255, Math.round(sb / sa));
        scaled[di + 3] = Math.min(255, Math.round(oa * 255));
      }
    }
  }
  const cell = new Uint8Array(cellW * cellH * 4);
  const footY = Math.round(cellH * 0.922) + dyPx;
  const ox = Math.round(cellW * 0.48 - fig.bodyCx * sc);
  const oy = footY - dh;
  for (let y = 0; y < dh; y++) {
    const ty = oy + y;
    if (ty < 0 || ty >= cellH) continue;
    for (let x = 0; x < dw; x++) {
      const tx = ox + x;
      if (tx < 0 || tx >= cellW) continue;
      const si = (y * dw + x) * 4;
      if (scaled[si + 3] === 0) continue;
      const di = (ty * cellW + tx) * 4;
      cell[di] = scaled[si]; cell[di + 1] = scaled[si + 1]; cell[di + 2] = scaled[si + 2]; cell[di + 3] = scaled[si + 3];
    }
  }
  return cell;
}

function buildStripAndMask(cells, cellW, cellH) {
  const fc = cells.length;
  const sw = cellW * fc;
  const strip = new Uint8Array(sw * cellH * 4);
  const mask = new Uint8Array(sw * cellH * 4);
  for (let f = 0; f < fc; f++) {
    const src = cells[f];
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        const si = (y * cellW + x) * 4;
        const di = (y * sw + f * cellW + x) * 4;
        const r = src[si], g = src[si + 1], b = src[si + 2], a = src[si + 3];
        strip[di] = r; strip[di + 1] = g; strip[di + 2] = b; strip[di + 3] = a;
        // Detect royal-blue tunic/tabard cloth cleanly (recolored to Red for AI team!)
        if (a > 24 && b > 75 && r < b - 18 && g < b - 6 && (b - r) > 30) {
          const lum = Math.min(255, Math.round(r * 0.25 + g * 0.40 + b * 0.85));
          mask[di] = mask[di + 1] = mask[di + 2] = lum;
          mask[di + 3] = a;
        }
      }
    }
  }
  return { w: sw, h: cellH, strip, mask };
}

function tintPreview(strip, mask, w, h, hex) {
  const out = new Uint8Array(strip);
  const tr = parseInt(hex.slice(1, 3), 16), tg = parseInt(hex.slice(3, 5), 16), tb = parseInt(hex.slice(5, 7), 16);
  for (let i = 0; i < out.length; i += 4) {
    const ma = mask[i + 3];
    if (!ma || !out[i + 3]) continue;
    const wg = ma / 255;
    const sh = mask[i] / 180;
    out[i] = Math.round(out[i] * (1 - wg) + Math.min(255, tr * sh) * wg);
    out[i + 1] = Math.round(out[i + 1] * (1 - wg) + Math.min(255, tg * sh) * wg);
    out[i + 2] = Math.round(out[i + 2] * (1 - wg) + Math.min(255, tb * sh) * wg);
  }
  return out;
}

function sampleBilinear(src, w, h, x, y) {
  if (x < -1 || x >= w || y < -1 || y >= h) return [0, 0, 0, 0];
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  let r = 0, g = 0, b = 0, a = 0;
  for (let j = 0; j < 2; j++) {
    const yy = y0 + j;
    if (yy < 0 || yy >= h) continue;
    const wy = j === 0 ? (1 - fy) : fy;
    for (let i = 0; i < 2; i++) {
      const xx = x0 + i;
      if (xx < 0 || xx >= w) continue;
      const wx = i === 0 ? (1 - fx) : fx;
      const wt = wx * wy;
      const si = (yy * w + xx) * 4;
      const sa = src[si + 3] / 255;
      r += src[si] * sa * wt;
      g += src[si + 1] * sa * wt;
      b += src[si + 2] * sa * wt;
      a += sa * wt;
    }
  }
  if (a < 1e-4) return [0, 0, 0, 0];
  return [r / a, g / a, b / a, a * 255];
}

function transformCell(src, cellW, cellH, { angleDeg = 0, dx = 0, dy = 0, scaleX = 1, scaleY = 1, pivotX = 0.48, pivotY = 0.90 } = {}) {
  const out = new Uint8Array(cellW * cellH * 4);
  const px = cellW * pivotX;
  const py = cellH * pivotY;
  const rad = -angleDeg * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const tx = x - px - dx;
      const ty = y - py - dy;
      const rx = (tx * cos - ty * sin) / scaleX;
      const ry = (tx * sin + ty * cos) / scaleY;
      const [r, g, b, a] = sampleBilinear(src, cellW, cellH, px + rx, py + ry);
      if (a < 4) continue;
      const di = (y * cellW + x) * 4;
      out[di] = Math.min(255, Math.round(r));
      out[di + 1] = Math.min(255, Math.round(g));
      out[di + 2] = Math.min(255, Math.round(b));
      out[di + 3] = Math.min(255, Math.round(a));
    }
  }
  return out;
}

// Smooth crisp curved steel slash crescent (for derived strike frames)
function compositeSlashArc(cell, cellW, cellH, { cx, cy, rx, ry, a0, a1, thickness = 11, alpha = 0.92, phase = 0 }) {
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const dist = Math.hypot(nx, ny);
      if (dist < 0.65 || dist > 1.25) continue;
      const ang = Math.atan2(ny, nx);
      // Normalize angle into [a0, a1]
      if (ang < a0 || ang > a1) continue;
      const t = (ang - a0) / (a1 - a0); // 0 tail -> 1 leading edge
      const taper = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * Math.pow(t, 0.55);
      const localHalfW = (thickness / rx) * 0.5 * (0.28 + 0.92 * taper);
      const radialErr = Math.abs(dist - 1.0);
      if (radialErr > localHalfW) continue;
      const edge = 1 - radialErr / localHalfW;
      const sa = Math.max(0, Math.min(1, edge * 1.65)) * (0.35 + 0.65 * t) * alpha;
      if (sa < 0.02) continue;
      // Crisp bright neutral-silver inner core + cool pale edge (won't match royal-blue tunic mask!)
      const core = Math.pow(edge, 1.35) * (0.65 + 0.35 * t);
      const sr = Math.min(255, Math.round(218 + 37 * core + (phase ? 8 : 0)));
      const sg = Math.min(255, Math.round(224 + 31 * core + (phase ? 6 : 0)));
      const sb = Math.min(255, Math.round(232 + 23 * core));
      const di = (y * cellW + x) * 4;
      const da = cell[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA < 1e-4) continue;
      cell[di] = Math.min(255, Math.round((sr * sa + cell[di] * da * (1 - sa)) / outA));
      cell[di + 1] = Math.min(255, Math.round((sg * sa + cell[di + 1] * da * (1 - sa)) / outA));
      cell[di + 2] = Math.min(255, Math.round((sb * sa + cell[di + 2] * da * (1 - sa)) / outA));
      cell[di + 3] = Math.min(255, Math.round(outA * 255));
    }
  }
}

const CELL_W = 148;
const CELL_H = 160;
const TARGET_H = 136;

console.log('Slicing Walk sheet...');
const walkSheet = readViaSips(walkPath);
const walkBounds = findFourCells(walkSheet);
console.log('  Walk cell X ranges:', walkBounds);
const walkFigs = walkBounds.map(([a, b]) => cutCleanFigure(walkSheet, a, b));

let fightFigs = null;
if (!deriveFight) {
  console.log('Slicing Fight sheet...');
  const fightSheet = readViaSips(fightArg);
  const fightBounds = findFourCells(fightSheet);
  console.log('  Fight cell X ranges:', fightBounds);
  fightFigs = fightBounds.map(([a, b]) => cutCleanFigure(fightSheet, a, b));
} else {
  console.log('Deriving dynamic 8-frame melee sword-swing choreography from Style-4 walk sheet...');
}

// 8 smooth walk frames with subtle passing-stride lift
const walkCells = [
  placeIntoCell(walkFigs[0], CELL_W, CELL_H, TARGET_H, 0),
  placeIntoCell(walkFigs[0], CELL_W, CELL_H, TARGET_H, -1),
  placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, -2),
  placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, -1),
  placeIntoCell(walkFigs[2], CELL_W, CELL_H, TARGET_H, 0),
  placeIntoCell(walkFigs[2], CELL_W, CELL_H, TARGET_H, -1),
  placeIntoCell(walkFigs[3], CELL_W, CELL_H, TARGET_H, -2),
  placeIntoCell(walkFigs[3], CELL_W, CELL_H, TARGET_H, -1),
];
const walkPack = buildStripAndMask(walkCells, CELL_W, CELL_H);
writePNG(path.join(OUT_DIR, 'soldier_walk_strip.png'), walkPack.w, walkPack.h, walkPack.strip);
writePNG(path.join(OUT_DIR, 'soldier_walk_tunic.png'), walkPack.w, walkPack.h, walkPack.mask);

// Standing hero PNG
writePNG(path.join(OUT_DIR, 'soldier.png'), CELL_W, CELL_H, placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, 0));

// 6 smooth alert idle frames (gentle breathing rhythm)
const idleBaseA = deriveFight ? placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, 0) : placeIntoCell(fightFigs[0], CELL_W, CELL_H, TARGET_H, 0);
const idleBaseB = placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, 0);
const idleCells = [0, -1, -2, -2, -1, 0].map((dy, idx) =>
  deriveFight
    ? transformCell(idx % 2 === 0 ? idleBaseA : idleBaseB, CELL_W, CELL_H, { angleDeg: idx === 2 || idx === 3 ? 1.5 : 0, dy, scaleY: idx === 2 || idx === 3 ? 1.015 : 1.0 })
    : placeIntoCell(idx % 2 === 0 ? fightFigs[0] : walkFigs[1], CELL_W, CELL_H, TARGET_H, dy)
);
const idlePack = buildStripAndMask(idleCells, CELL_W, CELL_H);
writePNG(path.join(OUT_DIR, 'soldier_idle_strip.png'), idlePack.w, idlePack.h, idlePack.strip);
writePNG(path.join(OUT_DIR, 'soldier_idle_tunic.png'), idlePack.w, idlePack.h, idlePack.mask);

// 8 smooth fight frames peaking at frames 3–4 (synced to clash sparks!)
let fightCells;
if (deriveFight) {
  const fGuard = placeIntoCell(walkFigs[0], CELL_W, CELL_H, TARGET_H, 0);
  const fBrace = placeIntoCell(walkFigs[1], CELL_W, CELL_H, TARGET_H, 0);
  const fLunge = placeIntoCell(walkFigs[2], CELL_W, CELL_H, TARGET_H, 0);
  const fStep  = placeIntoCell(walkFigs[3], CELL_W, CELL_H, TARGET_H, 0);
  const slashPeak = transformCell(fLunge, CELL_W, CELL_H, { angleDeg: 13.5, dx: 9, dy: 2, scaleX: 1.03, scaleY: 0.96 });
  compositeSlashArc(slashPeak, CELL_W, CELL_H, { cx: 98, cy: 86, rx: 40, ry: 48, a0: -0.95, a1: 0.68, thickness: 11, alpha: 0.94, phase: 0 });
  const slashFollow = transformCell(fLunge, CELL_W, CELL_H, { angleDeg: 16.5, dx: 11, dy: 4, scaleX: 1.04, scaleY: 0.94 });
  compositeSlashArc(slashFollow, CELL_W, CELL_H, { cx: 100, cy: 92, rx: 41, ry: 46, a0: -0.45, a1: 0.98, thickness: 8, alpha: 0.80, phase: 1 });
  const slashFade = transformCell(fStep, CELL_W, CELL_H, { angleDeg: 9.0, dx: 6, dy: 3, scaleY: 0.95 });
  compositeSlashArc(slashFade, CELL_W, CELL_H, { cx: 98, cy: 97, rx: 38, ry: 40, a0: 0.18, a1: 1.12, thickness: 4.5, alpha: 0.42, phase: 1 });

  fightCells = [
    transformCell(fGuard, CELL_W, CELL_H, { angleDeg: 3, dx: -1, dy: 2, scaleY: 0.96 }),              // 0: Crouch guard
    transformCell(fBrace, CELL_W, CELL_H, { angleDeg: -9.5, dx: -7, dy: 1, scaleX: 0.98, scaleY: 1.01 }), // 1: Coil back
    transformCell(fBrace, CELL_W, CELL_H, { angleDeg: -14, dx: -9, dy: -2, scaleX: 0.97, scaleY: 1.04 }), // 2: High wind-up
    slashPeak,                                                                                        // 3: Peak slash strike!
    slashFollow,                                                                                      // 4: Heavy follow-through!
    slashFade,                                                                                        // 5: Swing trail dissipates
    transformCell(fGuard, CELL_W, CELL_H, { angleDeg: 5.5, dx: 2, dy: 2, scaleY: 0.97 }),              // 6: Recover step
    transformCell(fGuard, CELL_W, CELL_H, { angleDeg: 2.0, dx: 0, dy: 1, scaleY: 0.98 }),              // 7: Guard reset
  ];
} else {
  fightCells = [
    placeIntoCell(fightFigs[0], CELL_W, CELL_H, TARGET_H, 0),
    placeIntoCell(fightFigs[1], CELL_W, CELL_H, TARGET_H, -1),
    placeIntoCell(fightFigs[1], CELL_W, CELL_H, TARGET_H, -2),
    placeIntoCell(fightFigs[2], CELL_W, CELL_H, TARGET_H, 0),
    placeIntoCell(fightFigs[2], CELL_W, CELL_H, TARGET_H, 1),
    placeIntoCell(fightFigs[3], CELL_W, CELL_H, TARGET_H, 0),
    placeIntoCell(fightFigs[3], CELL_W, CELL_H, TARGET_H, -1),
    placeIntoCell(fightFigs[0], CELL_W, CELL_H, TARGET_H, 0),
  ];
}
const fightPack = buildStripAndMask(fightCells, CELL_W, CELL_H);
writePNG(path.join(OUT_DIR, 'soldier_fight_strip.png'), fightPack.w, fightPack.h, fightPack.strip);
writePNG(path.join(OUT_DIR, 'soldier_fight_tunic.png'), fightPack.w, fightPack.h, fightPack.mask);

// Diagnostic comparison sheet: Villager | Blue Soldier Walk | Red Soldier Walk | Blue Soldier Fight (4 poses)
const grass = parsePNG(fs.readFileSync(path.join(ROOT, 'assets/terrain/grass.png')));
const villager = parsePNG(fs.readFileSync(path.join(OUT_DIR, 'villager_walk_strip.png')));
const redWalkStrip = tintPreview(walkPack.strip, walkPack.mask, walkPack.w, walkPack.h, '#cc3030');

const vCellW = Math.floor(villager.width / 8);
const cols = 4, rows = 3;
const cw = 160, ch = 172;
const cW = cw * cols, cH = ch * rows;
const comp = new Uint8Array(cW * cH * 4);
for (let y = 0; y < cH; y++) {
  for (let x = 0; x < cW; x++) {
    const gi = ((y % grass.height) * grass.width + (x % grass.width)) * 4;
    const di = (y * cW + x) * 4;
    comp[di] = grass.rgba[gi]; comp[di + 1] = grass.rgba[gi + 1]; comp[di + 2] = grass.rgba[gi + 2]; comp[di + 3] = 255;
  }
}
const blitCell = (src, sw, sh, sx0, cwSrc, col, row) => {
  const ox = col * cw + Math.floor((cw - cwSrc) / 2);
  const oy = row * ch + Math.floor((ch - sh) / 2);
  for (let y = 0; y < sh; y++) {
    const dy = oy + y; if (dy < 0 || dy >= cH) continue;
    for (let x = 0; x < cwSrc; x++) {
      const dx = ox + x; if (dx < 0 || dx >= cW) continue;
      const si = (y * sw + sx0 + x) * 4;
      const a = src[si + 3] / 255;
      if (a < 0.01) continue;
      const di = (dy * cW + dx) * 4;
      comp[di] = Math.round(src[si] * a + comp[di] * (1 - a));
      comp[di + 1] = Math.round(src[si + 1] * a + comp[di + 1] * (1 - a));
      comp[di + 2] = Math.round(src[si + 2] * a + comp[di + 2] * (1 - a));
    }
  }
};
// Row 0: Villager + 3 Blue Soldier walk frames
blitCell(villager.rgba, villager.width, villager.height, 0, vCellW, 0, 0);
blitCell(walkPack.strip, walkPack.w, walkPack.h, 0 * CELL_W, CELL_W, 1, 0);
blitCell(walkPack.strip, walkPack.w, walkPack.h, 2 * CELL_W, CELL_W, 2, 0);
blitCell(walkPack.strip, walkPack.w, walkPack.h, 4 * CELL_W, CELL_W, 3, 0);
// Row 1: Red AI Soldier Walk (4 stride frames)
blitCell(redWalkStrip, walkPack.w, walkPack.h, 0 * CELL_W, CELL_W, 0, 1);
blitCell(redWalkStrip, walkPack.w, walkPack.h, 2 * CELL_W, CELL_W, 1, 1);
blitCell(redWalkStrip, walkPack.w, walkPack.h, 4 * CELL_W, CELL_W, 2, 1);
blitCell(redWalkStrip, walkPack.w, walkPack.h, 6 * CELL_W, CELL_W, 3, 1);
// Row 2: Blue Soldier Fight (Guard, Windup, Slash Lunge, Recover)
blitCell(fightPack.strip, fightPack.w, fightPack.h, 0 * CELL_W, CELL_W, 0, 2);
blitCell(fightPack.strip, fightPack.w, fightPack.h, 2 * CELL_W, CELL_W, 1, 2);
blitCell(fightPack.strip, fightPack.w, fightPack.h, 3 * CELL_W, CELL_W, 2, 2);
blitCell(fightPack.strip, fightPack.w, fightPack.h, 5 * CELL_W, CELL_W, 3, 2);

const verifyPath = path.join(SCRATCH, 'soldier_coherence_verify.png');
writePNG(verifyPath, cW, cH, comp);
console.log(`Wrote soldier strips & comparison sheet: ${verifyPath}`);
