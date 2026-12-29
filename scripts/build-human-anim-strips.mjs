#!/usr/bin/env node
// Pure-Node + /usr/bin/sips Style-4 Articulated Worker Animation Strip Generator
// Extracts high-res figurine parts from lab_style4_figurine_sheet_1797357422331.jpg (Cell 0)
// and synthesizes 5 smooth 2-bone skinned PNG strips:
//   - assets/humans/villager_walk_strip.png      (8 frames, 896x160)
//   - assets/humans/villager_carry_strip.png     (8 frames, 896x160)
//   - assets/humans/villager_carry_arm_strip.png (8 frames, 896x160)
//   - assets/humans/villager_chop_strip.png      (6 frames, 768x160)
//   - assets/humans/villager_mine_strip.png      (6 frames, 768x160)
//   - assets/humans/villager_build_strip.png     (6 frames, 768x160)

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ARTIFACT_DIR = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67';
const SRC_JPG = path.join(ARTIFACT_DIR, 'lab_style4_figurine_sheet_1797357422331.jpg');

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
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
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
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < height; y++) {
    const ro = y * stride, f = raw[ro];
    for (let i = 0; i < width * bpp; i++) {
      const x = raw[ro + 1 + i];
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      cur[i] = f === 1 ? (x + a) & 255 : f === 2 ? (x + b) & 255 : f === 3 ? (x + ((a + b) >> 1)) & 255 : f === 4 ? (x + paeth(a, b, c)) & 255 : x;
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
const crc32 = (b) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
};
function writePNG(filepath, width, height, rgba) {
  fs.mkdirSync(path.dirname(filepath), { recursive: true });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * stride + 1);
  }
  fs.writeFileSync(filepath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })), pngChunk('IEND', Buffer.alloc(0)),
  ]));
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (u) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Load Cell 0 & Cut Clean Transparent Foreground
// ---------------------------------------------------------------------------
const tmpPng = `/tmp/s4_sheet_${process.pid}.png`;
execFileSync('/usr/bin/sips', ['-s', 'format', 'png', SRC_JPG, '--out', tmpPng], { stdio: 'ignore' });
const sheet = parsePNG(fs.readFileSync(tmpPng));
fs.unlinkSync(tmpPng);

// Extract Cell 0 region (x: 40..335, y: 120..635) into local buffer
const OX = 40, OY = 120, CW = 295, CH = 515;
const cell = { width: CW, height: CH, rgba: new Uint8ClampedArray(CW * CH * 4) };
for (let y = 0; y < CH; y++) {
  for (let x = 0; x < CW; x++) {
    const si = ((OY + y) * sheet.width + (OX + x)) * 4;
    const di = (y * CW + x) * 4;
    cell.rgba[di] = sheet.rgba[si];
    cell.rgba[di + 1] = sheet.rgba[si + 1];
    cell.rgba[di + 2] = sheet.rgba[si + 2];
    cell.rgba[di + 3] = 255;
  }
}

// Flood-fill remove background starting from all 4 borders
{
  const visited = new Uint8Array(CW * CH);
  const q = new Int32Array(CW * CH);
  let head = 0, tail = 0;
  const isBg = (p) => {
    const i = p * 4;
    const r = cell.rgba[i], g = cell.rgba[i + 1], b = cell.rgba[i + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mn >= 232 && (mx - mn) <= 18;
  };
  for (let x = 0; x < CW; x++) {
    for (const p of [x, (CH - 1) * CW + x]) {
      if (!visited[p] && isBg(p)) { visited[p] = 1; q[tail++] = p; }
    }
  }
  for (let y = 0; y < CH; y++) {
    for (const p of [y * CW, y * CW + (CW - 1)]) {
      if (!visited[p] && isBg(p)) { visited[p] = 1; q[tail++] = p; }
    }
  }
  while (head < tail) {
    const p = q[head++];
    cell.rgba[p * 4 + 3] = 0;
    const x = p % CW, y = (p - x) / CW;
    if (x > 0 && !visited[p - 1] && isBg(p - 1)) { visited[p - 1] = 1; q[tail++] = p - 1; }
    if (x < CW - 1 && !visited[p + 1] && isBg(p + 1)) { visited[p + 1] = 1; q[tail++] = p + 1; }
    if (y > 0 && !visited[p - CW] && isBg(p - CW)) { visited[p - CW] = 1; q[tail++] = p - CW; }
    if (y < CH - 1 && !visited[p + CW] && isBg(p + CW)) { visited[p + CW] = 1; q[tail++] = p + CW; }
  }
  // Smooth anti-alias & de-white 1px edge pixels
  const snap = new Uint8Array(CW * CH);
  for (let i = 0; i < CW * CH; i++) snap[i] = cell.rgba[i * 4 + 3];
  for (let y = 1; y < CH - 1; y++) {
    for (let x = 1; x < CW - 1; x++) {
      const p = y * CW + x;
      if (snap[p] === 0) continue;
      const z = (snap[p - 1] === 0) + (snap[p + 1] === 0) + (snap[p - CW] === 0) + (snap[p + CW] === 0);
      if (z > 0) {
        const i = p * 4;
        const lum = (cell.rgba[i] + cell.rgba[i + 1] + cell.rgba[i + 2]) / 3;
        if (lum > 185) {
          cell.rgba[i + 3] = clamp255(255 - z * 45);
          cell.rgba[i] = clamp255(cell.rgba[i] * 0.85);
          cell.rgba[i + 1] = clamp255(cell.rgba[i + 1] * 0.85);
          cell.rgba[i + 2] = clamp255(cell.rgba[i + 2] * 0.85);
        }
      }
    }
  }
}

// Helper: convert global sheet (sx, sy) to local cell coords
const lc = (sx, sy) => [sx - OX, sy - OY];
function lerpStops(stops, val) {
  if (val <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (val <= stops[i + 1][0]) {
      const t = (val - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
      return stops[i][1] + (stops[i + 1][1] - stops[i][1]) * t;
    }
  }
  return stops[stops.length - 1][1];
}

// Cutout Part Buffers (with clean alpha)
function makePartBuf(maskFn) {
  const b = { width: CW, height: CH, rgba: new Uint8ClampedArray(CW * CH * 4) };
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      if (cell.rgba[i + 3] === 0) continue;
      const sx = x + OX, sy = y + OY;
      const m = maskFn(sx, sy, x, y);
      if (m > 0.01) {
        b.rgba[i] = cell.rgba[i];
        b.rgba[i + 1] = cell.rgba[i + 1];
        b.rgba[i + 2] = cell.rgba[i + 2];
        b.rgba[i + 3] = clamp255(cell.rgba[i + 3] * clamp01(m));
      }
    }
  }
  return b;
}

// Left/Near Arm split curve in global sheet coords (cleanly separates arm from tunic)
const nearArmSplitStops = [[294, 152], [322, 145], [356, 134], [386, 126], [460, 116]];
const farArmSplitStops = [[300, 245], [344, 247], [380, 249], [440, 251]];

function keepLargestComponent(part) {
  const w = part.width, h = part.height, d = part.rgba;
  const vis = new Int32Array(w * h);
  const q = new Int32Array(w * h);
  let bestSize = 0, bestId = 0, cid = 0;
  for (let s = 0; s < w * h; s++) {
    if (d[s * 4 + 3] < 20 || vis[s]) continue;
    cid++;
    let hd = 0, tl = 0;
    vis[s] = cid; q[tl++] = s;
    while (hd < tl) {
      const p = q[hd++], x = p % w, y = (p - x) / w;
      if (x > 0 && d[(p - 1) * 4 + 3] >= 20 && !vis[p - 1]) { vis[p - 1] = cid; q[tl++] = p - 1; }
      if (x < w - 1 && d[(p + 1) * 4 + 3] >= 20 && !vis[p + 1]) { vis[p + 1] = cid; q[tl++] = p + 1; }
      if (y > 0 && d[(p - w) * 4 + 3] >= 20 && !vis[p - w]) { vis[p - w] = cid; q[tl++] = p - w; }
      if (y < h - 1 && d[(p + w) * 4 + 3] >= 20 && !vis[p + w]) { vis[p + w] = cid; q[tl++] = p + w; }
    }
    if (tl > bestSize) { bestSize = tl; bestId = cid; }
  }
  for (let i = 0; i < w * h; i++) {
    if (vis[i] !== bestId) {
      d[i * 4] = 0; d[i * 4 + 1] = 0; d[i * 4 + 2] = 0; d[i * 4 + 3] = 0;
    }
  }
  return part;
}

