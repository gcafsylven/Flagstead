#!/usr/bin/env node
// Pure-Node generator for 3 rich, painterly 512x320 ground-integration yard PNGs
// (yard_small, yard_medium, yard_large) featuring trodden medieval packed earth,
// damp loam, subtle worn flagstones, limestone pebbles, straw/wood-chip flecks,
// and irregular feathered mossy grass wisps creeping outward so buildings blend
// smoothly into the landscape without harsh cutout edges!
// Also renders building_ground_verify.png showing HQ, woodcutter, sawmill & mill
// on top of the updated assets/terrain/grass.png.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'assets/ground');
const SCRATCH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch';
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });

// --- Pure-Node PNG Reader & Writer ---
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
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(ix, iy, seed), hash2(ix + 1, iy, seed), ux),
    lerp(hash2(ix, iy + 1, seed), hash2(ix + 1, iy + 1, seed), ux),
    uy
  );
}
function fbm(x, y, oct, seed) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    sum += vnoise(x * f, y * f, seed + o * 47) * amp;
    norm += amp; amp *= 0.5; f *= 2.02;
  }
  return sum / norm;
}
function seededRng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function buildYard(name, seed, opts) {
  const W = 512, H = 320;
  const buf = new Float32Array(W * H * 4); // premul RGBA
  const cx = W * 0.50, cy = H * 0.50;
  const rx = W * opts.rxFrac, ry = H * opts.ryFrac;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      // Blend diamond-isometric footprint + soft organic ellipse for natural medieval yards
      const isoD = (Math.abs(nx) * 0.62 + Math.abs(ny) * 0.62) * 0.42 + Math.hypot(nx, ny) * 0.58;
      const nMacro = fbm(x * 0.015, y * 0.022, 4, seed);
      const nMid = fbm(x * 0.055, y * 0.075, 3, seed + 19);
      const nFine = fbm(x * 0.22, y * 0.26, 2, seed + 53);

      const warp = (nMacro - 0.5) * 0.46 + (nMid - 0.5) * 0.22;
      const d = isoD + warp;
      // Soft wide feather so dirt gradually dissolves through moss & soil wisps into grass
      const baseAlpha = opts.coreAlpha * (1 - smoothstep(0.46, 1.06, d));
      if (baseAlpha <= 0.004) continue;

      // Color gradient: warm packed medieval earth center -> damp earthy loam -> mossy olive edge!
      const edgeT = smoothstep(0.42, 0.96, d);
      const tone = nMid * 0.55 + nFine * 0.45;

      // Center packed dirt & subtle warm ochre dust matching timber/stone foundations
      let r = lerp(142, 180, tone);
      let g = lerp(118, 152, tone);
      let b = lerp(80, 108, tone);

      // Damp darker loam crevices
      const damp = Math.max(0, 0.44 - nMid) * 1.65;
      if (damp > 0) {
        const m = Math.min(0.58, damp);
        r = lerp(r, 94, m); g = lerp(g, 76, m); b = lerp(b, 50, m);
      }

      // Mossy olive-green transition rim creeping outward so contrast vs grass disappears!
      const mossMix = clamp01(edgeT * 0.72 + Math.max(0, nMacro - 0.54) * 0.58);
      r = lerp(r, 94, mossMix * 0.58);
      g = lerp(g, 110, mossMix * 0.58);
      b = lerp(b, 56, mossMix * 0.58);

      // Subtle darker ground-contact rim right under the building core
      const ao = 1 - (1 - smoothstep(0.0, 0.48, isoD)) * 0.14;
      const di = (y * W + x) * 4;
      buf[di] = r * ao * baseAlpha;
      buf[di + 1] = g * ao * baseAlpha;
      buf[di + 2] = b * ao * baseAlpha;
      buf[di + 3] = baseAlpha;
    }
  }

  const rng = seededRng(seed + 4242);
  const putBlob = (bx, by, brx, bry, cr, cg, cb, ca) => {
    const x0 = Math.max(0, Math.floor(bx - brx - 1)), x1 = Math.min(W - 1, Math.ceil(bx + brx + 1));
    const y0 = Math.max(0, Math.floor(by - bry - 1)), y1 = Math.min(H - 1, Math.ceil(by + bry + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const q = ((x - bx) * (x - bx)) / (brx * brx) + ((y - by) * (y - by)) / (bry * bry);
        if (q > 1) continue;
        const lit = 0.84 + (1 - q) * 0.24 - ((x - bx) / (brx + 1) + (y - by) / (bry + 1)) * 0.16;
        const sa = ca * (1 - q * q);
        const di = (y * W + x) * 4;
        const inv = 1 - sa;
        buf[di] = cr * lit * sa + buf[di] * inv;
        buf[di + 1] = cg * lit * sa + buf[di + 1] * inv;
        buf[di + 2] = cb * lit * sa + buf[di + 2] * inv;
        buf[di + 3] = sa + buf[di + 3] * inv;
      }
    }
  };

  // Subtle worn limestone flagstones around core doorstep area
  for (let k = 0; k < opts.stones; k++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.14 + Math.sqrt(rng()) * 0.44;
    const bx = cx + Math.cos(ang) * rx * rad;
    const by = cy + Math.sin(ang) * ry * rad * 0.92;
    const s = 148 + rng() * 34;
    putBlob(bx, by, 5 + rng() * 8, 2.5 + rng() * 4, s, s - 6, s - 18, 0.36 + rng() * 0.24);
  }

  // Scattered small gravel pebbles & stray dirt clods
  for (let k = 0; k < opts.pebbles; k++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.10 + Math.sqrt(rng()) * 0.72;
    const bx = cx + Math.cos(ang) * rx * rad;
    const by = cy + Math.sin(ang) * ry * rad;
    const warm = rng() < 0.55;
    if (warm) putBlob(bx, by, 1.5 + rng() * 2.6, 1.0 + rng() * 1.6, 158 + rng() * 32, 146 + rng() * 28, 122 + rng() * 24, 0.48);
    else putBlob(bx, by, 1.5 + rng() * 2.4, 1.0 + rng() * 1.5, 92 + rng() * 24, 74 + rng() * 20, 48 + rng() * 14, 0.45);
  }

  // Tiny stray straw / wood-chip flecks
  for (let k = 0; k < opts.straw; k++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.16 + Math.sqrt(rng()) * 0.55;
    const bx = cx + Math.cos(ang) * rx * rad;
    const by = cy + Math.sin(ang) * ry * rad;
    putBlob(bx, by, 2.4 + rng() * 2.2, 0.9, 178 + rng() * 26, 154 + rng() * 20, 92 + rng() * 18, 0.36);
  }

  // Feathered mossy grass tufts creeping softly around the perimeter (eliminates any oval edge!)
  for (let k = 0; k < opts.tufts; k++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.50 + rng() * 0.46;
    const bx = cx + Math.cos(ang) * rx * rad;
    const by = cy + Math.sin(ang) * ry * rad;
    const blades = 2 + Math.floor(rng() * 3);
    for (let t = 0; t < blades; t++) {
      const bAng = -Math.PI * 0.5 + (rng() - 0.5) * 1.2;
      const len = 4 + rng() * 7;
      for (let s = 0; s <= 6; s++) {
        const u = s / 6;
        const px = bx + (t - 1) * 2.5 + Math.cos(bAng) * len * u;
        const py = by + Math.sin(bAng) * len * u;
        if (px < 1 || py < 1 || px >= W - 1 || py >= H - 1) continue;
        const di = (Math.round(py) * W + Math.round(px)) * 4;
        const sa = 0.48 * (1 - u * 0.55);
        const inv = 1 - sa;
        const gR = 78 + u * 42, gG = 104 + u * 42, gB = 46 + u * 22;
        buf[di] = gR * sa + buf[di] * inv;
        buf[di + 1] = gG * sa + buf[di + 1] * inv;
        buf[di + 2] = gB * sa + buf[di + 2] * inv;
        buf[di + 3] = sa + buf[di + 3] * inv;
      }
    }
  }

  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = buf[i + 3];
    if (a > 0.004) {
      out[i] = clamp255(buf[i] / a);
      out[i + 1] = clamp255(buf[i + 1] / a);
      out[i + 2] = clamp255(buf[i + 2] / a);
      out[i + 3] = clamp255(a * 255);
    }
  }
  const fp = path.join(OUT_DIR, `${name}.png`);
  writePNG(fp, W, H, out);
  console.log(`Wrote assets/ground/${name}.png (${W}x${H}, ${(fs.statSync(fp).size / 1024).toFixed(0)} KB)`);
  return { width: W, height: H, rgba: out };
}

