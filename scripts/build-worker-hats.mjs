#!/usr/bin/env node
// Pure-Node 2x Supersampled 3D-Shaded Worker Profession Hat PNG Generator
// Generates 9 transparent 64x64 hat PNGs under assets/humans/hats/ (hatband centered at (32, 42) facing right!)
// and registers them in assets/world_manifest.json.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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

const LX = -0.52, LY = -0.64, LZ = 0.56;

function makeHatCanvas() {
  const S = 2, W = 128, H = 128; // 64x64 logical space, hatband anchor around (32, 42)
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
    const lit = 0.56 + diff * 0.64 - rim * 0.38;
    let spec = 0;
    if (specAmt > 0 && diff > 0) {
      const hx = LX, hy = LY, hz = LZ + 1;
      const hl = Math.hypot(hx, hy, hz);
      const nh = Math.max(0, (x * hx + y * hy + z * hz) / hl);
      spec = Math.pow(nh, specPow) * specAmt * 255;
    }
    return [clamp255(baseRgb[0] * lit + spec), clamp255(baseRgb[1] * lit + spec), clamp255(baseRgb[2] * lit + spec)];
  }

  function fillDome(cx, cy, rx, ry, rotRad, colFn) {
    const X = cx * S, Y = cy * S, RX = rx * S, RY = ry * S;
    const bound = Math.max(RX, RY) + 3;
    const cos = Math.cos(-rotRad), sin = Math.sin(-rotRad);
    for (let py = Math.max(0, Math.floor(Y - bound)); py <= Math.min(H - 1, Math.ceil(Y + bound)); py++) {
      for (let px = Math.max(0, Math.floor(X - bound)); px <= Math.min(W - 1, Math.ceil(X + bound)); px++) {
        const ddx = px - X, ddy = py - Y;
        const dx = (ddx * cos - ddy * sin) / RX;
        const dy = (ddx * sin + ddy * cos) / RY;
        const r2 = dx * dx + dy * dy;
        const r = Math.sqrt(r2);
        if (r <= 1.03) {
          const cov = clamp01((1.03 - r) * 5.0);
          const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, r2)));
          const rim = r > 0.85 ? 1 - (r - 0.85) * 1.45 : 1.0;
          const [rgb, a = 255] = colFn(dx, dy, dx * cos + dy * sin, -dx * sin + dy * cos, nz, px / S, py / S);
          blendPx(px, py, rgb[0] * rim, rgb[1] * rim, rgb[2] * rim, a * cov);
        }
      }
    }
  }

  function fillPoly(pts, colFn) {
    const P = pts.map(([x, y]) => [x * S, y * S]);
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (const [x, y] of P) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    for (let py = Math.max(0, Math.floor(minY - 1)); py <= Math.min(H - 1, Math.ceil(maxY + 1)); py++) {
      for (let px = Math.max(0, Math.floor(minX - 1)); px <= Math.min(W - 1, Math.ceil(maxX + 1)); px++) {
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

  function drawCyl(x1, y1, x2, y2, r1, r2, colFn) {
    const X1 = x1 * S, Y1 = y1 * S, X2 = x2 * S, Y2 = y2 * S;
    const Rmax = Math.max(r1, r2) * S;
    const vx = X2 - X1, vy = Y2 - Y1, len = Math.hypot(vx, vy) || 1;
    const pxN = -vy / len, pyN = vx / len;
    for (let py = Math.max(0, Math.floor(Math.min(Y1, Y2) - Rmax - 2)); py <= Math.min(H - 1, Math.ceil(Math.max(Y1, Y2) + Rmax + 2)); py++) {
      for (let px = Math.max(0, Math.floor(Math.min(X1, X2) - Rmax - 2)); px <= Math.min(W - 1, Math.ceil(Math.max(X1, X2) + Rmax + 2)); px++) {
        const t = clamp01(((px - X1) * vx + (py - Y1) * vy) / (len * len));
        const R = mix(r1, r2, t) * S;
        const cx = X1 + vx * t, cy = Y1 + vy * t;
        const dist = Math.hypot(px - cx, py - cy);
        if (dist <= R + 1.2) {
          const cov = clamp01((R + 1.2 - dist) * 0.9);
          const across = clamp01(dist / Math.max(0.5, R));
          const sn = ((px - cx) * pxN + (py - cy) * pyN) / Math.max(0.5, R);
          const nz = Math.sqrt(Math.max(0.05, 1 - across * across));
          const [rgb, a = 255] = colFn(t, sn, pxN * sn, pyN * sn, nz, px / S, py / S);
          blendPx(px, py, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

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
          out[di] = clamp255(r / a); out[di + 1] = clamp255(g / a); out[di + 2] = clamp255(b / a); out[di + 3] = clamp255(a / 4);
        }
      }
    }
    writePNG(outPath, 64, 64, out);
  }

  return { fillDome, fillPoly, drawCyl, shade3D, save };
}

console.log('[v2-hats] Generating 9 profession hats...');

// 1. Straw Sun Hat (Farmer / Breeders)
{
  const p = makeHatCanvas();
  p.fillDome(32, 42, 26, 7.2, 0.04, (dx, dy, nx, ny, nz, x, y) => {
    const weave = Math.sin(x * 1.4 + y * 1.1) * 10;
    return [p.shade3D([228 + weave, 188 + weave, 92 + weave], nx, ny, nz)];
  });
  p.fillDome(32, 34, 15.5, 11.2, 0, (dx, dy, nx, ny, nz, x, y) => {
    const band = dy > 0.34;
    const weave = band ? 0 : Math.sin(x * 1.5) * 9;
    return [p.shade3D(band ? [152, 48, 36] : [234 + weave, 196 + weave, 98 + weave], nx, ny, nz)];
  });
  p.save('assets/humans/hats/hat_straw.png');
}

// 2. Builder / Carpenter Peaked Cap
{
  const p = makeHatCanvas();
  p.fillDome(31.5, 36, 17.5, 13.5, 0, (dx, dy, nx, ny, nz) => {
    if (dy > 0.38) return [[0, 0, 0], 0];
    return [p.shade3D([228, 174, 52], nx, ny, nz)];
  });
  p.drawCyl(26, 41, 51, 43.5, 3.2, 1.5, (t, sn, nx, ny, nz) => [p.shade3D([142, 94, 32], nx, ny, nz)]);
  p.save('assets/humans/hats/hat_builder.png');
}

// 3. Woodsman / Forester / Hunter Felt Cap + Feather
{
  const p = makeHatCanvas();
  p.fillPoly([[14, 41], [27, 21], [48, 37], [46, 43], [16, 43]], (x, y) => {
    const br = y > 38;
    const sh = 0.85 + (48 - x) * 0.008;
    return [p.shade3D(br ? [38, 78, 32] : [58 * sh, 126 * sh, 48 * sh], -0.4, -0.5, 0.7)];
  });
  // Crisp sunlit cream/gold feather tucked in band
  p.drawCyl(26, 36, 13, 18, 2.2, 0.7, (t, sn, nx, ny, nz) => [p.shade3D(t > 0.6 ? [246, 204, 82] : [244, 236, 212], nx, ny, nz)]);
  p.save('assets/humans/hats/hat_woodsman.png');
}

// 4. Miner / Stonemason Iron Hard-Cap with Brass Lamp
{
  const p = makeHatCanvas();
  p.fillDome(32, 37, 18.0, 14.2, 0, (dx, dy, nx, ny, nz) => {
    if (dy > 0.36) return [[0, 0, 0], 0];
    const rim = dy > 0.16;
    return [p.shade3D(rim ? [58, 66, 76] : [118, 128, 138], nx, ny, nz, 14, 0.25)];
  });
  p.drawCyl(16, 41.5, 49, 41.5, 2.5, 2.2, (t, sn, nx, ny, nz) => [p.shade3D([64, 72, 82], nx, ny, nz, 12, 0.2)]);
  // Glowing brass headlamp at forehead
  p.fillDome(48.5, 35.5, 4.2, 4.2, 0, (dx, dy, nx, ny, nz) => [p.shade3D([248, 212, 74], nx, ny, nz, 20, 0.5)]);
  p.save('assets/humans/hats/hat_miner.png');
}

// 5. Baker / Miller / Cook Tall Puffy Toque
{
  const p = makeHatCanvas();
  p.drawCyl(18, 41, 45, 41, 3.2, 3.0, (t, sn, nx, ny, nz) => [p.shade3D([228, 224, 214], nx, ny, nz)]);
  for (const [bx, by, rx, ry] of [[24, 29, 10.5, 9.5], [33, 25, 11.5, 10.2], [40, 30, 9.8, 9.0], [31, 33, 12.8, 8.2]]) {
    p.fillDome(bx, by, rx, ry, 0, (dx, dy, nx, ny, nz) => [p.shade3D([250, 248, 242], nx, ny, nz)]);
  }
  p.save('assets/humans/hats/hat_baker.png');
}

// 6. Smith / Smelter Leather Skullcap / Bandana
{
  const p = makeHatCanvas();
  p.fillDome(32, 37, 17.5, 13.5, 0, (dx, dy, nx, ny, nz) => {
    if (dy > 0.36) return [[0, 0, 0], 0];
    const band = dy > 0.14;
    return [p.shade3D(band ? [168, 56, 38] : [76, 56, 44], nx, ny, nz, 8, 0.12)];
  });
  p.drawCyl(16, 40, 8, 46, 2.2, 1.4, (t, sn, nx, ny, nz) => [p.shade3D([168, 56, 38], nx, ny, nz)]);
  p.save('assets/humans/hats/hat_smith.png');
}

// 7. Fisher / Wellworker Brimmed Sou'wester Hat
{
  const p = makeHatCanvas();
  p.fillDome(30, 40, 24, 6.5, -0.08, (dx, dy, nx, ny, nz) => [p.shade3D([48, 102, 138], nx, ny, nz)]);
  p.fillDome(32, 35, 16.0, 11.5, 0, (dx, dy, nx, ny, nz) => {
    if (dy > 0.4) return [[0, 0, 0], 0];
    const band = dy > 0.18;
    return [p.shade3D(band ? [226, 178, 54] : [58, 118, 158], nx, ny, nz)];
  });
  p.save('assets/humans/hats/hat_fisher.png');
}

// 8. Geologist / Teacher Scholar Velvet Beret
{
  const p = makeHatCanvas();
  p.drawCyl(17, 41, 46, 41, 2.8, 2.8, (t, sn, nx, ny, nz) => [p.shade3D([228, 184, 58], nx, ny, nz, 12, 0.25)]);
  p.fillDome(30, 31, 20.5, 10.5, -0.14, (dx, dy, nx, ny, nz) => [p.shade3D([118, 56, 168], nx, ny, nz)]);
  p.save('assets/humans/hats/hat_scholar.png');
}

// 9. Peasant Woman Tied Linen Kerchief
{
  const p = makeHatCanvas();
  p.fillDome(31, 36, 17.8, 12.8, -0.06, (dx, dy, nx, ny, nz) => {
    if (dy > 0.35) return [[0, 0, 0], 0];
    return [p.shade3D([246, 236, 214], nx, ny, nz)];
  });
  p.drawCyl(17, 39, 9, 48, 2.6, 1.5, (t, sn, nx, ny, nz) => [p.shade3D([214, 72, 62], nx, ny, nz)]);
  p.fillDome(16, 40, 3.2, 3.2, 0, (dx, dy, nx, ny, nz) => [p.shade3D([214, 72, 62], nx, ny, nz)]);
  p.save('assets/humans/hats/hat_kerchief.png');
}

// Register hats in assets/world_manifest.json
const wmPath = 'assets/world_manifest.json';
const wm = JSON.parse(fs.readFileSync(wmPath, 'utf8'));
wm.hats = {
  straw:    { base: 'assets/humans/hats/hat_straw.png',    anchorX: 0.50, anchorY: 0.65, width: 22 },
  builder:  { base: 'assets/humans/hats/hat_builder.png',  anchorX: 0.46, anchorY: 0.65, width: 19 },
  woodsman: { base: 'assets/humans/hats/hat_woodsman.png', anchorX: 0.50, anchorY: 0.66, width: 21 },
  miner:    { base: 'assets/humans/hats/hat_miner.png',    anchorX: 0.48, anchorY: 0.65, width: 19 },
  baker:    { base: 'assets/humans/hats/hat_baker.png',    anchorX: 0.50, anchorY: 0.66, width: 20 },
  smith:    { base: 'assets/humans/hats/hat_smith.png',    anchorX: 0.50, anchorY: 0.65, width: 19 },
  fisher:   { base: 'assets/humans/hats/hat_fisher.png',   anchorX: 0.52, anchorY: 0.65, width: 21 },
  scholar:  { base: 'assets/humans/hats/hat_scholar.png',  anchorX: 0.50, anchorY: 0.65, width: 21 },
  kerchief: { base: 'assets/humans/hats/hat_kerchief.png', anchorX: 0.52, anchorY: 0.64, width: 19 },
};
fs.writeFileSync(wmPath, JSON.stringify(wm, null, 2) + '\n');

console.log('[v2-hats] All 9 profession hats generated & registered in assets/world_manifest.json!');
