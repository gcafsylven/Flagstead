#!/usr/bin/env node
// Pure-Node generator for area-preserving Rigid Articulated Bough-Cluster tree wind strips.
// Zero sine-wave bubble warping: every branch/tier/frond rotates rigidly (det = 1) around
// its trunk joint while trunks & roots stay 100% locked with shadowed inner-canopy backing.

import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets/world_manifest.json');
const FRAMES = 12;
const PAD_X = 8;
const PAD_TOP = 6;

const TREES = [
  { key: 'tree_oak', kind: 'broadleaf' },
  { key: 'tree_birch', kind: 'broadleaf' },
  { key: 'tree_autumn', kind: 'broadleaf' },
  { key: 'tree_pine', kind: 'conifer' },
  { key: 'tree_palm', kind: 'palm' },
];

// ---------------------------------------------------------------------------
// PNG Helpers
// ---------------------------------------------------------------------------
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
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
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
function chunk(type, data) {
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
    chunk('IHDR', ih),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const DEG2RAD = Math.PI / 180;

// Crisp premultiplied Catmull-Rom bicubic sampler
function cubicWeight(x) {
  const a = -0.5;
  const t = Math.abs(x);
  if (t <= 1) return (a + 2) * t * t * t - (a + 3) * t * t + 1;
  if (t < 2) return a * t * t * t - 5 * a * t * t + 8 * a * t - 4 * a;
  return 0;
}
function samplePremulBicubic(img, fx, fy) {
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

function blendPixel(dst, idx, r, g, b, a) {
  if (a <= 0.003) return;
  const da = dst[idx + 3] / 255;
  const outA = a + da * (1 - a);
  if (outA <= 0.003) return;
  dst[idx] = clamp255((r * a + dst[idx] * da * (1 - a)) / outA);
  dst[idx + 1] = clamp255((g * a + dst[idx + 1] * da * (1 - a)) / outA);
  dst[idx + 2] = clamp255((b * a + dst[idx + 2] * da * (1 - a)) / outA);
  dst[idx + 3] = clamp255(outA * 255);
}

// ---------------------------------------------------------------------------
// 2D BFS Distance from transparent outer pixels (for shadowed interior backing)
// ---------------------------------------------------------------------------
function computeDistToTransparent(img) {
  const { width: w, height: h, rgba } = img;
  const dist = new Int16Array(w * h).fill(9999);
  const q = new Int32Array(w * h);
  let head = 0, tail = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (rgba[p * 4 + 3] < 30 || x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        dist[p] = 0;
        q[tail++] = p;
      }
    }
  }
  while (head < tail) {
    const p = q[head++];
    const x = p % w, y = (p - x) / w;
    const nd = dist[p] + 1;
    if (x > 0 && dist[p - 1] > nd) { dist[p - 1] = nd; q[tail++] = p - 1; }
    if (x < w - 1 && dist[p + 1] > nd) { dist[p + 1] = nd; q[tail++] = p + 1; }
    if (y > 0 && dist[p - w] > nd) { dist[p - w] = nd; q[tail++] = p - w; }
    if (y < h - 1 && dist[p + w] > nd) { dist[p + w] = nd; q[tail++] = p + w; }
  }
  return dist;
}

// ---------------------------------------------------------------------------
// Trunk Lock Masks + Anatomical Bough Cluster Definitions
// ---------------------------------------------------------------------------
function isLockedTrunk(kind, nx, ny, r, g) {
  if (kind === 'broadleaf') {
    // Grounded roots & thick trunk base (keep lower-left/right drooping leafy boughs free!)
    if (ny >= 0.78) return true;
    if (ny >= 0.66 && Math.abs(nx - 0.50) < 0.24) return true;
    return Math.abs(nx - 0.50) < 0.16 && ny > 0.50 && r > g + 10;
  }
  if (kind === 'conifer') {
    // Only exposed lower wooden trunk & roots sit in front of lower needles
    return ny >= 0.84;
  }
  // Palm: rock-solid curved brown trunk & coconuts
  if (ny >= 0.52) return true;
  return ny >= 0.34 && r > g + 8;
}