const yards = {
  yard_small:  buildYard('yard_small',  101, { rxFrac: 0.47, ryFrac: 0.45, coreAlpha: 0.96, stones: 14, pebbles: 260, straw: 85, tufts: 190 }),
  yard_medium: buildYard('yard_medium', 202, { rxFrac: 0.48, ryFrac: 0.46, coreAlpha: 0.97, stones: 22, pebbles: 330, straw: 110, tufts: 220 }),
  yard_large:  buildYard('yard_large',  303, { rxFrac: 0.49, ryFrac: 0.47, coreAlpha: 0.98, stones: 30, pebbles: 400, straw: 130, tufts: 250 }),
};

// --- Diagnostic Composite Sheet: HQ, woodcutter, sawmill, mill on updated grass.png ---
const grass = parsePNG(fs.readFileSync(path.join(ROOT, 'assets/terrain/grass.png')));
const bManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/buildings/manifest.json'), 'utf8')).buildings;

function blitScaled(dst, dw, dh, src, dx, dy, tw, th, alpha = 1.0) {
  const sw = Math.max(1, Math.round(tw)), sh = Math.max(1, Math.round(th));
  const ox = Math.round(dx), oy = Math.round(dy);
  for (let y = 0; y < sh; y++) {
    const py = oy + y; if (py < 0 || py >= dh) continue;
    const sy = Math.min(src.height - 1, Math.floor((y / sh) * src.height));
    for (let x = 0; x < sw; x++) {
      const px = ox + x; if (px < 0 || px >= dw) continue;
      const sx = Math.min(src.width - 1, Math.floor((x / sw) * src.width));
      const si = (sy * src.width + sx) * 4;
      const sa = (src.rgba[si + 3] / 255) * alpha;
      if (sa <= 0.004) continue;
      const di = (py * dw + px) * 4;
      const inv = 1 - sa;
      dst[di] = clamp255(src.rgba[si] * sa + dst[di] * inv);
      dst[di + 1] = clamp255(src.rgba[si + 1] * sa + dst[di + 1] * inv);
      dst[di + 2] = clamp255(src.rgba[si + 2] * sa + dst[di + 2] * inv);
      dst[di + 3] = 255;
    }
  }
}

