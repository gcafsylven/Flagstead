#!/usr/bin/env node
// Pure-Node 2x Supersampled 3D-Shaded Diorama PNG Resource Generator
// Generates all 31 GOODS in assets/resources/<good>.png (64x64 transparent PNGs)
// using NW directional volumetric shading + real granite & gravel/wood micro-grain.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// ---------------------------------------------------------------------------
// PNG Read/Write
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
const mix = (a, b, t) => a + (b - a) * clamp01(t);

// Load textures for organic mineral/wood grain
const granitePng = parsePNG(fs.readFileSync('assets/nature/granite.png'));
const dirtPng = parsePNG(fs.readFileSync('assets/roads/gravel_road_tex.png'));

function sampleGrain(tex, x, y) {
  const tx = ((Math.round(x * 3) % tex.width) + tex.width) % tex.width;
  const ty = ((Math.round(y * 3) % tex.height) + tex.height) % tex.height;
  const i = (ty * tex.width + tx) * 4;
  return (tex.rgba[i] * 0.3 + tex.rgba[i + 1] * 0.55 + tex.rgba[i + 2] * 0.15) / 255 - 0.5;
}

// ---------------------------------------------------------------------------
// 128x128 -> 64x64 2x Supersampled Normal-Lit Volumetric Canvas
// ---------------------------------------------------------------------------
const LX = -0.52, LY = -0.64, LZ = 0.56; // crisp NW directional key light