const headPart = makePartBuf((sx, sy) => {
  if (sy > 292) return 0;
  if (sy > 276) return 1 - smoothstep((sy - 276) / 16);
  return 1;
});

const armPart = keepLargestComponent(makePartBuf((sx, sy) => {
  if (sy < 292 || sy > 466) return 0;
  const splitX = lerpStops(nearArmSplitStops, sy);
  const dCap = Math.hypot(sx - 136, sy - 318);
  if (sx <= splitX) {
    if (dCap > 20 && sy < 306) return smoothstep((sy - 292) / 14);
    return 1;
  }
  if (dCap <= 17) return 1 - smoothstep((dCap - 11) / 6);
  return 0;
}));

const torsoPart = keepLargestComponent(makePartBuf((sx, sy) => {
  if (sy < 272 || sy > 488) return 0;
  const lx = lerpStops(nearArmSplitStops, sy);
  const rx = lerpStops(farArmSplitStops, sy);
  if (sx < lx || sx > rx) return 0;
  let a = 1;
  if (sy < 284) a *= smoothstep((sy - 272) / 12);
  if (sy > 470) a *= 1 - smoothstep((sy - 470) / 18);
  return a;
}));

const legPart = makePartBuf((sx, sy) => {
  if (sy < 454 || sx < 200) return 0;
  // Circular hip ball-joint cap centered at (234, 476)
  if (sy < 476) {
    const dCap = Math.hypot(sx - 234, sy - 476);
    if (dCap > 24) return 0;
    return 1 - smoothstep((dCap - 16) / 8);
  }
  return 1;
});

// ---------------------------------------------------------------------------
// Bilinear Sampler & 2-Bone Geometric Miter-Blended Skinning Renderer
// ---------------------------------------------------------------------------
function sampleBilinear(img, fx, fy) {
  if (fx < 0 || fx >= img.width - 1 || fy < 0 || fy >= img.height - 1) return [0, 0, 0, 0];
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
  const i00 = (y0 * img.width + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + img.width * 4;
  const i11 = i01 + 4;
  const a = img.rgba[i00 + 3] * w00 + img.rgba[i10 + 3] * w10 + img.rgba[i01 + 3] * w01 + img.rgba[i11 + 3] * w11;
  if (a < 1) return [0, 0, 0, 0];
  return [
    (img.rgba[i00] * img.rgba[i00 + 3] * w00 + img.rgba[i10] * img.rgba[i10 + 3] * w10 + img.rgba[i01] * img.rgba[i01 + 3] * w01 + img.rgba[i11] * img.rgba[i11 + 3] * w11) / a,
    (img.rgba[i00 + 1] * img.rgba[i00 + 3] * w00 + img.rgba[i10 + 1] * img.rgba[i10 + 3] * w10 + img.rgba[i01 + 1] * img.rgba[i01 + 3] * w01 + img.rgba[i11 + 1] * img.rgba[i11 + 3] * w11) / a,
    (img.rgba[i00 + 2] * img.rgba[i00 + 3] * w00 + img.rgba[i10 + 2] * img.rgba[i10 + 3] * w10 + img.rgba[i01 + 2] * img.rgba[i01 + 3] * w01 + img.rgba[i11 + 2] * img.rgba[i11 + 3] * w11) / a,
    a,
  ];
}

function blendPx(dst, x, y, r, g, b, a) {
  if (x < 0 || x >= dst.width || y < 0 || y >= dst.height || a <= 0.5) return;
  const i = (y * dst.width + x) * 4;
  const sa = a / 255, da = dst.rgba[i + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa < 1e-4) return;
  dst.rgba[i] = clamp255((r * sa + dst.rgba[i] * da * (1 - sa)) / oa);
  dst.rgba[i + 1] = clamp255((g * sa + dst.rgba[i + 1] * da * (1 - sa)) / oa);
  dst.rgba[i + 2] = clamp255((b * sa + dst.rgba[i + 2] * da * (1 - sa)) / oa);
  dst.rgba[i + 3] = clamp255(oa * 255);
}

function blendMaskPx(maskBuf, w, x, y, lum, clothWeight, totalAlpha) {
  if (x < 0 || x >= w || totalAlpha <= 0.5) return;
  const H = maskBuf.length / (w * 2);
  if (y < 0 || y >= H) return;
  const idx = (y * w + x) * 2;
  const sa = clamp01(totalAlpha / 255);
  // Blend incoming clothWeight (0 for non-cloth parts like skin/tools/pants -> cleanly erases obscured mask!)
  const newW = clothWeight * sa + maskBuf[idx + 1] * (1 - sa);
  if (newW > 0.004) {
    const cPart = lum * (clothWeight * sa);
    const prevPart = maskBuf[idx] * (maskBuf[idx + 1] * (1 - sa));
    maskBuf[idx] = clamp255((cPart + prevPart) / newW);
  }
  maskBuf[idx + 1] = newW;
}

function drawRigidPart(dst, src, pivX, pivY, dstX, dstY, angleRad, bright = 1.0, maskCtx = null) {
  const cos = Math.cos(-angleRad), sin = Math.sin(-angleRad);
  const minX = Math.max(0, Math.floor(dstX - 160)), maxX = Math.min(dst.width - 1, Math.ceil(dstX + 160));
  const minY = Math.max(0, Math.floor(dstY - 240)), maxY = Math.min(dst.height - 1, Math.ceil(dstY + 120));
  for (let y = minY; y <= maxY; y++) {
    const dy = y - dstY;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - dstX;
      const sx = pivX + dx * cos - dy * sin;
      const sy = pivY + dx * sin + dy * cos;
      const [r, g, b, a] = sampleBilinear(src, sx, sy);
      if (a > 1) {
        blendPx(dst, x, y, r * bright, g * bright, b * bright, a);
        if (maskCtx) {
          let wCloth = 0, lum = 180;
          if (maskCtx.isCloth) {
            const blueness = clamp01(((b - r) - 8) / 22) * (b >= g - 4 ? 1 : 0);
            wCloth = blueness;
            lum = ((r * 0.28 + g * 0.52 + b * 0.20) * bright / 108) * 180;
          }
          blendMaskPx(maskCtx.buf, dst.width, x, y, lum, wCloth, a);
        }
      }
    }
  }
}

