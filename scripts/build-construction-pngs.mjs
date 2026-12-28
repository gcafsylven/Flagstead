#!/usr/bin/env node
// Pure-Node 2x Supersampled Isometric 3D Timber Framing & Construction Stage Generator
// Reuses 5 building shape groups (cottage, guildhall, tower, homestead, mine) x 3 framing stages
// + 1 shared Stage 0 site marker (wooden construction sign + square stone block) = 16 PNGs total!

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

const graniteTex = parsePNG(fs.readFileSync('assets/nature/granite.png'));
const rockTex = parsePNG(fs.readFileSync('assets/terrain/rock_tex.png'));
function sampleStone(x, y) {
  const tx = ((Math.round(x * 2) % rockTex.width) + rockTex.width) % rockTex.width;
  const ty = ((Math.round(y * 2) % rockTex.height) + rockTex.height) % rockTex.height;
  const i = (ty * rockTex.width + tx) * 4;
  return (rockTex.rgba[i] * 0.3 + rockTex.rgba[i + 1] * 0.55 + rockTex.rgba[i + 2] * 0.15) / 255 - 0.5;
}

// ---------------------------------------------------------------------------
// 2x Supersampled 3D Isometric Framing Canvas
// ---------------------------------------------------------------------------
function makeIsoCanvas(outW, outH, anchorY = 0.74) {
  const S = 2, W = outW * S, H = outH * S;
  const rgba = new Uint8ClampedArray(W * H * 4);
  const ox = outW * 0.50;
  const oy = outH * anchorY;

  const iso = (u, v, z) => [ox + (u - v) * 0.88, oy + (u + v) * 0.46 - z];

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
        for (const [ox2, oy2] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
          const sx = px + ox2, sy = py + oy2;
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

  function fillEllipseSoft(cx, cy, rx, ry, maxAlpha = 95) {
    const X = cx * S, Y = cy * S, RX = rx * S, RY = ry * S;
    for (let py = Math.max(0, Math.floor(Y - RY - 2)); py <= Math.min(H - 1, Math.ceil(Y + RY + 2)); py++) {
      for (let px = Math.max(0, Math.floor(X - RX - 2)); px <= Math.min(W - 1, Math.ceil(X + RX + 2)); px++) {
        const d = Math.hypot((px - X) / RX, (py - Y) / RY);
        if (d < 1.0) {
          const w = Math.pow(1 - d * d, 1.8);
          blendPx(px, py, 14, 24, 10, w * maxAlpha);
        }
      }
    }
  }

  function drawSquareBeam(u1, v1, z1, u2, v2, z2, halfThick = 2.0, tone = 'oak') {
    const p1 = iso(u1, v1, z1);
    const p2 = iso(u2, v2, z2);
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    // Draw dark outline slightly wider, then lit top/side plank grain, then bevel edge!
    const X1 = p1[0] * S, Y1 = p1[1] * S, X2 = p2[0] * S, Y2 = p2[1] * S;
    const R = (halfThick + 0.5) * S;
    const vx = X2 - X1, vy = Y2 - Y1;
    const vLen2 = vx * vx + vy * vy || 1;
    const pal = tone === 'pale'
      ? { top: [222, 184, 126], mid: [188, 146, 88], dark: [132, 96, 52] }
      : tone === 'dark'
        ? { top: [148, 106, 62], mid: [116, 80, 44], dark: [78, 52, 26] }
        : { top: [192, 146, 88], mid: [154, 110, 60], dark: [104, 70, 34] };

    for (let py = Math.max(0, Math.floor(Math.min(Y1, Y2) - R - 2)); py <= Math.min(H - 1, Math.ceil(Math.max(Y1, Y2) + R + 2)); py++) {
      for (let px = Math.max(0, Math.floor(Math.min(X1, X2) - R - 2)); px <= Math.min(W - 1, Math.ceil(Math.max(X1, X2) + R + 2)); px++) {
        const rawT = ((px - X1) * vx + (py - Y1) * vy) / vLen2;
        const projEnd = rawT < 0 ? -rawT * Math.sqrt(vLen2) : rawT > 1 ? (rawT - 1) * Math.sqrt(vLen2) : 0;
        const cx = X1 + vx * clamp01(rawT), cy = Y1 + vy * clamp01(rawT);
        const signed = (px - cx) * nx + (py - cy) * ny;
        const distPerp = Math.abs(signed);
        const dist = projEnd > 0 ? Math.hypot(distPerp, projEnd) : distPerp;
        if (dist <= halfThick * S + 1.0) {
          const cov = clamp01((halfThick * S + 1.0 - dist) * 0.9);
          // NW light: upper/left half of beam bright, lower/right face shaded, clean wood grain along length
          const lightDot = nx * -0.6 + ny * -0.8;
          const across = (signed / (halfThick * S)) * (lightDot >= 0 ? -1 : 1);
          const grain = Math.sin(rawT * len * 0.65 + across * 3.2) * 8;
          let rgb;
          if (dist > halfThick * S - 0.8) {
            rgb = [58, 38, 18]; // crisp carpenter timber edge
          } else if (across < -0.15) {
            rgb = [clamp255(pal.top[0] + grain), clamp255(pal.top[1] + grain), clamp255(pal.top[2] + grain)];
          } else if (across < 0.45) {
            rgb = [clamp255(pal.mid[0] + grain), clamp255(pal.mid[1] + grain), clamp255(pal.mid[2] + grain)];
          } else {
            rgb = [clamp255(pal.dark[0] + grain), clamp255(pal.dark[1] + grain), clamp255(pal.dark[2] + grain)];
          }
          blendPx(px, py, rgb[0], rgb[1], rgb[2], 255 * cov);
        }
      }
    }
  }

  function drawIsoBox(u0, v0, z0, du, dv, dz, material = 'stone') {
    const p000 = iso(u0, v0, z0);
    const p100 = iso(u0 + du, v0, z0);
    const p110 = iso(u0 + du, v0 + dv, z0);
    const p010 = iso(u0, v0 + dv, z0);
    const p001 = iso(u0, v0, z0 + dz);
    const p101 = iso(u0 + du, v0, z0 + dz);
    const p111 = iso(u0 + du, v0 + dv, z0 + dz);
    const p011 = iso(u0, v0 + dv, z0 + dz);

    const col = material === 'stone'
      ? { top: [192, 188, 178], left: [168, 162, 152], right: [122, 118, 110], grain: 26 }
      : { top: [196, 150, 92], left: [164, 118, 66], right: [118, 82, 42], grain: 18 };

    // Left sunlit face (SW: v = v0 + dv)
    fillPoly([p010, p110, p111, p011], (x, y) => {
      const n = sampleStone(x, y) * col.grain;
      return [[clamp255(col.left[0] + n), clamp255(col.left[1] + n), clamp255(col.left[2] + n)]];
    });
    // Right shaded face (SE: u = u0 + du)
    fillPoly([p100, p110, p111, p101], (x, y) => {
      const n = sampleStone(x, y) * col.grain;
      return [[clamp255(col.right[0] + n), clamp255(col.right[1] + n), clamp255(col.right[2] + n)]];
    });
    // Top lit face (z = z0 + dz)
    fillPoly([p001, p101, p111, p011], (x, y) => {
      const n = sampleStone(x, y) * col.grain;
      return [[clamp255(col.top[0] + n), clamp255(col.top[1] + n), clamp255(col.top[2] + n)]];
    });
  }

  // Depth-sorted queue for clean 3D beam & block drawing
  const queue = [];
  function addStone(u, v, z, du, dv, dz, material = 'stone') {
    const depth = (u + du * 0.5) + (v + dv * 0.5) + (z + dz * 0.5) * 0.04;
    queue.push({ depth, draw: () => drawIsoBox(u, v, z, du, dv, dz, material) });
  }
  function addBeam(u1, v1, z1, u2, v2, z2, halfThick = 2.0, tone = 'oak') {
    const depth = (u1 + u2) * 0.5 + (v1 + v2) * 0.5 + ((z1 + z2) * 0.5) * 0.04 + 0.25;
    queue.push({ depth, draw: () => drawSquareBeam(u1, v1, z1, u2, v2, z2, halfThick, tone) });
  }
  function addShadow(u, v, rx, ry, alpha = 95) {
    const p = iso(u, v, 0);
    queue.push({ depth: -999, draw: () => fillEllipseSoft(p[0], p[1], rx, ry, alpha) });
  }

  function flushAndSave(outPath) {
    queue.sort((a, b) => a.depth - b.depth);
    for (const item of queue) item.draw();

    const out = new Uint8ClampedArray(outW * outH * 4);
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let oy2 = 0; oy2 < 2; oy2++) {
          for (let ox2 = 0; ox2 < 2; ox2++) {
            const si = ((y * 2 + oy2) * W + (x * 2 + ox2)) * 4;
            const sa = rgba[si + 3];
            r += rgba[si] * sa; g += rgba[si + 1] * sa; b += rgba[si + 2] * sa; a += sa;
          }
        }
        const di = (y * outW + x) * 4;
        if (a > 0) {
          out[di] = clamp255(r / a); out[di + 1] = clamp255(g / a); out[di + 2] = clamp255(b / a); out[di + 3] = clamp255(a / 4);
        }
      }
    }
    writePNG(outPath, outW, outH, out);
  }

  return { addStone, addBeam, addShadow, flushAndSave };
}