function makePainter() {
  const S = 2, W = 128, H = 128; // coordinate space 0..64
  const rgba = new Uint8ClampedArray(W * H * 4);

  function blendPx(px, py, r, g, b, a) {
    if (px < 0 || px >= W || py < 0 || py >= H || a <= 0) return;
    const i = (py * W + px) * 4;
    const sa = a / 255, da = rgba[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa < 1e-4) return;
    rgba[i] = clamp255((r * sa + rgba[i] * da * (1 - sa)) / oa);
    rgba[i + 1] = clamp255((g * sa + rgba[i + 1] * da * (1 - sa)) / oa);
    rgba[i + 2] = clamp255((b * sa + rgba[i + 2] * da * (1 - sa)) / oa);
    rgba[i + 3] = clamp255(oa * 255);
  }

  function shade3D(baseRgb, nx, ny, nz, specPow = 0, specAmt = 0) {
    const len = Math.hypot(nx, ny, nz) || 1;
    const x = nx / len, y = ny / len, z = nz / len;
    const diff = Math.max(0, x * LX + y * LY + z * LZ);
    const rim = Math.max(0, 1 - z) * 0.12;
    const lit = 0.54 + diff * 0.66 - rim * 0.4;
    let spec = 0;
    if (specAmt > 0 && diff > 0) {
      const hx = LX, hy = LY, hz = LZ + 1;
      const hl = Math.hypot(hx, hy, hz);
      const nh = Math.max(0, (x * hx + y * hy + z * hz) / hl);
      spec = Math.pow(nh, specPow) * specAmt * 255;
    }
    return [
      clamp255(baseRgb[0] * lit + spec),
      clamp255(baseRgb[1] * lit + spec),
      clamp255(baseRgb[2] * lit + spec),
    ];
  }

  // Soft 3D ellipsoid sphere/dome
  function fillSphere(cx, cy, rx, ry, colFn) {
    const X = cx * S, Y = cy * S, RX = rx * S, RY = ry * S;
    const x0 = Math.max(0, Math.floor(X - RX - 2)), x1 = Math.min(W - 1, Math.ceil(X + RX + 2));
    const y0 = Math.max(0, Math.floor(Y - RY - 2)), y1 = Math.min(H - 1, Math.ceil(Y + RY + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = (px - X) / RX, dy = (py - Y) / RY;
        const r2 = dx * dx + dy * dy;
        const r = Math.sqrt(r2);
        if (r <= 1.03) {
          const cov = clamp01((1.03 - r) * 5.0);
          const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, r2)));
          // Soft ambient rim darken at outer silhouette instead of cartoon black ink line
          const rimShade = r > 0.86 ? 1 - (r - 0.86) * 1.45 : 1.0;
          const [rgb, a = 255] = colFn(dx, dy, nz, px / S, py / S);
          blendPx(px, py, rgb[0] * rimShade, rgb[1] * rimShade, rgb[2] * rimShade, a * cov);
        }
      }
    }
  }

  // Smooth rounded capsule / cylinder along segment
  function drawCyl(x1, y1, x2, y2, rad, colFn) {
    const X1 = x1 * S, Y1 = y1 * S, X2 = x2 * S, Y2 = y2 * S, R = rad * S;
    const minX = Math.max(0, Math.floor(Math.min(X1, X2) - R - 2));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(X1, X2) + R + 2));
    const minY = Math.max(0, Math.floor(Math.min(Y1, Y2) - R - 2));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(Y1, Y2) + R + 2));
    const vx = X2 - X1, vy = Y2 - Y1;
    const len = Math.hypot(vx, vy) || 1;
    const ux = vx / len, uy = vy / len;
    const pxN = -uy, pyN = ux;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = clamp01(((px - X1) * vx + (py - Y1) * vy) / (len * len));
        const cx = X1 + vx * t, cy = Y1 + vy * t;
        const dVecX = px - cx, dVecY = py - cy;
        const dist = Math.hypot(dVecX, dVecY);
        if (dist <= R + 1.2) {
          const cov = clamp01((R + 1.2 - dist) * 0.9);
          const across = clamp01(Math.abs(dist / R));
          const signedN = (dVecX * pxN + dVecY * pyN) / R;
          const nz = Math.sqrt(Math.max(0.05, 1 - across * across));
          const rim = across > 0.85 ? 1 - (across - 0.85) * 1.5 : 1.0;
          const [rgb, a = 255] = colFn(t, signedN, pxN * signedN, pyN * signedN, nz, px / S, py / S);
          blendPx(px, py, rgb[0] * rim, rgb[1] * rim, rgb[2] * rim, a * cov);
        }
      }
    }
  }

  // Polygon fill with subtle bevel & shadow rim
  function fillPoly(pts, colFn) {
    const P = pts.map(([x, y]) => [x * S, y * S]);
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (const [x, y] of P) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    minX = Math.max(0, Math.floor(minX - 1)); maxX = Math.min(W - 1, Math.ceil(maxX + 1));
    minY = Math.max(0, Math.floor(minY - 1)); maxY = Math.min(H - 1, Math.ceil(maxY + 1));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        // 2x2 sub-sample coverage for crisp anti-aliasing
        let hits = 0;
        for (const [ox, oy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
          const sx = px + ox, sy = py + oy;
          let inside = false;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const [xi, yi] = P[i], [xj, yj] = P[j];
            if (((yi > sy) !== (yj > sy)) && (sx < (xj - xi) * (sy - yi) / ((yj - yi) || 1e-6) + xi)) inside = !inside;
          }
          if (inside) hits++;
        }
        if (hits > 0) {
          const [rgb, a = 255] = colFn(px / S, py / S);
          blendPx(px, py, rgb[0], rgb[1], rgb[2], (a * hits) / 4);
        }
      }
    }
  }

  // Crisp 2x2 box downsample to 64x64 + soft outer shadow halo removal
  function save(outPath) {
    const out = new Uint8ClampedArray(64 * 64 * 4);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let oy = 0; oy < 2; oy++) {
          for (let ox = 0; ox < 2; ox++) {
            const si = ((y * 2 + oy) * W + (x * 2 + ox)) * 4;
            const sa = rgba[si + 3];
            r += rgba[si] * sa; g += rgba[si + 1] * sa; b += rgba[si + 2] * sa; a += sa;
          }
        }
        const di = (y * 64 + x) * 4;
        if (a > 0) {
          out[di] = clamp255(r / a);
          out[di + 1] = clamp255(g / a);
          out[di + 2] = clamp255(b / a);
          out[di + 3] = clamp255(a / 4);
        }
      }
    }
    writePNG(outPath, 64, 64, out);
  }

  return { fillSphere, drawCyl, fillPoly, shade3D, save };
}