// 2-Bone Geometric-Bisector Skinned Limb Renderer
function draw2BoneLimb(dst, src, P0, P1, P2, Q0, dir1Rad, dir2Rad, flipRestX = false, bright = 1.0, padR = 44, maskCtx = null) {
  const len1 = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
  const len2 = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]);
  const u1 = [(P1[0] - P0[0]) / len1, (P1[1] - P0[1]) / len1];
  const n1 = [-u1[1], u1[0]];
  const u2 = [(P2[0] - P1[0]) / len2, (P2[1] - P1[1]) / len2];
  const n2 = [-u2[1], u2[0]];

  const v1 = [Math.cos(dir1Rad), Math.sin(dir1Rad)];
  const m1 = [-v1[1], v1[0]];
  const Q1 = [Q0[0] + v1[0] * len1, Q0[1] + v1[1] * len1];
  const v2 = [Math.cos(dir2Rad), Math.sin(dir2Rad)];
  const m2 = [-v2[1], v2[0]];
  const Q2 = [Q1[0] + v2[0] * len2, Q1[1] + v2[1] * len2];

  // Angle bisector vector at joint Q1 for clean miter blending
  let bx = v1[0] + v2[0], by = v1[1] + v2[1];
  const bLen = Math.hypot(bx, by) || 1;
  bx /= bLen; by /= bLen;

  const minX = Math.max(0, Math.floor(Math.min(Q0[0], Q1[0], Q2[0]) - padR));
  const maxX = Math.min(dst.width - 1, Math.ceil(Math.max(Q0[0], Q1[0], Q2[0]) + padR));
  const minY = Math.max(0, Math.floor(Math.min(Q0[1], Q1[1], Q2[1]) - padR));
  const maxY = Math.min(dst.height - 1, Math.ceil(Math.max(Q0[1], Q1[1], Q2[1]) + padR));

  const blendW = 14;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const qx0 = x - Q0[0], qy0 = y - Q0[1];
      const s1 = qx0 * v1[0] + qy0 * v1[1];
      const t1 = (qx0 * m1[0] + qy0 * m1[1]) * (flipRestX ? -1 : 1);

      const qx1 = x - Q1[0], qy1 = y - Q1[1];
      const s2 = qx1 * v2[0] + qy1 * v2[1];
      const t2 = (qx1 * m2[0] + qy1 * m2[1]) * (flipRestX ? -1 : 1);

      const dJoint = qx1 * bx + qy1 * by;
      let w = smoothstep((dJoint + blendW) / (2 * blendW));
      if (s1 < 6) w = 0;

      const sx1 = P0[0] + u1[0] * s1 + n1[0] * t1;
      const sy1 = P0[1] + u1[1] * s1 + n1[1] * t1;
      const sx2 = P1[0] + u2[0] * s2 + n2[0] * t2;
      const sy2 = P1[1] + u2[1] * s2 + n2[1] * t2;

      const sx = sx1 * (1 - w) + sx2 * w;
      const sy = sy1 * (1 - w) + sy2 * w;
      const [r, g, b, a] = sampleBilinear(src, sx, sy);
      if (a > 1) {
        blendPx(dst, x, y, r * bright, g * bright, b * bright, a);
        if (maskCtx) {
          let wCloth = 0, lum = 180;
          if (maskCtx.isCloth) {
            const blueness = clamp01(((b - r) - 8) / 22) * (b >= g - 4 ? 1 : 0);
            wCloth = blueness;
            lum = ((r * 0.28 + g * 0.52 + b * 0.20) * bright / 108) * 180;
          }
          blendMaskPx(maskCtx.buf, dst.width, x, y, lum, wCloth, a);
        }
      }
    }
  }
  return { Q1, Q2 };
}

