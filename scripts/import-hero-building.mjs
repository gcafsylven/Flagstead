#!/usr/bin/env node
// Single-hero 3D PBR building cutout & HQ style comparison generator for Flagstead.
// Usage:
//   node scripts/import-hero-building.mjs <inputPath> <buildingType> [--flipX] [--smokeTopPct=0.18]
//   node scripts/import-hero-building.mjs --compare

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRATCH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch';
fs.mkdirSync(SCRATCH, { recursive: true });

// ---------------------------------------------------------------------------
// PNG Writer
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

function readImageViaSips(inPath) {
  const tmpBmp = `/tmp/flagstead_hero_${process.pid}_${Date.now()}.bmp`;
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

function cutAndCleanHero(img, opts = {}) {
  const { W, H } = img;
  const rgba = new Uint8Array(img.rgba);

  const isBg = (p) => {
    const i = p * 4;
    if (rgba[i + 3] < 20) return true;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (minC >= 228 && (maxC - minC) <= 22) return true;
    if (opts.smokeTopPct) {
      const y = (p - (p % W)) / W;
      if (y < H * opts.smokeTopPct && minC >= 184 && (maxC - minC) <= 14) return true;
    }
    return false;
  };

  const isPureWhitePocket = (p) => {
    const i = p * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC >= 238 && (maxC - minC) <= 10;
  };

  // 1. Flood-fill exterior white background from all 4 edges
  const visited = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const seed = (x, y) => {
    const p = y * W + x;
    if (!visited[p] && isBg(p)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
  for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }
  while (head < tail) {
    const p = queue[head++];
    const x = p % W, y = (p - x) / W;
    if (x > 0 && !visited[p - 1] && isBg(p - 1)) { visited[p - 1] = 1; queue[tail++] = p - 1; }
    if (x < W - 1 && !visited[p + 1] && isBg(p + 1)) { visited[p + 1] = 1; queue[tail++] = p + 1; }
    if (y > 0 && !visited[p - W] && isBg(p - W)) { visited[p - W] = 1; queue[tail++] = p - W; }
    if (y < H - 1 && !visited[p + W] && isBg(p + W)) { visited[p + W] = 1; queue[tail++] = p + W; }
  }

  const alpha = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = visited[p] ? 0 : rgba[p * 4 + 3];

  // 2. Clean strictly pure-white enclosed holes (safe against cream plaster & glowing windows)
  const seenPocket = new Uint8Array(W * H);
  const pq = new Int32Array(W * H);
  for (let start = 0; start < W * H; start++) {
    if (alpha[start] === 0 || seenPocket[start] || !isPureWhitePocket(start)) continue;
    let ph = 0, pt = 0;
    seenPocket[start] = 1;
    pq[pt++] = start;
    let sumR = 0, sumG = 0, sumB = 0;
    while (ph < pt) {
      const p = pq[ph++];
      const i = p * 4;
      sumR += rgba[i]; sumG += rgba[i + 1]; sumB += rgba[i + 2];
      const x = p % W, y = (p - x) / W;
      if (x > 0 && alpha[p - 1] && !seenPocket[p - 1] && isPureWhitePocket(p - 1)) { seenPocket[p - 1] = 1; pq[pt++] = p - 1; }
      if (x < W - 1 && alpha[p + 1] && !seenPocket[p + 1] && isPureWhitePocket(p + 1)) { seenPocket[p + 1] = 1; pq[pt++] = p + 1; }
      if (y > 0 && alpha[p - W] && !seenPocket[p - W] && isPureWhitePocket(p - W)) { seenPocket[p - W] = 1; pq[pt++] = p - W; }
      if (y < H - 1 && alpha[p + W] && !seenPocket[p + W] && isPureWhitePocket(p + W)) { seenPocket[p + W] = 1; pq[pt++] = p + W; }
    }
    const avgMin = Math.min(sumR, sumG, sumB) / pt;
    const avgMax = Math.max(sumR, sumG, sumB) / pt;
    if (pt >= 8 && avgMin >= 245 && (avgMax - avgMin) <= 6) {
      for (let k = 0; k < pt; k++) alpha[pq[k]] = 0;
    }
  }

  // 3. Drop tiny disconnected specks (< 80px) outside main hero silhouette
  const compSeen = new Int32Array(W * H);
  let cid = 0;
  for (let start = 0; start < W * H; start++) {
    if (alpha[start] === 0 || compSeen[start]) continue;
    cid++;
    let ch = 0, ct = 0;
    compSeen[start] = cid;
    pq[ct++] = start;
    while (ch < ct) {
      const p = pq[ch++];
      const x = p % W, y = (p - x) / W;
      if (x > 0 && alpha[p - 1] && !compSeen[p - 1]) { compSeen[p - 1] = cid; pq[ct++] = p - 1; }
      if (x < W - 1 && alpha[p + 1] && !compSeen[p + 1]) { compSeen[p + 1] = cid; pq[ct++] = p + 1; }
      if (y > 0 && alpha[p - W] && !compSeen[p - W]) { compSeen[p - W] = cid; pq[ct++] = p - W; }
      if (y < H - 1 && alpha[p + W] && !compSeen[p + W]) { compSeen[p + W] = cid; pq[ct++] = p + W; }
    }
    if (ct < 80) {
      for (let k = 0; k < ct; k++) alpha[pq[k]] = 0;
    }
  }

  // 4. Smooth 2-pass anti-aliased edge white-halo decontamination (zero white rim on 3D lighting!)
  let curAlpha = alpha;
  for (let pass = 0; pass < 2; pass++) {
    const nextAlpha = new Uint8Array(curAlpha);
    const lumThresh = pass === 0 ? 190 : 212;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x;
        if (curAlpha[p] === 0) continue;
        let nearBg = false;
        if (curAlpha[p - 1] === 0 || curAlpha[p + 1] === 0 || curAlpha[p - W] === 0 || curAlpha[p + W] === 0) nearBg = true;
        if (!nearBg) continue;
        const i = p * 4;
        const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        if (minC > lumThresh && (maxC - minC) < 28) {
          const aNew = Math.max(0, Math.min(255, Math.round((246 - lum) * 4.5)));
          nextAlpha[p] = Math.min(nextAlpha[p], aNew);
          if (aNew > 0 && aNew < 255) {
            const f = aNew / 255;
            rgba[i] = Math.max(0, Math.min(255, Math.round((r - 255 * (1 - f)) / f)));
            rgba[i + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * (1 - f)) / f)));
            rgba[i + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * (1 - f)) / f)));
          }
        }
      }
    }
    curAlpha = nextAlpha;
  }

  for (let p = 0; p < W * H; p++) {
    rgba[p * 4 + 3] = curAlpha[p];
    if (curAlpha[p] === 0) {
      rgba[p * 4] = 0; rgba[p * 4 + 1] = 0; rgba[p * 4 + 2] = 0;
    }
  }

  // 5. Tight trim (+4px padding) with optional flipX
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (rgba[(y * W + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) throw new Error('Empty hero cutout');
  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(W - 1, maxX + pad);
  maxY = Math.min(H - 1, maxY + pad);
  const tW = maxX - minX + 1;
  const tH = maxY - minY + 1;
  const trimmed = new Uint8Array(tW * tH * 4);
  for (let y = 0; y < tH; y++) {
    for (let x = 0; x < tW; x++) {
      const sx = opts.flipX ? (maxX - x) : (minX + x);
      const si = ((minY + y) * W + sx) * 4;
      const di = (y * tW + x) * 4;
      trimmed[di] = rgba[si];
      trimmed[di + 1] = rgba[si + 1];
      trimmed[di + 2] = rgba[si + 2];
      trimmed[di + 3] = rgba[si + 3];
    }
  }

  // 6. Premultiplied-alpha area-average downsample to maxDim = 512
  const maxDim = opts.maxDim || 512;
  const scale = Math.min(1, maxDim / Math.max(tW, tH));
  const outW = Math.max(1, Math.round(tW * scale));
  const outH = Math.max(1, Math.round(tH * scale));
  const out = new Uint8Array(outW * outH * 4);
  for (let dy = 0; dy < outH; dy++) {
    const sy0 = (dy * tH) / outH;
    const sy1 = ((dy + 1) * tH) / outH;
    for (let dx = 0; dx < outW; dx++) {
      const sx0 = (dx * tW) / outW;
      const sx1 = ((dx + 1) * tW) / outW;
      let sr = 0, sg = 0, sb = 0, sa = 0, wt = 0;
      const iy0 = Math.floor(sy0), iy1 = Math.min(tH - 1, Math.ceil(sy1) - 1);
      const ix0 = Math.floor(sx0), ix1 = Math.min(tW - 1, Math.ceil(sx1) - 1);
      for (let iy = iy0; iy <= iy1; iy++) {
        const wy = Math.min(iy + 1, sy1) - Math.max(iy, sy0);
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = Math.min(ix + 1, sx1) - Math.max(ix, sx0);
          const w = wx * wy;
          const si = (iy * tW + ix) * 4;
          const a = trimmed[si + 3] / 255;
          sr += trimmed[si] * a * w;
          sg += trimmed[si + 1] * a * w;
          sb += trimmed[si + 2] * a * w;
          sa += a * w;
          wt += w;
        }
      }
      const di = (dy * outW + dx) * 4;
      const oa = sa / Math.max(1e-6, wt);
      if (oa > 1e-4) {
        out[di] = Math.min(255, Math.round(sr / sa));
        out[di + 1] = Math.min(255, Math.round(sg / sa));
        out[di + 2] = Math.min(255, Math.round(sb / sa));
        out[di + 3] = Math.min(255, Math.round(oa * 255));
      }
    }
  }
  return { w: outW, h: outH, rgba: out };
}