// ---------------------------------------------------------------------------
// Generators for All 31 Resources
// ---------------------------------------------------------------------------
function drawWood(p) {
  for (const [x1, y1, x2, y2, cx, cy, r] of [
    [13, 41, 43, 33, 44, 33, 7.2],
    [18, 28, 48, 20, 49, 20, 6.8],
  ]) {
    p.drawCyl(x1, y1, x2, y2, r, (t, sn, nx, ny, nz, gx, gy) => {
      const bark = sampleGrain(dirtPng, gx, gy) * 32;
      return [p.shade3D([122 + bark, 74 + bark * 0.7, 36 + bark * 0.4], nx, ny, nz)];
    });
    p.fillSphere(cx, cy, r * 0.56, r * 0.94, (dx, dy, nz) => {
      const ring = Math.sin(Math.hypot(dx, dy) * 14) * 10;
      return [p.shade3D([228 + ring, 186 + ring, 126 + ring * 0.6], -0.2, -0.3, 1.0)];
    });
  }
}

function drawPlank(p) {
  for (const [dy, cTop, cSide] of [
    [6, [214, 152, 74], [148, 98, 42]],
    [-3, [232, 174, 92], [164, 112, 50]],
    [-12, [246, 196, 112], [176, 122, 56]],
  ]) {
    p.fillPoly([[10, 38 + dy], [42, 22 + dy], [54, 28 + dy], [22, 44 + dy]], (gx, gy) => {
      const g = Math.sin((gx - gy * 1.4) * 1.6) * 8 + sampleGrain(dirtPng, gx, gy) * 14;
      return [p.shade3D([cTop[0] + g, cTop[1] + g * 0.8, cTop[2] + g * 0.5], -0.25, -0.4, 0.95)];
    });
    p.fillPoly([[10, 38 + dy], [22, 44 + dy], [22, 50 + dy], [10, 44 + dy]], () => [cSide]);
    p.fillPoly([[22, 44 + dy], [54, 28 + dy], [54, 34 + dy], [22, 50 + dy]], () => [
      [cSide[0] * 0.82, cSide[1] * 0.82, cSide[2] * 0.82],
    ]);
  }
}

function drawStone(p) {
  const gfn = (gx, gy) => sampleGrain(granitePng, gx + 10, gy + 10) * 44;
  // Top face (darker granite gray so it reads clearly against light parchment UI panels)
  p.fillPoly([[14, 24], [32, 14], [51, 22], [33, 33]], (gx, gy) => {
    const g = gfn(gx, gy);
    return [p.shade3D([168 + g, 174 + g, 182 + g], -0.25, -0.5, 0.85, 16, 0.08)];
  });
  // Left lit face
  p.fillPoly([[14, 24], [33, 33], [33, 50], [14, 41]], (gx, gy) => {
    const g = gfn(gx, gy);
    return [p.shade3D([142 + g, 148 + g, 156 + g], -0.6, 0.2, 0.5)];
  });
  // Right shaded face
  p.fillPoly([[33, 33], [51, 22], [51, 39], [33, 50]], (gx, gy) => {
    const g = gfn(gx, gy);
    return [p.shade3D([102 + g, 108 + g, 116 + g], 0.6, 0.3, 0.4)];
  });
}

function drawGrain(p) {
  for (const ang of [-0.32, -0.14, 0.04, 0.22, 0.36]) {
    const dx = Math.sin(ang) * 18, dy = Math.cos(ang) * 18;
    p.drawCyl(32 - dx * 0.45, 50, 32 + dx, 30 - Math.abs(dx) * 0.15, 2.0, (t, sn, nx, ny, nz) => {
      return [p.shade3D([214 + t * 24, 168 + t * 22, 48], nx, ny, nz)];
    });
    p.fillSphere(32 + dx * 0.95, 24 + Math.abs(ang) * 9, 4.2, 8.2, (rx, ry, nz) => {
      const seed = Math.sin(ry * 12) * 14;
      return [p.shade3D([242 + seed, 198 + seed, 62], rx, ry, nz)];
    });
  }
  p.drawCyl(24, 38, 40, 38, 2.6, (t, sn, nx, ny, nz) => [p.shade3D([192, 58, 40], nx, ny, nz)]);
}