// ---------------------------------------------------------------------------
// 3D-Shaded In-Hand Working Tools (Axe, Pickaxe, Hammer, Rod, Bow, Scythe, Bucket, Spade, Knife)
// ---------------------------------------------------------------------------
function draw3DToolInCell(dst, kind, gripX, gripY, angRad, maskBuf = null, extra = {}) {
  const ux = Math.cos(angRad), uy = Math.sin(angRad);
  const nx = -uy, ny = ux;
  const LX = -0.5, LY = -0.65, LZ = 0.57;

  const paintPx = (x, y, r, g, b, a) => {
    blendPx(dst, x, y, r, g, b, a);
    if (maskBuf) blendMaskPx(maskBuf, dst.width, x, y, 0, 0, a);
  };

  const paintCyl = (x1, y1, x2, y2, rad, colFn) => {
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - rad - 2));
    const maxX = Math.min(dst.width - 1, Math.ceil(Math.max(x1, x2) + rad + 2));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - rad - 2));
    const maxY = Math.min(dst.height - 1, Math.ceil(Math.max(y1, y2) + rad + 2));
    const vx = x2 - x1, vy = y2 - y1, len = Math.hypot(vx, vy) || 1;
    const tx = vx / len, ty = vy / len, pxN = -ty, pyN = tx;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = clamp01(((x - x1) * vx + (y - y1) * vy) / (len * len));
        const cx = x1 + vx * t, cy = y1 + vy * t;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad + 1.2) {
          const cov = clamp01((rad + 1.2 - d) * 0.9);
          const sn = ((x - cx) * pxN + (y - cy) * pyN) / Math.max(0.5, rad);
          const nz = Math.sqrt(Math.max(0.05, 1 - sn * sn));
          const dot = Math.max(0, (pxN * sn) * LX + (pyN * sn) * LY + nz * LZ);
          const [r, g, b] = colFn(t, dot, sn);
          paintPx(x, y, r, g, b, 255 * cov);
        }
      }
    }
  };

  const paintCircle = (cx, cy, rad, colFn) => {
    const minX = Math.max(0, Math.floor(cx - rad - 2));
    const maxX = Math.min(dst.width - 1, Math.ceil(cx + rad + 2));
    const minY = Math.max(0, Math.floor(cy - rad - 2));
    const maxY = Math.min(dst.height - 1, Math.ceil(cy + rad + 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rad, dy = (y - cy) / rad;
        const d = Math.hypot(dx, dy);
        if (d <= 1.08) {
          const cov = clamp01((1.08 - d) / 0.16);
          const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.99, d * d)));
          const dot = Math.max(0, dx * LX + dy * LY + nz * LZ);
          const [r, g, b] = colFn(dx, dy, dot, nz);
          paintPx(x, y, r, g, b, 255 * cov);
        }
      }
    }
  };

  const paintPoly = (pts, colFn) => {
    let minX = dst.width, maxX = 0, minY = dst.height, maxY = 0;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    minX = Math.max(0, Math.floor(minX - 1)); maxX = Math.min(dst.width - 1, Math.ceil(maxX + 1));
    minY = Math.max(0, Math.floor(minY - 1)); maxY = Math.min(dst.height - 1, Math.ceil(maxY + 1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let hits = 0;
        for (const [ox, oy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
          const px = x + ox, py = y + oy;
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-6) + xi)) inside = !inside;
          }
          if (inside) hits++;
        }
        if (hits > 0) {
          const [r, g, b] = colFn(x, y);
          paintPx(x, y, r, g, b, (255 * hits) / 4);
        }
      }
    }
  };

  if (kind === 'rod') {
    // Graceful tapered bamboo fishing pole curving gently forward + vertical line & red/white bobber!
    const rodLen = 212;
    const buttX = gripX - ux * 32, buttY = gripY - uy * 32;
    const segs = 8;
    const bend = extra.rodBend ?? 0.16;
    const pts = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const drop = t * t * bend * rodLen;
      pts.push([buttX + ux * (t * (rodLen + 32)), buttY + uy * (t * (rodLen + 32)) + drop]);
    }
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const rad = 5.4 - t * 3.1;
      paintCyl(pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1], rad, (u, dot) => {
        const lit = 0.58 + dot * 0.62;
        return t < 0.22
          ? [122 * lit, 78 * lit, 40 * lit]   // warm cork grip
          : [178 * lit, 134 * lit, 66 * lit]; // honey bamboo rod
      });
      // Subtle bamboo node rings
      if (s > 1 && s < segs) {
        paintCircle(pts[s][0], pts[s][1], rad + 0.6, () => [102, 70, 32]);
      }
    }
    const tip = pts[segs];
    const lineDrop = extra.lineDrop ?? 168;
    const bobX = Math.min(dst.width - 14, tip[0] + (extra.bobSway || 0));
    const bobY = Math.min(dst.height - 20, tip[1] + lineDrop);
    // Slender shimmering fishing line
    paintCyl(tip[0], tip[1], bobX, bobY - 8, 1.5, () => [226, 240, 248]);
    // Crisp red-and-white cork bobber!
    paintCircle(bobX, bobY, 10.5, (dx, dy, dot) => {
      const lit = 0.62 + dot * 0.56;
      const isTop = dy < -0.05;
      if (isTop && dx < -0.15 && dy < -0.25 && dot > 0.72) return [255, 225, 220];
      return isTop ? [clamp255(222 * lit), clamp255(44 * lit), clamp255(40 * lit)]
                   : [clamp255(242 * lit), clamp255(240 * lit), clamp255(234 * lit)];
    });
    // Tiny top bobber peg
    paintCyl(bobX, bobY - 10, bobX, bobY - 17, 2.0, () => [212, 48, 38]);
    return;
  }

  if (kind === 'bow') {
    const pull = clamp01(extra.drawPull ?? 0.5);
    const arrowOut = extra.arrowOut !== false;
    const bowH = 88;
    // Curved wooden recurve bow stave centered at gripX, gripY
    const bowPts = [];
    const bowSegs = 10;
    for (let s = 0; s <= bowSegs; s++) {
      const t = (s / bowSegs) * 2 - 1; // -1..+1
      const curve = -(t * t) * (24 + pull * 10);
      const bx = gripX + nx * (t * bowH) + ux * curve;
      const by = gripY + ny * (t * bowH) + uy * curve;
      bowPts.push([bx, by]);
    }
    const topTip = bowPts[0];
    const botTip = bowPts[bowPts.length - 1];
    const midNockX = (topTip[0] + botTip[0]) * 0.5 - ux * (pull * 46);
    const midNockY = (topTip[1] + botTip[1]) * 0.5 - uy * (pull * 46);
    // Taut pale bowstring
    paintCyl(topTip[0], topTip[1], midNockX, midNockY, 1.8, () => [232, 224, 200]);
    paintCyl(botTip[0], botTip[1], midNockX, midNockY, 1.8, () => [232, 224, 200]);
    // Sculpted bow wood limbs
    for (let s = 0; s < bowSegs; s++) {
      const edge = Math.abs((s / bowSegs) * 2 - 1);
      paintCyl(bowPts[s][0], bowPts[s][1], bowPts[s + 1][0], bowPts[s + 1][1], 5.6 - edge * 2.1, (u, dot) => {
        const lit = 0.55 + dot * 0.62;
        return [136 * lit, 82 * lit, 36 * lit];
      });
    }
    // Leather bow grip wrap
    paintCyl(gripX - nx * 12, gripY - ny * 12, gripX + nx * 12, gripY + ny * 12, 6.2, (u, dot) => {
      const lit = 0.52 + dot * 0.56;
      return [76 * lit, 48 * lit, 28 * lit];
    });
    if (arrowOut) {
      const aLen = 114;
      const aTipX = midNockX + ux * aLen, aTipY = midNockY + uy * aLen;
      paintCyl(midNockX, midNockY, aTipX, aTipY, 2.4, (u, dot) => {
        const lit = 0.65 + dot * 0.5;
        return [182 * lit, 146 * lit, 90 * lit];
      });
      // Gleaming steel broadhead
      const p = (u, n) => [aTipX + ux * u + nx * n, aTipY + uy * u + ny * n];
      paintPoly([p(18, 0), p(-6, -8), p(-2, 0), p(-6, 8)], () => [212, 222, 232]);
      // White feather fletching
      const f = (u, n) => [midNockX + ux * u + nx * n, midNockY + uy * u + ny * n];
      paintPoly([f(0, -1), f(16, -9), f(22, -2)], () => [244, 240, 230]);
      paintPoly([f(0, 1), f(16, 9), f(22, 2)], () => [232, 226, 214]);
    }
    return;
  }

  if (kind === 'scythe') {
    const buttX = gripX - ux * 34, buttY = gripY - uy * 34;
    const tipX = gripX + ux * 136, tipY = gripY + uy * 136;
    paintCyl(buttX, buttY, tipX, tipY, 5.4, (t, dot) => {
      const lit = 0.58 + dot * 0.60;
      return [148 * lit, 98 * lit, 48 * lit];
    });
    // Side wooden handle grip
    paintCyl(gripX + ux * 18, gripY + uy * 18, gripX + ux * 22 + nx * 24, gripY + uy * 22 + ny * 24, 4.4, (t, dot) => {
      const lit = 0.55 + dot * 0.58;
      return [122 * lit, 78 * lit, 36 * lit];
    });
    // Sweeping curved gleaming steel reaping blade
    const p = (u, n) => [tipX + ux * u + nx * n, tipY + uy * u + ny * n];
    paintPoly(
      [p(-6, -2), p(8, -2), p(12, 28), p(4, 62), p(-14, 96), p(-34, 114), p(-20, 86), p(-8, 52), p(-6, 22)],
      (x, y) => {
        const edge = ((x - tipX) * nx + (y - tipY) * ny) / 96;
        const shade = 0.78 + clamp01(edge) * 0.44;
        return [clamp255(184 * shade), clamp255(198 * shade), clamp255(212 * shade)];
      }
    );
    return;
  }

  if (kind === 'bucket') {
    // 3D-shaded wooden stave pail hanging below gripX, gripY
    const cx = gripX + 2, cy = gripY + 34;
    const bw = 28, bh = 38;
    // Curved bail wire handle
    paintCyl(gripX - 18, gripY + 18, gripX, gripY - 2, 2.2, () => [96, 102, 110]);
    paintCyl(gripX + 22, gripY + 18, gripX, gripY - 2, 2.2, () => [96, 102, 110]);
    // Tapered wooden body
    paintPoly(
      [[cx - bw, cy - bh * 0.5], [cx + bw, cy - bh * 0.5], [cx + bw * 0.76, cy + bh * 0.55], [cx - bw * 0.76, cy + bh * 0.55]],
      (x, y) => {
        const sn = (x - cx) / bw;
        const lit = 0.72 - sn * 0.24;
        return [clamp255(148 * lit), clamp255(98 * lit), clamp255(52 * lit)];
      }
    );
    // Dark iron hoop bands
    paintCyl(cx - bw * 0.94, cy - bh * 0.22, cx + bw * 0.94, cy - bh * 0.22, 3.2, () => [72, 78, 86]);
    paintCyl(cx - bw * 0.82, cy + bh * 0.28, cx + bw * 0.82, cy + bh * 0.28, 3.2, () => [72, 78, 86]);
    // Pale water glint rim inside top of bucket
    paintCyl(cx - bw * 0.78, cy - bh * 0.48, cx + bw * 0.78, cy - bh * 0.48, 5.2, () => [118, 188, 232]);
    return;
  }

  if (kind === 'spade') {
    const buttX = gripX - ux * 28, buttY = gripY - uy * 28;
    const tipX = gripX + ux * 102, tipY = gripY + uy * 102;
    paintCyl(buttX, buttY, tipX, tipY, 5.2, (t, dot) => {
      const lit = 0.56 + dot * 0.62;
      return [148 * lit, 96 * lit, 48 * lit];
    });
    // T-handle grip at butt
    paintCyl(buttX - nx * 14, buttY - ny * 14, buttX + nx * 14, buttY + ny * 14, 4.8, (t, dot) => {
      const lit = 0.56 + dot * 0.58;
      return [116 * lit, 72 * lit, 34 * lit];
    });
    // Pointed steel spade blade
    const p = (u, n) => [tipX + ux * u + nx * n, tipY + uy * u + ny * n];
    paintPoly([p(-4, -18), p(26, -18), p(48, 0), p(26, 18), p(-4, 18)], (x, y) => {
      const dist = ((x - tipX) * ux + (y - tipY) * uy) / 48;
      const shade = 0.76 + clamp01(dist) * 0.40;
      return [clamp255(172 * shade), clamp255(184 * shade), clamp255(198 * shade)];
    });
    return;
  }

  if (kind === 'knife') {
    const buttX = gripX - ux * 14, buttY = gripY - uy * 14;
    const tipX = gripX + ux * 46, tipY = gripY + uy * 46;
    paintCyl(buttX, buttY, gripX + ux * 8, gripY + uy * 8, 5.2, (t, dot) => {
      const lit = 0.55 + dot * 0.55;
      return [94 * lit, 58 * lit, 32 * lit];
    });
    const p = (u, n) => [gripX + ux * u + nx * n, gripY + uy * u + ny * n];
    paintPoly([p(8, -5), p(36, -6), p(50, 2), p(32, 9), p(8, 5)], () => [206, 218, 228]);
    paintCyl(gripX + ux * 8 - nx * 8, gripY + uy * 8 - ny * 8, gripX + ux * 8 + nx * 8, gripY + uy * 8 + ny * 8, 2.6, () => [186, 152, 76]);
    return;
  }

  const len = kind === 'hammer' ? 84 : 112;
  const buttX = gripX - ux * 24, buttY = gripY - uy * 24;
  const tipX = gripX + ux * len, tipY = gripY + uy * len;
  paintCyl(buttX, buttY, tipX, tipY, 6.2, (t, dot) => {
    const lit = 0.56 + dot * 0.62;
    return [148 * lit, 96 * lit, 48 * lit];
  });

  if (kind === 'axe') {
    const p = (u, n) => [tipX + ux * u + nx * n, tipY + uy * u + ny * n];
    paintPoly([p(-22, -4), p(8, -6), p(18, 22), p(12, 42), p(-18, 34), p(-24, 14)], (x, y) => {
      const dist = ((x - tipX) * nx + (y - tipY) * ny) / 40;
      const edge = dist > 0.72;
      const shade = edge ? 1.18 : 0.75 + dist * 0.22;
      return [clamp255(168 * shade), clamp255(182 * shade), clamp255(198 * shade)];
    });
  } else if (kind === 'pickaxe') {
    const p = (u, n) => [tipX + ux * u + nx * n, tipY + uy * u + ny * n];
    const [aX, aY] = p(-12, -38), [mX, mY] = p(4, 0), [bX, bY] = p(-12, 42);
    paintCyl(aX, aY, mX, mY, 5.2, (t, dot) => {
      const l = 0.65 + dot * 0.65;
      return [174 * l, 188 * l, 202 * l];
    });
    paintCyl(mX, mY, bX, bY, 5.2, (t, dot) => {
      const l = 0.65 + dot * 0.65;
      return [168 * l, 182 * l, 196 * l];
    });
  } else if (kind === 'hammer') {
    const p = (u, n) => [tipX + ux * u + nx * n, tipY + uy * u + ny * n];
    const [h1x, h1y] = p(0, -22), [h2x, h2y] = p(0, 22);
    paintCyl(h1x, h1y, h2x, h2y, 12.5, (t, dot) => {
      const l = 0.62 + dot * 0.62;
      return [148 * l, 160 * l, 174 * l];
    });
  }
}