function isTrunkSpineBacking(kind, nx, ny) {
  // Pine central trunk stays solid *behind* swaying foreground needle tiers (zero vertical seam!)
  return kind === 'conifer' && ny > 0.20 && Math.abs(nx - 0.50) < 0.048;
}

function getBoughDefs(kind) {
  if (kind === 'broadleaf') {
    // 9 anatomical bough clusters radiating from the forked trunk (back -> front order!)
    return [
      { name: 'lower_left',  cx: 0.17, cy: 0.63, px: 0.38, py: 0.62, ampDeg: 3.0, phase: 0.00, fg: false },
      { name: 'mid_left',    cx: 0.15, cy: 0.44, px: 0.38, py: 0.49, ampDeg: 3.6, phase: 0.35, fg: false },
      { name: 'upper_left',  cx: 0.27, cy: 0.23, px: 0.44, py: 0.36, ampDeg: 3.4, phase: 0.70, fg: false },
      { name: 'crown_top',   cx: 0.49, cy: 0.14, px: 0.50, py: 0.32, ampDeg: 3.0, phase: 1.10, fg: false },
      { name: 'upper_right', cx: 0.73, cy: 0.24, px: 0.57, py: 0.38, ampDeg: 3.5, phase: 1.55, fg: false },
      { name: 'mid_right',   cx: 0.85, cy: 0.46, px: 0.62, py: 0.51, ampDeg: 3.8, phase: 1.95, fg: false },
      { name: 'lower_right', cx: 0.81, cy: 0.65, px: 0.62, py: 0.63, ampDeg: 3.0, phase: 2.25, fg: false },
      { name: 'front_left',  cx: 0.37, cy: 0.41, px: 0.46, py: 0.47, ampDeg: 2.5, phase: 0.85, fg: true },
      { name: 'front_right', cx: 0.62, cy: 0.45, px: 0.55, py: 0.50, ampDeg: 2.6, phase: 1.65, fg: true },
    ];
  }
  if (kind === 'conifer') {
    // 11 rigid tiered boughs: top spire + 5 height tiers split left/right around rigid central spine
    const bands = [
      { y0: 0.20, y1: 0.33, amp: 3.4, ph: 0.35 },
      { y0: 0.33, y1: 0.46, amp: 3.1, ph: 0.75 },
      { y0: 0.46, y1: 0.59, amp: 2.8, ph: 1.15 },
      { y0: 0.59, y1: 0.72, amp: 2.5, ph: 1.55 },
      { y0: 0.72, y1: 0.85, amp: 2.2, ph: 1.95 },
    ];
    const boughs = [];
    // Draw from bottom-up so upper tiers naturally overlap slightly over lower tiers
    for (let i = bands.length - 1; i >= 0; i--) {
      const b = bands[i];
      const cy = (b.y0 + b.y1) * 0.5;
      boughs.push({ name: `tier${i}_L`, y0: b.y0, y1: b.y1, side: -1, px: 0.50, py: cy, ampDeg: b.amp, phase: b.ph, fg: false });
      boughs.push({ name: `tier${i}_R`, y0: b.y0, y1: b.y1, side:  1, px: 0.50, py: cy, ampDeg: b.amp, phase: b.ph + 0.65, fg: false });
    }
    boughs.push({ name: 'spire', y0: 0.0, y1: 0.20, side: 0, px: 0.50, py: 0.22, ampDeg: 3.6, phase: 0.60, fg: true });
    return boughs;
  }
  // Palm: 5 radial frond sectors pivoting rigidly from the crown hub (0.62, 0.30)
  return [
    { name: 'frond_ll', aMid:  2.75, px: 0.62, py: 0.30, ampDeg: 4.5, phase: 0.00, fg: false },
    { name: 'frond_lu', aMid: -2.55, px: 0.62, py: 0.30, ampDeg: 5.0, phase: 0.75, fg: false },
    { name: 'frond_top', aMid: -1.45, px: 0.62, py: 0.30, ampDeg: 3.8, phase: 1.40, fg: true },
    { name: 'frond_ru', aMid: -0.40, px: 0.62, py: 0.30, ampDeg: 5.0, phase: 2.05, fg: false },
    { name: 'frond_rl', aMid:  0.65, px: 0.62, py: 0.30, ampDeg: 5.2, phase: 2.70, fg: false },
  ];
}

function wrapAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

// Compute bough ownership weights (returns array of { idx, w } with soft overlap)
function segmentTree(img, kind, boughs) {
  const { width: W, height: H, rgba } = img;
  const distEdge = computeDistToTransparent(img);
  const insetPx = kind === 'palm' ? 2 : 4;

  const trunkBacking = { width: W, height: H, rgba: new Uint8ClampedArray(W * H * 4) };
  const trunkOverlay = { width: W, height: H, rgba: new Uint8ClampedArray(W * H * 4) };
  const layers = boughs.map(() => ({ width: W, height: H, rgba: new Uint8ClampedArray(W * H * 4) }));

  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      const si = p * 4;
      const a = rgba[si + 3];
      if (a < 4) continue;
      const r = rgba[si], g = rgba[si + 1], b = rgba[si + 2];
      const nx = x / W;

      const locked = isLockedTrunk(kind, nx, ny, r, g);
      if (locked) {
        trunkBacking.rgba[si] = r;
        trunkBacking.rgba[si + 1] = g;
        trunkBacking.rgba[si + 2] = b;
        trunkBacking.rgba[si + 3] = a;
        trunkOverlay.rgba[si] = r;
        trunkOverlay.rgba[si + 1] = g;
        trunkOverlay.rgba[si + 2] = b;
        trunkOverlay.rgba[si + 3] = a;
        continue;
      }

      // Shadowed inner-canopy backing ONLY deep inside the silhouette (zero outer ghosting!)
      if (isTrunkSpineBacking(kind, nx, ny)) {
        trunkBacking.rgba[si] = r;
        trunkBacking.rgba[si + 1] = g;
        trunkBacking.rgba[si + 2] = b;
        trunkBacking.rgba[si + 3] = a;
      } else if (distEdge[p] >= insetPx) {
        trunkBacking.rgba[si] = clamp255(r * 0.76);
        trunkBacking.rgba[si + 1] = clamp255(g * 0.76);
        trunkBacking.rgba[si + 2] = clamp255(b * 0.76);
        trunkBacking.rgba[si + 3] = a;
      }

      // Assign foliage pixel to anatomical rigid bough cluster(s) with soft overlap seam
      if (kind === 'broadleaf') {
        const dists = boughs.map((bg, i) => ({
          i,
          d: Math.hypot((nx - bg.cx) / 0.22, (ny - bg.cy) / 0.19),
        }));
        dists.sort((u, v) => u.d - v.d);
        const primary = dists[0];
        const secondary = dists[1];
        const ld0 = layers[primary.i].rgba;
        ld0[si] = r; ld0[si + 1] = g; ld0[si + 2] = b; ld0[si + 3] = a;
        // Soft 2px-equivalent overlap onto nearest neighbor so rotating boughs never tear
        if (secondary.d - primary.d < 0.16) {
          const blend = clamp01(1 - (secondary.d - primary.d) / 0.16) * 0.82;
          const ld1 = layers[secondary.i].rgba;
          ld1[si] = r; ld1[si + 1] = g; ld1[si + 2] = b; ld1[si + 3] = clamp255(a * blend);
        }
      } else if (kind === 'conifer') {
        if (ny < 0.20) {
          const spireIdx = boughs.length - 1;
          layers[spireIdx].rgba.set(rgba.subarray(si, si + 4), si);
        } else {
          const side = nx < 0.50 ? -1 : 1;
          const seamDist = Math.abs(nx - 0.50);
          for (let i = 0; i < boughs.length - 1; i++) {
            const bg = boughs[i];
            if (ny < bg.y0 - 0.015 || ny > bg.y1 + 0.015) continue;
            const sideMatch = bg.side === side || seamDist < 0.025;
            if (!sideMatch) continue;
            const yFade =
              ny < bg.y0 ? clamp01(1 - (bg.y0 - ny) / 0.015) :
              ny > bg.y1 ? clamp01(1 - (ny - bg.y1) / 0.015) : 1;
            const sFade = bg.side === side ? 1 : clamp01(1 - seamDist / 0.025) * 0.7;
            const ld = layers[i].rgba;
            ld[si] = r; ld[si + 1] = g; ld[si + 2] = b;
            ld[si + 3] = clamp255(a * yFade * sFade);
          }
        }
      } else {
        // Palm radial frond sectors around hub (0.62, 0.30)
        const ang = Math.atan2(ny - 0.30, nx - 0.62);
        const dists = boughs.map((bg, i) => ({ i, d: wrapAngleDiff(ang, bg.aMid) }));
        dists.sort((u, v) => u.d - v.d);
        const p0 = dists[0], p1 = dists[1];
        const ld0 = layers[p0.i].rgba;
        ld0[si] = r; ld0[si + 1] = g; ld0[si + 2] = b; ld0[si + 3] = a;
        if (p1.d - p0.d < 0.14) {
          const blend = clamp01(1 - (p1.d - p0.d) / 0.14) * 0.7;
          const ld1 = layers[p1.i].rgba;
          ld1[si] = r; ld1[si + 1] = g; ld1[si + 2] = b; ld1[si + 3] = clamp255(a * blend);
        }
      }
    }
  }

  return { trunkBacking, trunkOverlay, layers };
}