function drawFlour(p) {
  // Sack belly
  p.fillSphere(32, 39, 16.5, 15.5, (dx, dy, nz, gx, gy) => {
    const fold = Math.sin(dx * 5 + dy * 2) * 8 + sampleGrain(dirtPng, gx, gy) * 14;
    return [p.shade3D([238 + fold, 229 + fold, 208 + fold], dx, dy * 0.7, nz)];
  });
  // Tied ears
  p.fillSphere(27, 17, 5.5, 7.5, (dx, dy, nz) => [p.shade3D([234, 225, 204], dx - 0.3, dy, nz)]);
  p.fillSphere(37, 17, 5.5, 7.5, (dx, dy, nz) => [p.shade3D([228, 219, 198], dx + 0.3, dy, nz)]);
  p.drawCyl(24, 24, 40, 24, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([172, 108, 52], nx, ny, nz)]);
}

function drawWater(p) {
  // Staved oak water bucket + brimming clear sapphire surface
  p.fillPoly([[17, 26], [47, 26], [43, 52], [21, 52]], (gx, gy) => {
    const nx = (gx - 32) / 15;
    const stave = Math.abs(Math.sin(nx * 9)) < 0.15 ? 0.78 : 1.0;
    return [p.shade3D([142 * stave, 92 * stave, 48 * stave], nx, 0.15, Math.sqrt(Math.max(0.1, 1 - nx * nx)))];
  });
  // Iron hoops
  p.drawCyl(18, 34, 46, 34, 1.6, (t, sn, nx, ny, nz) => [p.shade3D([76, 84, 94], nx, ny, nz, 18, 0.35)]);
  p.drawCyl(20, 45, 44, 45, 1.6, (t, sn, nx, ny, nz) => [p.shade3D([76, 84, 94], nx, ny, nz, 18, 0.35)]);
  // Oak rim + shimmering water
  p.fillSphere(32, 26, 15.5, 6.2, (dx, dy, nz) => [p.shade3D([168, 114, 62], dx * 0.4, dy * 0.5, 0.9)]);
  p.fillSphere(32, 26, 13.0, 4.6, (dx, dy, nz) => [p.shade3D([54, 162, 238], dx * 0.3, dy * 0.4, 0.95, 36, 0.55)]);
}

function drawBread(p) {
  p.fillSphere(32, 35, 20, 14, (dx, dy, nz, gx, gy) => {
    const crust = clamp01(0.45 - dy * 0.65);
    const r = mix(178, 242, crust), g = mix(98, 174, crust), b = mix(34, 86, crust);
    const slash = Math.abs((dx + 0.15) - dy * 0.6) < 0.08 || Math.abs((dx - 0.3) - dy * 0.6) < 0.07;
    if (slash && dy < 0.25 && Math.abs(dx) < 0.65) {
      return [p.shade3D([252, 218, 132], dx, dy, nz)];
    }
    return [p.shade3D([r, g, b], dx, dy, nz, 12, 0.10)];
  });
}

function drawMeal(p) {
  // Trencher plate
  p.fillSphere(32, 41, 22, 10, (dx, dy, nz) => [p.shade3D([186, 154, 104], dx * 0.5, dy * 0.6, nz)]);
  p.fillSphere(32, 40, 17.5, 7.2, (dx, dy, nz) => [p.shade3D([148, 118, 76], -dx * 0.4, -dy * 0.4, nz)]);
  // Glazed roasted haunch
  p.fillSphere(30, 32, 14.5, 10.5, (dx, dy, nz) => {
    const sear = Math.abs(Math.sin(dx * 8)) < 0.2 ? 0.72 : 1.0;
    return [p.shade3D([192 * sear, 76 * sear, 32 * sear], dx, dy, nz, 22, 0.28)];
  });
  p.drawCyl(40, 34, 51, 38, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([245, 236, 212], nx, ny, nz)]);
  p.fillSphere(52, 39, 3.2, 3.0, (dx, dy, nz) => [p.shade3D([245, 236, 212], dx, dy, nz)]);
}