// Crisp area-averaged downsample (3x -> 1x)
function downsampleMaskToFrame(maskBuf, srcW, srcH, dstW, dstH) {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sx = srcW / dstW, sy = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.min(srcH - 1, Math.floor((y + 1) * sy - 1e-4));
    for (let x = 0; x < dstW; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.min(srcW - 1, Math.floor((x + 1) * sx - 1e-4));
      let lSum = 0, aSum = 0, n = 0;
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const mi = (py * srcW + px) * 2;
          const ma = maskBuf[mi + 1] * 255;
          lSum += maskBuf[mi] * ma;
          aSum += ma;
          n++;
        }
      }
      const di = (y * dstW + x) * 4;
      const aAvg = aSum / Math.max(1, n);
      if (aAvg > 1) {
        const l = clamp255(lSum / aSum);
        out[di] = l; out[di + 1] = l; out[di + 2] = l; out[di + 3] = clamp255(aAvg);
      }
    }
  }
  return out;
}

function downsampleToFrame(src, dstW, dstH) {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sx = src.width / dstW, sy = src.height / dstH;
  for (let y = 0; y < dstH; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.min(src.height - 1, Math.floor((y + 1) * sy - 1e-4));
    for (let x = 0; x < dstW; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.min(src.width - 1, Math.floor((x + 1) * sx - 1e-4));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const i = (py * src.width + px) * 4;
          const sa = src.rgba[i + 3];
          r += src.rgba[i] * sa; g += src.rgba[i + 1] * sa; b += src.rgba[i + 2] * sa; a += sa;
          n++;
        }
      }
      const di = (y * dstW + x) * 4;
      const aAvg = a / Math.max(1, n);
      if (aAvg > 1) {
        out[di] = clamp255(r / a);
        out[di + 1] = clamp255(g / a);
        out[di + 2] = clamp255(b / a);
        out[di + 3] = clamp255(aAvg);
      }
    }
  }
  return out;
}

// Canonical bone anchors in Cell 0 local coords
const ARM_P0 = lc(138, 318), ARM_P1 = lc(108, 374), ARM_P2 = lc(88, 440);
const LEG_P0 = lc(234, 478), LEG_P1 = lc(254, 536), LEG_P2 = lc(278, 594);
const TORSO_HIP = lc(202, 470);
const NECK_TOP = lc(202, 280);

function poseWorkerCell(hiW, hiH, cfg) {
  const buf = { width: hiW, height: hiH, rgba: new Uint8ClampedArray(hiW * hiH * 4) };
  const maskBuf = new Float32Array(hiW * hiH * 2);
  const hipX = hiW * (cfg.hipXFrac ?? 0.45) + (cfg.cxOff || 0);
  const hipY = hiH * (cfg.hipYFrac ?? 0.72) + (cfg.crouch || 0);
  const torsoTilt = (cfg.torsoTilt || 0) * DEG;

  // Pivot helper around hip
  const rotHip = (dx, dy) => [
    hipX + dx * Math.cos(torsoTilt) - dy * Math.sin(torsoTilt),
    hipY + dx * Math.sin(torsoTilt) + dy * Math.cos(torsoTilt),
  ];

  // Ground hip centers for FarLeg & NearLeg
  const farHip = rotHip(12, -10);
  const nearHip = rotHip(-6, -6);

  // Far Leg (0.80x depth shaded)
  if (!cfg.armOnly) {
    const fl1 = (90 + (cfg.farThighDeg || 0)) * DEG;
    const fl2 = fl1 + (cfg.farKneeDeg || 12) * DEG;
    draw2BoneLimb(buf, legPart, LEG_P0, LEG_P1, LEG_P2, farHip, fl1, fl2, false, 0.79, 44, { buf: maskBuf, isCloth: false });

    // Near Leg
    const nl1 = (90 + (cfg.nearThighDeg || 0)) * DEG;
    const nl2 = nl1 + (cfg.nearKneeDeg || 10) * DEG;
    draw2BoneLimb(buf, legPart, LEG_P0, LEG_P1, LEG_P2, nearHip, nl1, nl2, false, 1.0, 44, { buf: maskBuf, isCloth: false });
  }

  // Far Arm (0.82x depth shaded behind torso)
  const farSh = rotHip(42, -150);
  const fa1 = (90 + (cfg.farArmDeg || 0)) * DEG;
  const fa2 = fa1 - (cfg.farElbowDeg || 24) * DEG;
  let farHand = null;
  if (!cfg.armOnly && !cfg.skipFarArm) {
    farHand = draw2BoneLimb(buf, armPart, ARM_P0, ARM_P1, ARM_P2, farSh, fa1, fa2, false, 0.80, 44, { buf: maskBuf, isCloth: true }).Q2;
  }

  // Torso + Head
  let crownAnchor = null;
  if (!cfg.armOnly) {
    drawRigidPart(buf, torsoPart, TORSO_HIP[0], TORSO_HIP[1], hipX, hipY, torsoTilt, 1.0, { buf: maskBuf, isCloth: true });
    const neckPos = rotHip(0, -190);
    const headTilt = torsoTilt * 0.55 + (cfg.headTilt || 0) * DEG;
    drawRigidPart(buf, headPart, NECK_TOP[0], NECK_TOP[1], neckPos[0], neckPos[1], headTilt, 1.0, { buf: maskBuf, isCloth: false });
    const crownX = neckPos[0] + 2.5 * Math.cos(headTilt) - (-94) * Math.sin(headTilt);
    const crownY = neckPos[1] + 2.5 * Math.sin(headTilt) + (-94) * Math.cos(headTilt);
    crownAnchor = {
      x: Number((crownX / hiW).toFixed(4)),
      y: Number((crownY / hiH).toFixed(4)),
      rot: Number(headTilt.toFixed(4)),
    };
  }

  // Optional 3D Held Tool sandwiched between FarArm and NearArm
  const nearSh = rotHip(-44, -150);
  const na1 = (90 + (cfg.nearArmDeg || 0)) * DEG;
  const na2 = na1 - (cfg.nearElbowDeg || 24) * DEG;

  if (cfg.tool && !cfg.armOnly) {
    // Compute hand position cleanly so tool grip sits strictly inside his hand(s)
    const len1 = Math.hypot(ARM_P1[0] - ARM_P0[0], ARM_P1[1] - ARM_P0[1]);
    const len2 = Math.hypot(ARM_P2[0] - ARM_P1[0], ARM_P2[1] - ARM_P1[1]);
    const nElb = [nearSh[0] + Math.cos(na1) * len1, nearSh[1] + Math.sin(na1) * len1];
    const nHand = [nElb[0] + Math.cos(na2) * len2, nElb[1] + Math.sin(na2) * len2];
    let gx = (cfg.twoHanded && farHand) ? (nHand[0] * 0.72 + farHand[0] * 0.28) : nHand[0];
    let gy = (cfg.twoHanded && farHand) ? (nHand[1] * 0.72 + farHand[1] * 0.28) : nHand[1];
    if (cfg.toolAnchor === 'far' && farHand) {
      gx = farHand[0];
      gy = farHand[1];
    }
    draw3DToolInCell(buf, cfg.tool, gx, gy, (cfg.toolAngle || 0) * DEG, maskBuf, cfg.toolExtra || {});
  }

  // Near Arm (drawn in front!)
  if (!cfg.skipNearArm) {
    draw2BoneLimb(buf, armPart, ARM_P0, ARM_P1, ARM_P2, nearSh, na1, na2, false, 1.0, 44, { buf: maskBuf, isCloth: true });
  }

  return { buf, maskBuf, crownAnchor };
}