function buildComparisonSheet() {
  const order = [
    'headquarters', 'mill', 'sawmill', 'well',
    'woodcutter', 'forester', 'quarry', 'fishery',
    'hunter', 'barbecue', 'house', 'barracks',
    'bakery', 'brewery', 'slaughterhouse', 'metalworks',
    'smelter', 'armory', 'mint', 'school',
  ];
  const grass = readImageViaSips(path.join(ROOT, 'assets/terrain/grass.png'));
  const cols = 4;
  const rows = Math.ceil(order.length / cols);
  const cell = 240;
  const cW = cols * cell;
  const cH = rows * cell;
  const comp = new Uint8Array(cW * cH * 4);
  for (let y = 0; y < cH; y++) {
    for (let x = 0; x < cW; x++) {
      const si = ((y % grass.H) * grass.W + (x % grass.W)) * 4;
      const di = (y * cW + x) * 4;
      comp[di] = grass.rgba[si];
      comp[di + 1] = grass.rgba[si + 1];
      comp[di + 2] = grass.rgba[si + 2];
      comp[di + 3] = 255;
    }
  }
  for (let idx = 0; idx < order.length; idx++) {
    const type = order[idx];
    const fp = path.join(ROOT, `assets/buildings/${type}/base.png`);
    if (!fs.existsSync(fp)) continue;
    const spr = readImageViaSips(fp);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const maxS = cell - 24;
    const sc = Math.min(1, maxS / Math.max(spr.W, spr.H));
    const dw = Math.round(spr.W * sc);
    const dh = Math.round(spr.H * sc);
    const ox = col * cell + Math.floor((cell - dw) / 2);
    const oy = row * cell + Math.floor((cell - dh) / 2);
    for (let y = 0; y < dh; y++) {
      const sy = Math.min(spr.H - 1, Math.floor((y / dh) * spr.H));
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(spr.W - 1, Math.floor((x / dw) * spr.W));
        const si = (sy * spr.W + sx) * 4;
        const a = spr.rgba[si + 3] / 255;
        if (a < 0.01) continue;
        const di = ((oy + y) * cW + (ox + x)) * 4;
        comp[di] = Math.round(spr.rgba[si] * a + comp[di] * (1 - a));
        comp[di + 1] = Math.round(spr.rgba[si + 1] * a + comp[di + 1] * (1 - a));
        comp[di + 2] = Math.round(spr.rgba[si + 2] * a + comp[di + 2] * (1 - a));
      }
    }
  }
  const outPath = path.join(SCRATCH, 'hq_style_comparison.png');
  writePNG(outPath, cW, cH, comp);
  console.log(`Wrote HQ comparison sheet: ${outPath}`);
}

const args = process.argv.slice(2);
if (args[0] === '--compare') {
  buildComparisonSheet();
  process.exit(0);
}
const [inPath, bldType, ...flags] = args;
if (!inPath || !bldType) {
  console.error('Usage: node scripts/import-hero-building.mjs <inputPath> <buildingType> [--flipX] [--smokeTopPct=0.18]');
  process.exit(1);
}
const opts = { flipX: false, smokeTopPct: 0, maxDim: 512 };
for (const f of flags) {
  if (f === '--flipX') opts.flipX = true;
  else if (f.startsWith('--smokeTopPct=')) opts.smokeTopPct = Number(f.split('=')[1]) || 0;
}
const raw = readImageViaSips(inPath);
const hero = cutAndCleanHero(raw, opts);
const outPath = path.join(ROOT, `assets/buildings/${bldType}/base.png`);
writePNG(outPath, hero.w, hero.h, hero.rgba);
console.log(`Wrote assets/buildings/${bldType}/base.png (${hero.w}x${hero.h}${opts.flipX ? ', flipped' : ''})`);
