#!/usr/bin/env node
// Pure-Node tear-free articulated knight animation strips derived from assets/humans/soldier.png.
// Keeps the painted knight torso/surcoat/shield 100% solid (ZERO white seam gaps!), animates
// booted stride cleanly below the tunic hem, adds proud march poise, shield block glint, and
// a gleaming broadsword slash choreography on fight frames!

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets/humans');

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
const smoothstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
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

function makeCanvas(w, h) { return { width: w, height: h, rgba: new Uint8ClampedArray(w * h * 4) }; }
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

// Smooth whole-body continuous deformation sampler (ZERO tears, ZERO detached seams!)
function renderDeformedKnight(hero, cellW, cellH, ox, oy, groundY, pose) {
  const { width: W, height: H } = hero;
  const c = makeCanvas(cellW, cellH);
  const {
    stride = 0,     // -1..+1 continuous leg scissor shift below hem
    bob = 0,        // vertical chest bob
    lean = 0,       // overall upper-body lean (rad)
    lungeX = 0,     // forward combat lunge offset
    breath = 0,     // chest expansion
    shieldPulse = 0,// subtle forward glint on shield parry
    swordArc = 0,   // 0..1 gleaming steel broadsword slash arc!
    slashMode = 'down',
  } = pose;

  const hipY = H * 0.72;
  const chestY = H * 0.44;
  const cosL = Math.cos(-lean), sinL = Math.sin(-lean);
  const cxSrc = W * 0.50;

  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      // Shift back to hero coordinates
      let lx = x - ox - lungeX;
      let ly = y - oy + bob;

      // Upper body gentle lean around hip pivot
      const upperW = 1 - smoothstep(hipY - 8, hipY + 12, ly);
      if (upperW > 0.001 && Math.abs(lean) > 0.001) {
        const dx = lx - cxSrc;
        const dy = ly - hipY;
        const rx = dx * cosL - dy * sinL + cxSrc;
        const ry = dx * sinL + dy * cosL + hipY;
        lx = lx * (1 - upperW) + rx * upperW;
        ly = ly * (1 - upperW) + ry * upperW;
      }

      // Gentle chest breathing scale
      if (Math.abs(breath) > 0.001) {
        const bw = smoothstep(H * 0.22, H * 0.40, ly) * (1 - smoothstep(H * 0.56, H * 0.70, ly));
        lx = cxSrc + (lx - cxSrc) / (1 + breath * bw * 0.045);
        ly = chestY + (ly - chestY) / (1 + breath * bw * 0.03);
      }

      // Smooth continuous booted-leg scissor stride below the tunic hem (ZERO tears!)
      const legW = smoothstep(hipY - 4, hipY + 14, ly);
      if (legW > 0.001 && Math.abs(stride) > 0.001) {
        // Rear/left boot swings opposite front/right boot seamlessly across center
        const bootSide = lx < W * 0.43 ? -1 : 1;
        const footT = clamp01((ly - hipY) / (H - hipY));
        lx -= stride * bootSide * footT * 11.5 * legW;
        // Slightly lift recovering forward boot off turf!
        const liftSide = stride * bootSide > 0 ? 1 : 0;
        ly += liftSide * Math.abs(stride) * footT * 3.8 * legW;
      }

      if (lx < -1 || ly < -1 || lx > W || ly > H) continue;
      const [r, g, b, a] = sampleBicubic(hero, lx, ly);
      if (a <= 0.008) continue;

      let outR = r, outG = g, outB = b;
      // Subtle steel shimmer highlight on shield side during parry frames!
      if (shieldPulse > 0 && lx > W * 0.62 && ly > H * 0.28 && ly < H * 0.66) {
        outR = clamp255(outR + shieldPulse * 48);
        outG = clamp255(outG + shieldPulse * 52);
        outB = clamp255(outB + shieldPulse * 60);
      }
      blendPixel(c.rgba, (y * cellW + x) * 4, outR, outG, outB, a);
    }
  }

  // Draw crisp painted crescent steel broadsword slash arc on active attack frames!
  if (swordArc > 0.02) {
    const arcCx = ox + W * 0.54 + lungeX;
    const arcCy = oy + H * 0.42 - bob;
    const rOut = W * 0.62;
    const rIn = W * 0.34;
    const a0 = slashMode === 'down' ? -1.12 : -0.45;
    const a1 = slashMode === 'down' ? 0.72 : 1.05;
    for (let y = Math.max(0, Math.floor(arcCy - rOut - 2)); y <= Math.min(cellH - 1, Math.ceil(arcCy + rOut + 2)); y++) {
      for (let x = Math.max(0, Math.floor(arcCx - rOut - 2)); x <= Math.min(cellW - 1, Math.ceil(arcCx + rOut + 2)); x++) {
        const dx = x - arcCx, dy = y - arcCy;
        const d = Math.hypot(dx, dy);
        if (d < rIn || d > rOut) continue;
        const ang = Math.atan2(dy, dx);
        if (ang < a0 || ang > a1) continue;
        const u = (ang - a0) / (a1 - a0);
        const rad = (d - rIn) / (rOut - rIn);
        const glow = Math.sin(u * Math.PI) * Math.pow(rad, 0.50);
        // Subtle cool steel outer aura + crisp bright white-gold slash edge so arc pops over grass!
        blendPixel(c.rgba, (y * cellW + x) * 4, 185, 222, 255, clamp01(glow * swordArc * 0.92));
        if (rad > 0.56 && u > 0.14 && u < 0.88) {
          blendPixel(c.rgba, (y * cellW + x) * 4, 255, 252, 224, clamp01(glow * swordArc));
        }
      }
    }
  }

  // Ground-lock lowest boot pixel strictly to groundY (0px hover!)
  let lowY = -1;
  for (let y = cellH - 1; y >= 0 && lowY < 0; y--) {
    const ro = y * cellW * 4;
    for (let x = 0; x < cellW; x++) {
      if (c.rgba[ro + x * 4 + 3] >= 120) { lowY = y; break; }
    }
  }
  if (lowY >= 0 && lowY !== groundY) {
    const dy = groundY - lowY;
    const next = new Uint8ClampedArray(cellW * cellH * 4);
    for (let y = 0; y < cellH; y++) {
      const sy = y - dy;
      if (sy >= 0 && sy < cellH) next.set(c.rgba.subarray(sy * cellW * 4, (sy + 1) * cellW * 4), y * cellW * 4);
    }
    c.rgba.set(next);
  }
  return c;
}