// Rigid-body rotation blit around (px, py) with determinant === 1 (ZERO bubble distortion!)
function blitRigidRotated(dst, src, offX, offY, px, py, angleRad, lumMul = 1.0) {
  const { width: sw, height: sh } = src;
  const { width: dw, height: dh, rgba: drgba } = dst;
  const cos = Math.cos(-angleRad);
  const sin = Math.sin(-angleRad);
  const tx = offX + px;
  const ty = offY + py;

  for (let y = 0; y < dh; y++) {
    const dy = y - ty;
    for (let x = 0; x < dw; x++) {
      const dx = x - tx;
      const fx = dx * cos - dy * sin + px;
      const fy = dx * sin + dy * cos + py;
      if (fx < -1 || fy < -1 || fx > sw || fy > sh) continue;
      const [r, g, b, a] = samplePremulBicubic(src, fx, fy);
      if (a <= 0.008) continue;
      blendPixel(drgba, (y * dw + x) * 4, clamp255(r * lumMul), clamp255(g * lumMul), clamp255(b * lumMul), a);
    }
  }
}

function blitExact(dst, src, offX, offY) {
  const { width: sw, height: sh, rgba: srgba } = src;
  const { width: dw, height: dh, rgba: drgba } = dst;
  for (let y = 0; y < sh; y++) {
    const ty = y + offY;
    if (ty < 0 || ty >= dh) continue;
    for (let x = 0; x < sw; x++) {
      const tx = x + offX;
      if (tx < 0 || tx >= dw) continue;
      const si = (y * sw + x) * 4;
      const a = srgba[si + 3] / 255;
      if (a <= 0.004) continue;
      blendPixel(drgba, (ty * dw + tx) * 4, srgba[si], srgba[si + 1], srgba[si + 2], a);
    }
  }
}

