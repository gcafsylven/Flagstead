#!/usr/bin/env node
// Pure-Node 2x Supersampled 3D-Shaded Animated PNG Strip Generator for All Animals & Wildlife
// Generates 14 4-frame transparent PNG strips under assets/animals/<kind>_strip.png:
//   donkey, deer, stag, rabbit, fox, boar, sheep, duck, swan, frog, butterfly, bird, seagull, eagle

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// ---------------------------------------------------------------------------
// PNG Helpers
// ---------------------------------------------------------------------------
function parsePNG(buf) {
  let pos = 8, width = 0, height = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9];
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

const furTex = parsePNG(fs.readFileSync('assets/roads/gravel_road_tex.png'));
function sampleGrain(x, y) {
  const tx = ((Math.round(x * 3) % furTex.width) + furTex.width) % furTex.width;
  const ty = ((Math.round(y * 3) % furTex.height) + furTex.height) % furTex.height;
  const i = (ty * furTex.width + tx) * 4;
  return (furTex.rgba[i] * 0.3 + furTex.rgba[i + 1] * 0.55 + furTex.rgba[i + 2] * 0.15) / 255 - 0.5;
}

// ---------------------------------------------------------------------------
// 2x Supersampled Volumetric Diorama Strip Canvas
// ---------------------------------------------------------------------------
const LX = -0.52, LY = -0.64, LZ = 0.56;

function makeStripPainter(cellW, cellH, frames = 4) {
  const S = 2;
  const totalW = cellW * frames;
  const stripRgba = new Uint8ClampedArray(totalW * cellH * 4);

  function shade3D(baseRgb, nx, ny, nz, specPow = 0, specAmt = 0) {
    const len = Math.hypot(nx, ny, nz) || 1;
    const x = nx / len, y = ny / len, z = nz / len;
    const diff = Math.max(0, x * LX + y * LY + z * LZ);
    const rim = Math.max(0, 1 - z) * 0.12;
    const lit = 0.54 + diff * 0.65 - rim * 0.4;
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

  function buildFrame(frameIdx, drawFn) {
    const W = cellW * S, H = cellH * S;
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

    function fillEllipse3D(cx, cy, rx, ry, rotRad, colFn) {
      const X = cx * S, Y = cy * S, RX = Math.max(0.5, rx * S), RY = Math.max(0.5, ry * S);
      const bound = Math.max(RX, RY) + 3;
      const x0 = Math.max(0, Math.floor(X - bound)), x1 = Math.min(W - 1, Math.ceil(X + bound));
      const y0 = Math.max(0, Math.floor(Y - bound)), y1 = Math.min(H - 1, Math.ceil(Y + bound));
      const cos = Math.cos(-rotRad), sin = Math.sin(-rotRad);
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const ddx = px - X, ddy = py - Y;
          const dx = (ddx * cos - ddy * sin) / RX;
          const dy = (ddx * sin + ddy * cos) / RY;
          const r2 = dx * dx + dy * dy;
          const r = Math.sqrt(r2);
          if (r <= 1.03) {
            const cov = clamp01((1.03 - r) * 5.0);
            const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, r2)));
            const rim = r > 0.85 ? 1 - (r - 0.85) * 1.45 : 1.0;
            const gx = px / S, gy = py / S;
            const nxW = (dx * cos + dy * sin);
            const nyW = (-dx * sin + dy * cos);
            const [rgb, a = 255] = colFn(dx, dy, nxW, nyW, nz, gx, gy);
            blendPx(px, py, rgb[0] * rim, rgb[1] * rim, rgb[2] * rim, a * cov);
          }
        }
      }
    }

    function drawTaperedLimb(x1, y1, x2, y2, r1, r2, colFn) {
      const X1 = x1 * S, Y1 = y1 * S, X2 = x2 * S, Y2 = y2 * S;
      const Rmax = Math.max(r1, r2) * S;
      const minX = Math.max(0, Math.floor(Math.min(X1, X2) - Rmax - 3));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(X1, X2) + Rmax + 3));
      const minY = Math.max(0, Math.floor(Math.min(Y1, Y2) - Rmax - 3));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(Y1, Y2) + Rmax + 3));
      const vx = X2 - X1, vy = Y2 - Y1;
      const len = Math.hypot(vx, vy) || 1;
      const ux = vx / len, uy = vy / len;
      const pxN = -uy, pyN = ux;
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const t = clamp01(((px - X1) * vx + (py - Y1) * vy) / (len * len));
          const R = mix(r1, r2, t) * S;
          const cx = X1 + vx * t, cy = Y1 + vy * t;
          const dVecX = px - cx, dVecY = py - cy;
          const dist = Math.hypot(dVecX, dVecY);
          if (dist <= R + 1.2) {
            const cov = clamp01((R + 1.2 - dist) * 0.9);
            const across = clamp01(dist / Math.max(0.5, R));
            const sn = (dVecX * pxN + dVecY * pyN) / Math.max(0.5, R);
            const nz = Math.sqrt(Math.max(0.05, 1 - across * across));
            const rim = across > 0.85 ? 1 - (across - 0.85) * 1.45 : 1.0;
            const [rgb, a = 255] = colFn(t, sn, pxN * sn, pyN * sn, nz, px / S, py / S);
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
      minX = Math.max(0, Math.floor(minX - 1)); maxX = Math.min(W - 1, Math.ceil(maxX + 1));
      minY = Math.max(0, Math.floor(minY - 1)); maxY = Math.min(H - 1, Math.ceil(maxY + 1));
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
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

    drawFn(frameIdx, { fillEllipse3D, drawTaperedLimb, fillPoly, shade3D });

    // Downsample 2x -> 1x into strip slot
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let oy = 0; oy < 2; oy++) {
          for (let ox = 0; ox < 2; ox++) {
            const si = ((y * 2 + oy) * W + (x * 2 + ox)) * 4;
            const sa = rgba[si + 3];
            r += rgba[si] * sa; g += rgba[si + 1] * sa; b += rgba[si + 2] * sa; a += sa;
          }
        }
        const di = (y * totalW + frameIdx * cellW + x) * 4;
        if (a > 0) {
          stripRgba[di] = clamp255(r / a);
          stripRgba[di + 1] = clamp255(g / a);
          stripRgba[di + 2] = clamp255(b / a);
          stripRgba[di + 3] = clamp255(a / 4);
        }
      }
    }
  }

  function generate(outPath, drawFn) {
    for (let f = 0; f < frames; f++) buildFrame(f, drawFn);
    writePNG(outPath, totalW, cellH, stripRgba);
  }

  return { generate };
}

