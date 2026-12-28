#!/usr/bin/env node
// Flagstead — Distinct Guild Architectural Restyler for all 31 buildings
// Reads backed-up originals from assets/_staging/buildings_orig_v59/<type>.png
// and gives every building unique medieval roof materials (terracotta, golden thatch,
// weathered cedar, mossy oak, alpine slate, charcoal iron-slate, burgundy tile,
// plum slate, dusty-blue driftwood, oxidized verdigris copper) + matching timber trim,
// while preserving 100% of ink outlines, windows, forge fires, hop vines, ore piles & shadows!

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'assets/_staging/buildings_orig_v59');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/buildings/manifest.json'), 'utf8')).buildings;
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/all_buildings_grid_v2.png';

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
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Each building guild gets its own distinct medieval roof palette, trim palette,
// optional plaster warmth tint, and surface texture grain!
// RGB triplets are mid-tone target colors modulated directly by the painted tile's real luminance.
const STYLES = {
  // Centerpiece kept iconic
  headquarters:   null,

  // Woodland / Rustic Timber Guilds
  woodcutter:     { roof: [112, 82, 54],  trim: [108, 78, 48],  plaster: [222, 206, 178], grain: 'wood',   moss: 0.14 },
  forester:       { roof: [88, 108, 62],  trim: [86, 68, 44],   plaster: [224, 214, 186], grain: 'wood',   moss: 0.34 },
  hunter:         { roof: [82, 68, 50],   trim: [74, 58, 40],   plaster: [212, 198, 172], grain: 'wood',   moss: 0.28 },
  barbecue:       { roof: [92, 74, 62],   trim: [84, 62, 46],   fireZone: 0.60, grain: 'wood' },
  well:           { roof: [98, 112, 72],  trim: [118, 92, 62],  grain: 'wood',   moss: 0.26 },

  // Agricultural & Rural Cottages (golden/amber/oat straw thatch!)
  farm:           { roof: [196, 162, 84], trim: [96, 66, 42],   plaster: [232, 222, 194], grain: 'thatch' },
  pigfarm:        { roof: [178, 134, 72], trim: [104, 70, 44],  plaster: [226, 210, 180], grain: 'thatch' },
  donkeyfarm:     { roof: [188, 170, 118],trim: [114, 88, 58],  plaster: [228, 220, 198], grain: 'thatch' },
  house:          { roof: [176, 138, 78], trim: [102, 72, 46],  plaster: [238, 226, 192], grain: 'thatch' },

  // Military & Heavy Stone / Metal Guilds (alpine & charcoal slate!)
  barracks:       { roof: [88, 94, 102],  trim: [74, 68, 64],   grain: 'slate' },
  guardhouse:     { roof: [76, 98, 122],  trim: [78, 68, 56],   grain: 'slate' },
  watchtower:     { roof: [68, 94, 124],  trim: [90, 88, 86],   grain: 'slate' },
  fortress:       { roof: [62, 84, 122],  trim: [86, 68, 54],   grain: 'slate' },
  quarry:         { roof: [134, 138, 136],trim: [108, 102, 92], grain: 'slate',  moss: 0.10 },
  smelter:        { roof: [72, 68, 68],   trim: [68, 56, 48],   fireZone: 0.62, grain: 'slate' },
  armory:         { roof: [82, 88, 96],   trim: [88, 62, 44],   fireZone: 0.62, grain: 'slate' },
  metalworks:     { roof: [98, 86, 78],   trim: [86, 64, 48],   fireZone: 0.62, grain: 'slate' },

  // Waterfront, Civic & Specialty Guilds
  fishery:        { roof: [86, 114, 132], trim: [122, 106, 84], grain: 'wood',   moss: 0.12 },
  sawmill:        { roof: [148, 106, 58], trim: [116, 82, 48],  plaster: [232, 220, 194], grain: 'wood' },
  mill:           { roof: [152, 92, 56],  trim: [94, 66, 46],   grain: 'tile' },
  bakery:         { roof: [182, 92, 54],  trim: [102, 68, 42],  plaster: [238, 220, 178], fireZone: 0.62, grain: 'tile' },
  brewery:        { roof: [122, 52, 60],  trim: [106, 72, 46],  plaster: [230, 218, 194], grain: 'tile' },
  slaughterhouse: { roof: [114, 58, 50],  trim: [78, 56, 42],   grain: 'tile' },
  school:         { roof: [92, 72, 118],  trim: [132, 98, 58],  plaster: [234, 226, 204], grain: 'slate' },
  storehouse:     { roof: [64, 102, 78],  trim: [104, 74, 48],  grain: 'tile' },
  mint:           { roof: [68, 136, 114], trim: [176, 140, 64], plaster: [238, 232, 214], grain: 'copper' },

  // Mountain Mines (distinct roof cap + subtle rock tint matching ore!)
  coal_mine:      { roof: [72, 74, 80],   trim: [72, 62, 54],   mineCapY: 0.44, rockTint: [78, 80, 86],   grain: 'slate' },
  iron_mine:      { roof: [132, 76, 56],  trim: [88, 66, 52],   mineCapY: 0.44, rockTint: [136, 112, 98], grain: 'slate' },
  gold_mine:      { roof: [168, 128, 54], trim: [116, 86, 48],  mineCapY: 0.44, rockTint: [162, 142, 104],grain: 'tile' },
  granite_mine:   { roof: [136, 140, 144],trim: [108, 102, 94], mineCapY: 0.44, rockTint: [162, 162, 158],grain: 'slate' },
};