// ---------------------------------------------------------------------------
// Strip Builder
// ---------------------------------------------------------------------------
function buildTreeWindStrip(spec) {
  const srcPath = path.join(ROOT, `assets/nature/${spec.key}.png`);
  const outRel = `assets/nature/${spec.key}_wind_strip.png`;
  const outPath = path.join(ROOT, outRel);
  const img = parsePNG(fs.readFileSync(srcPath));
  const boughs = getBoughDefs(spec.kind);
  const { trunkBacking, trunkOverlay, layers } = segmentTree(img, spec.kind, boughs);

  const cellW = img.width + PAD_X * 2;
  const cellH = img.height + PAD_TOP;
  const stripRGBA = new Uint8ClampedArray(cellW * FRAMES * cellH * 4);
  const diagFrames = {};

  for (let f = 0; f < FRAMES; f++) {
    const phi = (f / FRAMES) * Math.PI * 2;
    const frame = { width: cellW, height: cellH, rgba: new Uint8ClampedArray(cellW * cellH * 4) };

    // 1. Locked trunk/roots + inset shadowed inner canopy backing (1:1 exact, zero blur!)
    blitExact(frame, trunkBacking, PAD_X, PAD_TOP);

    // 2. Back / outer rigid boughs
    for (let i = 0; i < boughs.length; i++) {
      const bg = boughs[i];
      if (bg.fg) continue;
      const w = 0.80 * Math.sin(phi + bg.phase) + 0.20 * Math.sin(2 * phi + bg.phase * 1.35);
      const ang = bg.ampDeg * DEG2RAD * w;
      const lum = 1.0 + 0.015 * Math.sin(phi + bg.phase);
      blitRigidRotated(frame, layers[i], PAD_X, PAD_TOP, bg.px * img.width, bg.py * img.height, ang, lum);
    }

    // 3. Foreground rigid boughs (natural depth parallax)
    for (let i = 0; i < boughs.length; i++) {
      const bg = boughs[i];
      if (!bg.fg) continue;
      const w = 0.80 * Math.sin(phi + bg.phase) + 0.20 * Math.sin(2 * phi + bg.phase * 1.35);
      const ang = bg.ampDeg * DEG2RAD * w;
      const lum = 1.0 + 0.015 * Math.sin(phi + bg.phase);
      blitRigidRotated(frame, layers[i], PAD_X, PAD_TOP, bg.px * img.width, bg.py * img.height, ang, lum);
    }

    // 4. Re-stamp solid locked trunk/roots on top so joints never tear or clip
    blitExact(frame, trunkOverlay, PAD_X, PAD_TOP);

    if (f === 0 || f === 3 || f === 6 || f === 9) {
      diagFrames[f] = frame;
    }
    for (let y = 0; y < cellH; y++) {
      stripRGBA.set(
        frame.rgba.subarray(y * cellW * 4, (y + 1) * cellW * 4),
        (y * cellW * FRAMES + f * cellW) * 4
      );
    }
  }

  writePNG(outPath, cellW * FRAMES, cellH, stripRGBA);
  const sizeKB = (fs.statSync(outPath).size / 1024).toFixed(0);
  console.log(`Wrote ${outRel} (${cellW * FRAMES}x${cellH}, ${FRAMES}f, ${sizeKB} KB)`);
  return { key: spec.key, outRel, cellW, cellH, diagFrames };
}

// Generate all 5 tree wind strips and update world_manifest.json
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const built = {};
for (const spec of TREES) {
  const res = buildTreeWindStrip(spec);
  built[spec.key] = res;
  if (manifest.nature?.[spec.key]) {
    manifest.nature[spec.key] = {
      ...manifest.nature[spec.key],
      windStrip: res.outRel,
      windFrames: FRAMES,
      windPadX: PAD_X,
      windPadTop: PAD_TOP,
    };
  }
}
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
console.log('Updated assets/world_manifest.json with rigid bough windStrip metadata');