// Helper: Jointed 2-segment leg solver for quadrupeds
function drawQuadLeg(d, hipX, hipY, footX, footY, rTop, rBot, kneeForward, colLight, colDark, hoofCol) {
  const mx = (hipX + footX) * 0.5 + kneeForward;
  const my = (hipY + footY) * 0.5 - 1.5;
  d.drawTaperedLimb(hipX, hipY, mx, my, rTop, (rTop + rBot) * 0.5, (t, sn, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 14;
    const base = [mix(colLight[0], colDark[0], t * 0.5) + gr, mix(colLight[1], colDark[1], t * 0.5) + gr, mix(colLight[2], colDark[2], t * 0.5) + gr];
    return [d.shade3D(base, nx, ny, nz)];
  });
  d.drawTaperedLimb(mx, my, footX, footY, (rTop + rBot) * 0.5, rBot, (t, sn, nx, ny, nz) => {
    const base = [mix(colDark[0], hoofCol[0], t > 0.78 ? 1 : 0), mix(colDark[1], hoofCol[1], t > 0.78 ? 1 : 0), mix(colDark[2], hoofCol[2], t > 0.78 ? 1 : 0)];
    return [d.shade3D(base, nx, ny, nz)];
  });
}

function drawEye(d, ex, ey, r = 1.45) {
  d.fillEllipse3D(ex, ey, r, r * 0.92, 0, (dx, dy, nx, ny, nz) => [d.shade3D([24, 18, 14], nx, ny, nz, 18, 0.5)]);
  d.fillEllipse3D(ex - r * 0.25, ey - r * 0.28, r * 0.34, r * 0.30, 0, () => [[255, 255, 255]]);
}

// ---------------------------------------------------------------------------
// 1. PACK DONKEY (96x80 x 4 frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating donkey_strip.png...');
makeStripPainter(96, 80, 4).generate('assets/animals/donkey_strip.png', (f, d) => {
  const cyc = [0, 1, 0, -1][f];
  const bob = Math.abs(cyc) * 1.4;
  const gY = 70;
  const flX = 56 + cyc * 6.5, flY = gY - (cyc > 0 ? 2.8 : 0);
  const frX = 53 - cyc * 6.5, frY = gY - (cyc < 0 ? 2.8 : 0);
  const blX = 33 - cyc * 6.5, blY = gY - (cyc < 0 ? 2.6 : 0);
  const brX = 36 + cyc * 6.5, brY = gY - (cyc > 0 ? 2.6 : 0);

  // Far legs
  drawQuadLeg(d, 34, 46 - bob, blX, blY, 2.8, 1.8, -1.6, [120, 102, 84], [88, 72, 58], [46, 38, 32]);
  drawQuadLeg(d, 54, 46 - bob, frX, frY, 2.8, 1.8, 1.4, [120, 102, 84], [88, 72, 58], [46, 38, 32]);

  // Tail
  d.drawTaperedLimb(26, 40 - bob, 19, 52 + cyc * 1.5, 1.4, 2.0, (t, sn, nx, ny, nz) => [
    d.shade3D(t > 0.72 ? [54, 42, 32] : [132, 112, 92], nx, ny, nz),
  ]);

  // Belly/Torso
  d.fillEllipse3D(45, 42 - bob, 19.5, 11.2, 0.02, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 18;
    const belly = dy > 0.48;
    const base = belly ? [216 + gr, 202 + gr, 182 + gr] : [156 + gr, 134 + gr, 112 + gr];
    return [d.shade3D(base, nx, ny, nz)];
  });

  // Near legs
  drawQuadLeg(d, 37, 46 - bob, brX, brY, 3.0, 1.9, -1.6, [154, 132, 110], [116, 98, 80], [42, 34, 28]);
  drawQuadLeg(d, 56, 46 - bob, flX, flY, 3.0, 1.9, 1.5, [154, 132, 110], [116, 98, 80], [42, 34, 28]);

  // Embroidered blanket + Oak Pannier Basket
  d.fillPoly([[35, 31 - bob], [53, 31 - bob], [52, 43 - bob], [34, 43 - bob]], (x, y) => {
    const trim = y > 40 - bob;
    return [d.shade3D(trim ? [224, 182, 62] : [64, 108, 168], -0.2, -0.3, 0.9)];
  });
  d.fillPoly([[37, 34 - bob], [50, 34 - bob], [49, 44 - bob], [36, 44 - bob]], (x, y) => {
    const slat = ((Math.round(y) % 3) === 0) ? -18 : 0;
    return [d.shade3D([156 + slat, 104 + slat, 52 + slat], -0.2, -0.3, 0.9)];
  });

  // Neck & Mane
  d.drawTaperedLimb(56, 39 - bob, 67, 25 - bob, 6.2, 4.6, (t, sn, nx, ny, nz, x, y) => {
    const mane = sn < -0.6;
    const gr = sampleGrain(x, y) * 14;
    return [d.shade3D(mane ? [68, 52, 40] : [158 + gr, 136 + gr, 114 + gr], nx, ny, nz)];
  });

  // Head + Cream Muzzle + Nose
  d.fillEllipse3D(69, 25 - bob, 8.8, 6.2, 0.34, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 12;
    return [d.shade3D([162 + gr, 140 + gr, 118 + gr], nx, ny, nz)];
  });
  d.fillEllipse3D(75.5, 27.8 - bob, 4.2, 3.6, 0.15, (dx, dy, nx, ny, nz) => [d.shade3D([232, 218, 198], nx, ny, nz)]);
  d.fillEllipse3D(77.6, 27.2 - bob, 1.0, 0.8, 0, () => [[68, 52, 42]]);

  // Long bobbing donkey ears
  const earWig = cyc * 1.6;
  d.drawTaperedLimb(65, 20 - bob, 61 + earWig, 9 - bob, 2.3, 1.0, (t, sn, nx, ny, nz) => [
    d.shade3D(Math.abs(sn) < 0.45 && t > 0.25 ? [196, 152, 138] : [142, 120, 100], nx, ny, nz),
  ]);
  d.drawTaperedLimb(68, 20 - bob, 69 - earWig, 9 - bob, 2.3, 1.0, (t, sn, nx, ny, nz) => [
    d.shade3D(Math.abs(sn) < 0.45 && t > 0.25 ? [196, 152, 138] : [154, 132, 110], nx, ny, nz),
  ]);

  drawEye(d, 70.5, 23.8 - bob, 1.55);
});