function restyleImage(type, img, st) {
  if (!st) return img;
  const { width: w, height: h, rgba } = img;
  const out = new Uint8ClampedArray(rgba);
  const fireCutY = st.fireZone ?? 0.99;
  const mineCapY = st.mineCapY ?? 0.99;

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = out[i + 3];
      if (a < 10) continue;
      const r = out[i], g = out[i + 1], b = out[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Preserve crisp dark-umber ink outlines
      if (lum < 0.14) continue;

      // Preserve warm glowing forge fires & lit hearth flames in lower section
      if (ny > fireCutY && r > 195 && g > 105 && b < 135) continue;
      // Preserve bright warm glowing candlelit windows
      if (r > 220 && g > 180 && b < 120 && lum > 0.68) continue;

      // 1. Roof mask (warm terracotta orange-red tiles!)
      const isTerracotta =
        ny < mineCapY &&
        r > 96 &&
        r > g * 1.20 &&
        r > b * 1.56 &&
        (r - b) > 42 &&
        !(ny > 0.68 && (r - g) < 55 && lum < 0.46); // avoid lower warm wood/barrels/steps

      // Restrict roof recolor on cottages with terracotta barrels/logs right at ground level
      const roofFactor = isTerracotta
        ? clamp01((r / Math.max(1, g) - 1.18) * 3.4) *
          clamp01((r / Math.max(1, b) - 1.52) * 2.2) *
          clamp01((mineCapY - ny) / 0.08 + (st.mineCapY ? 0 : 1))
        : 0;

      // 2. Painted teal-cyan timber / shutter trim mask (strictly excludes pure green hop vines!)
      const isTeal =
        g > r * 1.04 &&
        b > r * 1.02 &&
        b >= g * 0.78 &&
        (g + b) * 0.5 - r > 14;
      const tealFactor = isTeal
        ? clamp01((((g + b) * 0.5 - r) - 12) / 26)
        : 0;

      if (roofFactor > 0.04 && st.roof) {
        // Normalize original terracotta luminance (~0.46 mean) -> keeps exact painted tile ridges & shadow!
        let shade = clamp01(lum / 0.46) * 0.96;
        if (st.grain === 'thatch') {
          const fiber = (hash2(x * 1.2, Math.floor(y * 0.35)) - 0.5) * 0.16;
          shade = Math.max(0.28, shade + fiber);
        } else if (st.grain === 'slate') {
          const speck = (hash2(x * 0.8, y * 0.8) - 0.5) * 0.09;
          shade = Math.max(0.28, shade + speck);
        } else if (st.grain === 'wood') {
          const wood = (hash2(Math.floor(x * 0.5), y * 0.9) - 0.5) * 0.11;
          shade = Math.max(0.28, shade + wood);
        } else if (st.grain === 'copper') {
          const patina = Math.sin(x * 0.08 + y * 0.11) * 0.08;
          shade = Math.max(0.32, shade + patina);
        }

        let tr = st.roof[0] * shade;
        let tg = st.roof[1] * shade;
        let tb = st.roof[2] * shade;

        // Subtle moss patches hugging lower roof eaves on rustic woodland/quarry buildings
        if (st.moss && ny > 0.24) {
          const mn = Math.sin(x * 0.19 + y * 0.17) * 0.5 + 0.5;
          const m = clamp01((mn - 0.56) * 2.4) * st.moss * clamp01((ny - 0.24) * 3.0);
          tr = lerp(tr, 78 * shade, m);
          tg = lerp(tg, 108 * shade, m);
          tb = lerp(tb, 52 * shade, m);
        }

        // Preserve slightly higher saturation/contrast on roof mix
        const mix = roofFactor * 0.94;
        out[i] = clamp255(lerp(r, tr, mix));
        out[i + 1] = clamp255(lerp(g, tg, mix));
        out[i + 2] = clamp255(lerp(b, tb, mix));
      } else if (tealFactor > 0.04 && st.trim) {
        const shade = clamp01(lum / 0.36);
        const tr = st.trim[0] * shade;
        const tg = st.trim[1] * shade;
        const tb = st.trim[2] * shade;
        const mix = tealFactor * 0.92;
        out[i] = clamp255(lerp(r, tr, mix));
        out[i + 1] = clamp255(lerp(g, tg, mix));
        out[i + 2] = clamp255(lerp(b, tb, mix));
      } else if (st.plaster && lum > 0.60 && lum < 0.92) {
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        if (sat < 0.24) {
          const mix = 0.24;
          const shade = lum / 0.78;
          out[i] = clamp255(lerp(r, st.plaster[0] * shade, mix));
          out[i + 1] = clamp255(lerp(g, st.plaster[1] * shade, mix));
          out[i + 2] = clamp255(lerp(b, st.plaster[2] * shade, mix));
        }
      } else if (st.rockTint && ny > 0.38 && lum > 0.24 && lum < 0.72) {
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        if ((maxC - minC) < 28) {
          const shade = lum / 0.48;
          const mix = 0.28;
          out[i] = clamp255(lerp(r, st.rockTint[0] * shade, mix));
          out[i + 1] = clamp255(lerp(g, st.rockTint[1] * shade, mix));
          out[i + 2] = clamp255(lerp(b, st.rockTint[2] * shade, mix));
        }
      }
    }
  }
  return { width: w, height: h, rgba: out };
}