function drawFish(p) {
  p.fillPoly([[42, 32], [56, 21], [52, 32], [56, 43]], (gx, gy) => [p.shade3D([76, 142, 184], 0.3, (gy - 32) / 10, 0.7)]);
  p.fillSphere(28, 32, 18.5, 10.2, (dx, dy, nz) => {
    const belly = clamp01(dy * 0.7 + 0.3);
    const col = [mix(92, 222, belly), mix(158, 238, belly), mix(206, 248, belly)];
    return [p.shade3D(col, dx * 0.5, dy, nz, 28, 0.35)];
  });
  p.fillSphere(17, 29, 2.2, 2.2, () => [[24, 34, 42]]);
  p.fillSphere(16.4, 28.4, 0.8, 0.8, () => [[255, 255, 255]]);
}

function drawPig(p) {
  p.drawCyl(22, 42, 22, 50, 2.6, (t, sn, nx, ny, nz) => [p.shade3D([222, 134, 146], nx, ny, nz)]);
  p.drawCyl(42, 42, 42, 50, 2.6, (t, sn, nx, ny, nz) => [p.shade3D([222, 134, 146], nx, ny, nz)]);
  p.fillSphere(32, 34, 16, 12.5, (dx, dy, nz) => [p.shade3D([242, 158, 168], dx, dy, nz, 12, 0.12)]);
  p.fillSphere(18, 29, 8.8, 8.2, (dx, dy, nz) => [p.shade3D([246, 166, 176], dx, dy, nz)]);
  p.fillSphere(11, 31, 4.2, 3.2, (dx, dy, nz) => [p.shade3D([248, 186, 194], dx, dy, nz)]);
  p.fillSphere(17, 26, 1.4, 1.4, () => [[38, 22, 24]]);
}

function drawMeat(p) {
  p.drawCyl(36, 36, 51, 47, 3.4, (t, sn, nx, ny, nz) => [p.shade3D([242, 234, 214], nx, ny, nz)]);
  p.fillSphere(52, 48, 3.8, 3.5, (dx, dy, nz) => [p.shade3D([245, 238, 220], dx, dy, nz)]);
  p.fillSphere(28, 31, 16.5, 13.5, (dx, dy, nz) => {
    const r = Math.hypot(dx, dy);
    if (r > 0.80) return [p.shade3D([242, 226, 212], dx, dy, nz)];
    const marble = Math.sin(dx * 7 + dy * 5) > 0.82 ? 1.3 : 1.0;
    return [p.shade3D([192 * marble, 52 * marble, 52 * marble], dx, dy, nz, 18, 0.16)];
  });
}

function drawCoal(p) {
  for (const [cx, cy, rx, ry] of [[24, 38, 11, 9], [40, 39, 10.5, 9], [31, 28, 11.5, 10], [34, 44, 9, 7]]) {
    p.fillSphere(cx, cy, rx, ry, (dx, dy, nz, gx, gy) => {
      const facet = Math.floor((dx + dy) * 3) * 10 + sampleGrain(granitePng, gx, gy) * 24;
      return [p.shade3D([50 + facet, 54 + facet, 62 + facet], dx, dy, nz, 28, 0.42)];
    });
  }
}

function drawOre(p, veinCol) {
  p.fillSphere(32, 33, 18.5, 16.5, (dx, dy, nz, gx, gy) => {
    const g = sampleGrain(granitePng, gx + 15, gy + 15) * 44;
    const vein = Math.sin(gx * 0.42 + gy * 0.28) * Math.cos(gx * 0.31 - gy * 0.5) > 0.36;
    if (vein) return [p.shade3D(veinCol, dx, dy, nz, 32, 0.55)];
    return [p.shade3D([116 + g, 112 + g, 106 + g], dx, dy, nz)];
  });
}

function drawIronBar(p) {
  p.fillPoly([[16, 26], [48, 26], [44, 33], [20, 33]], () => [p.shade3D([202, 216, 232], -0.2, -0.6, 0.85, 32, 0.45)]);
  p.fillPoly([[16, 26], [20, 33], [14, 46], [10, 42]], () => [p.shade3D([156, 170, 184], -0.6, 0.1, 0.6)]);
  p.fillPoly([[20, 33], [44, 33], [52, 46], [14, 46]], () => [p.shade3D([128, 142, 158], 0.1, 0.5, 0.7, 24, 0.25)]);
  p.fillPoly([[48, 26], [52, 46], [44, 33]], () => [p.shade3D([94, 106, 120], 0.7, 0.3, 0.4)]);
}