// ---------------------------------------------------------------------------
// 2 & 3. DEER & STAG (walk frames 0..2, graze frame 3!)
// ---------------------------------------------------------------------------
function makeDeerVariant(outPath, w, h, hasAntlers) {
  console.log(`[v2-animals] Generating ${path.basename(outPath)}...`);
  makeStripPainter(w, h, 4).generate(outPath, (f, d) => {
    const isGraze = f === 3;
    const st = f === 1 ? 1 : f === 2 ? -1 : 0;
    const bob = isGraze ? 0 : Math.abs(st) * 1.4;
    const gY = h - 9;
    const ox = w * 0.44;
    const oy = h * 0.56;

    // Legs (graceful slender)
    drawQuadLeg(d, ox - 11, oy + 4 - bob, ox - 13 - st * 5.5, gY, 2.0, 1.1, -1.5, [132, 86, 46], [96, 62, 32], [38, 26, 18]);
    drawQuadLeg(d, ox + 9, oy + 4 - bob, ox + 10 - st * 5.5, gY, 2.0, 1.1, 1.5, [132, 86, 46], [96, 62, 32], [38, 26, 18]);

    // White tail
    d.fillEllipse3D(ox - 16.5, oy - 3 - bob, 3.0, 2.4, -0.3, (dx, dy, nx, ny, nz) => [d.shade3D([246, 238, 224], nx, ny, nz)]);

    // Body
    const colMain = hasAntlers ? [146, 92, 46] : [174, 114, 58];
    const colBelly = [232, 214, 186];
    d.fillEllipse3D(ox, oy - bob, 15.5, 7.6, isGraze ? 0.14 : 0, (dx, dy, nx, ny, nz, x, y) => {
      const gr = sampleGrain(x, y) * 18;
      const base = dy > 0.52 ? colBelly : [colMain[0] + gr, colMain[1] + gr, colMain[2] + gr];
      return [d.shade3D(base, nx, ny, nz)];
    });

    // Near legs
    drawQuadLeg(d, ox - 9, oy + 4 - bob, ox - 10 + st * 5.5, gY, 2.2, 1.2, -1.5, [166, 108, 56], [116, 74, 38], [34, 24, 16]);
    drawQuadLeg(d, ox + 11, oy + 4 - bob, ox + 12 + st * 5.5, gY, 2.2, 1.2, 1.6, [166, 108, 56], [116, 74, 38], [34, 24, 16]);

    // Neck & Head
    const headX = isGraze ? ox + 24 : ox + 17.5;
    const headY = isGraze ? gY - 7 : oy - 16 - bob;
    d.drawTaperedLimb(ox + 11, oy - 2 - bob, headX - 2, headY + 2, 4.4, 3.1, (t, sn, nx, ny, nz, x, y) => {
      const gr = sampleGrain(x, y) * 14;
      return [d.shade3D([colMain[0] + gr, colMain[1] + gr, colMain[2] + gr], nx, ny, nz)];
    });

    d.fillEllipse3D(headX, headY, 6.2, 4.0, isGraze ? 0.55 : 0.08, (dx, dy, nx, ny, nz, x, y) => {
      const gr = sampleGrain(x, y) * 10;
      return [d.shade3D([colMain[0] + 10 + gr, colMain[1] + 8 + gr, colMain[2] + 6 + gr], nx, ny, nz)];
    });
    // Dark nose
    const noseX = headX + (isGraze ? 4.4 : 5.4);
    const noseY = headY + (isGraze ? 3.2 : 0.6);
    d.fillEllipse3D(noseX, noseY, 1.3, 1.1, 0, () => [[32, 22, 16]]);

    // Ears
    d.drawTaperedLimb(headX - 2.5, headY - 2.5, headX - 5.5, headY - 7.5, 1.6, 0.6, (t, sn, nx, ny, nz) => [d.shade3D(colMain, nx, ny, nz)]);

    // Ivory branching antlers for Stag
    if (hasAntlers) {
      const ax = headX - 1.5, ay = headY - 3.5;
      const drawBeam = (x1, y1, x2, y2, r1, r2) =>
        d.drawTaperedLimb(x1, y1, x2, y2, r1, r2, (t, sn, nx, ny, nz) => [d.shade3D([235, 222, 194], nx, ny, nz)]);
      if (isGraze) {
        drawBeam(ax, ay, ax - 11, ay - 9, 1.3, 0.6);
        drawBeam(ax - 5, ay - 4.5, ax - 1, ay - 10, 0.9, 0.4);
        drawBeam(ax - 8, ay - 6.8, ax - 5, ay - 12, 0.8, 0.4);
      } else {
        drawBeam(ax, ay, ax - 4, ay - 15, 1.3, 0.6);
        drawBeam(ax - 2, ay - 7, ax + 5, ay - 11, 0.9, 0.4);
        drawBeam(ax - 3, ay - 10, ax + 3, ay - 15, 0.8, 0.4);
        drawBeam(ax + 1, ay, ax + 3, ay - 13, 1.1, 0.5);
        drawBeam(ax + 2, ay - 7, ax + 8, ay - 10, 0.8, 0.4);
      }
    }

    drawEye(d, headX + (isGraze ? 1.5 : 2.2), headY - (isGraze ? 0.5 : 0.8), 1.25);
  });
}
makeDeerVariant('assets/animals/deer_strip.png', 84, 76, false);
makeDeerVariant('assets/animals/stag_strip.png', 88, 84, true);