function buildStrip(outPath, maskOutPath, frameW, frameH, poses) {
  const S = 3;
  const hiW = frameW * S, hiH = frameH * S;
  const totalW = frameW * poses.length;
  const stripRgba = new Uint8ClampedArray(totalW * frameH * 4);
  const maskRgba = new Uint8ClampedArray(totalW * frameH * 4);
  const anchors = [];

  for (let f = 0; f < poses.length; f++) {
    const { buf: hiCell, maskBuf, crownAnchor } = poseWorkerCell(hiW, hiH, poses[f]);
    if (crownAnchor) anchors.push(crownAnchor);
    const small = downsampleToFrame(hiCell, frameW, frameH);
    const smallM = downsampleMaskToFrame(maskBuf, hiW, hiH, frameW, frameH);
    for (let y = 0; y < frameH; y++) {
      for (let x = 0; x < frameW; x++) {
        const si = (y * frameW + x) * 4;
        const di = (y * totalW + f * frameW + x) * 4;
        stripRgba[di] = small[si];
        stripRgba[di + 1] = small[si + 1];
        stripRgba[di + 2] = small[si + 2];
        stripRgba[di + 3] = small[si + 3];
        maskRgba[di] = smallM[si];
        maskRgba[di + 1] = smallM[si + 1];
        maskRgba[di + 2] = smallM[si + 2];
        maskRgba[di + 3] = smallM[si + 3];
      }
    }
  }
  writePNG(outPath, totalW, frameH, stripRgba);
  writePNG(maskOutPath, totalW, frameH, maskRgba);
  return anchors;
}

// ---------------------------------------------------------------------------
// 1. 8-Frame Natural Walk Cycle (112x160 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 8-frame walk strip...');
const walkLegKeys = [
  // [nearThighDeg, nearKneeDeg, farThighDeg, farKneeDeg, crouchPx]
  [-24,  6,  24, 14,   2], // 0: Contact R
  [-10,  4,  28, 34,   8], // 1: Recoil R
  [  2,  4,   4, 46,  -2], // 2: Passing R
  [ 14,  8, -20, 12,  -6], // 3: High Reach L
  [ 24, 14, -24,  6,   2], // 4: Contact L
  [ 28, 34, -10,  4,   8], // 5: Recoil L
  [  4, 46,   2,  4,  -2], // 6: Passing L
  [-20, 12,  14,  8,  -6], // 7: High Reach R
];

const walkPoses = walkLegKeys.map(([nt, nk, ft, fk, cr], f) => {
  const phase = (f / 8) * Math.PI * 2;
  const swing = Math.cos(phase);
  return {
    nearThighDeg: nt,
    nearKneeDeg: nk,
    farThighDeg: ft,
    farKneeDeg: fk,
    crouch: cr,
    torsoTilt: 3.5,
    headTilt: -1.5,
    nearArmDeg: 18 * swing + 12, // backward + -> arms swing forward when right leg steps back
    nearElbowDeg: 22 - 8 * swing,
    farArmDeg: -26 * swing - 10,
    farElbowDeg: 26 + 8 * swing,
  };
});
const walkAnchors = buildStrip('assets/humans/villager_walk_strip.png', 'assets/humans/villager_walk_tunic.png', 112, 160, walkPoses);

// ---------------------------------------------------------------------------
// 2. 8-Frame Carrying Body Strip + Separate Front-Hand Overlay Strip
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 8-frame carrying body & forearm strips...');
const carryBodyPoses = walkLegKeys.map(([nt, nk, ft, fk, cr]) => ({
  nearThighDeg: nt * 0.9,
  nearKneeDeg: nk,
  farThighDeg: ft * 0.9,
  farKneeDeg: fk,
  crouch: cr + 2,
  torsoTilt: -2.0,
  headTilt: 2.0,
  farArmDeg: -38,
  farElbowDeg: 58,
  skipNearArm: true,
}));
const carryAnchors = buildStrip('assets/humans/villager_carry_strip.png', 'assets/humans/villager_carry_tunic.png', 112, 160, carryBodyPoses);

const carryArmPoses = walkLegKeys.map(([nt, nk, ft, fk, cr]) => ({
  armOnly: true,
  crouch: cr + 2,
  torsoTilt: -2.0,
  nearArmDeg: -14,
  nearElbowDeg: 78,
}));
buildStrip('assets/humans/villager_carry_arm_strip.png', 'assets/humans/villager_carry_arm_tunic.png', 112, 160, carryArmPoses);

// ---------------------------------------------------------------------------
// 3. 6-Frame Chopping Wood Strip (160x180 per frame — plenty of overhead & reach headroom!)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame wood chopping strip...');
const chopPoses = [
  // [torsoTilt, crouch, armDeg, elbowDeg, toolAng]
  [  4,  6,  -55, 62, -40], // 0: Ready forward hold
  [ -6,  2, -122, 58, -72], // 1: Wind-up lift clear of face
  [-12,  0, -162, 66,-112], // 2: High overhead coil (blade visible inside frame!)
  [ 10,  4,  -66, 36, -18], // 3: Fast cleave downward
  [ 22, 14,  -26, 24,  28], // 4: Trunk impact!
  [ 10,  8,  -38, 48,   2], // 5: Recovery
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -18,
  nearKneeDeg: cr > 10 ? 22 : 12,
  farThighDeg: 18,
  farKneeDeg: 16,
  crouch: cr,
  torsoTilt: tt,
  headTilt: -tt * 0.35,
  farArmDeg: ad - 10,
  farElbowDeg: ed + 6,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: true,
  tool: 'axe',
  toolAngle: ta,
}));
const chopAnchors = buildStrip('assets/humans/villager_chop_strip.png', 'assets/humans/villager_chop_tunic.png', 160, 180, chopPoses);