// ---------------------------------------------------------------------------
// STAGE 0: Just a Construction Sign & Square Stone Block!
// ---------------------------------------------------------------------------
console.log('[v2-const] Generating Stage 0 (sign + square stone)...');
{
  const c = makeIsoCanvas(160, 130, 0.72);
  // Subtle contact shadows directly beneath stone & sign post
  c.addShadow(-7, 6, 13, 6.5, 92);
  c.addShadow(8, -2, 8, 4.2, 85);
  // Square dressed granite foundation stone on left
  c.addStone(-13, 0, 0, 11, 11, 8.5, 'stone');
  // Driven wooden construction sign stake + nailed wooden plank board on right!
  c.addBeam(8, -2, 0, 8, -2, 24, 1.8, 'dark');
  c.addStone(2, -7, 13, 12, 2.2, 9.5, 'wood');
  // Faint carved blue/cream blueprint lines on sign board
  c.addBeam(4, -4.6, 19.5, 11.5, -4.6, 19.5, 0.8, 'pale');
  c.addBeam(4, -4.6, 16.5, 9.5, -4.6, 16.5, 0.8, 'pale');
  c.flushAndSave('assets/construction/stage0_site.png');
}

// ---------------------------------------------------------------------------
// SHARED TIMBER RECTANGULAR FRAME BUILDER (Stages 1, 2, 3)
// ---------------------------------------------------------------------------
function addBoxFraming(c, u0, v0, u1, v1, zBase, wallH, roofH, stage, opts = {}) {
  const th = opts.beamW ?? 2.1;
  const ridgeAlongU = opts.ridgeAlongU ?? true;
  const um = (u0 + u1) * 0.5;
  const vm = (v0 + v1) * 0.5;

  // Ground contact shadow + dressed stone foundation corner & doorway blocks
  c.addShadow(um, vm, (u1 - u0) * 1.05, (v1 - v0) * 0.55, 70);
  const ps = 4.6;
  const ph = zBase + 3.8;
  for (const [pu, pv] of [
    [u0 - 1, v0 - 1], [u1 - ps + 1, v0 - 1],
    [u0 - 1, v1 - ps + 1], [u1 - ps + 1, v1 - ps + 1],
  ]) {
    c.addStone(pu, pv, 0, ps, ps, ph, 'stone');
  }
  if (!opts.noMidPiers) {
    c.addStone(um - ps * 0.5, v1 - ps + 1, 0, ps, ps, ph * 0.85, 'stone');
    c.addStone(u1 - ps + 1, vm - ps * 0.5, 0, ps, ps, ph * 0.85, 'stone');
  }

  // Sill horizontal beams joining stone piers (Stage 1+)
  const zSill = ph - 0.5;
  c.addBeam(u0, v0, zSill, u1, v0, zSill, th, 'dark');
  c.addBeam(u1, v0, zSill, u1, v1, zSill, th, 'dark');
  c.addBeam(u0, v1, zSill, u1, v1, zSill, th, 'dark');
  c.addBeam(u0, v0, zSill, u0, v1, zSill, th, 'dark');

  if (stage === 1) {
    // Stage 1: Low foundation sill beams + rising stub corner posts!
    const stubZ = zSill + wallH * 0.42;
    for (const [cu, cv] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) {
      c.addBeam(cu, cv, zSill, cu, cv, stubZ, th, 'oak');
    }
    c.addBeam(um, v0, zSill, um, v0, stubZ * 0.85, th * 0.85, 'pale');
    c.addBeam(u0, vm, zSill, u0, vm, stubZ * 0.85, th * 0.85, 'pale');
    return;
  }

  // Stage 2 & Stage 3: Full upright corner posts, doorway studs, wall plates & diagonal braces!
  const zTop = zSill + wallH;
  for (const [cu, cv] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) {
    c.addBeam(cu, cv, zSill, cu, cv, zTop, th, 'oak');
  }
  // Intermediate wall studs (leaving clean SE front doorway opening at u = u1)
  c.addBeam(um, v0, zSill, um, v0, zTop, th * 0.85, 'oak');
  c.addBeam(u0, vm, zSill, u0, vm, zTop, th * 0.85, 'oak');
  c.addBeam(um, v1, zSill, um, v1, zTop, th * 0.85, 'oak');
  // SE Front Doorway frame posts & lintel
  const dOff = Math.min(6, (v1 - v0) * 0.22);
  c.addBeam(u1, vm - dOff, zSill, u1, vm - dOff, zSill + wallH * 0.68, th * 0.85, 'oak');
  c.addBeam(u1, vm + dOff, zSill, u1, vm + dOff, zSill + wallH * 0.68, th * 0.85, 'oak');
  c.addBeam(u1, vm - dOff, zSill + wallH * 0.68, u1, vm + dOff, zSill + wallH * 0.68, th * 0.85, 'pale');

  // Diagonal corner braces on open walls
  c.addBeam(u0, v1, zSill + 2, u0 + 8, v1, zTop - 2, th * 0.72, 'pale');
  c.addBeam(u1, v1, zSill + 2, u1 - 8, v1, zTop - 2, th * 0.72, 'pale');
  c.addBeam(u1, v0, zSill + 2, u1, v0 + 7, zTop - 2, th * 0.72, 'pale');

  // Top wall-plate rectangle + tie beams
  c.addBeam(u0, v0, zTop, u1, v0, zTop, th, 'dark');
  c.addBeam(u1, v0, zTop, u1, v1, zTop, th, 'dark');
  c.addBeam(u0, v1, zTop, u1, v1, zTop, th, 'dark');
  c.addBeam(u0, v0, zTop, u0, v1, zTop, th, 'dark');
  c.addBeam(um, v0, zTop, um, v1, zTop, th * 0.8, 'pale');

  if (stage === 2) return;

  // Stage 3: Open Triangular Roof Trusses, Ridgepole, Rafters & Scaffold Plank!
  const zPeak = zTop + roofH;
  if (ridgeAlongU) {
    c.addBeam(u0 - 1.5, vm, zPeak, u1 + 1.5, vm, zPeak, th * 1.05, 'dark');
    for (const u of [u0, um, u1]) {
      c.addBeam(u, v0, zTop, u, vm, zPeak, th * 0.9, 'oak');
      c.addBeam(u, v1, zTop, u, vm, zPeak, th * 0.9, 'oak');
      c.addBeam(u, vm, zTop, u, vm, zPeak, th * 0.78, 'pale');
    }
    // Mid-slope purlins connecting rafters (still 100% open skeleton roof!)
    c.addBeam(u0, (v0 + vm) * 0.5, (zTop + zPeak) * 0.5, u1, (v0 + vm) * 0.5, (zTop + zPeak) * 0.5, th * 0.72, 'pale');
    c.addBeam(u0, (v1 + vm) * 0.5, (zTop + zPeak) * 0.5, u1, (v1 + vm) * 0.5, (zTop + zPeak) * 0.5, th * 0.72, 'pale');
  } else {
    c.addBeam(um, v0 - 1.5, zPeak, um, v1 + 1.5, zPeak, th * 1.05, 'dark');
    for (const v of [v0, vm, v1]) {
      c.addBeam(u0, v, zTop, um, v, zPeak, th * 0.9, 'oak');
      c.addBeam(u1, v, zTop, um, v, zPeak, th * 0.9, 'oak');
      c.addBeam(um, v, zTop, um, v, zPeak, th * 0.78, 'pale');
    }
    c.addBeam((u0 + um) * 0.5, v0, (zTop + zPeak) * 0.5, (u0 + um) * 0.5, v1, (zTop + zPeak) * 0.5, th * 0.72, 'pale');
    c.addBeam((u1 + um) * 0.5, v0, (zTop + zPeak) * 0.5, (u1 + um) * 0.5, v1, (zTop + zPeak) * 0.5, th * 0.72, 'pale');
  }

  // Light exterior builder scaffold plank & poles along SW/SE corner
  if (!opts.skipScaffold) {
    const su0 = u0 + 4, su1 = u1 - 4, sv = v1 + 6;
    const sh = zTop * 0.72;
    c.addBeam(su0, sv, 0, su0, sv, sh + 4, th * 0.7, 'dark');
    c.addBeam(su1, sv, 0, su1, sv, sh + 4, th * 0.7, 'dark');
    c.addBeam(su0 - 1, sv, sh, su1 + 1, sv, sh, th * 0.95, 'pale');
    // Leaning carpenter ladder
    c.addBeam(u1 + 5, v1 - 2, 0, u1 + 1, v1 - 2, sh + 6, th * 0.55, 'dark');
    c.addBeam(u1 + 7, v1 - 6, 0, u1 + 3, v1 - 6, sh + 6, th * 0.55, 'dark');
  }
}