const grass = parsePNG(fs.readFileSync(path.join(ROOT, 'assets/terrain/grass.png')));
const keys = Object.keys(MANIFEST);
const results = {};

for (const key of keys) {
  const srcPath = path.join(SRC_DIR, `${key}.png`);
  const orig = parsePNG(fs.readFileSync(srcPath));
  const styled = restyleImage(key, orig, STYLES[key]);
  const outPath = path.join(ROOT, MANIFEST[key].base);
  writePNG(outPath, styled.width, styled.height, styled.rgba);
  results[key] = styled;
}
console.log(`Restyled ${keys.length} buildings cleanly!`);

// Render all 31 restyled buildings on the updated HD grass for visual verification
const cols = 6, rows = Math.ceil(keys.length / cols), cw = 152, ch = 152;
const W = cols * cw, H = rows * ch;
const sheet = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const gi = ((Math.floor(y * 1.5) % grass.height) * grass.width + (Math.floor(x * 1.5) % grass.width)) * 4;
    const di = (y * W + x) * 4;
    sheet[di] = grass.rgba[gi]; sheet[di + 1] = grass.rgba[gi + 1]; sheet[di + 2] = grass.rgba[gi + 2]; sheet[di + 3] = 255;
  }
}
keys.forEach((k, idx) => {
  const im = results[k];
  const sc = Math.min((cw - 14) / im.width, (ch - 14) / im.height);
  const dw = Math.round(im.width * sc), dh = Math.round(im.height * sc);
  const ox = (idx % cols) * cw + Math.round((cw - dw) / 2);
  const oy = Math.floor(idx / cols) * ch + ch - 8 - dh;
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(im.height - 1, Math.floor(y / sc));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(im.width - 1, Math.floor(x / sc));
      const si = (sy * im.width + sx) * 4, a = im.rgba[si + 3] / 255;
      if (a <= 0) continue;
      const di = ((oy + y) * W + ox + x) * 4;
      sheet[di] = clamp255(im.rgba[si] * a + sheet[di] * (1 - a));
      sheet[di + 1] = clamp255(im.rgba[si + 1] * a + sheet[di + 1] * (1 - a));
      sheet[di + 2] = clamp255(im.rgba[si + 2] * a + sheet[di + 2] * (1 - a));
    }
  }
});
writePNG(VERIFY_PATH, W, H, sheet);
console.log(`Wrote ${VERIFY_PATH}`);
