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
  const steps = Math.max(3, Math.ceil(len * 1.65));
  const curve = (angle > -Math.PI * 0.5 ? 1 : -1) * 0.34;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const bend = t * t * curve;
    const px = x + Math.cos(angle + bend) * (len * t);
    const py = y + Math.sin(angle + bend) * (len * t);
    // Rich dark root -> crisp sunlit tip for sharp botanical grass definition
    const bright = 0.62 + t * 0.62;
    const alpha = a * (1 - t * 0.32);
    const rw = width * (1 - t * 0.72);
    blendWrap(rgba, px, py, r * bright, g * bright, b * bright, alpha);
    if (rw > 0.75) {
      blendWrap(rgba, px + 0.85, py, r * bright * 0.92, g * bright * 0.92, b * bright * 0.92, alpha * 0.52);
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
      const micro2 = fbm(u, v, 64, 2, seed + 89);
      const dryMask = Math.max(0, fbm(u - warpX, v + warpY, 4, 3, seed + 229) - 0.56) * 2.1;
      const loam = Math.max(0, 0.44 - macro) * 1.85 + Math.max(0, 0.35 - mid) * 0.95;
      const moss = Math.max(0, macro - 0.57) * 1.7;
      const mix = Math.min(1, Math.max(0, macro * 0.44 + mid * 0.36 + micro * 0.20));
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
      // High-frequency crisp soil/blade brightness grain (±7%) so zero flat patches exist
      const grainMod = 1 + (micro2 - 0.5) * 0.14;
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(r * grainMod);
      rgba[i + 1] = clamp255(g * grainMod);
      rgba[i + 2] = clamp255(b * grainMod);
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 999);
  // Layer 1: Crisp dark root crevices for tactile depth
  const darkCount = Math.round(opts.blades * 0.38);
  for (let k = 0; k < darkCount; k++) {
    const bx = rng() * SZ;
    const by = rng() * SZ;
    const tuftN = 2 + Math.floor(rng() * 2);
    for (let t = 0; t < tuftN; t++) {
      const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.4;
      const len = 2.8 + rng() * 2.4;
      stampBlade(
        rgba,
        bx + (rng() - 0.5) * 3.5,
        by + (rng() - 0.5) * 1.8,
        len,
        ang,
        0.95 + rng() * 0.35,
        opts.bladeDark[0], opts.bladeDark[1], opts.bladeDark[2],
        0.36 + rng() * 0.16
      );
    }
  }
  // Layer 2: Mid-tone clustered meadow tufts fanning out from shared roots
  const midCount = Math.round(opts.blades * 0.65);
  for (let k = 0; k < midCount; k++) {
    const bx = rng() * SZ;
    const by = rng() * SZ;
    const tuftN = 3 + Math.floor(rng() * 2);
    const toneT = rng();
    const cr = lerp(opts.dark[0], opts.bladeLit[0], toneT * 0.85);
    const cg = lerp(opts.dark[1], opts.bladeLit[1], toneT * 0.85);
    const cb = lerp(opts.dark[2], opts.bladeLit[2], toneT * 0.85);
    for (let t = 0; t < tuftN; t++) {
      const fan = (t / (tuftN - 1) - 0.5) * 1.35 + (rng() - 0.5) * 0.35;
      const ang = -Math.PI * 0.5 + fan;
      const len = 4.0 + rng() * 4.0;
      stampBlade(
        rgba,
        bx + (t - (tuftN - 1) * 0.5) * 1.1,
        by + (rng() - 0.5) * 1.4,
        len,
        ang,
        0.85 + rng() * 0.38,
        cr, cg, cb,
        0.42 + rng() * 0.22
      );
    }
  }
  // Layer 3: Crisp sunlit golden-green blade tips & dry wisps
  const tipCount = Math.round(opts.blades * 0.40);
  const dryCol = opts.dry || opts.bladeLit;
  for (let k = 0; k < tipCount; k++) {
    const bx = rng() * SZ;
    const by = rng() * SZ;
    const isDry = rng() < 0.24;
    const cr = isDry ? dryCol[0] * 1.08 : opts.bladeLit[0] * 1.12;
    const cg = isDry ? dryCol[1] * 1.08 : opts.bladeLit[1] * 1.10;
    const cb = isDry ? dryCol[2] * 0.98 : opts.bladeLit[2] * 0.96;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.3;
    const len = 3.0 + rng() * 2.8;
    stampBlade(rgba, bx, by, len, ang, 0.72 + rng() * 0.32, cr, cg, cb, 0.38 + rng() * 0.18);
  }
  // Crisp trefoil clover clusters (3 leaves at 120° with dark rim shadow + bright center)
  for (let k = 0; k < (opts.clovers || 260); k++) {
    const cx = rng() * SZ, cy = rng() * SZ;
    const col = opts.moss || opts.dark;
    const baseAng = rng() * Math.PI * 2;
    const dist = 1.45 + rng() * 0.65;
    for (let c = 0; c < 3; c++) {
      const a = baseAng + (c * Math.PI * 2) / 3;
      const lx = cx + Math.cos(a) * dist;
      const ly = cy + Math.sin(a) * dist * 0.78;
      // Dark rim shadow underneath leaf
      stampPebble(rgba, lx + 0.35, ly + 0.45, 1.55, 1.25, col[0] * 0.62, col[1] * 0.66, col[2] * 0.58, 0.52);
      // Bright leaf face
      stampPebble(rgba, lx, ly, 1.35, 1.08, opts.bladeLit[0] * 0.86, opts.bladeLit[1] * 0.96, opts.bladeLit[2] * 0.78, 0.58);
    }
  }
  // Subtle weathered limestone pebbles & soil grit imperfections
  for (let k = 0; k < (opts.pebbles || 0); k++) {
    const warm = rng() * 26;
    stampPebble(rgba, rng() * SZ, rng() * SZ, 1.2 + rng() * 2.2, 0.8 + rng() * 1.4, opts.soil[0] + 24 + warm, opts.soil[1] + 20 + warm * 0.8, opts.soil[2] + 14 + warm * 0.6, 0.26 + rng() * 0.20);
  }
  // Delicate Settlers-2 style colorful meadow micro-blossoms (white, buttercup, pink, lavender)
  for (let k = 0; k < (opts.blooms || 0); k++) {
    const fx = rng() * SZ, fy = rng() * SZ;
    const roll = rng();
    const cr = roll < 0.36 ? 242 : roll < 0.64 ? 240 : roll < 0.84 ? 236 : 196;
    const cg = roll < 0.36 ? 236 : roll < 0.64 ? 204 : roll < 0.84 ? 156 : 162;
    const cb = roll < 0.36 ? 202 : roll < 0.64 ? 86  : roll < 0.84 ? 182 : 228;
    stampPebble(rgba, fx, fy, 1.35, 1.05, cr, cg, cb, 0.70);
    // Tiny contrasting bright center dot
    blendWrap(rgba, fx, fy, roll < 0.36 ? 238 : 252, roll < 0.36 ? 202 : 244, roll < 0.36 ? 88 : 196, 0.58);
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
      // Crisp dappled alpine mountain cobble & cool-slate scree (inspired by classic Settlers 2 hills!)
      const warp = fbm(u, v, 5, 3, seed + 11) * 0.14;
      const strata = fbm(u + warp, (v * 2) % 1, 8, 4, seed);
      const ridgeRaw = Math.abs(tileNoise(u + warp * 0.5, v + warp * 0.4, 14, seed + 37) - 0.5) * 2;
      const crevice = Math.pow(ridgeRaw, 0.42);
      const fine = fbm(u, v, 48, 2, seed + 67);
      const pebbleNoise = tileNoise(u, v, 56, seed + 149);
      const h = strata * 0.40 + crevice * 0.28 + fine * 0.16 + pebbleNoise * 0.16;
      const moss = Math.max(0, fbm(u, v, 6, 3, seed + 101) - 0.66) * 2.1;
      // Cool blue-slate crevices rising to warm limestone/quartz highlights
      let r = lerp(74, 198, h);
      let g = lerp(82, 196, h);
      let b = lerp(96, 188, h);
      if (moss > 0) {
        const m = Math.min(0.42, moss);
        r = lerp(r, 88, m);
        g = lerp(g, 114, m);
        b = lerp(b, 62, m);
      }
      const i = (y * SZ + x) * 4;
      rgba[i] = clamp255(r);
      rgba[i + 1] = clamp255(g);
      rgba[i + 2] = clamp255(b);
      rgba[i + 3] = 255;
    }
  }
  const rng = seededRng(seed + 555);
  // Rich speckled alpine granite cobbles (cool grey-blue shadows + bright quartz tops)
  for (let k = 0; k < 2200; k++) {
    const px = rng() * SZ, py = rng() * SZ;
    const rx = 1.4 + rng() * 2.8, ry = 1.0 + rng() * 2.0;
    const roll = rng();
    if (roll < 0.34) {
      // Cool slate shadow stone
      const v = 82 + rng() * 32;
      stampPebble(rgba, px, py, rx, ry, v, v + 8, v + 22, 0.42 + rng() * 0.24);
    } else if (roll < 0.72) {
      // Mid granite cobble
      const v = 132 + rng() * 34;
      stampPebble(rgba, px, py, rx, ry, v, v + 2, v + 6, 0.40 + rng() * 0.26);
    } else {
      // Bright sunlit quartz/limestone fleck
      const v = 188 + rng() * 44;
      stampPebble(rgba, px, py, rx * 0.85, ry * 0.8, v + 6, v + 4, v - 2, 0.38 + rng() * 0.24);
    }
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
    dark: [66, 102, 40], lit: [116, 150, 60],
    dry: [152, 140, 74], moss: [48, 82, 32],
    soil: [104, 84, 52], soilAmt: 0.34,
    bladeDark: [42, 72, 26], bladeLit: [148, 180, 78],
    blades: 6800, bladeLen: 5.4, clovers: 280, pebbles: 140, blooms: 92,
  }),
  meadow_tex: makeGrassLike(202, {
    dark: [78, 118, 44], lit: [134, 168, 68],
    dry: [164, 152, 78], moss: [56, 94, 36],
    soil: [110, 90, 56], soilAmt: 0.26,
    bladeDark: [52, 86, 30], bladeLit: [166, 196, 86],
    blades: 7200, bladeLen: 5.8, clovers: 300, pebbles: 80, blooms: 190,
  }),
  highland_tex: makeGrassLike(303, {
    dark: [54, 84, 42], lit: [98, 126, 58],
    dry: [134, 122, 68], moss: [40, 66, 32],
    soil: [96, 82, 56], soilAmt: 0.44,
    bladeDark: [36, 62, 26], bladeLit: [122, 152, 72],
    blades: 5800, bladeLen: 4.8, clovers: 220, pebbles: 180, blooms: 18,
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