// ---------------------------------------------------------------------------
// 4. RABBIT (52x52 x 4 hop frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating rabbit_strip.png...');
makeStripPainter(52, 52, 4).generate('assets/animals/rabbit_strip.png', (f, d) => {
  const hops = [
    { y: 0, rot: -0.15, stretch: 1.0, legTuck: 0 },
    { y: 2, rot: -0.35, stretch: 0.92, legTuck: -2 },
    { y: -8, rot: 0.25, stretch: 1.22, legTuck: 4 },
    { y: -3, rot: 0.08, stretch: 1.06, legTuck: 1 },
  ][f];
  const cy = 37 + hops.y;

  // Cotton tail
  d.fillEllipse3D(14, cy + 1, 3.6, 3.4, 0, (dx, dy, nx, ny, nz) => [d.shade3D([250, 248, 244], nx, ny, nz)]);

  // Hind leg
  d.fillEllipse3D(21, cy + 5 - hops.legTuck * 0.3, 5.2, 2.8, -0.2 + hops.rot, (dx, dy, nx, ny, nz) => [d.shade3D([168, 152, 134], nx, ny, nz)]);

  // Body
  d.fillEllipse3D(23, cy, 8.2 * hops.stretch, 6.2, hops.rot, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 16;
    return [d.shade3D([196 + gr, 180 + gr, 158 + gr], nx, ny, nz)];
  });

  // Head
  const hx = 30.5 + (hops.stretch - 1) * 4;
  const hy = cy - 4.8;
  d.fillEllipse3D(hx, hy, 5.2, 4.6, 0.1, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 12;
    return [d.shade3D([204 + gr, 188 + gr, 166 + gr], nx, ny, nz)];
  });

  // Long twin ears
  const earBack = f === 2 ? -5 : -1.5;
  d.drawTaperedLimb(hx - 1.5, hy - 3.2, hx - 3 + earBack, hy - 14.5, 1.9, 0.9, (t, sn, nx, ny, nz) => [
    d.shade3D(Math.abs(sn) < 0.45 && t > 0.25 ? [228, 174, 174] : [188, 170, 148], nx, ny, nz),
  ]);
  d.drawTaperedLimb(hx + 0.5, hy - 3.2, hx + 1.5 + earBack * 0.7, hy - 13.8, 1.9, 0.9, (t, sn, nx, ny, nz) => [
    d.shade3D(Math.abs(sn) < 0.45 && t > 0.25 ? [228, 174, 174] : [200, 182, 160], nx, ny, nz),
  ]);

  // Pink nose & eye
  d.fillEllipse3D(hx + 4.8, hy + 0.8, 1.1, 0.9, 0, () => [[228, 134, 134]]);
  drawEye(d, hx + 2.0, hy - 0.8, 1.25);
});

