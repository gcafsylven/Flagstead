#!/usr/bin/env node
// Generates the 9-slice UI window/button PNGs (single-colour leather-brown, classic Settlers feel).
// Output: assets/ui/panel.png, button.png, button_active.png
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hash(x, y, s) {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}
function vnoise(x, y, s, f) {
  const fx = x / f, fy = y / f;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// Rounded-rect window: dark outline, light top/left bevel, dark bottom/right shade, flat grained fill.
function makeWindow(w, h, radius, base, opts = {}) {
  const { outline = [34, 22, 12], studs = true, bevel = 1 } = opts;
  const buf = Buffer.alloc(w * h * 4);
  const inside = (x, y, inset) => {
    const cx = Math.min(Math.max(x, radius + inset), w - 1 - radius - inset);
    const cy = Math.min(Math.max(y, radius + inset), h - 1 - radius - inset);
    const dx = x - cx, dy = y - cy;
    const r = radius;
    return x >= inset && y >= inset && x <= w - 1 - inset && y <= h - 1 - inset && dx * dx + dy * dy <= r * r;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!inside(x, y, 0)) { buf[i + 3] = 0; continue; }
      let col;
      if (!inside(x, y, 2)) {
        col = outline; // 2px outline
      } else {
        const grain = (vnoise(x, y, 1, 7) - 0.5) * 9 + (hash(x, y, 3) - 0.5) * 7;
        col = base.map((c) => c + grain);
        // bevel: light on top/left, dark on bottom/right (3px)
        const edgeTop = !inside(x, y + 3 * bevel, 2) && inside(x, y, 2) && y < h / 2;
        const edgeBot = !inside(x, y - 3 * bevel, 2) && y >= h / 2;
        const edgeL = !inside(x + 3 * bevel, y, 2) && x < w / 2;
        const edgeR = !inside(x - 3 * bevel, y, 2) && x >= w / 2;
        if (edgeTop || edgeL) col = col.map((c) => Math.min(255, c * 1.22 + 8));
        if (edgeBot || edgeR) col = col.map((c) => c * 0.72);
      }
      buf[i] = Math.max(0, Math.min(255, col[0]));
      buf[i + 1] = Math.max(0, Math.min(255, col[1]));
      buf[i + 2] = Math.max(0, Math.min(255, col[2]));
      buf[i + 3] = 255;
    }
  }
  if (studs) {
    const s = radius * 0.5 + 3;
    for (const [sx, sy] of [[s, s], [w - 1 - s, s], [s, h - 1 - s], [w - 1 - s, h - 1 - s]]) {
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
        const d = Math.hypot(x, y);
        if (d > 3) continue;
        const i = ((Math.round(sy) + y) * w + Math.round(sx) + x) * 4;
        const lit = Math.max(0, 1 - Math.hypot(x + 1, y + 1) / 3.5);
        const v = 70 + lit * 150;
        buf[i] = v; buf[i + 1] = v * 0.8; buf[i + 2] = v * 0.45; buf[i + 3] = 255;
      }
    }
  }
  return buf;
}

const outDir = path.resolve('assets/ui');
fs.mkdirSync(outDir, { recursive: true });
const BASE = [112, 80, 50];
fs.writeFileSync(path.join(outDir, 'panel.png'), encodePNG(96, 96, makeWindow(96, 96, 14, BASE)));
fs.writeFileSync(path.join(outDir, 'button.png'), encodePNG(48, 40, makeWindow(48, 40, 8, [138, 100, 60], { studs: false })));
fs.writeFileSync(path.join(outDir, 'button_active.png'), encodePNG(48, 40, makeWindow(48, 40, 8, [196, 148, 66], { studs: false })));
console.log('UI PNGs written to', outDir);