// ---------------------------------------------------------------------------
// Diagnostic Contact Sheet (--diag <outPath>): f0, f3, f6, f9 + |f6 - f0| heatmap
// ---------------------------------------------------------------------------
const diagIdx = process.argv.indexOf('--diag');
if (diagIdx !== -1 && process.argv[diagIdx + 1]) {
  const outDiag = process.argv[diagIdx + 1];
  const grass = parsePNG(fs.readFileSync(path.join(ROOT, 'assets/terrain/grass.png')));
  const W = 1280, H = 980;
  const rgba = new Uint8ClampedArray(W * H * 4);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const di = (y * W + x) * 4;
      const inHeatmapCol = x >= 980;
      if (!inHeatmapCol) {
        const si = ((y % grass.height) * grass.width + (x % grass.width)) * 4;
        rgba[di] = grass.rgba[si]; rgba[di + 1] = grass.rgba[si + 1]; rgba[di + 2] = grass.rgba[si + 2]; rgba[di + 3] = 255;
      } else {
        rgba[di] = 10; rgba[di + 1] = 12; rgba[di + 2] = 16; rgba[di + 3] = 255;
      }
    }
  }

  function blitFit(src, cx, bottomY, maxW, maxH) {
    const s = Math.min(maxW / src.width, maxH / src.height);
    const dw = Math.max(1, Math.round(src.width * s));
    const dh = Math.max(1, Math.round(src.height * s));
    const x0 = Math.round(cx - dw * 0.5);
    const y0 = Math.round(bottomY - dh);
    for (let y = 0; y < dh; y++) {
      const ty = y0 + y; if (ty < 0 || ty >= H) continue;
      const sy = Math.min(src.height - 1, Math.floor(y / s));
      for (let x = 0; x < dw; x++) {
        const tx = x0 + x; if (tx < 0 || tx >= W) continue;
        const sx = Math.min(src.width - 1, Math.floor(x / s));
        const si = (sy * src.width + sx) * 4;
        const a = src.rgba[si + 3] / 255;
        if (a <= 0.004) continue;
        blendPixel(rgba, (ty * W + tx) * 4, src.rgba[si], src.rgba[si + 1], src.rgba[si + 2], a);
      }
    }
  }

  const rows = [
    { key: 'tree_oak', maxW: 220, maxH: 215 },
    { key: 'tree_autumn', maxW: 220, maxH: 215 },
    { key: 'tree_pine', maxW: 200, maxH: 225 },
    { key: 'tree_palm', maxW: 190, maxH: 210 },
  ];
  const picks = [0, 3, 6, 9];
  for (let r = 0; r < rows.length; r++) {
    const item = built[rows[r].key];
    const botY = 230 + r * 242;
    for (let c = 0; c < picks.length; c++) {
      blitFit(item.diagFrames[picks[c]], 122 + c * 240, botY, rows[r].maxW, rows[r].maxH);
    }
    // Amplified |f6 - f0| motion heatmap (black = 100% locked trunk/roots!)
    const f0 = item.diagFrames[0], f6 = item.diagFrames[6];
    const diff = new Uint8ClampedArray(f0.width * f0.height * 4);
    for (let i = 0; i < f0.width * f0.height; i++) {
      const o = i * 4;
      const dr = Math.abs(f6.rgba[o] - f0.rgba[o]);
      const dg = Math.abs(f6.rgba[o + 1] - f0.rgba[o + 1]);
      const db = Math.abs(f6.rgba[o + 2] - f0.rgba[o + 2]);
      const da = Math.abs(f6.rgba[o + 3] - f0.rgba[o + 3]);
      const mag = Math.min(255, Math.round((dr + dg + db + da * 1.4) * 1.6));
      diff[o] = mag > 80 ? Math.min(255, (mag - 80) * 1.6) : 0;
      diff[o + 1] = mag;
      diff[o + 2] = Math.min(255, Math.round(mag * 0.85));
      diff[o + 3] = 255;
    }
    blitFit({ width: f0.width, height: f0.height, rgba: diff }, 1130, botY, rows[r].maxW, rows[r].maxH);
  }

  writePNG(outDiag, W, H, rgba);
  console.log(`Wrote diagnostic ${outDiag}`);
}