// ---------------------------------------------------------------------------
// 5. FOX (76x58 x 4 trot frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating fox_strip.png...');
makeStripPainter(76, 58, 4).generate('assets/animals/fox_strip.png', (f, d) => {
  const cyc = [0, 1, 0, -1][f];
  const bob = Math.abs(cyc) * 1.2;
  const gY = 50;

  // Far legs
  drawQuadLeg(d, 28, 37 - bob, 26 - cyc * 5, gY, 2.0, 1.2, -1.2, [196, 86, 32], [58, 36, 26], [34, 24, 20]);
  drawQuadLeg(d, 44, 37 - bob, 46 - cyc * 5, gY, 2.0, 1.2, 1.2, [196, 86, 32], [58, 36, 26], [34, 24, 20]);

  // Bushy white-tipped tail
  d.drawTaperedLimb(24, 32 - bob, 7, 29 + cyc * 2.5, 3.6, 5.0, (t, sn, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 18;
    const tip = t > 0.68;
    return [d.shade3D(tip ? [248, 244, 236] : [224 + gr, 102 + gr, 34 + gr], nx, ny, nz)];
  });

  // Neck connecting chest cleanly to head
  d.drawTaperedLimb(43, 31 - bob, 51, 26 - bob, 4.8, 4.0, (t, sn, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 14;
    return [d.shade3D(sn > 0.2 ? [246, 238, 224] : [228 + gr, 106 + gr, 36 + gr], nx, ny, nz)];
  });

  // Body
  d.fillEllipse3D(36, 33 - bob, 13.5, 6.4, 0, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 18;
    const chest = dx > 0.45 && dy > 0.1;
    return [d.shade3D(chest ? [246, 238, 224] : [228 + gr, 106 + gr, 36 + gr], nx, ny, nz)];
  });

  // Near legs (classic dark fox stockings)
  drawQuadLeg(d, 30, 37 - bob, 29 + cyc * 5, gY, 2.2, 1.3, -1.2, [224, 104, 36], [52, 32, 22], [32, 22, 18]);
  drawQuadLeg(d, 46, 37 - bob, 47 + cyc * 5, gY, 2.2, 1.3, 1.2, [224, 104, 36], [52, 32, 22], [32, 22, 18]);

  // Head & White Cheek Ruff & Pointed Snout
  d.fillEllipse3D(52, 25.5 - bob, 6.6, 5.2, 0.12, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 12;
    const cheek = dy > 0.25 && dx > 0.05;
    return [d.shade3D(cheek ? [248, 242, 232] : [232 + gr, 110 + gr, 38 + gr], nx, ny, nz)];
  });
  d.drawTaperedLimb(55, 26 - bob, 64, 27.5 - bob, 2.8, 1.2, (t, sn, nx, ny, nz) => [
    d.shade3D(sn > 0.15 ? [248, 242, 232] : [228, 106, 36], nx, ny, nz),
  ]);
  d.fillEllipse3D(64.5, 27.2 - bob, 1.1, 0.95, 0, () => [[24, 18, 16]]);

  // Pointed triangular ears
  d.fillPoly([[47, 22 - bob], [45, 13 - bob], [52, 20 - bob]], () => [d.shade3D([214, 92, 30], -0.4, -0.5, 0.7)]);
  d.fillPoly([[51, 21 - bob], [52, 13 - bob], [56, 20 - bob]], () => [d.shade3D([232, 110, 38], -0.4, -0.5, 0.7)]);

  drawEye(d, 55.2, 24.4 - bob, 1.3);
});

// ---------------------------------------------------------------------------
// 6. WILD BOAR (76x60 x 4 trot frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating boar_strip.png...');
makeStripPainter(76, 60, 4).generate('assets/animals/boar_strip.png', (f, d) => {
  const cyc = [0, 1, 0, -1][f];
  const bob = Math.abs(cyc) * 1.1;
  const gY = 51;

  drawQuadLeg(d, 25, 39 - bob, 23 - cyc * 4.5, gY, 2.5, 1.5, -1.0, [86, 66, 52], [58, 44, 34], [34, 26, 22]);
  drawQuadLeg(d, 44, 39 - bob, 45 - cyc * 4.5, gY, 2.5, 1.5, 1.0, [86, 66, 52], [58, 44, 34], [34, 26, 22]);

  // Curly tail
  d.drawTaperedLimb(19, 32 - bob, 13, 29 + cyc * 1.2, 1.1, 0.8, (t, sn, nx, ny, nz) => [d.shade3D([74, 56, 44], nx, ny, nz)]);

  // Bristly dorsal mane + heavy barrel body
  d.fillEllipse3D(37, 23.5 - bob, 12.0, 3.6, -0.1, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 20;
    return [d.shade3D([56 + gr, 42 + gr, 34 + gr], nx, ny, nz)];
  });
  d.fillEllipse3D(36, 33 - bob, 16.5, 9.8, 0.05, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 24;
    return [d.shade3D([102 + gr, 78 + gr, 62 + gr], nx, ny, nz)];
  });

  drawQuadLeg(d, 27, 39 - bob, 26 + cyc * 4.5, gY, 2.7, 1.6, -1.0, [104, 80, 64], [68, 52, 40], [34, 26, 22]);
  drawQuadLeg(d, 46, 39 - bob, 47 + cyc * 4.5, gY, 2.7, 1.6, 1.0, [104, 80, 64], [68, 52, 40], [34, 26, 22]);

  // Head + Snout + Ivory Tusks
  d.fillEllipse3D(52, 31 - bob, 7.6, 6.2, 0.22, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 16;
    return [d.shade3D([112 + gr, 86 + gr, 68 + gr], nx, ny, nz)];
  });
  d.fillEllipse3D(59.8, 33.4 - bob, 2.8, 2.6, 0.1, (dx, dy, nx, ny, nz) => [d.shade3D([168, 124, 114], nx, ny, nz)]);
  d.drawTaperedLimb(57, 35.5 - bob, 63.5, 29.5 - bob, 1.3, 0.4, (t, sn, nx, ny, nz) => [d.shade3D([248, 240, 218], nx, ny, nz)]);
  d.drawTaperedLimb(48, 26 - bob, 46, 20.5 - bob, 1.8, 0.8, (t, sn, nx, ny, nz) => [d.shade3D([94, 72, 56], nx, ny, nz)]);

  drawEye(d, 53.5, 29.5 - bob, 1.3);
});