function drawGoldCoins(p) {
  for (const [cx, cy] of [[24, 41], [24, 35], [24, 29], [40, 43], [40, 37]]) {
    p.fillSphere(cx, cy, 11, 5.2, (dx, dy, nz) => [p.shade3D([235, 178, 28], dx, dy, nz, 36, 0.55)]);
  }
  p.fillSphere(35, 24, 11.5, 11.5, (dx, dy, nz) => {
    const r = Math.hypot(dx, dy);
    const rim = r > 0.78 && r < 0.90 ? 0.84 : 1.0;
    return [p.shade3D([252 * rim, 210 * rim, 58 * rim], dx, dy, nz, 40, 0.65)];
  });
}

function drawSword(p) {
  // Polished blade
  p.drawCyl(18, 46, 51, 13, 3.6, (t, sn, nx, ny, nz) => {
    const fuller = Math.abs(sn) < 0.22 ? 0.86 : 1.0;
    return [p.shade3D([214 * fuller, 226 * fuller, 238 * fuller], nx, ny, nz, 40, 0.65)];
  });
  // Brass crossguard
  p.drawCyl(14, 36, 28, 50, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([228, 172, 38], nx, ny, nz, 28, 0.45)]);
  // Leather grip & pommel
  p.drawCyl(12, 52, 20, 44, 2.2, (t, sn, nx, ny, nz) => [p.shade3D([116, 68, 32], nx, ny, nz)]);
  p.fillSphere(11, 53, 3.6, 3.6, (dx, dy, nz) => [p.shade3D([238, 184, 44], dx, dy, nz, 30, 0.5)]);
}

function drawShield(p) {
  p.fillPoly([[15, 16], [32, 11], [49, 16], [49, 34], [32, 53], [15, 34]], (gx, gy) => {
    const dx = (gx - 32) / 17, dy = (gy - 30) / 21;
    const edge = Math.abs(dx) > 0.78 || gy < 17 || gy > 46;
    const base = edge ? [224, 176, 46] : [48, 116, 214];
    return [p.shade3D(base, dx * 0.7, dy * 0.3, 0.85, 24, edge ? 0.45 : 0.2)];
  });
  p.fillSphere(32, 30, 6.8, 6.8, (dx, dy, nz) => [p.shade3D([246, 202, 68], dx, dy, nz, 38, 0.6)]);
}

function drawBeer(p) {
  p.drawCyl(43, 31, 49, 31, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([118, 72, 30], nx, ny, nz)]);
  p.drawCyl(49, 31, 49, 44, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([118, 72, 30], nx, ny, nz)]);
  p.drawCyl(49, 44, 43, 44, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([118, 72, 30], nx, ny, nz)]);
  p.fillPoly([[19, 24], [43, 24], [42, 52], [20, 52]], (gx, gy) => {
    const nx = (gx - 31) / 12;
    const band = (gy > 31 && gy < 35) || (gy > 43 && gy < 47);
    const base = band ? [78, 86, 96] : [182, 110, 44];
    return [p.shade3D(base, nx, 0.1, Math.sqrt(Math.max(0.1, 1 - nx * nx)), band ? 24 : 8, band ? 0.35 : 0.1)];
  });
  for (const [fx, fy, fr] of [[24, 21, 6.2], [32, 19, 7.2], [39, 21, 5.8], [28, 24, 5.2], [36, 24, 5.0]]) {
    p.fillSphere(fx, fy, fr, fr * 0.82, (dx, dy, nz) => [p.shade3D([252, 246, 224], dx, dy, nz)]);
  }
}