function buildBlueTunicMask(strip) {
  const { width: w, height: h, rgba } = strip;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) {
    const a = rgba[i + 3];
    if (a < 20) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const blueExcess = b - Math.max(r * 1.15, g * 0.92);
    if (b > 72 && blueExcess > 14 && b > r + 22) {
      const wgt = clamp01((blueExcess - 10) / 38);
      const lum = clamp255((0.299 * r + 0.587 * g + 0.114 * b) * 1.75);
      out[i] = lum; out[i + 1] = lum; out[i + 2] = lum;
      out[i + 3] = clamp255(a * wgt);
    }
  }
  return { width: w, height: h, rgba: out };
}

function packStrip(frames) {
  const fw = frames[0].width, fh = frames[0].height;
  const out = makeCanvas(fw * frames.length, fh);
  for (let f = 0; f < frames.length; f++) {
    for (let y = 0; y < fh; y++) {
      out.rgba.set(frames[f].rgba.subarray(y * fw * 4, (y + 1) * fw * 4), (y * out.width + f * fw) * 4);
    }
  }
  return out;
}

const hero = parsePNG(fs.readFileSync(path.join(OUT_DIR, 'soldier.png')));
const W = hero.width, H = hero.height;
const CELL_W = Math.round(W * 1.56);
const CELL_H = Math.round(H * 1.14);
const ox = Math.floor((CELL_W - W) * 0.42);
const oy = Math.floor(H * 0.08);
const groundY = oy + H - 2;

const walkFrames = [];
for (let f = 0; f < 8; f++) {
  const phi = (f / 8) * Math.PI * 2;
  const s = Math.sin(phi);
  walkFrames.push(renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, {
    stride: s * 0.92,
    bob: Math.abs(s) * 2.8,
    lean: 0.05 + s * 0.045,
    breath: s * 0.35,
  }));
}

const idleFrames = [];
for (let f = 0; f < 6; f++) {
  const phi = (f / 6) * Math.PI * 2;
  const b = Math.sin(phi);
  idleFrames.push(renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, {
    stride: 0,
    bob: b * 0.6,
    lean: b * 0.015,
    breath: b,
  }));
}

const fightFrames = [
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: 0.30, lean: 0.06, lungeX: 2 }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: -0.42, bob: -1, lean: -0.14, lungeX: -5 }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: -0.50, bob: -2, lean: -0.18, lungeX: -7 }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: 0.85, bob: 3, lean: 0.24, lungeX: 16, swordArc: 1.0, slashMode: 'down' }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: 0.65, bob: 4, lean: 0.18, lungeX: 12, swordArc: 0.52, slashMode: 'follow' }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: -0.18, bob: 2, lean: -0.05, lungeX: -2, shieldPulse: 1.0 }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: -0.12, bob: 1, lean: -0.03, lungeX: 0, shieldPulse: 0.55 }),
  renderDeformedKnight(hero, CELL_W, CELL_H, ox, oy, groundY, { stride: 0.12, bob: 1, lean: 0.03, lungeX: 2 }),
];

const walkStrip = packStrip(walkFrames);
const idleStrip = packStrip(idleFrames);
const fightStrip = packStrip(fightFrames);

writePNG(path.join(OUT_DIR, 'soldier_walk_strip.png'), walkStrip.width, walkStrip.height, walkStrip.rgba);
writePNG(path.join(OUT_DIR, 'soldier_walk_tunic.png'), walkStrip.width, walkStrip.height, buildBlueTunicMask(walkStrip).rgba);
writePNG(path.join(OUT_DIR, 'soldier_idle_strip.png'), idleStrip.width, idleStrip.height, idleStrip.rgba);
writePNG(path.join(OUT_DIR, 'soldier_idle_tunic.png'), idleStrip.width, idleStrip.height, buildBlueTunicMask(idleStrip).rgba);
writePNG(path.join(OUT_DIR, 'soldier_fight_strip.png'), fightStrip.width, fightStrip.height, fightStrip.rgba);
writePNG(path.join(OUT_DIR, 'soldier_fight_tunic.png'), fightStrip.width, fightStrip.height, buildBlueTunicMask(fightStrip).rgba);

const anchorY = (groundY - 2) / CELL_H;
console.log(`Wrote tear-free soldier strips (cell=${CELL_W}x${CELL_H}, anchorY=${anchorY.toFixed(3)}, walk=8f, idle=6f, fight=8f, maxHoverErr=0px)`);