// ---------------------------------------------------------------------------
// 7. SHEEP (72x58 x 4 frames: walk 0..2, graze 3)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating sheep_strip.png...');
makeStripPainter(72, 58, 4).generate('assets/animals/sheep_strip.png', (f, d) => {
  const isGraze = f === 3;
  const st = f === 1 ? 1 : f === 2 ? -1 : 0;
  const bob = isGraze ? 0 : Math.abs(st) * 1.1;
  const gY = 49;

  drawQuadLeg(d, 25, 38 - bob, 24 - st * 4, gY, 1.9, 1.3, -0.6, [66, 58, 52], [44, 38, 34], [28, 24, 22]);
  drawQuadLeg(d, 41, 38 - bob, 42 - st * 4, gY, 1.9, 1.3, 0.6, [66, 58, 52], [44, 38, 34], [28, 24, 22]);

  // Fluffy cloud of cream wool puffs
  for (const [wx, wy, rx, ry] of [
    [25, 32, 8.2, 7.6],
    [35, 29, 9.6, 8.6],
    [43, 32, 8.0, 7.4],
    [34, 36, 10.8, 7.0],
    [28, 27, 7.4, 6.4],
    [40, 27, 7.0, 6.2],
  ]) {
    d.fillEllipse3D(wx, wy - bob, rx, ry, 0, (dx, dy, nx, ny, nz, x, y) => {
      const gr = sampleGrain(x, y) * 16;
      return [d.shade3D([246 + gr, 241 + gr, 228 + gr], nx, ny, nz)];
    });
  }

  drawQuadLeg(d, 27, 38 - bob, 27 + st * 4, gY, 2.0, 1.3, -0.6, [74, 66, 60], [50, 44, 40], [28, 24, 22]);
  drawQuadLeg(d, 43, 38 - bob, 44 + st * 4, gY, 2.0, 1.3, 0.6, [74, 66, 60], [50, 44, 40], [28, 24, 22]);

  // Gentle dark sheep head (dipped to nibble grass on frame 3) + slim connected neck
  const hx = isGraze ? 51.0 : 49.5;
  const hy = isGraze ? 41.5 : 29.5 - bob;
  if (isGraze) {
    d.drawTaperedLimb(45.5, 34.5, hx - 1.5, hy - 1.5, 2.2, 1.8, (t, sn, nx, ny, nz) => [d.shade3D([68, 60, 54], nx, ny, nz)]);
  }
  d.fillEllipse3D(hx, hy, 5.8, 4.4, isGraze ? 0.52 : 0.14, (dx, dy, nx, ny, nz) => [d.shade3D([68, 60, 54], nx, ny, nz)]);
  d.drawTaperedLimb(hx - 2.5, hy - 1.5, hx - 7.5, hy + 1.2, 1.8, 0.9, (t, sn, nx, ny, nz) => [d.shade3D([56, 48, 44], nx, ny, nz)]);
  d.fillEllipse3D(hx + 2.2, hy - 0.8, 1.35, 1.15, 0, () => [[248, 244, 232]]);
  d.fillEllipse3D(hx + 2.4, hy - 0.8, 0.72, 0.72, 0, () => [[22, 16, 12]]);
});

// ---------------------------------------------------------------------------
// 8. MALLARD DUCK (56x48 x 4 bobbing/paddling frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating duck_strip.png...');
makeStripPainter(56, 48, 4).generate('assets/animals/duck_strip.png', (f, d) => {
  const bob = Math.sin((f / 4) * Math.PI * 2) * 1.4;
  const cy = 31 + bob;

  // Tail feathers
  d.fillPoly([[11, cy], [19, cy - 4], [19, cy + 3]], () => [d.shade3D([118, 92, 68], -0.3, -0.5, 0.7)]);
  // Brown speckled body + folded wing
  d.fillEllipse3D(27, cy + 1, 11.5, 6.2, -0.04, (dx, dy, nx, ny, nz, x, y) => {
    const gr = sampleGrain(x, y) * 18;
    const chest = dx > 0.4;
    return [d.shade3D(chest ? [148 + gr, 86 + gr, 58 + gr] : [188 + gr, 164 + gr, 134 + gr], nx, ny, nz)];
  });
  d.fillEllipse3D(25, cy - 0.4, 8.2, 3.8, -0.08, (dx, dy, nx, ny, nz, x, y) => {
    const speculum = dx > -0.2 && dx < 0.25 && dy > 0.2;
    return [d.shade3D(speculum ? [56, 108, 186] : [142, 118, 90], nx, ny, nz)];
  });

  // Neck, white collar ring, iridescent emerald head & yellow bill
  d.drawTaperedLimb(35.5, cy - 1.5, 38.5, cy - 9.5, 3.8, 3.2, (t, sn, nx, ny, nz) => [
    d.shade3D(t > 0.42 && t < 0.62 ? [246, 244, 238] : t >= 0.62 ? [32, 118, 72] : [148, 86, 58], nx, ny, nz),
  ]);
  d.fillEllipse3D(38.5, cy - 10.5, 4.8, 4.4, 0.05, (dx, dy, nx, ny, nz) => [d.shade3D([32, 118, 72], nx, ny, nz, 12, 0.2)]);
  d.drawTaperedLimb(42, cy - 9.8, 48.5, cy - 8.6, 1.9, 1.2, (t, sn, nx, ny, nz) => [d.shade3D([242, 174, 34], nx, ny, nz)]);
  drawEye(d, 39.8, cy - 11.4, 1.15);
});