function drawDonkeyRes(p) {
  p.drawCyl(18, 42, 18, 53, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([128, 112, 96], nx, ny, nz)]);
  p.drawCyl(38, 42, 38, 53, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([128, 112, 96], nx, ny, nz)]);
  p.fillSphere(28, 37, 15, 9.5, (dx, dy, nz) => [p.shade3D([156, 136, 116], dx, dy, nz)]);
  p.fillPoly([[21, 29], [34, 29], [34, 41], [21, 41]], () => [p.shade3D([52, 112, 206], -0.2, -0.3, 0.9)]);
  p.drawCyl(36, 33, 44, 24, 5.0, (t, sn, nx, ny, nz) => [p.shade3D([156, 136, 116], nx, ny, nz)]);
  p.fillSphere(46, 25, 7.2, 5.6, (dx, dy, nz) => [p.shade3D([168, 146, 126], dx, dy, nz)]);
  p.drawCyl(42, 20, 39, 10, 1.8, (t, sn, nx, ny, nz) => [p.shade3D([142, 122, 104], nx, ny, nz)]);
  p.drawCyl(45, 20, 46, 10, 1.8, (t, sn, nx, ny, nz) => [p.shade3D([142, 122, 104], nx, ny, nz)]);
  p.fillSphere(46, 24, 1.4, 1.4, () => [[26, 20, 16]]);
}

function drawTool(p, kind) {
  if (kind === 'tool_axe') {
    p.drawCyl(13, 51, 45, 17, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([156, 102, 52], nx, ny, nz)]);
    p.fillPoly([[36, 18], [46, 14], [54, 24], [52, 35], [40, 29], [37, 23]], (gx, gy) => {
      const bevel = (gx + gy * 0.5) > 62;
      return [p.shade3D(bevel ? [228, 240, 252] : [142, 156, 172], (gx - 44) / 10, (gy - 24) / 10, 0.85, 36, 0.45)];
    });
  } else if (kind === 'tool_saw') {
    p.fillPoly([[18, 43], [48, 16], [53, 24], [25, 49]], (gx, gy) => [p.shade3D([186, 200, 214], -0.2, -0.4, 0.9, 36, 0.5)]);
    p.drawCyl(12, 49, 23, 39, 3.6, (t, sn, nx, ny, nz) => [p.shade3D([162, 102, 48], nx, ny, nz)]);
  } else if (kind === 'tool_pickaxe') {
    p.drawCyl(15, 50, 43, 22, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([156, 102, 52], nx, ny, nz)]);
    p.drawCyl(26, 12, 42, 22, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([172, 188, 204], nx, ny, nz, 36, 0.5)]);
    p.drawCyl(42, 22, 52, 36, 2.4, (t, sn, nx, ny, nz) => [p.shade3D([162, 178, 194], nx, ny, nz, 36, 0.5)]);
  } else if (kind === 'tool_hammer') {
    p.drawCyl(16, 49, 41, 24, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([156, 102, 52], nx, ny, nz)]);
    p.drawCyl(31, 14, 49, 32, 5.2, (t, sn, nx, ny, nz) => [p.shade3D([156, 170, 184], nx, ny, nz, 32, 0.45)]);
  } else if (kind === 'tool_scythe') {
    p.drawCyl(18, 52, 34, 14, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([156, 102, 52], nx, ny, nz)]);
    p.drawCyl(34, 14, 48, 22, 2.8, (t, sn, nx, ny, nz) => [p.shade3D([202, 218, 234], nx, ny, nz, 40, 0.55)]);
    p.drawCyl(48, 22, 54, 34, 1.8, (t, sn, nx, ny, nz) => [p.shade3D([214, 228, 242], nx, ny, nz, 40, 0.55)]);
  } else if (kind === 'tool_shovel') {
    p.drawCyl(45, 16, 25, 36, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([156, 102, 52], nx, ny, nz)]);
    p.drawCyl(40, 11, 50, 21, 2.2, (t, sn, nx, ny, nz) => [p.shade3D([128, 82, 40], nx, ny, nz)]);
    p.fillPoly([[21, 32], [29, 40], [18, 52], [11, 45]], () => [p.shade3D([168, 182, 198], -0.4, -0.3, 0.85, 32, 0.45)]);
  } else if (kind === 'tool_rod') {
    p.drawCyl(12, 50, 32, 28, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([162, 108, 54], nx, ny, nz)]);
    p.drawCyl(32, 28, 50, 14, 1.4, (t, sn, nx, ny, nz) => [p.shade3D([176, 122, 66], nx, ny, nz)]);
    p.drawCyl(50, 14, 48, 42, 0.7, () => [[225, 240, 252]]);
    p.fillSphere(48, 45, 4.2, 4.2, (dx, dy, nz) => [p.shade3D(dy < 0 ? [232, 68, 58] : [248, 248, 248], dx, dy, nz, 24, 0.3)]);
  } else if (kind === 'tool_bow') {
    p.drawCyl(18, 14, 36, 26, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([152, 96, 44], nx, ny, nz)]);
    p.drawCyl(36, 26, 36, 42, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([152, 96, 44], nx, ny, nz)]);
    p.drawCyl(36, 42, 20, 52, 2.3, (t, sn, nx, ny, nz) => [p.shade3D([152, 96, 44], nx, ny, nz)]);
    p.drawCyl(18, 15, 20, 51, 0.7, () => [[232, 224, 204]]);
    p.drawCyl(14, 36, 48, 24, 1.4, (t, sn, nx, ny, nz) => [p.shade3D([206, 152, 82], nx, ny, nz)]);
    p.fillPoly([[46, 21], [54, 22], [49, 28]], () => [p.shade3D([214, 226, 238], -0.2, -0.3, 0.9, 32, 0.5)]);
  } else if (kind === 'tool_cleaver') {
    p.drawCyl(12, 49, 25, 39, 2.8, (t, sn, nx, ny, nz) => [p.shade3D([132, 82, 38], nx, ny, nz)]);
    p.fillPoly([[22, 32], [47, 15], [54, 31], [29, 44]], (gx, gy) => [p.shade3D([198, 212, 226], -0.2, -0.4, 0.9, 36, 0.55)]);
  } else if (kind === 'tool_rolling_pin') {
    p.drawCyl(12, 50, 52, 14, 2.5, (t, sn, nx, ny, nz) => [p.shade3D([156, 100, 46], nx, ny, nz)]);
    p.drawCyl(20, 42, 44, 22, 6.2, (t, sn, nx, ny, nz) => [p.shade3D([232, 184, 118], nx, ny, nz, 14, 0.15)]);
  } else {
    // tool_tongs / Crucible
    p.fillPoly([[16, 29], [48, 29], [42, 51], [22, 51]], (gx, gy) => {
      const nx = (gx - 32) / 16;
      return [p.shade3D([102, 112, 124], nx, 0.2, Math.sqrt(Math.max(0.1, 1 - nx * nx)), 20, 0.25)];
    });
    p.fillSphere(32, 29, 16, 5.8, (dx, dy, nz) => [p.shade3D([116, 126, 138], dx * 0.4, dy * 0.5, 0.9)]);
    p.fillSphere(32, 29, 12.2, 3.8, () => [[252, 166, 38]]);
  }
}