// ---------------------------------------------------------------------------
// Generate Stages 1..3 for the 5 Shape Groups (15 PNGs)
// ---------------------------------------------------------------------------
for (const stage of [1, 2, 3]) {
  console.log(`[v2-const] Generating Stage ${stage} framing across 5 building shapes...`);

  // 1. Cottage (compact square-gable timber hut) — 200x180
  {
    const c = makeIsoCanvas(200, 180, 0.73);
    addBoxFraming(c, -26, -24, 26, 24, 0, 27, 21, stage, { ridgeAlongU: true });
    c.flushAndSave(`assets/construction/cottage_stage${stage}.png`);
  }

  // 2. Guildhall (larger workshop hall + lean-to awning frame) — 240x210
  {
    const c = makeIsoCanvas(240, 210, 0.73);
    addBoxFraming(c, -30, -28, 34, 24, 0, 32, 24, stage, { ridgeAlongU: true, beamW: 2.3 });
    if (stage >= 2) {
      // Open side timber awning frame along front left
      c.addBeam(-30, 38, 4, -30, 38, 22, 1.8, 'oak');
      c.addBeam(0, 38, 4, 0, 38, 22, 1.8, 'oak');
      c.addBeam(-30, 38, 22, 0, 38, 22, 1.9, 'dark');
      if (stage === 3) {
        c.addBeam(-30, 24, 27, -30, 38, 22, 1.7, 'pale');
        c.addBeam(-15, 24, 27, -15, 38, 22, 1.7, 'pale');
        c.addBeam(0, 24, 27, 0, 38, 22, 1.7, 'pale');
      }
    }
    c.flushAndSave(`assets/construction/guildhall_stage${stage}.png`);
  }

  // 3. Tower (tall vertical stone base & upper timber framing) — 210x260
  {
    const c = makeIsoCanvas(210, 260, 0.78);
    // Tall square keep skeleton framing
    addBoxFraming(c, -22, -22, 22, 22, 2, 54, 18, stage, { ridgeAlongU: true, noMidPiers: true, beamW: 2.2 });
    if (stage >= 2) {
      // Mid-story timber floor ring
      const midZ = 31;
      c.addBeam(-22, -22, midZ, 22, -22, midZ, 2.0, 'dark');
      c.addBeam(22, -22, midZ, 22, 22, midZ, 2.0, 'dark');
      c.addBeam(-22, 22, midZ, 22, 22, midZ, 2.0, 'dark');
      c.addBeam(-22, -22, midZ, -22, 22, midZ, 2.0, 'dark');
      if (stage === 3) {
        // Pointed spire rafters meeting at top apex!
        const apexZ = 82;
        for (const [cu, cv] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) {
          c.addBeam(cu, cv, 58, 0, 0, apexZ, 2.0, 'oak');
        }
      }
    }
    c.flushAndSave(`assets/construction/tower_stage${stage}.png`);
  }

  // 4. Homestead (wide barn / keep compound L-wing frame) — 280x230
  {
    const c = makeIsoCanvas(280, 230, 0.72);
    addBoxFraming(c, -42, -32, 34, 20, 0, 34, 26, stage, { ridgeAlongU: true, beamW: 2.4 });
    if (stage >= 1) {
      // Perpendicular SW barn wing frame
      c.addStone(-42, 42, 0, 5, 5, 4, 'stone');
      c.addStone(2, 42, 0, 5, 5, 4, 'stone');
      c.addBeam(-40, 20, 3.5, -40, 44, 3.5, 2.0, 'dark');
      c.addBeam(4, 20, 3.5, 4, 44, 3.5, 2.0, 'dark');
      c.addBeam(-40, 44, 3.5, 4, 44, 3.5, 2.0, 'dark');
      if (stage >= 2) {
        c.addBeam(-40, 44, 3.5, -40, 44, 32, 2.1, 'oak');
        c.addBeam(4, 44, 3.5, 4, 44, 32, 2.1, 'oak');
        c.addBeam(-18, 44, 3.5, -18, 44, 32, 1.9, 'oak');
        c.addBeam(-40, 20, 32, -40, 44, 32, 2.0, 'dark');
        c.addBeam(4, 20, 32, 4, 44, 32, 2.0, 'dark');
        c.addBeam(-40, 44, 32, 4, 44, 32, 2.0, 'dark');
      }
      if (stage === 3) {
        c.addBeam(-40, 44, 32, -18, 44, 52, 2.0, 'oak');
        c.addBeam(4, 44, 32, -18, 44, 52, 2.0, 'oak');
        c.addBeam(-18, 18, 52, -18, 44, 52, 2.1, 'dark');
      }
    }
    c.flushAndSave(`assets/construction/homestead_stage${stage}.png`);
  }

  // 5. Mine (timber mountain adit arch frame + A-frame pithead derrick timbers) — 210x200
  {
    const c = makeIsoCanvas(210, 200, 0.74);
    c.addShadow(0, 6, 36, 18, 72);
    // Stone retaining blocks + wooden mine adit framing
    c.addStone(-24, -14, 0, 7, 14, 8, 'stone');
    c.addStone(16, -14, 0, 7, 14, 8, 'stone');
    c.addBeam(-22, -6, 4, -22, 14, 4, 2.1, 'dark');
    c.addBeam(20, -6, 4, 20, 14, 4, 2.1, 'dark');
    c.addBeam(-22, 14, 4, 20, 14, 4, 2.1, 'dark');

    // Mine-cart wooden railway sleepers emerging toward SE
    for (const k of [18, 25, 32]) {
      c.addBeam(-8, k, 1.5, 6, k, 1.5, 1.3, 'dark');
    }
    c.addBeam(-5, 10, 2.2, -5, 35, 2.2, 1.1, 'pale');
    c.addBeam(3, 10, 2.2, 3, 35, 2.2, 1.1, 'pale');

    if (stage >= 2) {
      // Adit portal posts & heavy lintel beams
      c.addBeam(-20, 14, 4, -20, 14, 30, 2.2, 'oak');
      c.addBeam(18, 14, 4, 18, 14, 30, 2.2, 'oak');
      c.addBeam(-20, -4, 4, -20, -4, 34, 2.2, 'oak');
      c.addBeam(18, -4, 4, 18, -4, 34, 2.2, 'oak');
      c.addBeam(-22, 14, 30, 20, 14, 30, 2.3, 'dark');
      c.addBeam(-22, -4, 34, 20, -4, 34, 2.3, 'dark');
      c.addBeam(-20, -4, 32, -20, 14, 30, 2.0, 'oak');
      c.addBeam(18, -4, 32, 18, 14, 30, 2.0, 'oak');
    }
    if (stage === 3) {
      // Soaring open A-frame pithead derrick gantry over shaft!
      c.addBeam(-16, -2, 32, -4, -14, 66, 2.2, 'oak');
      c.addBeam(14, -2, 32, 4, -14, 66, 2.2, 'oak');
      c.addBeam(-10, 14, 30, -4, -14, 66, 1.9, 'pale');
      c.addBeam(10, 14, 30, 4, -14, 66, 1.9, 'pale');
      c.addBeam(-8, -14, 64, 8, -14, 64, 2.3, 'dark');
      c.addBeam(-12, 4, 48, 12, 4, 48, 1.8, 'pale');
    }
    c.flushAndSave(`assets/construction/mine_stage${stage}.png`);
  }
}