// ---------------------------------------------------------------------------
// 9. SWAN (68x58 x 4 gliding frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating swan_strip.png...');
makeStripPainter(68, 58, 4).generate('assets/animals/swan_strip.png', (f, d) => {
  const bob = Math.sin((f / 4) * Math.PI * 2) * 1.3;
  const neckSway = Math.cos((f / 4) * Math.PI * 2) * 1.2;
  const cy = 39 + bob;

  // Tail & Plump white feathered body + raised wing
  d.fillPoly([[11, cy - 2], [22, cy - 6], [22, cy + 4]], () => [d.shade3D([238, 236, 230], -0.3, -0.5, 0.7)]);
  d.fillEllipse3D(31, cy + 1, 14.5, 7.6, -0.05, (dx, dy, nx, ny, nz) => [d.shade3D([250, 248, 242], nx, ny, nz)]);
  d.fillEllipse3D(28, cy - 3.5, 11.0, 5.6, -0.18, (dx, dy, nx, ny, nz) => [d.shade3D([242, 240, 234], nx, ny, nz)]);

  // Graceful S-curved neck
  const pts = [
    [43, cy - 2],
    [48 + neckSway * 0.5, cy - 9],
    [45 + neckSway, cy - 17],
    [49 + neckSway, cy - 22],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    d.drawTaperedLimb(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2.9 - i * 0.3, 2.5 - i * 0.25, (t, sn, nx, ny, nz) => [
      d.shade3D([250, 248, 242], nx, ny, nz),
    ]);
  }
  const hx = 50 + neckSway, hy = cy - 22;
  d.fillEllipse3D(hx, hy, 3.8, 3.0, 0.1, (dx, dy, nx, ny, nz) => [d.shade3D([252, 250, 244], nx, ny, nz)]);
  d.drawTaperedLimb(hx + 3, hy + 0.5, hx + 8.5, hy + 1.8, 1.5, 0.8, (t, sn, nx, ny, nz) => [
    d.shade3D(t < 0.28 ? [28, 24, 22] : [244, 134, 34], nx, ny, nz),
  ]);
  drawEye(d, hx + 1.4, hy - 0.6, 1.0);
});

// ---------------------------------------------------------------------------
// 10. MARSH FROG (48x48 x 4 hop frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating frog_strip.png...');
makeStripPainter(48, 48, 4).generate('assets/animals/frog_strip.png', (f, d) => {
  const hops = [
    { y: 0, rot: -0.22, stretch: 1.0 },
    { y: 2, rot: -0.35, stretch: 0.92 },
    { y: -9, rot: 0.30, stretch: 1.32 },
    { y: -3, rot: 0.08, stretch: 1.08 },
  ][f];
  const cy = 34 + hops.y;

  // Hind bent frog legs
  d.drawTaperedLimb(19, cy + 2, 13, cy + 7 - (f === 2 ? -3 : 0), 2.4, 1.4, (t, sn, nx, ny, nz) => [d.shade3D([56, 154, 48], nx, ny, nz)]);
  // Glossy emerald torso + pale lime belly
  d.fillEllipse3D(24, cy, 7.8 * hops.stretch, 4.8, hops.rot, (dx, dy, nx, ny, nz) => [
    d.shade3D(dy > 0.45 ? [174, 224, 118] : [68, 174, 58], nx, ny, nz, 12, 0.28),
  ]);
  // Bulging golden frog eye
  d.fillEllipse3D(29.5, cy - 4.4, 2.2, 2.2, 0, (dx, dy, nx, ny, nz) => [d.shade3D([246, 226, 78], nx, ny, nz)]);
  drawEye(d, 30.0, cy - 4.4, 1.15);
});

// ---------------------------------------------------------------------------
// 11. BUTTERFLY (40x40 x 4 wing-flap frames)
// ---------------------------------------------------------------------------
console.log('[v2-animals] Generating butterfly_strip.png...');
makeStripPainter(40, 40, 4).generate('assets/animals/butterfly_strip.png', (f, d) => {
  const spread = [1.0, 0.58, 0.18, 0.62][f];
  const lift = [0, -1, -2, -1][f];
  const cx = 20, cy = 20 + lift;

  for (const side of [-1, 1]) {
    const wx = cx + side * (6.2 * spread + 1.5);
    const rot = side * (0.28 * (1 - spread));
    // Forewing
    d.fillEllipse3D(wx, cy - 3.2, 6.2 * spread + 1.4, 5.2, rot, (dx, dy, nx, ny, nz) => {
      const border = dx * dx + dy * dy > 0.72;
      const spot = Math.hypot(dx - side * 0.25, dy) < 0.28;
      const base = border ? [36, 28, 22] : spot ? [255, 240, 148] : [252, 194, 48];
      return [d.shade3D(base, nx, ny, nz)];
    });
    // Hindwing
    d.fillEllipse3D(cx + side * (4.4 * spread + 1.2), cy + 4.4, 4.4 * spread + 1.0, 4.0, -rot, (dx, dy, nx, ny, nz) => {
      const border = dx * dx + dy * dy > 0.72;
      return [d.shade3D(border ? [36, 28, 22] : [244, 152, 38], nx, ny, nz)];
    });
  }
  d.drawTaperedLimb(cx, cy - 5, cx, cy + 6, 1.3, 1.0, (t, sn, nx, ny, nz) => [d.shade3D([42, 34, 28], nx, ny, nz)]);
});