const ITEMS = {
  wood: drawWood, plank: drawPlank, stone: drawStone, grain: drawGrain, flour: drawFlour,
  water: drawWater, bread: drawBread, meal: drawMeal, fish: drawFish, pig: drawPig,
  meat: drawMeat, coal: drawCoal,
  iron_ore: (p) => drawOre(p, [208, 108, 62]),
  gold_ore: (p) => drawOre(p, [252, 212, 52]),
  iron: drawIronBar, gold: drawGoldCoins, sword: drawSword, shield: drawShield,
  beer: drawBeer, donkey: drawDonkeyRes,
  tool_axe: (p) => drawTool(p, 'tool_axe'),
  tool_saw: (p) => drawTool(p, 'tool_saw'),
  tool_pickaxe: (p) => drawTool(p, 'tool_pickaxe'),
  tool_hammer: (p) => drawTool(p, 'tool_hammer'),
  tool_scythe: (p) => drawTool(p, 'tool_scythe'),
  tool_shovel: (p) => drawTool(p, 'tool_shovel'),
  tool_rod: (p) => drawTool(p, 'tool_rod'),
  tool_bow: (p) => drawTool(p, 'tool_bow'),
  tool_cleaver: (p) => drawTool(p, 'tool_cleaver'),
  tool_rolling_pin: (p) => drawTool(p, 'tool_rolling_pin'),
  tool_tongs: (p) => drawTool(p, 'tool_tongs'),
};

console.log(`[v2-resources] Generating ${Object.keys(ITEMS).length} 64x64 diorama resource PNGs...`);
for (const [name, fn] of Object.entries(ITEMS)) {
  const p = makePainter();
  fn(p);
  p.save(`assets/resources/${name}.png`);
}
console.log('[v2-resources] Done!');