// Register construction stages & frameGroup mapping into assets/buildings/manifest.json
const bmPath = 'assets/buildings/manifest.json';
const bm = JSON.parse(fs.readFileSync(bmPath, 'utf8'));
bm.construction = {
  stage0: 'assets/construction/stage0_site.png',
  cottage: [
    'assets/construction/cottage_stage1.png',
    'assets/construction/cottage_stage2.png',
    'assets/construction/cottage_stage3.png',
  ],
  guildhall: [
    'assets/construction/guildhall_stage1.png',
    'assets/construction/guildhall_stage2.png',
    'assets/construction/guildhall_stage3.png',
  ],
  tower: [
    'assets/construction/tower_stage1.png',
    'assets/construction/tower_stage2.png',
    'assets/construction/tower_stage3.png',
  ],
  homestead: [
    'assets/construction/homestead_stage1.png',
    'assets/construction/homestead_stage2.png',
    'assets/construction/homestead_stage3.png',
  ],
  mine: [
    'assets/construction/mine_stage1.png',
    'assets/construction/mine_stage2.png',
    'assets/construction/mine_stage3.png',
  ],
};

const GROUP_MAP = {
  woodcutter: 'cottage',
  forester: 'cottage',
  quarry: 'cottage',
  well: 'cottage',
  fishery: 'cottage',
  hunter: 'cottage',
  barbecue: 'cottage',
  barracks: 'cottage',
  house: 'cottage',
  storehouse: 'guildhall',
  sawmill: 'guildhall',
  bakery: 'guildhall',
  brewery: 'guildhall',
  slaughterhouse: 'guildhall',
  smelter: 'guildhall',
  armory: 'guildhall',
  metalworks: 'guildhall',
  mint: 'guildhall',
  school: 'guildhall',
  mill: 'tower',
  guardhouse: 'tower',
  watchtower: 'tower',
  headquarters: 'homestead',
  farm: 'homestead',
  pigfarm: 'homestead',
  donkeyfarm: 'homestead',
  fortress: 'homestead',
  coal_mine: 'mine',
  iron_mine: 'mine',
  gold_mine: 'mine',
  granite_mine: 'mine',
};

for (const [bKey, bCfg] of Object.entries(bm.buildings)) {
  bCfg.frameGroup = GROUP_MAP[bKey] || 'cottage';
}
fs.writeFileSync(bmPath, JSON.stringify(bm, null, 2) + '\n');

console.log('[v2-const] All 16 construction PNGs generated & manifest updated!');