// ---------------------------------------------------------------------------
// 4. 6-Frame Mining / Quarrying / Tilling Pickaxe Strip (160x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame mining/quarry strip...');
const minePoses = [
  [  6,  8,  -52, 58, -28], // 0: Grip poised
  [ -8,  4, -124, 54, -76], // 1: Swing lift clear of face
  [-15,  0, -166, 62,-116], // 2: Full overhead hoist (blade visible inside frame!)
  [ 14,  8,  -60, 28,  -4], // 3: Downstroke whip
  [ 26, 20,  -18, 20,  46], // 4: Deep rock strike!
  [ 12, 10,  -36, 46,  14], // 5: Pry & lift
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -20,
  nearKneeDeg: cr > 14 ? 28 : 14,
  farThighDeg: 20,
  farKneeDeg: 18,
  crouch: cr,
  torsoTilt: tt,
  headTilt: -tt * 0.3,
  farArmDeg: ad - 10,
  farElbowDeg: ed + 6,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: true,
  tool: 'pickaxe',
  toolAngle: ta,
}));
const mineAnchors = buildStrip('assets/humans/villager_mine_strip.png', 'assets/humans/villager_mine_tunic.png', 160, 180, minePoses);

// ---------------------------------------------------------------------------
// 5. 6-Frame Building / Craftsman Hammering Strip (160x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame carpenter hammer strip...');
const buildPoses = [
  [  4,  4,  -32, 62, -30], // 0: Ready
  [ -2,  2,  -78, 72, -78], // 1: Lift hammer
  [ -5,  2, -118, 70,-112], // 2: Cocked high
  [  8,  6,  -52, 48, -32], // 3: Downswing
  [ 14, 10,  -20, 40,   8], // 4: Peg strike!
  [  6,  6,  -30, 56, -15], // 5: Rebound
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -14,
  nearKneeDeg: 14,
  farThighDeg: 14,
  farKneeDeg: 14,
  crouch: cr,
  torsoTilt: tt,
  headTilt: -tt * 0.25,
  farArmDeg: -42,   // left hand steady bracing workpiece!
  farElbowDeg: 64,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: false,
  tool: 'hammer',
  toolAngle: ta,
}));
const buildAnchors = buildStrip('assets/humans/villager_build_strip.png', 'assets/humans/villager_build_tunic.png', 160, 180, buildPoses);

// ---------------------------------------------------------------------------
// 6. 6-Frame Fishing Rod Strip (208x180 per frame — plenty of forward rod/line reach!)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame fishing strip...');
const fishPoses = [
  // [torsoTilt, crouch, armDeg, elbowDeg, rodAngle, rodBend, bobSway, lineDrop]
  [  2,  6,  -56, 56, -34, 0.08, -6, 152], // 0: Ready cast forward
  [  6,  8,  -36, 48, -22, 0.14,  2, 168], // 1: Settle line over water
  [  5,  8,  -34, 48, -20, 0.16,  0, 174], // 2: Gentle waiting bob
  [  2,  6,  -46, 52, -28, 0.28,  5, 164], // 3: Subtle fish tug lift!
  [  5,  8,  -35, 48, -21, 0.18, -2, 172], // 4: Steady hold
  [  7,  9,  -30, 46, -18, 0.15,  2, 178], // 5: Gentle dip
].map(([tt, cr, ad, ed, ta, bend, bobSway, lineDrop]) => ({
  hipXFrac: 0.30,
  hipYFrac: 0.78,
  nearThighDeg: -16,
  nearKneeDeg: 14,
  farThighDeg: 16,
  farKneeDeg: 16,
  crouch: cr,
  torsoTilt: tt,
  headTilt: 4 - tt * 0.2,
  farArmDeg: ad - 8,
  farElbowDeg: ed + 8,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: true,
  tool: 'rod',
  toolAngle: ta,
  toolExtra: { rodBend: bend, bobSway, lineDrop },
}));
const fishAnchors = buildStrip('assets/humans/villager_fish_strip.png', 'assets/humans/villager_fish_tunic.png', 208, 180, fishPoses);

// ---------------------------------------------------------------------------
// 7. 6-Frame Hunter Bow Aiming Strip (168x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame hunter bow strip...');
const bowPoses = [
  // [torsoTilt, crouch, farArm, farElb, nearArm, nearElb, drawPull, arrowOut]
  [  2,  4,  -72, 14,  -50, 56, 0.14, true ], // 0: Raise bow
  [  1,  6,  -84, 10,  -60, 74, 0.56, true ], // 1: Half draw
  [  0,  6,  -86,  8,  -68, 86, 0.96, true ], // 2: Full taut draw at cheek
  [  0,  6,  -86,  8,  -70, 88, 1.00, true ], // 3: Steady aim
  [  4,  6,  -84, 12,  -58, 66, 0.04, false], // 4: Release snap!
  [  3,  5,  -72, 18,  -46, 52, 0.00, false], // 5: Follow-through
].map(([tt, cr, fa, fe, na, ne, drawPull, arrowOut]) => ({
  hipXFrac: 0.38,
  hipYFrac: 0.78,
  nearThighDeg: -18,
  nearKneeDeg: 14,
  farThighDeg: 20,
  farKneeDeg: 14,
  crouch: cr,
  torsoTilt: tt,
  headTilt: 2,
  farArmDeg: fa,
  farElbowDeg: fe,
  nearArmDeg: na,
  nearElbowDeg: ne,
  tool: 'bow',
  toolAnchor: 'far',
  toolAngle: 0,
  toolExtra: { drawPull, arrowOut },
}));
const bowAnchors = buildStrip('assets/humans/villager_bow_strip.png', 'assets/humans/villager_bow_tunic.png', 168, 180, bowPoses);

// ---------------------------------------------------------------------------
// 8. 6-Frame Farmer Scythe Reaping Strip (184x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame scythe reaping strip...');
const scythePoses = [
  [ -6,  8,  -94, 48, -32], // 0: Back-swing coil (face clear!)
  [ -2, 10,  -74, 44, -18], // 1: Lead into sweep
  [ 12, 14,  -46, 36,   6], // 2: Low sweep entry
  [ 20, 16,  -28, 30,  20], // 3: Mid reap!
  [ 16, 14,  -20, 38,  14], // 4: Follow-through!
  [  4,  8,  -62, 54, -22], // 5: Return
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.38,
  hipYFrac: 0.78,
  nearThighDeg: -20,
  nearKneeDeg: cr > 12 ? 22 : 14,
  farThighDeg: 18,
  farKneeDeg: 16,
  crouch: cr,
  torsoTilt: tt,
  headTilt: -tt * 0.25,
  farArmDeg: ad - 12,
  farElbowDeg: ed + 8,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: true,
  tool: 'scythe',
  toolAngle: ta,
}));
const scytheAnchors = buildStrip('assets/humans/villager_scythe_strip.png', 'assets/humans/villager_scythe_tunic.png', 184, 180, scythePoses);

// ---------------------------------------------------------------------------
// 9. 6-Frame Watering & Sowing Pail Strip (160x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame sowing/watering strip...');
const sowPoses = [
  [  4,  4,  -56, 72, -32, 72], // 0: Hold pail steady
  [  8,  6,  -54, 70, -18, 86], // 1: Dip right hand into pail
  [ 10,  6,  -52, 68, -58, 38], // 2: Wide toss outward!
  [ 12,  8,  -50, 68, -32, 24], // 3: Scatter arc!
  [  8,  6,  -52, 70, -18, 52], // 4: Follow-through
  [  4,  4,  -56, 72, -30, 70], // 5: Return
].map(([tt, cr, fa, fe, na, ne]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -14,
  nearKneeDeg: 12,
  farThighDeg: 14,
  farKneeDeg: 14,
  crouch: cr,
  torsoTilt: tt,
  headTilt: 4,
  farArmDeg: fa,
  farElbowDeg: fe,
  nearArmDeg: na,
  nearElbowDeg: ne,
  tool: 'bucket',
  toolAnchor: 'far',
  toolAngle: 0,
}));
const sowAnchors = buildStrip('assets/humans/villager_sow_strip.png', 'assets/humans/villager_sow_tunic.png', 160, 180, sowPoses);