// ---------------------------------------------------------------------------
// 12, 13, 14. SOARING BIRDS (Songbird, Seagull, Mountain Eagle)
// ---------------------------------------------------------------------------
function makeFlyerStrip(outPath, w, h, spec) {
  console.log(`[v2-animals] Generating ${path.basename(outPath)}...`);
  makeStripPainter(w, h, 4).generate(outPath, (f, d) => {
    const wyOff = [-9, -2, 8, -1][f] * spec.flapAmp;
    const cx = w * 0.5, cy = h * 0.52;

    // Fanned tail
    d.fillPoly([
      [cx - spec.bodyRx * 0.7, cy],
      [cx - spec.bodyRx - spec.tailLen, cy - 4.5],
      [cx - spec.bodyRx - spec.tailLen, cy + 4.5],
    ], () => [d.shade3D(spec.tailCol, -0.3, -0.5, 0.7)]);

    // Far wing (swept gracefully back & up behind body)
    d.drawTaperedLimb(cx + 1, cy - 1, cx - spec.wingSweep * 0.85, cy - 13 + wyOff * 0.78, spec.wingRoot, spec.wingTip, (t, sn, nx, ny, nz) => {
      const isTip = t > 0.72 && spec.tipCol;
      return [d.shade3D(isTip ? spec.tipCol : spec.wingFarCol, nx, ny, nz)];
    });

    // Sleek bird fuselage + head + beak
    d.fillEllipse3D(cx, cy, spec.bodyRx, spec.bodyRy, -0.05, (dx, dy, nx, ny, nz) => [
      d.shade3D(dy > 0.35 ? spec.bellyCol : spec.bodyCol, nx, ny, nz),
    ]);
    d.fillEllipse3D(cx + spec.bodyRx * 0.85, cy - 1.5, spec.headR, spec.headR * 0.85, 0, (dx, dy, nx, ny, nz) => [
      d.shade3D(spec.headCol, nx, ny, nz),
    ]);
    d.fillPoly([
      [cx + spec.bodyRx * 0.85 + spec.headR * 0.8, cy - 2.6],
      [cx + spec.bodyRx * 0.85 + spec.headR + spec.beakLen, cy - 1.2],
      [cx + spec.bodyRx * 0.85 + spec.headR * 0.8, cy + 0.4],
    ], () => [d.shade3D(spec.beakCol, -0.2, -0.6, 0.7)]);

    // Near wing (bold swept foreground wingbeat!)
    d.drawTaperedLimb(cx - 1, cy + 0.5, cx - spec.wingSweep, cy + wyOff * 1.15, spec.wingRoot * 1.15, spec.wingTip * 1.05, (t, sn, nx, ny, nz) => {
      const isTip = t > 0.72 && spec.tipCol;
      return [d.shade3D(isTip ? spec.tipCol : spec.wingNearCol, nx, ny, nz)];
    });
  });
}

makeFlyerStrip('assets/animals/bird_strip.png', 56, 48, {
  flapAmp: 1.0, wingSweep: 10, bodyRx: 6.5, bodyRy: 3.0, headR: 2.8, beakLen: 3.2, tailLen: 6.0, wingRoot: 3.4, wingTip: 1.2,
  bodyCol: [96, 102, 112], bellyCol: [232, 224, 212], headCol: [86, 92, 102], beakCol: [232, 178, 52],
  wingFarCol: [82, 88, 98], wingNearCol: [118, 126, 138], tailCol: [74, 80, 88], tipCol: null,
});

makeFlyerStrip('assets/animals/seagull_strip.png', 68, 52, {
  flapAmp: 1.15, wingSweep: 14, bodyRx: 8.5, bodyRy: 3.4, headR: 3.4, beakLen: 4.5, tailLen: 7.5, wingRoot: 4.2, wingTip: 1.4,
  bodyCol: [248, 248, 246], bellyCol: [232, 236, 240], headCol: [252, 252, 250], beakCol: [242, 186, 44],
  wingFarCol: [192, 202, 214], wingNearCol: [228, 234, 242], tailCol: [244, 244, 242], tipCol: [42, 48, 56],
});

makeFlyerStrip('assets/animals/eagle_strip.png', 88, 60, {
  flapAmp: 1.45, wingSweep: 19, bodyRx: 11.5, bodyRy: 4.6, headR: 4.2, beakLen: 5.2, tailLen: 10.5, wingRoot: 5.6, wingTip: 2.0,
  bodyCol: [92, 58, 30], bellyCol: [122, 80, 44], headCol: [224, 186, 116], beakCol: [242, 188, 42],
  wingFarCol: [72, 46, 24], wingNearCol: [108, 68, 36], tailCol: [236, 224, 198], tipCol: [48, 32, 18],
});

console.log('[v2-animals] All 14 animal animation strips generated under assets/animals/!');
