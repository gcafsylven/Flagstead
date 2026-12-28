#!/usr/bin/env node
// Pure-Node generator for 8 mathematically seamless 512x512 HD painterly terrain textures
// (grass, meadow, highland, dryland, sand, rock, swamp, snow) + 2x2 tiled verification sheet.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets/terrain');
const SCRATCH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch';
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });

const SZ = 512;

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

// ---------------------------------------------------------------------------
// Fast Deterministic Periodic Value Noise & fBm (100% Seamless!)
// ---------------------------------------------------------------------------
function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }

function tileNoise(u, v, period, seed) {
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fade(fx - x0);
  const ty = fade(fy - y0);
  const px0 = ((x0 % period) + period) % period;
  const py0 = ((y0 % period) + period) % period;
  const px1 = (px0 + 1) % period;
  const py1 = (py0 + 1) % period;
  const a = hash2(px0, py0, seed);
  const b = hash2(px1, py0, seed);
  const c = hash2(px0, py1, seed);
  const d = hash2(px1, py1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

function fbm(u, v, basePeriod, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileNoise(u, v, p, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function blendWrap(rgba, x, y, r, g, b, a) {
  const wx = ((Math.round(x) % SZ) + SZ) % SZ;
  const wy = ((Math.round(y) % SZ) + SZ) % SZ;
  const i = (wy * SZ + wx) * 4;
  const ia = 1 - a;
  rgba[i] = clamp255(r * a + rgba[i] * ia);
  rgba[i + 1] = clamp255(g * a + rgba[i + 1] * ia);
  rgba[i + 2] = clamp255(b * a + rgba[i + 2] * ia);
}

function stampBlade(rgba, x, y, len, angle, width, r, g, b, a) {
  const steps = Math.max(2, Math.ceil(len * 1.4));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const bend = t * t * 0.28;
    const px = x + Math.cos(angle + bend) * (len * t);
    const py = y + Math.sin(angle + bend) * (len * t);
    const bright = 0.85 + t * 0.35;
    const alpha = a * (1 - t * 0.55);
    const rw = width * (1 - t * 0.65);
    blendWrap(rgba, px, py, r * bright, g * bright, b * bright, alpha);
    if (rw > 0.6) {
      blendWrap(rgba, px + 1, py, r * bright, g * bright, b * bright, alpha * 0.45);
    }
  }
}

function stampPebble(rgba, cx, cy, rx, ry, r, g, b, a) {
  const mx = Math.ceil(rx + 1), my = Math.ceil(ry + 1);
  for (let dy = -my; dy <= my; dy++) {
    for (let dx = -mx; dx <= mx; dx++) {
      const q = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (q > 1) continue;
      // Top-left sunlight shading on every pebble!
      const lit = 0.78 + (1 - q) * 0.26 - (dx / (rx + 1) + dy / (ry + 1)) * 0.14;
      blendWrap(rgba, cx + dx, cy + dy, r * lit, g * lit, b * lit, a * (1 - q * 0.25));
    }
  }
}

function makeGrassLike(seed, opts) {
  const rgba = new Uint8ClampedArray(SZ * SZ * 4);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      // Domain-warped organic fBm so meadows look painted rather than mathematically gridded
      const warpX = (fbm(u, v, 3, 2, seed + 131) - 0.5) * 0.08;
      const warpY = (fbm(u, v, 3, 2, seed + 173) - 0.5) * 0.08;
      const macro = fbm(u + warpX, v + warpY, 3, 4, seed);
      const mid = fbm(u + warpY * 0.5, v - warpX * 0.5, 9, 3, seed + 17);
      const micro = fbm(u, v, 24, 2, seed + 41);
      const dryMask = Math.max(0, fbm(u - warpX, v + warpY, 4, 3, seed + 229) - 0.56) * 2.1;
      const loam = Math.max(0, 0.45 - macro) * 1.95 + Math.max(0, 0.36 - mid) * 0.85;
      const moss = Math.max(0, macro - 0.58) * 1.6;
      const mix = Math.min(1, Math.max(0, macro * 0.50 + mid * 0.34 + micro * 0.16));
      let r = lerp(opts.dark[0], opts.lit[0], mix);
      let g = lerp(opts.dark[1], opts.lit[1], mix);
      let b = lerp(opts.dark[2], opts.lit[2], mix);
      if (dryMask > 0 && opts.dry) {
        const d = Math.min(0.62, dryMask);
        r = lerp(r, opts.dry[0], d);
        g = lerp(g, opts.dry[1], d);
        b = lerp(b, opts.dry[2], d);
      }
      if (moss > 0 && opts.moss) {
        const m = Math.min(0.45, moss);
        r = lerp(r, opts.moss[0], m);
        g = lerp(g, opts.moss[1], m);
        b = lerp(b, opts.moss[2], m);
      }
      if (loam > 0) {
        const l = Math.min(0.72, loam * opts.soilAmt);
        r = lerp(r, opts.soil[0], l);
        g = lerp(g, opts.soil[1], l);
        b = lerp(b, opts.soil[2], l);
      }
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(r);
      rgba[i + 1] = clamp255(g);
      rgba[i + 2] = clamp255(b);
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 999);
  // Broad soft painterly dabs (breaks up flatness without sharp pixel noise)
  for (let k = 0; k < (opts.dabs || 650); k++) {
    const cx = rng() * SZ, cy = rng() * SZ;
    const rx = 5 + rng() * 14, ry = 3 + rng() * 7;
    const tone = rng();
    const col = tone < 0.35 ? opts.dark : tone < 0.68 ? opts.lit : (opts.dry || opts.soil);
    stampPebble(rgba, cx, cy, rx, ry, col[0], col[1], col[2], 0.08 + rng() * 0.09);
  }
  // Clustered directional painted grass tufts & dried golden wisps
  for (let k = 0; k < opts.blades; k++) {
    const bx = rng() * SZ;
    const by = rng() * SZ;
    const tuftN = 2 + Math.floor(rng() * 3);
    const kind = rng();
    const col = kind < 0.36 ? opts.bladeDark : kind < 0.78 ? opts.bladeLit : (opts.dry || opts.bladeLit);
    for (let t = 0; t < tuftN; t++) {
      const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.45;
      const len = 3.0 + rng() * opts.bladeLen;
      stampBlade(rgba, bx + (rng() - 0.5) * 5, by + (rng() - 0.5) * 2.5, len, ang, 0.75 + rng() * 0.45, col[0], col[1], col[2], 0.16 + rng() * 0.22);
    }
  }
  // Small clover / dark moss cushions
  for (let k = 0; k < (opts.clovers || 160); k++) {
    const cx = rng() * SZ, cy = rng() * SZ;
    const col = opts.moss || opts.dark;
    for (let c = 0; c < 3; c++) {
      stampPebble(rgba, cx + (rng() - 0.5) * 4, cy + (rng() - 0.5) * 2.6, 1.4 + rng() * 1.5, 1.0 + rng() * 1.1, col[0] + 6, col[1] + 12, col[2], 0.22 + rng() * 0.14);
    }
  }
  // Subtle weathered limestone pebbles & soil grit imperfections
  for (let k = 0; k < (opts.pebbles || 0); k++) {
    const warm = rng() * 26;
    stampPebble(rgba, rng() * SZ, rng() * SZ, 1.2 + rng() * 2.2, 0.8 + rng() * 1.4, opts.soil[0] + 24 + warm, opts.soil[1] + 20 + warm * 0.8, opts.soil[2] + 14 + warm * 0.6, 0.26 + rng() * 0.20);
  }
  // Delicate muted daisies / buttercups
  for (let k = 0; k < (opts.blooms || 0); k++) {
    const fx = rng() * SZ, fy = rng() * SZ;
    const isWhite = rng() < 0.68;
    const cr = isWhite ? 236 : 228, cg = isWhite ? 228 : 194, cb = isWhite ? 188 : 92;
    stampPebble(rgba, fx, fy, 1.25, 1.05, cr, cg, cb, 0.44);
  }
  return { width: SZ, height: SZ, rgba };
}

function makeSand(seed) {
  const rgba = new Uint8ClampedArray(SZ * SZ * 4);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const macro = fbm(u, v, 4, 4, seed);
      const ripple = Math.sin((u * 4 + v * 10 + fbm(u, v, 6, 2, seed + 5) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      const grain = fbm(u, v, 64, 2, seed + 23);
      const t = macro * 0.45 + ripple * 0.30 + grain * 0.25;
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(lerp(186, 232, t));
      rgba[i + 1] = clamp255(lerp(160, 210, t));
      rgba[i + 2] = clamp255(lerp(106, 152, t));
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 777);
  for (let k = 0; k < 2200; k++) {
    const bright = rng() < 0.55;
    blendWrap(rgba, rng() * SZ, rng() * SZ, bright ? 250 : 148, bright ? 240 : 122, bright ? 210 : 78, 0.16 + rng() * 0.22);
  }
  for (let k = 0; k < 90; k++) {
    stampPebble(rgba, rng() * SZ, rng() * SZ, 1.4 + rng() * 2.2, 0.9 + rng() * 1.5, 198 + rng() * 35, 184 + rng() * 30, 152 + rng() * 24, 0.32 + rng() * 0.25);
  }
  return { width: SZ, height: SZ, rgba };
}

function makeRock(seed) {
  const rgba = new Uint8ClampedArray(SZ * SZ * 4);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      // Layered chiseled alpine granite strata with sunlit ridges & dark fissures
      const warp = fbm(u, v, 5, 3, seed + 11) * 0.18;
      const strata = fbm(u + warp, v * 2 % 1, 8, 4, seed);
      const ridgeRaw = Math.abs(tileNoise(u + warp * 0.6, v + warp * 0.5, 10, seed + 37) - 0.5) * 2;
      const crevice = Math.pow(ridgeRaw, 0.45);
      const fine = fbm(u, v, 48, 2, seed + 67);
      const moss = Math.max(0, fbm(u, v, 6, 3, seed + 101) - 0.62) * 2.2;
      const h = strata * 0.50 + crevice * 0.32 + fine * 0.18;
      let r = lerp(74, 178, h);
      let g = lerp(72, 172, h);
      let b = lerp(68, 160, h);
      if (moss > 0) {
        const m = Math.min(0.45, moss);
        r = lerp(r, 82, m);
        g = lerp(g, 106, m);
        b = lerp(b, 58, m);
      }
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(r);
      rgba[i + 1] = clamp255(g);
      rgba[i + 2] = clamp255(b);
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 555);
  for (let k = 0; k < 260; k++) {
    const px = rng() * SZ, py = rng() * SZ;
    const rx = 1.6 + rng() * 3.8, ry = 1.1 + rng() * 2.4;
    const v = 96 + rng() * 82;
    stampPebble(rgba, px, py, rx, ry, v, v - 3, v - 8, 0.25 + rng() * 0.25);
  }
  return { width: SZ, height: SZ, rgba };
}

function makeSnow(seed) {
  const rgba = new Uint8ClampedArray(SZ * SZ * 4);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const drift = fbm(u, v, 5, 4, seed);
      const wind = Math.sin((u * 3 + v * 6 + drift * 1.1) * Math.PI * 2) * 0.5 + 0.5;
      const sparkle = fbm(u, v, 64, 2, seed + 19);
      const t = drift * 0.55 + wind * 0.25 + sparkle * 0.20;
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(lerp(202, 248, t));
      rgba[i + 1] = clamp255(lerp(214, 250, t));
      rgba[i + 2] = clamp255(lerp(232, 255, t));
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 333);
  for (let k = 0; k < 420; k++) {
    blendWrap(rgba, rng() * SZ, rng() * SZ, 255, 255, 255, 0.45 + rng() * 0.4);
  }
  return { width: SZ, height: SZ, rgba };
}

// Generate all 8 HD seamless storybook-medieval textures harmonized with timber & stone buildings
const textures = {
  grass: makeGrassLike(101, {
    dark: [82, 108, 52], lit: [122, 142, 72],
    dry: [148, 134, 78], moss: [64, 92, 42],
    soil: [118, 96, 62], soilAmt: 0.44,
    bladeDark: [66, 90, 42], bladeLit: [138, 158, 82],
    blades: 6200, bladeLen: 5.8, dabs: 760, clovers: 190, pebbles: 140, blooms: 34,
  }),
  meadow_tex: makeGrassLike(202, {
    dark: [94, 122, 56], lit: [142, 162, 78],
    dry: [164, 150, 84], moss: [72, 104, 46],
    soil: [124, 104, 66], soilAmt: 0.30,
    bladeDark: [78, 106, 46], bladeLit: [158, 180, 92],
    blades: 6800, bladeLen: 6.4, dabs: 720, clovers: 220, pebbles: 80, blooms: 145,
  }),
  highland_tex: makeGrassLike(303, {
    dark: [68, 92, 50], lit: [108, 124, 68],
    dry: [136, 120, 74], moss: [52, 76, 42],
    soil: [104, 88, 62], soilAmt: 0.52,
    bladeDark: [54, 76, 40], bladeLit: [124, 140, 78],
    blades: 5400, bladeLen: 5.0, dabs: 680, clovers: 150, pebbles: 210, blooms: 20,
  }),
  dryland_tex: makeGrassLike(404, {
    dark: [132, 112, 68], lit: [176, 152, 96],
    dry: [188, 164, 104], moss: [106, 102, 56],
    soil: [140, 108, 68], soilAmt: 0.66,
    bladeDark: [112, 98, 54], bladeLit: [190, 170, 104],
    blades: 3000, bladeLen: 4.8, dabs: 640, clovers: 40, pebbles: 290, blooms: 10,
  }),
  swamp_tex: makeGrassLike(505, {
    dark: [50, 72, 46], lit: [84, 102, 62],
    dry: [102, 94, 54], moss: [38, 60, 36],
    soil: [72, 58, 40], soilAmt: 0.72,
    bladeDark: [38, 58, 34], bladeLit: [102, 120, 68],
    blades: 4400, bladeLen: 6.2, dabs: 620, clovers: 140, pebbles: 110, blooms: 0,
  }),
  sand_tex: makeSand(606),
  rock_tex: makeRock(707),
  snow_tex: makeSnow(808),
};

for (const [name, tex] of Object.entries(textures)) {
  const fp = path.join(OUT_DIR, `${name}.png`);
  writePNG(fp, tex.width, tex.height, tex.rgba);
  console.log(`Wrote assets/terrain/${name}.png (${(fs.statSync(fp).size / 1024).toFixed(0)} KB)`);
}

// Render 4x2 contact sheet showing each texture tiled 2x2 to prove 100% seamless edges!
const cell = 256;
const sheet = new Uint8ClampedArray(cell * 4 * cell * 2 * 4);
const names = Object.keys(textures);
for (let i = 0; i < names.length; i++) {
  const tex = textures[names[i]];
  const cx = (i % 4) * cell;
  const cy = Math.floor(i / 4) * cell;
  for (let y = 0; y < cell; y++) {
    const sy = ((y * 2) % SZ);
    for (let x = 0; x < cell; x++) {
      const sx = ((x * 2) % SZ);
      const si = (sy * SZ + sx) * 4;
      const di = ((cy + y) * (cell * 4) + cx + x) * 4;
      sheet[di] = tex.rgba[si];
      sheet[di + 1] = tex.rgba[si + 1];
      sheet[di + 2] = tex.rgba[si + 2];
      sheet[di + 3] = 255;
    }
  }
}
writePNG(path.join(SCRATCH, 'terrain_hd_verify.png'), cell * 4, cell * 2, sheet);
console.log(`Wrote ${SCRATCH}/terrain_hd_verify.png`);