// ---------------------------------------------------------------------------
// 10. 6-Frame Forester Spade Planting Strip (160x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame forester spade strip...');
const plantPoses = [
  [  4,  4,  -52, 54,  44], // 0: Poised upright with spade
  [ 12, 12,  -40, 44,  58], // 1: Lower spade tip to earth
  [ 24, 24,  -24, 34,  70], // 2: Plunge into soil!
  [ 20, 20,  -30, 42,  62], // 3: Pry & lift earth
  [ 26, 26,  -22, 36,  66], // 4: Tuck sapling soil!
  [ 10, 10,  -44, 52,  48], // 5: Rise & pat down
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -18,
  nearKneeDeg: cr > 16 ? 30 : 14,
  farThighDeg: 18,
  farKneeDeg: cr > 16 ? 24 : 16,
  crouch: cr,
  torsoTilt: tt,
  headTilt: 4 - tt * 0.2,
  farArmDeg: ad - 10,
  farElbowDeg: ed + 6,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: true,
  tool: 'spade',
  toolAngle: ta,
}));
const plantAnchors = buildStrip('assets/humans/villager_plant_strip.png', 'assets/humans/villager_plant_tunic.png', 160, 180, plantPoses);

// ---------------------------------------------------------------------------
// 11. 6-Frame Hunter Field-Dressing Knife Strip (160x180 per frame)
// ---------------------------------------------------------------------------
console.log('[v2-humans] Building 6-frame hunter knife strip...');
const dressPoses = [
  [ 26, 28,  -34, 46,  26], // 0: Low crouch poised
  [ 28, 30,  -26, 36,  38], // 1: Cut down
  [ 30, 32,  -18, 28,  48], // 2: Brisk stroke
  [ 28, 30,  -28, 40,  34], // 3: Draw back
  [ 30, 32,  -20, 30,  46], // 4: Slice
  [ 26, 28,  -32, 44,  28], // 5: Reset
].map(([tt, cr, ad, ed, ta]) => ({
  hipXFrac: 0.41,
  hipYFrac: 0.78,
  nearThighDeg: -26,
  nearKneeDeg: 38,
  farThighDeg: 16,
  farKneeDeg: 30,
  crouch: cr,
  torsoTilt: tt,
  headTilt: 8,
  farArmDeg: -42,
  farElbowDeg: 62,
  nearArmDeg: ad,
  nearElbowDeg: ed,
  twoHanded: false,
  tool: 'knife',
  toolAngle: ta,
}));
const dressAnchors = buildStrip('assets/humans/villager_dress_strip.png', 'assets/humans/villager_dress_tunic.png', 160, 180, dressPoses);

// Persist per-frame hat crown anchors & tunic strip paths directly into assets/world_manifest.json
const wmPath = 'assets/world_manifest.json';
const wm = JSON.parse(fs.readFileSync(wmPath, 'utf8'));
wm.humans.villager.walkTunic = 'assets/humans/villager_walk_tunic.png';
wm.humans.villager.carryTunic = 'assets/humans/villager_carry_tunic.png';
wm.humans.villager.carryArmTunic = 'assets/humans/villager_carry_arm_tunic.png';
wm.humans.villager.chopTunic = 'assets/humans/villager_chop_tunic.png';
wm.humans.villager.mineTunic = 'assets/humans/villager_mine_tunic.png';
wm.humans.villager.buildTunic = 'assets/humans/villager_build_tunic.png';
wm.humans.villager.fishStrip = 'assets/humans/villager_fish_strip.png';
wm.humans.villager.fishTunic = 'assets/humans/villager_fish_tunic.png';
wm.humans.villager.bowStrip = 'assets/humans/villager_bow_strip.png';
wm.humans.villager.bowTunic = 'assets/humans/villager_bow_tunic.png';
wm.humans.villager.scytheStrip = 'assets/humans/villager_scythe_strip.png';
wm.humans.villager.scytheTunic = 'assets/humans/villager_scythe_tunic.png';
wm.humans.villager.sowStrip = 'assets/humans/villager_sow_strip.png';
wm.humans.villager.sowTunic = 'assets/humans/villager_sow_tunic.png';
wm.humans.villager.plantStrip = 'assets/humans/villager_plant_strip.png';
wm.humans.villager.plantTunic = 'assets/humans/villager_plant_tunic.png';
wm.humans.villager.dressStrip = 'assets/humans/villager_dress_strip.png';
wm.humans.villager.dressTunic = 'assets/humans/villager_dress_tunic.png';
wm.humans.villager.headAnchors = {
  walk: walkAnchors,
  carry: carryAnchors,
  chop: chopAnchors,
  mine: mineAnchors,
  build: buildAnchors,
  fish: fishAnchors,
  bow: bowAnchors,
  scythe: scytheAnchors,
  sow: sowAnchors,
  plant: plantAnchors,
  dress: dressAnchors,
};
fs.writeFileSync(wmPath, JSON.stringify(wm, null, 2) + '\n');

// Diagnostic contact sheet of all 6 new occupation work strips tinted with their real tunic hex!
const VERIFY_PATH = '/Users/christoffer.sylven/.gemini/antigravity/brain/c788326b-bdf4-4d2e-bca1-39189380af67/scratch/worker_tools_verify.png';
{
  const specs = [
    { strip: 'assets/humans/villager_fish_strip.png', mask: 'assets/humans/villager_fish_tunic.png', hex: '#297ca3', fw: 208 },
    { strip: 'assets/humans/villager_bow_strip.png', mask: 'assets/humans/villager_bow_tunic.png', hex: '#226e4e', fw: 168 },
    { strip: 'assets/humans/villager_scythe_strip.png', mask: 'assets/humans/villager_scythe_tunic.png', hex: '#c98c30', fw: 184 },
    { strip: 'assets/humans/villager_sow_strip.png', mask: 'assets/humans/villager_sow_tunic.png', hex: '#c98c30', fw: 160 },
    { strip: 'assets/humans/villager_plant_strip.png', mask: 'assets/humans/villager_plant_tunic.png', hex: '#559e38', fw: 160 },
    { strip: 'assets/humans/villager_dress_strip.png', mask: 'assets/humans/villager_dress_tunic.png', hex: '#226e4e', fw: 160 },
  ];
  const rowH = 180;
  const maxW = Math.max(...specs.map((s) => s.fw * 6));
  const sheet = new Uint8ClampedArray(maxW * rowH * specs.length * 4);
  for (let i = 0; i < sheet.length; i += 4) {
    sheet[i] = 74; sheet[i + 1] = 88; sheet[i + 2] = 66; sheet[i + 3] = 255;
  }
  specs.forEach((sp, r) => {
    const img = parsePNG(fs.readFileSync(sp.strip));
    const msk = parsePNG(fs.readFileSync(sp.mask));
    const tr = parseInt(sp.hex.slice(1, 3), 16);
    const tg = parseInt(sp.hex.slice(3, 5), 16);
    const tb = parseInt(sp.hex.slice(5, 7), 16);
    const oy = r * rowH;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const si = (y * img.width + x) * 4;
        const sa = img.rgba[si + 3] / 255;
        if (sa <= 0) continue;
        let cr = img.rgba[si], cg = img.rgba[si + 1], cb = img.rgba[si + 2];
        const ma = msk.rgba[si + 3];
        if (ma > 0) {
          const wgt = ma / 255, shade = msk.rgba[si] / 180;
          cr = cr * (1 - wgt) + Math.min(255, tr * shade) * wgt;
          cg = cg * (1 - wgt) + Math.min(255, tg * shade) * wgt;
          cb = cb * (1 - wgt) + Math.min(255, tb * shade) * wgt;
        }
        const di = ((oy + y) * maxW + x) * 4;
        sheet[di] = clamp255(cr * sa + sheet[di] * (1 - sa));
        sheet[di + 1] = clamp255(cg * sa + sheet[di + 1] * (1 - sa));
        sheet[di + 2] = clamp255(cb * sa + sheet[di + 2] * (1 - sa));
      }
    }
  });
  writePNG(VERIFY_PATH, maxW, rowH * specs.length, sheet);
  console.log(`[v2-humans] Wrote contact sheet: ${VERIFY_PATH} (${maxW}x${rowH * specs.length})`);
}

console.log('[v2-humans] All 12 articulated Style-4 animation strips, tunic masks & crown anchors generated!');