const cw = 340, ch = 260, sw = cw * 2, sh = ch * 2;
const sheet = new Uint8ClampedArray(sw * sh * 4);
for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    const gi = ((Math.floor(y * 2) % grass.height) * grass.width + (Math.floor(x * 2) % grass.width)) * 4;
    const di = (y * sw + x) * 4;
    sheet[di] = grass.rgba[gi]; sheet[di + 1] = grass.rgba[gi + 1]; sheet[di + 2] = grass.rgba[gi + 2]; sheet[di + 3] = 255;
  }
}

const sampleTypes = ['headquarters', 'woodcutter', 'sawmill', 'mill'];
sampleTypes.forEach((type, idx) => {
  const cfg = bManifest[type];
  const img = parsePNG(fs.readFileSync(path.join(ROOT, cfg.base)));
  const r = Math.floor(idx / 2), c = idx % 2;
  const cx = c * cw + cw * 0.5;
  const cy = r * ch + ch * 0.72;
  const drawW = cfg.width * 1.15;
  const drawH = drawW * (img.height / img.width);
  const ox = cx - drawW * (cfg.anchorX ?? 0.5);
  const oy = cy - drawH * (cfg.anchorY ?? 0.74);

  const isHQ = type === 'headquarters';
  const yKey = isHQ || cfg.yard === 'large' ? 'yard_large' : cfg.yard === 'medium' ? 'yard_medium' : 'yard_small';
  const yW = drawW * (isHQ ? 1.48 : 1.50);
  const yH = drawW * (isHQ ? 0.72 : 0.74);
  const yCx = ox + drawW * 0.50;
  const yCy = oy + drawH - yH * (isHQ ? 0.42 : 0.36);
  blitScaled(sheet, sw, sh, yards[yKey], yCx - yW * 0.5, yCy - yH * 0.5, yW, yH, 0.94);

  if (cfg.dirt && cfg.dirtBox) {
    const dirt = parsePNG(fs.readFileSync(path.join(ROOT, cfg.dirt)));
    blitScaled(sheet, sw, sh, dirt, cx + cfg.dirtBox.x * drawW, cy + cfg.dirtBox.y * drawW, cfg.dirtBox.w * drawW, cfg.dirtBox.h * drawW, 0.92);
  }
  if (cfg.shadow && cfg.shadowBox) {
    const shImg = parsePNG(fs.readFileSync(path.join(ROOT, cfg.shadow)));
    blitScaled(sheet, sw, sh, shImg, cx + cfg.shadowBox.x * drawW, cy + cfg.shadowBox.y * drawW, cfg.shadowBox.w * drawW, cfg.shadowBox.h * drawW, 1.0);
  }
  blitScaled(sheet, sw, sh, img, ox, oy, drawW, drawH, 1.0);
});

const verifyFp = path.join(SCRATCH, 'building_ground_verify.png');
writePNG(verifyFp, sw, sh, sheet);
console.log(`Wrote ${verifyFp}`);
