// Painterly Isometric 3D Material & Architectural Shader Toolkit
// Renders commercial-grade Settlers II / Pioneers of Pagonia style Roman & medieval architecture
// at grand monumental scale with individual scalloped roof tiles, beveled stone quoins,
// 3D half-timbered fachwerk, layered thatch, stone voussoir arches, and warm painterly lighting.

// True Monumental 2:1 dimetric-isometric projection (~2.75x larger linear / ~7.5x larger area than original!)
export const IX_X = 2.34;
export const IX_Y = 1.15;
export const IY_X = -2.34;
export const IY_Y = 1.15;
export const IZ_Y = 2.36;

// NW offset so towering multi-wing compounds sit proudly above their vertex while their SE forecourt
// & front stone steps lead directly into the SE entrance flag (+28, +30)!
const ORIGIN_SHIFT_X = -10;
const ORIGIN_SHIFT_Y = -14;

export function iso(x, y, z = 0) {
  return {
    x: ORIGIN_SHIFT_X + x * IX_X + y * IY_X,
    y: ORIGIN_SHIFT_Y + x * IX_Y + y * IY_Y - z * IZ_Y,
  };
}

// Deterministic hash [0, 1) for consistent brick/tile/plank color variation without frame flicker
export function hash2(a, b) {
  let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function parseHex(hex) {
  const h = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = parseInt(h, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Painterly hue-shifted shading: highlights warm toward golden sunlight, shadows cool toward slate/indigo!
export function shadePainterly(hex, amt) {
  if (!hex || hex[0] !== '#') return hex;
  const [r0, g0, b0] = parseHex(hex);
  let r = r0 + amt * 1.08;
  let g = g0 + amt * 0.98;
  let b = b0 + (amt > 0 ? amt * 0.72 : amt * 0.80); // warmer lights, cooler shadows!
  r = Math.max(0, Math.min(255, Math.round(r)));
  g = Math.max(0, Math.min(255, Math.round(g)));
  b = Math.max(0, Math.min(255, Math.round(b)));
  return `rgb(${r},${g},${b})`;
}

export function poly(ctx, pts, fill, stroke = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function seg(ctx, a, b, color, width = 1, cap = 'round') {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function lerpPt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function quadPt(p00, p10, p01, p11, u, v) {
  const top = lerpPt(p00, p10, u);
  const bot = lerpPt(p01, p11, u);
  return lerpPt(top, bot, v);
}

// =========================================================================
// GROUND TERRACE, COBBLESTONE COURTYARD & STEPPING PATH TO ENTRANCE FLAG
// =========================================================================

export function drawCompoundTerrace(ctx, rx, ry, style = 'cobble') {
  // Proportional monumental courtyard terrace with soft feathered grass blend
  const trx = rx * 1.18;
  const tryy = ry * 1.18;

  // Multi-layered realistic directional SE sun cast-shadow & ground contact occlusion
  ctx.save();
  ctx.fillStyle = 'rgba(12, 20, 10, 0.14)';
  ctx.beginPath();
  ctx.ellipse(10, 4, trx + 12, tryy + 6, 0.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(14, 18, 10, 0.24)';
  ctx.beginPath();
  ctx.ellipse(2, -2, trx + 2, tryy + 1, 0.08, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'none') {
    ctx.restore();
    return;
  }

  // Smoothly feathered natural earth / stone terrace base (no hard oval disc edge!)
  const grad = ctx.createRadialGradient(-6 - trx * 0.16, -6 - tryy * 0.16, 5, -6, -6, trx * 1.02);
  if (style === 'stone') {
    grad.addColorStop(0, 'rgba(204, 196, 180, 0.92)');
    grad.addColorStop(0.54, 'rgba(172, 164, 148, 0.70)');
    grad.addColorStop(0.82, 'rgba(142, 136, 120, 0.26)');
    grad.addColorStop(1, 'rgba(128, 122, 108, 0.0)');
  } else if (style === 'mud') {
    grad.addColorStop(0, 'rgba(156, 122, 82, 0.90)');
    grad.addColorStop(0.56, 'rgba(126, 95, 60, 0.66)');
    grad.addColorStop(0.84, 'rgba(108, 82, 52, 0.24)');
    grad.addColorStop(1, 'rgba(105, 80, 52, 0.0)');
  } else if (style === 'dock') {
    grad.addColorStop(0, 'rgba(117, 153, 168, 0.88)');
    grad.addColorStop(0.58, 'rgba(86, 120, 135, 0.65)');
    grad.addColorStop(0.84, 'rgba(74, 106, 120, 0.24)');
    grad.addColorStop(1, 'rgba(72, 105, 120, 0.0)');
  } else {
    grad.addColorStop(0, 'rgba(206, 183, 142, 0.90)');
    grad.addColorStop(0.55, 'rgba(174, 150, 110, 0.66)');
    grad.addColorStop(0.82, 'rgba(144, 124, 88, 0.25)');
    grad.addColorStop(1, 'rgba(140, 122, 86, 0.0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(-6, -6, trx * 1.02, tryy * 1.02, 0, 0, Math.PI * 2);
  ctx.fill();

  // Individual flagstone / cobblestone pavers clustered naturally near walls & doorway
  const count = Math.round(trx * 0.92);
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const rad = Math.sqrt((i + 0.5) / count) * 0.78;
    const px = -6 + Math.cos(a) * trx * rad;
    const py = -6 + Math.sin(a) * tryy * rad;
    const h = hash2(i, count);
    const w = 3.4 + h * 2.7;
    const edgeFade = Math.max(0.18, 1 - rad * 0.65);
    ctx.fillStyle =
      style === 'stone'
        ? h > 0.5 ? `rgba(238,233,222,${0.48 * edgeFade})` : `rgba(122,116,106,${0.42 * edgeFade})`
        : style === 'mud'
        ? `rgba(88,64,38,${0.34 * edgeFade})`
        : h > 0.45 ? `rgba(230,214,184,${0.46 * edgeFade})` : `rgba(125,104,76,${0.36 * edgeFade})`;
    ctx.beginPath();
    ctx.ellipse(px, py, w, w * 0.48, (h - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curved flagstone walkway leading directly to the SE entrance flag (+28, +30)!
  for (let s = 0; s < 5; s++) {
    const t = s / 4;
    const sx = 4 + t * 22;
    const sy = 2 + t * 25;
    ctx.fillStyle = s % 2 === 0 ? '#c9bba0' : '#b5a587';
    ctx.strokeStyle = 'rgba(72, 58, 40, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 5.2 - s * 0.42, 2.6 - s * 0.2, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Lush little grass & wildflower tufts around the perimeter so building blends into nature!
  for (let i = 0; i < 11; i++) {
    const ang = i * 0.58 + 0.25;
    const gx = -6 + Math.cos(ang) * trx * 0.84;
    const gy = -6 + Math.sin(ang) * tryy * 0.84;
    if (gx > 2 && gy > 1) continue; // keep SE flag path clear
    ctx.fillStyle = i % 2 === 0 ? '#4d8c36' : '#63a646';
    ctx.beginPath();
    ctx.arc(gx, gy, 2.4, 0, Math.PI * 2);
    ctx.arc(gx + 2.0, gy + 0.6, 1.8, 0, Math.PI * 2);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = i % 6 === 0 ? '#ffe266' : '#fff5d6';
      ctx.beginPath();
      ctx.arc(gx + 0.7, gy - 0.9, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// =========================================================================
// PAINTERLY 3D MONUMENTAL WALLS (Stone Quoins, Fachwerk, Logs, Marble)
// =========================================================================

export function drawMonumentalBox(ctx, x0, y0, z0, w, d, h, opts = {}) {
  const {
    leftCol = '#efe3c8',
    rightCol = '#c4b497',
    topCol = '#dfd1b4',
    outline = '#3b2b1c',
    style = 'fachwerk', // 'fachwerk' | 'stone' | 'darkstone' | 'logs' | 'planks' | 'marble' | 'plaster'
    plinth = false,
    eaveShadow = true,
    quoins = style === 'stone' || style === 'plaster',
    seed = 1,
  } = opts;

  const x1 = x0 + w;
  const y1 = y0 + d;
  const z1 = z0 + h;

  const p010 = iso(x0, y1, z0);
  const p110 = iso(x1, y1, z0);
  const p100 = iso(x1, y0, z0);
  const p011 = iso(x0, y1, z1);
  const p111 = iso(x1, y1, z1);
  const p101 = iso(x1, y0, z1);
  const p001 = iso(x0, y0, z1);

  // 1. SW Face (Sunlit warm front-left wall with natural edge contrast instead of harsh comic outline)
  const softEdge = 'rgba(42, 32, 22, 0.55)';
  const gL = ctx.createLinearGradient(p011.x, p011.y, p010.x, p010.y);
  gL.addColorStop(0, shadePainterly(leftCol, 10));
  gL.addColorStop(0.68, leftCol);
  gL.addColorStop(1, shadePainterly(leftCol, -24)); // Ground damp/AO weathering
  poly(ctx, [p010, p110, p111, p011], gL, softEdge, 0.78);

  // 2. SE Face (Cooler shaded front-right wall)
  const gR = ctx.createLinearGradient(p111.x, p111.y, p110.x, p110.y);
  gR.addColorStop(0, shadePainterly(rightCol, 5));
  gR.addColorStop(0.64, rightCol);
  gR.addColorStop(1, shadePainterly(rightCol, -28));
  poly(ctx, [p110, p100, p101, p111], gR, softEdge, 0.78);

  if (opts.drawTop) {
    poly(ctx, [p001, p101, p111, p011], topCol, softEdge, 0.75);
  }

  // 3. Textured Plinth Foundation (Individual beveled base stones!)
  const plinthH = plinth && h >= 6 ? Math.min(3.4, h * 0.28) : 0;
  if (plinthH > 0) {
    drawStoneFaceCourses(ctx, x0, y1, z0, w, plinthH, 'SW', '#a69f92', '#47423a', 1.7, seed + 11);
    drawStoneFaceCourses(ctx, x1, y0, z0, d, plinthH, 'SE', '#857f74', '#38342e', 1.7, seed + 23);
    // Projecting stone water-table ledge at top of plinth
    seg(ctx, iso(x0 - 0.15, y1 + 0.15, z0 + plinthH), iso(x1 + 0.15, y1 + 0.15, z0 + plinthH), '#cfc7b8', 1.5);
    seg(ctx, iso(x1 + 0.15, y1 + 0.15, z0 + plinthH), iso(x1 + 0.15, y0 - 0.15, z0 + plinthH), '#9c9588', 1.4);
  }

  const bodyZ0 = z0 + plinthH;
  const bodyH = z1 - bodyZ0;

  // 4. Rich Material Shaders on Walls!
  if (style === 'stone' || style === 'darkstone') {
    const baseL = style === 'darkstone' ? '#857e77' : leftCol;
    const baseR = style === 'darkstone' ? '#635d57' : rightCol;
    drawStoneFaceCourses(ctx, x0, y1, bodyZ0, w, bodyH, 'SW', baseL, 'rgba(52,46,38,0.48)', 2.4, seed);
    drawStoneFaceCourses(ctx, x1, y0, bodyZ0, d, bodyH, 'SE', baseR, 'rgba(36,32,28,0.54)', 2.4, seed + 7);
  } else if (style === 'fachwerk') {
    drawPlasterMottle(ctx, p010, p110, p011, p111, leftCol, seed);
    drawPlasterMottle(ctx, p110, p100, p111, p101, rightCol, seed + 5);
    drawFachwerkTimbering(ctx, x0, y0, bodyZ0, w, d, bodyH);
  } else if (style === 'plaster' || style === 'marble') {
    drawPlasterMottle(ctx, p010, p110, p011, p111, leftCol, seed);
    drawPlasterMottle(ctx, p110, p100, p111, p101, rightCol, seed + 5);
  } else if (style === 'logs') {
    drawLogCabinWalls(ctx, x0, y0, bodyZ0, w, d, bodyH);
  } else if (style === 'planks') {
    drawPlankWalls(ctx, x0, y0, bodyZ0, w, d, bodyH, leftCol, rightCol, seed);
  }

  // 5. Interlocking Corner Stone Quoins (Classic Roman / Medieval detail!)
  if (quoins && bodyH >= 5) {
    const qStep = 2.2;
    let row = 0;
    for (let z = bodyZ0; z < z1 - 1.0; z += qStep) {
      const qLen = row % 2 === 0 ? 1.8 : 1.1;
      const zh = Math.min(qStep - 0.15, z1 - z);
      // Center front corner quoins
      poly(
        ctx,
        [iso(x1 - qLen, y1, z), iso(x1, y1, z), iso(x1, y1, z + zh), iso(x1 - qLen, y1, z + zh)],
        row % 2 === 0 ? '#d8d0c0' : '#ccc3b2',
        'rgba(68,58,46,0.55)',
        0.7
      );
      poly(
        ctx,
        [iso(x1, y1, z), iso(x1, y1 - (row % 2 === 0 ? 1.1 : 1.8), z), iso(x1, y1 - (row % 2 === 0 ? 1.1 : 1.8), z + zh), iso(x1, y1, z + zh)],
        row % 2 === 0 ? '#aba393' : '#9e9687',
        'rgba(52,44,36,0.55)',
        0.7
      );
      row++;
    }
  }

  // Crisp sunlit front corner highlight edge
  seg(ctx, iso(x1, y1, z0), iso(x1, y1, z1), 'rgba(255, 248, 225, 0.34)', 1.1);

  // 6. Soft Volumetric Roof-Eave Cast Shadow + Ground Contact AO!
  if (eaveShadow) {
    const shH = Math.min(2.8, h * 0.26);
    const egL = ctx.createLinearGradient(0, p111.y, 0, p111.y + shH * IZ_Y);
    egL.addColorStop(0, 'rgba(22, 14, 8, 0.42)');
    egL.addColorStop(1, 'rgba(22, 14, 8, 0.0)');
    poly(ctx, [p011, p111, iso(x1, y1, z1 - shH), iso(x0, y1, z1 - shH)], egL);

    const egR = ctx.createLinearGradient(0, p111.y, 0, p111.y + shH * IZ_Y);
    egR.addColorStop(0, 'rgba(15, 10, 6, 0.48)');
    egR.addColorStop(1, 'rgba(15, 10, 6, 0.0)');
    poly(ctx, [p111, p101, iso(x1, y0, z1 - shH), iso(x1, y1, z1 - shH)], egR);
  }

  // Crisp base contact shadow line
  seg(ctx, p010, p110, 'rgba(28, 20, 12, 0.55)', 1.5);
  seg(ctx, p110, p100, 'rgba(20, 14, 8, 0.65)', 1.5);
}

function drawStoneFaceCourses(ctx, fixedCoord, startCoord, z0, span, h, face, baseHex, mortarCol, rowH, seed) {
  let row = 0;
  for (let z = z0; z < z0 + h - 0.2; z += rowH) {
    const zh = Math.min(rowH, z0 + h - z);
    const stagger = (row % 2) * 1.9;
    let pos = -stagger;
    let colIdx = 0;
    while (pos < span - 0.1) {
      const bw = 2.6 + hash2(row + seed, colIdx) * 1.8;
      const u0 = Math.max(0, pos);
      const u1 = Math.min(span, pos + bw);
      if (u1 - u0 > 0.45) {
        const tone = (hash2(row * 13 + seed, colIdx * 7) - 0.5) * 24;
        const fill = shadePainterly(baseHex, tone);
        let pts;
        if (face === 'SW') {
          // fixedCoord = x0, startCoord = y1
          const xA = fixedCoord + u0;
          const xB = fixedCoord + u1;
          pts = [iso(xA, startCoord, z), iso(xB, startCoord, z), iso(xB, startCoord, z + zh), iso(xA, startCoord, z + zh)];
        } else {
          // SE: fixedCoord = x1, startCoord = y0 (goes from y0 to y0+span)
          const yA = startCoord + u0;
          const yB = startCoord + u1;
          pts = [iso(fixedCoord, yB, z), iso(fixedCoord, yA, z), iso(fixedCoord, yA, z + zh), iso(fixedCoord, yB, z + zh)];
        }
        poly(ctx, pts, fill, mortarCol, 0.65);
        // Subtle sunlit top bevel on individual stones
        seg(ctx, pts[3], pts[2], 'rgba(255, 250, 235, 0.25)', 0.6);
      }
      pos += bw;
      colIdx++;
    }
    row++;
  }
}

function drawPlasterMottle(ctx, pBL, pBR, pTL, pTR, baseHex, seed) {
  for (let i = 0; i < 7; i++) {
    const u = 0.15 + hash2(seed, i * 3) * 0.7;
    const v = 0.18 + hash2(seed, i * 3 + 1) * 0.65;
    const pt = quadPt(pTL, pTR, pBL, pBR, u, v);
    const warm = hash2(seed, i * 3 + 2) > 0.5;
    ctx.fillStyle = warm ? 'rgba(255, 244, 214, 0.18)' : 'rgba(130, 108, 78, 0.12)';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, 4.5, 3.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTimberBeam(ctx, a, b, mainCol = '#5e3a1c', hiCol = '#8a5a30', width = 2.2) {
  // Subtle cast shadow under/beside beam
  seg(ctx, { x: a.x, y: a.y + 0.9 }, { x: b.x, y: b.y + 0.9 }, 'rgba(25, 15, 6, 0.28)', width);
  seg(ctx, a, b, mainCol, width, 'butt');
  seg(ctx, { x: a.x, y: a.y - 0.45 }, { x: b.x, y: b.y - 0.45 }, hiCol, width * 0.35, 'butt');
}

function drawFachwerkTimbering(ctx, x0, y0, z0, w, d, h) {
  const x1 = x0 + w;
  const y1 = y0 + d;
  const z1 = z0 + h;
  const midZ = z0 + h * 0.50;
  const oak = '#593619';
  const oakHi = '#87572e';
  const oakShade = '#3f2510';
  const oakShadeHi = '#633d1e';

  // SW Face heavy oak framing
  drawTimberBeam(ctx, iso(x0, y1, z0 + 0.2), iso(x1, y1, z0 + 0.2), oak, oakHi, 2.2);
  drawTimberBeam(ctx, iso(x0, y1, midZ), iso(x1, y1, midZ), oak, oakHi, 2.0);
  drawTimberBeam(ctx, iso(x0, y1, z1 - 0.2), iso(x1, y1, z1 - 0.2), oak, oakHi, 2.2);

  // Vertical posts & diagonal braces on SW
  const baysW = Math.max(2, Math.round(w / 4.8));
  for (let i = 0; i <= baysW; i++) {
    const bx = x0 + 0.25 + (w - 0.5) * (i / baysW);
    drawTimberBeam(ctx, iso(bx, y1, z0), iso(bx, y1, z1), oak, oakHi, i === 0 || i === baysW ? 2.4 : 1.8);
  }
  // Classic Settlers diagonal corner braces!
  const bw = (w - 0.5) / baysW;
  drawTimberBeam(ctx, iso(x0 + 0.3, y1, midZ), iso(x0 + 0.3 + bw, y1, z1 - 0.2), oak, oakHi, 1.5);
  drawTimberBeam(ctx, iso(x1 - 0.3, y1, midZ), iso(x1 - 0.3 - bw, y1, z1 - 0.2), oak, oakHi, 1.5);
  if (baysW >= 3) {
    drawTimberBeam(ctx, iso(x0 + 0.3, y1, midZ), iso(x0 + 0.3 + bw * 0.85, y1, z0 + 0.2), oak, oakHi, 1.4);
    drawTimberBeam(ctx, iso(x1 - 0.3, y1, midZ), iso(x1 - 0.3 - bw * 0.85, y1, z0 + 0.2), oak, oakHi, 1.4);
  }

  // SE Face heavy oak framing
  drawTimberBeam(ctx, iso(x1, y1, z0 + 0.2), iso(x1, y0, z0 + 0.2), oakShade, oakShadeHi, 2.1);
  drawTimberBeam(ctx, iso(x1, y1, midZ), iso(x1, y0, midZ), oakShade, oakShadeHi, 1.9);
  drawTimberBeam(ctx, iso(x1, y1, z1 - 0.2), iso(x1, y0, z1 - 0.2), oakShade, oakShadeHi, 2.1);

  const baysD = Math.max(2, Math.round(d / 4.8));
  for (let i = 0; i <= baysD; i++) {
    const by = y0 + 0.25 + (d - 0.5) * (i / baysD);
    drawTimberBeam(ctx, iso(x1, by, z0), iso(x1, by, z1), oakShade, oakShadeHi, i === 0 || i === baysD ? 2.3 : 1.7);
  }
  const bd = (d - 0.5) / baysD;
  drawTimberBeam(ctx, iso(x1, y1 - 0.3, midZ), iso(x1, y1 - 0.3 - bd, z1 - 0.2), oakShade, oakShadeHi, 1.4);
  drawTimberBeam(ctx, iso(x1, y0 + 0.3, midZ), iso(x1, y0 + 0.3 + bd, z1 - 0.2), oakShade, oakShadeHi, 1.4);
}

function drawLogCabinWalls(ctx, x0, y0, z0, w, d, h) {
  const x1 = x0 + w;
  const y1 = y0 + d;
  const logH = 1.95;
  let idx = 0;
  for (let z = z0; z < z0 + h - 0.2; z += logH) {
    const zm = z + logH * 0.55;
    // Rounded log highlight & chinking groove on SW
    seg(ctx, iso(x0 - 0.4, y1, zm), iso(x1 + 0.5, y1, zm), idx % 2 === 0 ? '#ba7d45' : '#ad723d', 2.8);
    seg(ctx, iso(x0 - 0.4, y1, zm + 0.35), iso(x1 + 0.5, y1, zm + 0.35), 'rgba(245, 200, 140, 0.35)', 1.0);
    seg(ctx, iso(x0, y1, z), iso(x1, y1, z), '#3d220d', 1.0);

    // Rounded log on SE
    seg(ctx, iso(x1, y1 + 0.5, zm), iso(x1, y0 - 0.4, zm), idx % 2 === 0 ? '#8c5a2e' : '#805128', 2.8);
    seg(ctx, iso(x1, y1, z), iso(x1, y0, z), '#2b1708', 1.0);

    // Saddle-notched protruding log ends with tree rings at all visible corners!
    for (const [cx, cy] of [[x1 + 0.65, y1 + 0.1], [x1 + 0.1, y1 + 0.65], [x0 - 0.5, y1 + 0.1], [x1 + 0.1, y0 - 0.5]]) {
      const p = iso(cx, cy, zm);
      ctx.fillStyle = '#e3b678';
      ctx.strokeStyle = '#472910';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9e6734';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    idx++;
  }
}

function drawPlankWalls(ctx, x0, y0, z0, w, d, h, leftCol, rightCol, seed) {
  const x1 = x0 + w;
  const y1 = y0 + d;
  const z1 = z0 + h;
  const step = 1.6;
  let k = 0;
  for (let x = x0; x < x1 - 0.2; x += step) {
    const xNext = Math.min(x1, x + step);
    const tone = (hash2(seed, k++) - 0.5) * 18;
    poly(
      ctx,
      [iso(x, y1, z0), iso(xNext, y1, z0), iso(xNext, y1, z1), iso(x, y1, z1)],
      shadePainterly(leftCol, tone),
      'rgba(55,34,16,0.45)',
      0.65
    );
  }
  for (let y = y0; y < y1 - 0.2; y += step) {
    const yNext = Math.min(y1, y + step);
    const tone = (hash2(seed + 19, k++) - 0.5) * 18;
    poly(
      ctx,
      [iso(x1, yNext, z0), iso(x1, y, z0), iso(x1, y, z1), iso(x1, yNext, z1)],
      shadePainterly(rightCol, tone),
      'rgba(40,24,10,0.5)',
      0.65
    );
  }
}

// =========================================================================
// INDIVIDUAL SCALLOPED TERRACOTTA TILES, THATCH, SHINGLES & SLATE ROOFS!
// =========================================================================

export function drawDetailedGableRoof(ctx, x0, y0, zBase, w, d, ridgeH, opts = {}) {
  const {
    ridgeAxis = 'x',
    sunCol = '#c95236',
    shadeCol = '#943620',
    gableCol = '#efe3c8',
    gableStyle = 'fachwerk',
    texture = 'tiles', // 'tiles' | 'thatch' | 'shingles' | 'slate'
    overhang = 1.6,
    seed = 1,
  } = opts;

  const ox0 = x0 - overhang;
  const oy0 = y0 - overhang;
  const ox1 = x0 + w + overhang;
  const oy1 = y0 + d + overhang;
  const zEave = zBase - 0.7;
  const zPeak = zBase + ridgeH;

  if (ridgeAxis === 'x') {
    const ym = y0 + d * 0.5;
    const r0 = iso(ox0, ym, zPeak);
    const r1 = iso(ox1, ym, zPeak);
    const eSW0 = iso(ox0, oy1, zEave);
    const eSW1 = iso(ox1, oy1, zEave);
    const eNE0 = iso(ox0, oy0, zEave);
    const eNE1 = iso(ox1, oy0, zEave);

    // 1. Gable Triangle Wall on SE end (x = x0 + w) with recessed timber truss!
    const gA = iso(x0 + w, y0, zBase);
    const gB = iso(x0 + w, y0 + d, zBase);
    const gTop = iso(x0 + w, ym, zPeak - 0.4);
    poly(ctx, [gA, gB, gTop], shadePainterly(gableCol, -14), '#3d2815', 1.0);
    if (gableStyle === 'fachwerk') {
      drawTimberBeam(ctx, iso(x0 + w, ym, zBase), gTop, '#4a2d15', '#6e4523', 1.8);
      drawTimberBeam(ctx, iso(x0 + w, y0 + d * 0.25, zBase + ridgeH * 0.42), iso(x0 + w, y0 + d * 0.75, zBase + ridgeH * 0.42), '#4a2d15', '#6e4523', 1.5);
    }
    // Under-gable shadow from overhanging bargeboard
    poly(ctx, [gB, gTop, iso(x0 + w, ym, zPeak - 1.9), iso(x0 + w, y0 + d, zBase - 1.1)], 'rgba(18,10,5,0.28)');

    // 2. Back NE roof slope
    poly(ctx, [r0, r1, eNE1, eNE0], shadePainterly(shadeCol, -8), '#361c10', 1.0);

    // 3. Carved Wooden Rafter Tails peeking under SW eave!
    for (let rx = ox0 + 1.2; rx < ox1 - 0.5; rx += 2.4) {
      seg(ctx, iso(rx, oy1 - 0.4, zEave + 0.2), iso(rx, oy1 + 0.25, zEave - 0.45), '#4a2c14', 1.7);
    }

    // 4. Main Sunlit SW Roof Slope Base + Individual Tiles/Thatch/Shingles!
    const grad = ctx.createLinearGradient(r0.x, r0.y, eSW1.x, eSW1.y);
    grad.addColorStop(0, shadePainterly(sunCol, 16));
    grad.addColorStop(1, shadePainterly(sunCol, -12));
    poly(ctx, [r0, r1, eSW1, eSW0], grad, '#381d10', 1.1);

    renderDetailedRoofSurface(ctx, r0, r1, eSW0, eSW1, w + overhang * 2, ridgeH, texture, sunCol, seed);

    // 5. Thick 3D Timber Bargeboards & Curved Ridge Cap Tiles!
    drawTimberBeam(ctx, r1, eSW1, '#593418', '#8c572e', 2.4);
    drawTimberBeam(ctx, r1, eNE1, '#3f2410', '#633b1c', 2.2);
    drawRidgeCrest(ctx, r0, r1, texture, sunCol);
  } else {
    // Ridge along Y: Gable faces SW (sunlit!), main visible slope faces SE
    const xm = x0 + w * 0.5;
    const r0 = iso(xm, oy0, zPeak);
    const r1 = iso(xm, oy1, zPeak);
    const eSE0 = iso(ox1, oy0, zEave);
    const eSE1 = iso(ox1, oy1, zEave);
    const eNW0 = iso(ox0, oy0, zEave);
    const eNW1 = iso(ox0, oy1, zEave);

    // 1. Sunlit NW back slope peeking over crest
    poly(ctx, [eNW0, r0, r1, eNW1], shadePainterly(sunCol, 10), '#381d10', 1.0);

    // 2. Prominent Sunlit SW Gable Triangle Wall (y = y0 + d) with king-post truss!
    const gA = iso(x0, y0 + d, zBase);
    const gB = iso(x0 + w, y0 + d, zBase);
    const gTop = iso(xm, y0 + d, zPeak - 0.4);
    poly(ctx, [gA, gB, gTop], shadePainterly(gableCol, 6), '#3d2815', 1.0);
    if (gableStyle === 'fachwerk') {
      drawTimberBeam(ctx, iso(xm, y0 + d, zBase), gTop, '#593619', '#87572e', 1.9);
      drawTimberBeam(
        ctx,
        iso(x0 + w * 0.24, y0 + d, zBase + ridgeH * 0.44),
        iso(x0 + w * 0.76, y0 + d, zBase + ridgeH * 0.44),
        '#593619',
        '#87572e',
        1.6
      );
      drawTimberBeam(ctx, iso(xm, y0 + d, zBase + ridgeH * 0.44), iso(x0 + w * 0.34, y0 + d, zBase + ridgeH * 0.7), '#593619', '#87572e', 1.3);
      drawTimberBeam(ctx, iso(xm, y0 + d, zBase + ridgeH * 0.44), iso(x0 + w * 0.66, y0 + d, zBase + ridgeH * 0.7), '#593619', '#87572e', 1.3);
    }
    poly(ctx, [gA, gTop, gB, iso(x0 + w, y0 + d, zBase - 1.1), iso(xm, y0 + d, zPeak - 1.9), iso(x0, y0 + d, zBase - 1.1)], 'rgba(20,12,6,0.22)');

    // 3. Carved Rafter Tails under SE eave
    for (let ry = oy0 + 1.2; ry < oy1 - 0.5; ry += 2.4) {
      seg(ctx, iso(ox1 - 0.4, ry, zEave + 0.2), iso(ox1 + 0.25, ry, zEave - 0.45), '#3b2210', 1.7);
    }

    // 4. Main SE Roof Slope + Individual Tiles/Thatch/Shingles!
    const grad = ctx.createLinearGradient(r0.x, r0.y, eSE1.x, eSE1.y);
    grad.addColorStop(0, shadePainterly(shadeCol, 14));
    grad.addColorStop(1, shadePainterly(shadeCol, -14));
    poly(ctx, [r0, eSE0, eSE1, r1], grad, '#331a0e', 1.1);

    renderDetailedRoofSurface(ctx, r1, r0, eSE1, eSE0, d + overhang * 2, ridgeH, texture, shadeCol, seed + 13);

    // 5. Heavy Timber Bargeboards & Ridge Cap
    drawTimberBeam(ctx, r1, eNW1, '#633c1c', '#996236', 2.4);
    drawTimberBeam(ctx, r1, eSE1, '#4f2f15', '#7d4d27', 2.4);
    drawRidgeCrest(ctx, r0, r1, texture, sunCol);
  }
}

function renderDetailedRoofSurface(ctx, pTL, pTR, pBL, pBR, spanUnits, heightUnits, texture, baseHex, seed) {
  const rows = Math.max(4, Math.round(heightUnits / 1.55));
  const cols = Math.max(5, Math.round(spanUnits / 1.75));

  if (texture === 'thatch') {
    // Thick, weathered multi-toned reed thatch bundles + ragged overhanging straw eave fringe!
    for (let r = rows - 1; r >= 0; r--) {
      const v0 = r / rows;
      const v1 = Math.min(1.05, (r + 1.22) / rows);
      const shL = quadPt(pTL, pTR, pBL, pBR, 0.01, v1);
      const shR = quadPt(pTL, pTR, pBL, pBR, 0.99, v1);
      seg(ctx, shL, shR, 'rgba(52, 36, 12, 0.46)', 2.4);

      const tufts = cols * 2 + 2;
      for (let c = 0; c < tufts; c++) {
        const u = (c + 0.5) / tufts;
        const h = hash2(r + seed, c);
        const top = quadPt(pTL, pTR, pBL, pBR, u + (h - 0.5) * 0.02, v0);
        const eaveJagged = r === rows - 1 ? (h - 0.3) * 0.09 : (h - 0.5) * 0.04;
        const bot = quadPt(pTL, pTR, pBL, pBR, u, v1 + eaveJagged);
        // Damp darker straw near lower eaves, sun-bleached honey straw near crown
        const weatherBias = (0.5 - v0) * 16;
        const tone = (h - 0.48) * 28 + weatherBias;
        seg(ctx, top, bot, shadePainterly(baseHex, tone), 2.35);
      }
    }
    return;
  }

  // Individual Scalloped Roman Terracotta Tiles, Cedar Shingles, or Slate Courses!
  // Render bottom-to-top so upper courses naturally overlap lower courses!
  for (let r = rows - 1; r >= 0; r--) {
    const v0 = r / rows;
    const v1 = (r + 1.08) / rows;
    const stagger = (r % 2) * 0.5;

    for (let c = 0; c < cols; c++) {
      const u0 = Math.max(0, (c + stagger * 0.4) / cols);
      const u1 = Math.min(1, (c + 1 + stagger * 0.4) / cols);
      if (u1 - u0 < 0.02) continue;

      const tl = quadPt(pTL, pTR, pBL, pBR, u0, v0);
      const tr = quadPt(pTL, pTR, pBL, pBR, u1, v0);
      const br = quadPt(pTL, pTR, pBL, pBR, u1, v1);
      const bl = quadPt(pTL, pTR, pBL, pBR, u0, v1);

      const h = hash2(r * 17 + seed, c * 11);
      const tone = (h - 0.48) * 28;
      const tileFill = shadePainterly(baseHex, tone);

      if (texture === 'tiles') {
        // Curved Roman clay imbrex tile with scalloped bottom lip & dark overlap shadow!
        const midBot = { x: (bl.x + br.x) * 0.5, y: (bl.y + br.y) * 0.5 + 1.1 };
        // Cast shadow under tile lip
        ctx.strokeStyle = 'rgba(38, 14, 6, 0.48)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bl.x, bl.y + 0.8);
        ctx.quadraticCurveTo(midBot.x, midBot.y + 0.9, br.x, br.y + 0.8);
        ctx.stroke();

        // Tile body
        ctx.fillStyle = tileFill;
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.lineTo(br.x, br.y);
        ctx.quadraticCurveTo(midBot.x, midBot.y, bl.x, bl.y);
        ctx.closePath();
        ctx.fill();

        // Warm sunlit ridge flute along left edge of curved tile
        seg(ctx, tl, bl, shadePainterly(baseHex, tone + 22), 0.85);
      } else {
        // Shingles or Slate: crisp staggered rectangular shakes with bottom shadow & edge bevel
        poly(ctx, [tl, tr, br, bl], tileFill, 'rgba(25, 18, 12, 0.42)', 0.65);
        seg(ctx, bl, br, 'rgba(18, 12, 8, 0.48)', 1.1);
        seg(ctx, tl, tr, 'rgba(255, 245, 225, 0.16)', 0.6);
      }
    }
  }
}

function drawRidgeCrest(ctx, r0, r1, texture, baseHex) {
  const dist = Math.hypot(r1.x - r0.x, r1.y - r0.y);
  const steps = Math.max(4, Math.round(dist / 5));

  if (texture === 'thatch') {
    // Straw ridge roll + crossed oak X-binders!
    seg(ctx, r0, r1, shadePainterly(baseHex, 18), 4.0);
    seg(ctx, r0, r1, 'rgba(85, 58, 16, 0.45)', 1.2);
    for (let i = 1; i < steps; i++) {
      const p = lerpPt(r0, r1, i / steps);
      ctx.strokeStyle = '#5c3a1a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - 2.2, p.y - 1.8); ctx.lineTo(p.x + 2.2, p.y + 2.4);
      ctx.moveTo(p.x + 2.2, p.y - 1.8); ctx.lineTo(p.x - 2.2, p.y + 2.4);
      ctx.stroke();
    }
  } else {
    // Overlapping rounded terracotta / slate ridge cap tiles!
    for (let i = 0; i < steps; i++) {
      const a = lerpPt(r0, r1, i / steps);
      const b = lerpPt(r0, r1, (i + 1.05) / steps);
      seg(ctx, { x: a.x, y: a.y + 0.8 }, { x: b.x, y: b.y + 0.8 }, 'rgba(30, 14, 6, 0.45)', 3.2);
      seg(ctx, a, b, shadePainterly(baseHex, 24 + (i % 2) * 8), 2.8);
    }
  }
}

// =========================================================================
// DEEP RECESSED ROMAN VOUSSOIR ARCH DOORS & SHUTTERED MULLIONED WINDOWS
// =========================================================================

export function drawRomanArchDoor(ctx, face, x0, y0, z0, pos, w, h, opts = {}) {
  const {
    arched = true,
    doorCol = '#5c3618',
    stoneTrim = '#d8cfc0',
    openDark = false,
  } = opts;

  const archH = arched ? w * 0.42 : 0;
  const pt = (u, z) => (face === 'SW' ? iso(x0 + pos + u, y0, z0 + z) : iso(x0, y0 + pos + u, z0 + z));

  // 1. Stone Threshold / Doorstep projecting outward
  if (face === 'SW') {
    poly(
      ctx,
      [iso(x0 + pos - 0.4, y0, z0), iso(x0 + pos + w + 0.4, y0, z0), iso(x0 + pos + w + 0.4, y0 + 0.9, z0), iso(x0 + pos - 0.4, y0 + 0.9, z0)],
      '#bfb7a6',
      '#4f493e',
      0.8
    );
  } else {
    poly(
      ctx,
      [iso(x0, y0 + pos - 0.4, z0), iso(x0, y0 + pos + w + 0.4, z0), iso(x0 + 0.9, y0 + pos + w + 0.4, z0), iso(x0 + 0.9, y0 + pos - 0.4, z0)],
      '#aba393',
      '#454036',
      0.8
    );
  }

  // 2. Surrounding Stone Jambs & Wedge Voussoir Arch Blocks!
  const m = 0.68;
  const jambCol = face === 'SW' ? stoneTrim : shadePainterly(stoneTrim, -18);
  poly(ctx, [pt(-m, 0), pt(0, 0), pt(0, h), pt(-m, h)], jambCol, 'rgba(55,46,36,0.6)', 0.7);
  poly(ctx, [pt(w, 0), pt(w + m, 0), pt(w + m, h), pt(w, h)], jambCol, 'rgba(55,46,36,0.6)', 0.7);

  if (arched) {
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI * (1 - i / segs);
      const a1 = Math.PI * (1 - (i + 1) / segs);
      const cx = w * 0.5;
      const rIn = w * 0.5;
      const rOut = w * 0.5 + m * (i === 3 ? 1.35 : 1.05); // Taller central keystone!
      const p1 = pt(cx + Math.cos(a0) * rIn, h + Math.sin(a0) * archH);
      const p2 = pt(cx + Math.cos(a1) * rIn, h + Math.sin(a1) * archH);
      const p3 = pt(cx + Math.cos(a1) * rOut, h + Math.sin(a1) * (archH + m * 0.95));
      const p4 = pt(cx + Math.cos(a0) * rOut, h + Math.sin(a0) * (archH + m * 0.95));
      poly(ctx, [p1, p2, p3, p4], shadePainterly(jambCol, i === 3 ? 12 : (i % 2) * 8 - 4), 'rgba(52,44,34,0.65)', 0.65);
    }
  } else {
    // Heavy oak/stone lintel beam
    poly(ctx, [pt(-m, h), pt(w + m, h), pt(w + m, h + 0.9), pt(-m, h + 0.9)], '#6b4220', '#331d0c', 0.8);
  }

  // 3. Recessed Doorway Interior
  const doorPts = [pt(0, 0), pt(w, 0), pt(w, h)];
  if (arched) {
    for (let i = 1; i <= 5; i++) {
      const a = Math.PI * (i / 6);
      doorPts.push(pt(w * 0.5 + Math.cos(a) * w * 0.5, h + Math.sin(a) * archH));
    }
  }
  doorPts.push(pt(0, h));

  if (openDark) {
    poly(ctx, doorPts, '#1c1510', '#291b10', 0.9);
    return;
  }

  poly(ctx, doorPts, face === 'SW' ? doorCol : shadePainterly(doorCol, -16), '#261408', 0.9);
  // Recessed shadow under arch intrados
  seg(ctx, pt(0.15, h), pt(w - 0.15, h), 'rgba(15,8,4,0.38)', 1.4);
  // Center plank split & wrought-iron hinge straps!
  seg(ctx, pt(w * 0.5, 0), pt(w * 0.5, h + archH * 0.9), '#291507', 0.9);
  for (const hz of [h * 0.28, h * 0.72]) {
    seg(ctx, pt(0.1, hz), pt(w * 0.36, hz), '#363b40', 1.2);
    seg(ctx, pt(w - 0.1, hz), pt(w * 0.64, hz), '#363b40', 1.2);
  }
  // Brass ring handle
  const hp = pt(w * 0.6, h * 0.48);
  ctx.fillStyle = '#e8bd46';
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, 0.95, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPanedWindow(ctx, face, x0, y0, z0, pos, w, h, opts = {}) {
  const {
    glow = false, // Realistic daylight leaded glass by default (warm forge glow only when explicitly set)
    shutters = true,
    flowerbox = false,
    shutterCol = '#4a6b49',
  } = opts;

  const pt = (u, z) => (face === 'SW' ? iso(x0 + pos + u, y0, z0 + z) : iso(x0, y0 + pos + u, z0 + z));

  // Stone / oak lintel header above window recess
  poly(ctx, [pt(-0.25, h), pt(w + 0.25, h), pt(w + 0.25, h + 0.65), pt(-0.25, h + 0.65)], '#8c7a64', 'rgba(35,24,14,0.55)', 0.65);

  // Open weathered wooden shutters with tiny wrought-iron hinge bars
  if (shutters) {
    const sw = w * 0.36;
    const sCol = face === 'SW' ? shutterCol : shadePainterly(shutterCol, -20);
    poly(ctx, [pt(-sw - 0.15, 0), pt(-0.08, 0), pt(-0.08, h), pt(-sw - 0.15, h)], sCol, 'rgba(32,20,10,0.65)', 0.65);
    poly(ctx, [pt(w + 0.08, 0), pt(w + sw + 0.15, 0), pt(w + sw + 0.15, h), pt(w + 0.08, h)], sCol, 'rgba(32,20,10,0.65)', 0.65);
    seg(ctx, pt(-sw, h * 0.72), pt(-0.12, h * 0.72), '#2b3036', 0.85);
    seg(ctx, pt(w + 0.12, h * 0.72), pt(w + sw, h * 0.72), '#2b3036', 0.85);
  }

  // Deeply recessed leaded glass casement (dusky reflective daylight slate-blue + subtle hearth warmth!)
  const pBL = pt(0, 0);
  const pBR = pt(w, 0);
  const pTR = pt(w, h);
  const pTL = pt(0, h);
  const g = ctx.createLinearGradient(pTL.x, pTL.y, pBR.x, pBR.y);
  if (glow) {
    g.addColorStop(0, '#ffd97d');
    g.addColorStop(0.55, '#e08e2b');
    g.addColorStop(1, '#8c4114');
  } else {
    g.addColorStop(0, '#18222c');
    g.addColorStop(0.48, '#2d3f4f');
    g.addColorStop(0.82, '#455969');
    g.addColorStop(1, '#6e583b'); // subtle warm interior reflection
  }
  poly(ctx, [pBL, pBR, pTR, pTL], g, '#2e1d10', 1.0);

  // Recessed upper lintel cast shadow inside window reveal!
  poly(ctx, [pt(0, h), pt(w, h), pt(w, h * 0.76), pt(0, h * 0.76)], 'rgba(10, 12, 16, 0.45)');

  // Crisp diagonal sky reflection glint across glass pane
  seg(ctx, pt(w * 0.18, h * 0.25), pt(w * 0.44, h * 0.78), 'rgba(225, 244, 255, 0.46)', 1.0);

  // Leaded casement cross mullions
  seg(ctx, pt(w * 0.5, 0), pt(w * 0.5, h), '#382413', 0.85);
  seg(ctx, pt(0, h * 0.52), pt(w, h * 0.52), '#382413', 0.85);

  // Projecting stone/oak sill + under-sill shadow (or blooming flowerbox!)
  if (flowerbox) {
    poly(ctx, [pt(-0.25, -0.75), pt(w + 0.25, -0.75), pt(w + 0.25, 0.15), pt(-0.25, 0.15)], '#8c4b2f', '#3d1d0f', 0.7);
    for (let k = 0; k < 4; k++) {
      const fp = pt((k + 0.5) * (w / 4), 0.35);
      ctx.fillStyle = '#387a2c';
      ctx.beginPath(); ctx.arc(fp.x, fp.y, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = k % 2 === 0 ? '#e04f4f' : '#f5d44c';
      ctx.beginPath(); ctx.arc(fp.x, fp.y - 0.6, 0.75, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    seg(ctx, pt(-0.3, -0.35), pt(w + 0.3, -0.35), 'rgba(20, 14, 8, 0.35)', 1.4);
    seg(ctx, pt(-0.32, -0.1), pt(w + 0.32, -0.1), '#c9bfa8', 1.7);
  }
}

// =========================================================================
// MONUMENTAL CYLINDRICAL TOWERS, CONICAL ROOFS & COURTYARD PROPS
// =========================================================================

export function drawMonumentalTower(ctx, cx, cy, z0, r, h, opts = {}) {
  const { col = '#d4cbb8', stone = true, machicolations = false, seed = 1 } = opts;
  const bot = iso(cx, cy, z0);
  const top = iso(cx, cy, z0 + h);
  const rx = r * IX_X * 1.25;
  const ry = r * IX_Y * 1.25;

  // Cylinder body gradient (NW sunlit highlight -> core limestone -> cool shaded SE rim)
  const grad = ctx.createLinearGradient(bot.x - rx, 0, bot.x + rx, 0);
  grad.addColorStop(0, shadePainterly(col, 20));
  grad.addColorStop(0.32, shadePainterly(col, 10));
  grad.addColorStop(0.68, shadePainterly(col, -12));
  grad.addColorStop(1, shadePainterly(col, -36));

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#3b342c';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.ellipse(bot.x, bot.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(top.x - rx, top.y);
  ctx.ellipse(top.x, top.y, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(bot.x + rx, bot.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Curved ashlar stone courses & staggered vertical joints
  if (stone) {
    const stepZ = 2.4;
    let row = 0;
    for (let z = z0 + stepZ; z < z0 + h - 0.6; z += stepZ) {
      const p = iso(cx, cy, z);
      ctx.strokeStyle = 'rgba(55, 48, 40, 0.42)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0.06, Math.PI - 0.06);
      ctx.stroke();

      // Vertical joints around curved front
      for (let k = 0; k < 5; k++) {
        const ang = 0.2 + ((k + (row % 2) * 0.5) / 5) * (Math.PI - 0.4);
        const jx = p.x + Math.cos(ang) * rx;
        const jy0 = p.y + Math.sin(ang) * ry;
        seg(ctx, { x: jx, y: jy0 }, { x: jx, y: jy0 + stepZ * IZ_Y * 0.95 }, 'rgba(55, 48, 40, 0.36)', 0.7);
      }
      row++;
    }
  }

  if (machicolations) {
    // Corbelled stone brackets under turret top
    const p = iso(cx, cy, z0 + h - 0.8);
    for (let k = 0; k <= 6; k++) {
      const ang = 0.12 + (k / 6) * (Math.PI - 0.24);
      const bx = p.x + Math.cos(ang) * (rx + 0.6);
      const by = p.y + Math.sin(ang) * (ry + 0.4);
      ctx.fillStyle = shadePainterly(col, -18);
      ctx.fillRect(bx - 1.4, by - 1, 2.8, 3.6);
    }
  }
}

export function drawDetailedConeRoof(ctx, cx, cy, z0, r, h, col = '#2d78e0', seed = 1) {
  const base = iso(cx, cy, z0);
  const peak = iso(cx, cy, z0 + h);
  const rx = r * IX_X * 1.44;
  const ry = r * IX_Y * 1.44;

  // Under-cone shadow onto tower top
  ctx.fillStyle = 'rgba(16, 12, 8, 0.36)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y + 2.2, rx * 0.94, ry * 0.94, 0, 0, Math.PI);
  ctx.fill();

  const grad = ctx.createLinearGradient(base.x - rx, 0, base.x + rx, 0);
  grad.addColorStop(0, shadePainterly(col, 26));
  grad.addColorStop(0.45, col);
  grad.addColorStop(1, shadePainterly(col, -36));

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#261b12';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(peak.x, peak.y);
  ctx.lineTo(base.x - rx, base.y);
  ctx.ellipse(base.x, base.y, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Layered curved conical tile/shingle courses!
  const courses = Math.max(4, Math.round(h / 1.9));
  for (let c = 1; c < courses; c++) {
    const t = c / courses;
    const py = peak.y + (base.y - peak.y) * t;
    const crx = rx * t;
    const cry = ry * t;
    ctx.strokeStyle = 'rgba(20, 14, 10, 0.35)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(base.x, py, crx, cry, 0, 0.08, Math.PI - 0.08);
    ctx.stroke();
  }

  // Brass finial spire on peak!
  seg(ctx, peak, { x: peak.x, y: peak.y - 4.5 }, '#a67b24', 1.6);
  ctx.fillStyle = '#ffd95e';
  ctx.beginPath();
  ctx.arc(peak.x, peak.y - 5.0, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

export function drawChimneyStack(ctx, x, y, z, h, col = '#9c523b') {
  drawMonumentalBox(ctx, x, y, z, 2.6, 2.6, h, {
    leftCol: col,
    rightCol: shadePainterly(col, -22),
    topCol: '#29221e',
    style: 'stone',
    drawTop: true,
    eaveShadow: false,
    quoins: false,
    seed: 31,
  });
  // Projecting brick crown & terracotta chimney pot
  drawMonumentalBox(ctx, x - 0.25, y - 0.25, z + h - 0.9, 3.1, 3.1, 0.9, {
    leftCol: shadePainterly(col, 14),
    rightCol: shadePainterly(col, -10),
    topCol: '#241e1a',
    style: 'plaster',
    drawTop: true,
    eaveShadow: false,
  });
}

export function drawOakBarrel(ctx, x, y, z = 0) {
  const p = iso(x, y, z);
  ctx.fillStyle = 'rgba(15,12,8,0.32)';
  ctx.beginPath(); ctx.ellipse(p.x + 1, p.y + 0.8, 4.4, 2.2, 0, 0, Math.PI * 2); ctx.fill();

  const g = ctx.createLinearGradient(p.x - 4, 0, p.x + 4, 0);
  g.addColorStop(0, '#b07035');
  g.addColorStop(0.55, '#8c5320');
  g.addColorStop(1, '#593311');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#331c08';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 4.2, 4.1, 5.0, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Iron barrel hoops
  ctx.strokeStyle = '#3d434a';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 6.0, 3.8, 1.4, 0, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 2.6, 3.9, 1.4, 0, 0, Math.PI);
  ctx.stroke();

  // Top oak lid
  ctx.fillStyle = '#d69e5c';
  ctx.strokeStyle = '#47280d';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 8.1, 3.3, 1.6, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
}

export function drawWoodenCrate(ctx, x, y, z = 0, s = 2.8) {
  drawMonumentalBox(ctx, x, y, z, s, s, s, {
    leftCol: '#d99e52',
    rightCol: '#a6722e',
    topCol: '#ebb76c',
    style: 'planks',
    drawTop: true,
    eaveShadow: false,
    quoins: false,
  });
  // Diagonal crate brace
  seg(ctx, iso(x + 0.2, y + s, z + 0.2), iso(x + s - 0.2, y + s, z + s - 0.2), '#8c5d23', 1.1);
}

export function drawGrainSack(ctx, x, y, z = 0) {
  const p = iso(x, y, z);
  ctx.fillStyle = 'rgba(15,12,8,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x + 1, p.y + 0.6, 4.0, 2.0, 0, 0, Math.PI * 2); ctx.fill();

  const g = ctx.createRadialGradient(p.x - 1.2, p.y - 5.2, 0.8, p.x, p.y - 3.6, 5.0);
  g.addColorStop(0, '#faf3e1');
  g.addColorStop(0.65, '#dfd2b4');
  g.addColorStop(1, '#a8997a');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#5c4f3a';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 3.4, 3.6, 4.2, 0.12, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  // Tied twine neck & ruffled top
  seg(ctx, { x: p.x - 1.5, y: p.y - 7.1 }, { x: p.x + 1.8, y: p.y - 6.9 }, '#9e5c24', 1.2);
  ctx.fillStyle = '#ede2c8';
  ctx.beginPath(); ctx.ellipse(p.x + 0.3, p.y - 8.2, 2.1, 1.1, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

export function drawSplitRailFence(ctx, x0, y0, x1, y1, z = 0, posts = 4) {
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const fx = x0 + (x1 - x0) * t;
    const fy = y0 + (y1 - y0) * t;
    drawTimberBeam(ctx, iso(fx, fy, z), iso(fx, fy, z + 3.1), '#633c1b', '#8f5b2e', 2.4);
  }
  drawTimberBeam(ctx, iso(x0, y0, z + 2.4), iso(x1, y1, z + 2.4), '#7d4f25', '#ad723b', 1.9);
  drawTimberBeam(ctx, iso(x0, y0, z + 1.1), iso(x1, y1, z + 1.1), '#70451f', '#9c6533', 1.8);
}

// =========================================================================
// SIGNATURE HIGH-CRAFT ARCHITECTURAL FEATURES
// (Roof Dormers, Ribbed Roman Domes, Porches/Awnings, Buttresses, Arcades, Ivy, Guild Signs)
// =========================================================================

// Pitched gable dormer window projecting out of a 'SW' or 'SE' roof slope!
export function drawRoofDormer(ctx, face, x, y, z, w = 3.8, depth = 3.2, h = 3.4, opts = {}) {
  const {
    wallCol = '#f2e6cc',
    roofCol = '#c95236',
    shutterCol = '#356b45',
  } = opts;

  if (face === 'SW') {
    drawMonumentalBox(ctx, x, y, z, w, depth, h, {
      leftCol: wallCol,
      rightCol: shadePainterly(wallCol, -20),
      style: 'fachwerk',
      eaveShadow: false,
      quoins: false,
      seed: 77,
    });
    drawDetailedGableRoof(ctx, x, y - 0.6, z + h, w, depth + 0.8, h * 0.72, {
      ridgeAxis: 'y',
      sunCol: roofCol,
      shadeCol: shadePainterly(roofCol, -24),
      gableCol: wallCol,
      texture: 'tiles',
      overhang: 0.7,
      seed: 78,
    });
    drawPanedWindow(ctx, 'SW', x, y + depth, z + 0.55, w * 0.22, w * 0.56, h * 0.68, {
      shutters: true,
      shutterCol,
    });
  } else {
    drawMonumentalBox(ctx, x, y, z, depth, w, h, {
      leftCol: wallCol,
      rightCol: shadePainterly(wallCol, -18),
      style: 'fachwerk',
      eaveShadow: false,
      quoins: false,
      seed: 79,
    });
    drawDetailedGableRoof(ctx, x - 0.6, y, z + h, depth + 0.8, w, h * 0.72, {
      ridgeAxis: 'x',
      sunCol: roofCol,
      shadeCol: shadePainterly(roofCol, -24),
      gableCol: wallCol,
      texture: 'tiles',
      overhang: 0.7,
      seed: 80,
    });
    drawPanedWindow(ctx, 'SE', x + depth, y, z + 0.55, w * 0.22, w * 0.56, h * 0.68, {
      shutters: true,
      shutterCol,
    });
  }
}

// Monumental Roman Ribbed Pantheon / Capitolium Dome with Lantern Cupola!
export function drawDomedRotunda(ctx, cx, cy, z0, r, drumH, domeH, opts = {}) {
  const {
    drumCol = '#efe6d2',
    domeCol = '#2d78e0',
    ribCol = '#f2c94c',
  } = opts;

  if (drumH > 0) {
    drawMonumentalTower(ctx, cx, cy, z0, r, drumH, { col: drumCol, stone: true, machicolations: true });
    const dp = iso(cx, cy, z0 + drumH * 0.48);
    const rx = r * IX_X * 1.25;
    const ry = r * IX_Y * 1.25;
    for (let k = 1; k <= 4; k++) {
      const ang = (k / 5) * Math.PI;
      const wx = dp.x - Math.cos(ang) * rx * 0.86;
      const wy = dp.y + Math.sin(ang) * ry * 0.86;
      ctx.fillStyle = '#ffdf85';
      ctx.strokeStyle = '#4a3b28';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.roundRect(wx - 2.2, wy - 3.8, 4.4, 6.8, [2.2, 2.2, 0, 0]);
      ctx.fill();
      ctx.stroke();
    }
  }

  const base = iso(cx, cy, z0 + drumH);
  const rx = r * IX_X * 1.32;
  const ry = r * IX_Y * 1.32;
  const dh = domeH * IZ_Y;

  const grad = ctx.createRadialGradient(base.x - rx * 0.35, base.y - dh * 0.55, 2, base.x, base.y - dh * 0.2, rx * 1.25);
  grad.addColorStop(0, shadePainterly(domeCol, 38));
  grad.addColorStop(0.5, domeCol);
  grad.addColorStop(1, shadePainterly(domeCol, -40));

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#241a10';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, rx, ry, 0, 0, Math.PI);
  ctx.bezierCurveTo(base.x - rx, base.y - dh * 0.85, base.x - rx * 0.45, base.y - dh, base.x, base.y - dh);
  ctx.bezierCurveTo(base.x + rx * 0.45, base.y - dh, base.x + rx, base.y - dh * 0.85, base.x + rx, base.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden / Bronze meridian dome ribs!
  ctx.strokeStyle = ribCol;
  ctx.lineWidth = 1.25;
  for (const f of [-0.62, -0.22, 0.22, 0.62]) {
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - dh);
    ctx.quadraticCurveTo(base.x + rx * f * 1.05, base.y - dh * 0.52, base.x + rx * f, base.y + Math.sqrt(Math.max(0, 1 - f * f)) * ry);
    ctx.stroke();
  }

  // Marble & Gold Lantern Cupola crowning the dome!
  const cupZ = z0 + drumH + domeH - 0.3;
  drawMonumentalTower(ctx, cx, cy, cupZ, r * 0.32, 3.0, { col: drumCol, stone: false });
  drawDetailedConeRoof(ctx, cx, cy, cupZ + 3.0, r * 0.36, 3.4, ribCol);
}

// Timber Veranda Porch or Striped Market Awning on Carved Oak Posts!
export function drawPorchAwning(ctx, face, x0, y0, z0, span, depth, postH, roofRise, opts = {}) {
  const {
    col1 = '#c95236',
    col2 = null,
    posts = 3,
  } = opts;

  if (face === 'SW') {
    const yOut = y0 + depth;
    for (let i = 0; i < posts; i++) {
      const px = posts === 1 ? x0 + span * 0.5 : x0 + 0.4 + (span - 0.8) * (i / (posts - 1));
      seg(ctx, iso(px, yOut, z0), iso(px, yOut, z0 + postH), '#593618', 2.8);
      if (i > 0) seg(ctx, iso(px, yOut, z0 + postH - 1.6), iso(px - 1.3, yOut, z0 + postH), '#784a22', 1.7);
      if (i < posts - 1) seg(ctx, iso(px, yOut, z0 + postH - 1.6), iso(px + 1.3, yOut, z0 + postH), '#784a22', 1.7);
    }
    seg(ctx, iso(x0, yOut, z0 + postH), iso(x0 + span, yOut, z0 + postH), '#6e431f', 2.6);

    const stripes = col2 ? Math.max(5, Math.round(span / 1.4)) : 1;
    for (let s = 0; s < stripes; s++) {
      const xa = x0 - 0.4 + ((span + 0.8) * s) / stripes;
      const xb = x0 - 0.4 + ((span + 0.8) * (s + 1)) / stripes;
      const c = col2 && s % 2 === 1 ? col2 : col1;
      poly(
        ctx,
        [iso(xa, y0, z0 + postH + roofRise), iso(xb, y0, z0 + postH + roofRise), iso(xb, yOut + 0.5, z0 + postH - 0.2), iso(xa, yOut + 0.5, z0 + postH - 0.2)],
        c,
        'rgba(40,22,10,0.45)',
        0.8
      );
    }
  } else {
    const xOut = x0 + depth;
    for (let i = 0; i < posts; i++) {
      const py = posts === 1 ? y0 + span * 0.5 : y0 + 0.4 + (span - 0.8) * (i / (posts - 1));
      seg(ctx, iso(xOut, py, z0), iso(xOut, py, z0 + postH), '#4a2c13', 2.8);
    }
    seg(ctx, iso(xOut, y0, z0 + postH), iso(xOut, y0 + span, z0 + postH), '#5e3819', 2.6);

    const stripes = col2 ? Math.max(5, Math.round(span / 1.4)) : 1;
    for (let s = 0; s < stripes; s++) {
      const ya = y0 - 0.4 + ((span + 0.8) * s) / stripes;
      const yb = y0 - 0.4 + ((span + 0.8) * (s + 1)) / stripes;
      const c = col2 && s % 2 === 1 ? shadePainterly(col2, -16) : shadePainterly(col1, -16);
      poly(
        ctx,
        [iso(x0, ya, z0 + postH + roofRise), iso(x0, yb, z0 + postH + roofRise), iso(xOut + 0.5, yb, z0 + postH - 0.2), iso(xOut + 0.5, ya, z0 + postH - 0.2)],
        c,
        'rgba(32,18,8,0.5)',
        0.8
      );
    }
  }
}

// Stepped Medieval / Roman Masonry Buttress with Sloped Weathering Cap!
export function drawStoneButtress(ctx, face, x, y, z0, w, depth, h, col = '#cfc7b8') {
  if (face === 'SW') {
    drawMonumentalBox(ctx, x, y, z0, w, depth, h * 0.78, {
      leftCol: col,
      rightCol: shadePainterly(col, -22),
      style: 'stone',
      eaveShadow: false,
      quoins: false,
    });
    poly(
      ctx,
      [iso(x, y, z0 + h), iso(x + w, y, z0 + h), iso(x + w, y + depth, z0 + h * 0.78), iso(x, y + depth, z0 + h * 0.78)],
      shadePainterly(col, 16),
      '#474138',
      0.85
    );
  } else {
    drawMonumentalBox(ctx, x, y, z0, depth, w, h * 0.78, {
      leftCol: col,
      rightCol: shadePainterly(col, -22),
      style: 'stone',
      eaveShadow: false,
      quoins: false,
    });
    poly(
      ctx,
      [iso(x, y, z0 + h), iso(x, y + w, z0 + h), iso(x + depth, y + w, z0 + h * 0.78), iso(x + depth, y, z0 + h * 0.78)],
      shadePainterly(col, -4),
      '#3d3830',
      0.85
    );
  }
}

// Classical Roman Arched Colonnade Arcade!
export function drawArchedArcade(ctx, face, x0, y0, z0, span, h, arches = 3, col = '#f0e7d3') {
  const bay = span / arches;
  for (let i = 0; i < arches; i++) {
    drawRomanArchDoor(ctx, face, x0, y0, z0, i * bay + bay * 0.14, bay * 0.72, h * 0.66, {
      arched: true,
      openDark: true,
      stoneTrim: col,
    });
    const cPos = i * bay;
    if (i > 0) {
      const b = face === 'SW' ? iso(x0 + cPos, y0 + 0.15, z0) : iso(x0 + 0.15, y0 + cPos, z0);
      const t = face === 'SW' ? iso(x0 + cPos, y0 + 0.15, z0 + h * 0.72) : iso(x0 + 0.15, y0 + cPos, z0 + h * 0.72);
      seg(ctx, b, t, shadePainterly(col, 10), 3.0);
    }
  }
}

// Lush Hand-Painted Trailing Green Ivy Vines & Tiny Blossoms on Walls!
export function drawClimbingIvy(ctx, face, x, y, z0, h, seed = 1) {
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const spread = Math.sin(i * 1.7 + seed) * 1.6;
    const p = face === 'SW' ? iso(x + spread, y + 0.15, z0 + t * h) : iso(x + 0.15, y + spread, z0 + t * h);
    ctx.fillStyle = i % 2 === 0 ? '#3d7d2c' : '#589e40';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5 - t * 0.6, 0, Math.PI * 2);
    ctx.fill();
    if (i % 4 === 2) {
      ctx.fillStyle = '#fff0a8';
      ctx.beginPath();
      ctx.arc(p.x + 0.8, p.y - 0.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Roman Terracotta Wine/Oil Amphora!
export function drawTerracottaAmphora(ctx, x, y, z = 0) {
  const p = iso(x, y, z);
  ctx.fillStyle = 'rgba(15,12,8,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x + 0.9, p.y + 0.7, 3.6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(p.x - 3.5, 0, p.x + 3.5, 0);
  g.addColorStop(0, '#e38556');
  g.addColorStop(0.6, '#b85a30');
  g.addColorStop(1, '#753417');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#3d1a0a';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 5.0, 3.5, 5.0, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillRect(p.x - 1.3, p.y - 11.4, 2.6, 2.8);
  ctx.strokeStyle = '#c96b3e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(p.x - 1.8, p.y - 8.6, 1.6, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(p.x + 1.8, p.y - 8.6, 1.6, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
}

// Wrought-Iron Bracket & Hanging Guild Signboard!
export function drawHangingGuildSign(ctx, face, x, y, z, badgeCol = '#e6b12e', innerCol = '#fff6d6') {
  const wallPt = iso(x, y, z);
  const tipPt = face === 'SW' ? iso(x, y + 2.6, z) : iso(x + 2.6, y, z);
  seg(ctx, wallPt, tipPt, '#2a2f36', 1.9);
  seg(ctx, { x: wallPt.x, y: wallPt.y - 3.8 }, { x: (wallPt.x + tipPt.x) * 0.55, y: (wallPt.y + tipPt.y) * 0.55 }, '#2a2f36', 1.15);

  ctx.fillStyle = badgeCol;
  ctx.strokeStyle = '#38250b';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.roundRect(tipPt.x - 4.6, tipPt.y + 1.4, 9.2, 8.2, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = innerCol;
  ctx.beginPath();
  ctx.arc(tipPt.x, tipPt.y + 5.5, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// =========================================================================
// REALISTIC FORTIFICATION, PYRAMIDAL ROOF, MOUNTAIN CLIFF & HAYRICK SHADERS
// =========================================================================

// Sloped Battered Medieval Castle / Watch-Bastion Stone Plinth (wider at ground than top!)
export function drawBatteredStonePlinth(ctx, x0, y0, z0, w, d, h, flare = 1.5, col = '#b8b1a3', seed = 41) {
  const x1 = x0 + w;
  const y1 = y0 + d;
  const z1 = z0 + h;

  const b01 = iso(x0 - flare, y1 + flare, z0);
  const b11 = iso(x1 + flare, y1 + flare, z0);
  const b10 = iso(x1 + flare, y0 - flare, z0);
  const t01 = iso(x0, y1, z1);
  const t11 = iso(x1, y1, z1);
  const t10 = iso(x1, y0, z1);

  // Sunlit SW sloped stone batter
  const gL = ctx.createLinearGradient(t01.x, t01.y, b01.x, b01.y);
  gL.addColorStop(0, shadePainterly(col, 14));
  gL.addColorStop(0.7, col);
  gL.addColorStop(1, shadePainterly(col, -26));
  poly(ctx, [b01, b11, t11, t01], gL, 'rgba(42,36,28,0.6)', 0.85);

  // Shaded SE sloped stone batter
  const gR = ctx.createLinearGradient(t11.x, t11.y, b11.x, b11.y);
  gR.addColorStop(0, shadePainterly(col, -6));
  gR.addColorStop(0.7, shadePainterly(col, -20));
  gR.addColorStop(1, shadePainterly(col, -42));
  poly(ctx, [b11, b10, t10, t11], gR, 'rgba(32,28,22,0.65)', 0.85);

  // Individual sloped stone course lines & mortar joints
  const courses = Math.max(2, Math.round(h / 1.5));
  for (let c = 1; c < courses; c++) {
    const f = c / courses;
    const pL = lerpPt(b01, t01, f);
    const pM = lerpPt(b11, t11, f);
    const pR = lerpPt(b10, t10, f);
    seg(ctx, pL, pM, 'rgba(48, 42, 34, 0.48)', 0.8);
    seg(ctx, pM, pR, 'rgba(35, 30, 24, 0.55)', 0.8);
    const stones = Math.max(3, Math.round(w / 3.0));
    for (let s = 1; s < stones; s++) {
      const u = (s + (c % 2) * 0.45) / stones;
      if (u > 0.94) continue;
      const j0 = lerpPt(lerpPt(b01, b11, u), lerpPt(t01, t11, u), (c - 1) / courses);
      const j1 = lerpPt(lerpPt(b01, b11, u), lerpPt(t01, t11, u), f);
      seg(ctx, j0, j1, 'rgba(48, 42, 34, 0.42)', 0.7);
    }
  }
  // Chiseled stone cordon molding lip at top of plinth
  seg(ctx, t01, t11, shadePainterly(col, 26), 1.7);
  seg(ctx, t11, t10, shadePainterly(col, 4), 1.6);
}

// 4-Sloped Pyramidal / Hipped Tower Roof (Slate, Terracotta, or Cedar Shingles!)
export function drawPyramidalRoof(ctx, x0, y0, zBase, w, d, peakH, opts = {}) {
  const {
    sunCol = '#4a5666',
    shadeCol = '#323b47',
    texture = 'slate',
    overhang = 1.4,
    finial = true,
    seed = 1,
  } = opts;

  const ox0 = x0 - overhang;
  const oy0 = y0 - overhang;
  const ox1 = x0 + w + overhang;
  const oy1 = y0 + d + overhang;
  const zEave = zBase - 0.6;
  const peak = iso(x0 + w * 0.5, y0 + d * 0.5, zBase + peakH);

  const cSW0 = iso(ox0, oy1, zEave);
  const cCorner = iso(ox1, oy1, zEave);
  const cSE0 = iso(ox1, oy0, zEave);

  // Under-eave cast shadow
  poly(ctx, [iso(x0, y0 + d, zBase), iso(x0 + w, y0 + d, zBase), iso(x0 + w, y0 + d, zBase - 1.5), iso(x0, y0 + d, zBase - 1.5)], 'rgba(14,10,6,0.42)');
  poly(ctx, [iso(x0 + w, y0 + d, zBase), iso(x0 + w, y0, zBase), iso(x0 + w, y0, zBase - 1.5), iso(x0 + w, y0 + d, zBase - 1.5)], 'rgba(10,8,5,0.48)');

  // Sunlit SW triangular face
  const gSW = ctx.createLinearGradient(peak.x, peak.y, cCorner.x, cCorner.y);
  gSW.addColorStop(0, shadePainterly(sunCol, 20));
  gSW.addColorStop(1, shadePainterly(sunCol, -10));
  poly(ctx, [peak, cCorner, cSW0], gSW, 'rgba(28,22,16,0.65)', 0.9);
  renderDetailedRoofSurface(ctx, peak, peak, cSW0, cCorner, w + overhang * 2, peakH * 0.85, texture, sunCol, seed);

  // Shaded SE triangular face
  const gSE = ctx.createLinearGradient(peak.x, peak.y, cSE0.x, cSE0.y);
  gSE.addColorStop(0, shadePainterly(shadeCol, 12));
  gSE.addColorStop(1, shadePainterly(shadeCol, -18));
  poly(ctx, [peak, cSE0, cCorner], gSE, 'rgba(22,18,14,0.7)', 0.9);
  renderDetailedRoofSurface(ctx, peak, peak, cCorner, cSE0, d + overhang * 2, peakH * 0.85, texture, shadeCol, seed + 19);

  // Lead / terracotta hip ridge flashings
  seg(ctx, peak, cSW0, shadePainterly(sunCol, 28), 2.1);
  seg(ctx, peak, cCorner, shadePainterly(sunCol, 22), 2.3);
  seg(ctx, peak, cSE0, shadePainterly(shadeCol, 16), 2.0);

  if (finial) {
    seg(ctx, peak, { x: peak.x, y: peak.y - 5.2 }, '#6e5820', 1.8);
    ctx.fillStyle = '#ebd06b';
    ctx.beginPath(); ctx.arc(peak.x, peak.y - 5.6, 1.9, 0, Math.PI * 2); ctx.fill();
  }
}

// Overhanging Medieval Dark-Oak Timber Hoarding Gallery on Corbel Struts!
export function drawTimberHoarding(ctx, x0, y0, z0, w, d, h, overhang = 1.3, seed = 91) {
  const hx0 = x0 - overhang;
  const hy0 = y0 - overhang;
  const hw = w + overhang * 2;
  const hd = d + overhang * 2;

  // Angled oak corbel brackets supporting the overhanging gallery!
  for (let kx = x0 + 1.0; kx <= x0 + w - 0.8; kx += 3.2) {
    seg(ctx, iso(kx, y0 + d, z0 - 2.2), iso(kx, hy0 + hd, z0 + 0.2), '#4a2d14', 2.2);
  }
  for (let ky = y0 + 1.0; ky <= y0 + d - 0.8; ky += 3.2) {
    seg(ctx, iso(x0 + w, ky, z0 - 2.2), iso(hx0 + hw, ky, z0 + 0.2), '#38210e', 2.2);
  }

  // Dark weathered plank hoarding box
  drawMonumentalBox(ctx, hx0, hy0, z0, hw, hd, h, {
    leftCol: '#8c5d34',
    rightCol: '#664222',
    style: 'planks',
    eaveShadow: true,
    quoins: false,
    seed,
  });

  // Recessed dark horizontal crossbow lookout / murder slits!
  for (let sx = hx0 + 2.0; sx < hx0 + hw - 2.0; sx += 4.2) {
    poly(
      ctx,
      [iso(sx, hy0 + hd + 0.05, z0 + h * 0.52), iso(sx + 2.0, hy0 + hd + 0.05, z0 + h * 0.52), iso(sx + 2.0, hy0 + hd + 0.05, z0 + h * 0.68), iso(sx, hy0 + hd + 0.05, z0 + h * 0.68)],
      '#1a120b'
    );
  }
  for (let sy = hy0 + 2.0; sy < hy0 + hd - 2.0; sy += 4.2) {
    poly(
      ctx,
      [iso(hx0 + hw + 0.05, sy, z0 + h * 0.52), iso(hx0 + hw + 0.05, sy + 2.0, z0 + h * 0.52), iso(hx0 + hw + 0.05, sy + 2.0, z0 + h * 0.68), iso(hx0 + hw + 0.05, sy, z0 + h * 0.68)],
      '#140e08'
    );
  }
}

// Sculpted Multi-Faceted Craggy Mountain Rock Outcrop (for Realistic Alpine Mines!)
export function drawRealisticRockMassif(ctx, ox = -3.0, oy = -2.5, scale = 1.0, seed = 301) {
  const P = (x, y, z) => iso(ox + x * scale, oy + y * scale, z * scale);

  // Key 3D crag vertices forming a natural irregular mountain ridge & cliff face (NOT a box!)
  const bW = P(-11.5, 4.5, 0);
  const bSWL = P(-8.8, 7.8, 0);
  const bSWM = P(-1.0, 8.2, 0);
  const bSWR = P(5.2, 7.0, 0);
  const bSE = P(8.6, 1.5, 0);
  const bE = P(7.8, -7.2, 0);
  const bN = P(-3.5, -10.0, 0);
  const bNW = P(-10.8, -4.5, 0);

  const mW = P(-10.2, 3.2, 9.5);
  const mSWL = P(-7.4, 6.6, 11.2);
  const mSWM = P(-0.8, 6.8, 12.0);
  const mSWR = P(4.2, 5.6, 10.6);
  const mSE = P(6.8, 0.8, 9.2);
  const mE = P(5.8, -5.8, 8.5);

  const peakMain = P(-2.8, -1.8, 22.5);
  const peakLeft = P(-7.8, 0.6, 17.8);
  const peakRight = P(2.6, -2.6, 18.4);

  // Back & Upper Crag Slopes (varied sunlit warm granite & cool slate-shadowed rock planes!)
  poly(ctx, [bNW, mW, peakLeft, bN], '#9c958b', 'rgba(48,44,38,0.45)', 0.7);
  poly(ctx, [bN, peakLeft, peakMain, peakRight, bE], '#878178', 'rgba(42,38,34,0.45)', 0.7);
  poly(ctx, [bW, bSWL, mSWL, mW], '#aba398', 'rgba(48,44,38,0.5)', 0.75);
  poly(ctx, [mW, mSWL, peakLeft], '#b8b0a4', 'rgba(48,44,38,0.45)', 0.75);

  // Main Sunlit SW Cliff Face (where the mine adit tunnel cuts into living stone!)
  poly(ctx, [bSWL, bSWM, mSWM, mSWL], '#9e968c', 'rgba(44,40,35,0.5)', 0.75);
  poly(ctx, [bSWM, bSWR, mSWR, mSWM], '#8f887e', 'rgba(44,40,35,0.5)', 0.75);
  poly(ctx, [mSWL, mSWM, peakMain, peakLeft], '#b0a89c', 'rgba(44,40,35,0.48)', 0.75);
  poly(ctx, [mSWM, mSWR, peakRight, peakMain], '#968f85', 'rgba(40,36,32,0.5)', 0.75);

  // Deeply Shaded SE Cliff Escarpment
  poly(ctx, [bSWR, bSE, mSE, mSWR], '#6e6860', 'rgba(32,28,24,0.58)', 0.75);
  poly(ctx, [bSE, bE, mE, mSE], '#59544d', 'rgba(28,24,20,0.6)', 0.75);
  poly(ctx, [mSWR, mSE, peakRight], '#78726a', 'rgba(32,28,24,0.55)', 0.75);
  poly(ctx, [mSE, mE, peakRight], '#615c55', 'rgba(28,24,20,0.55)', 0.75);

  // Natural Geological Strata Cracks, Rock Ledges & Sunlit Ridge Highlights!
  seg(ctx, peakLeft, peakMain, 'rgba(245, 238, 224, 0.55)', 1.4);
  seg(ctx, peakMain, mSWM, 'rgba(240, 232, 218, 0.38)', 1.1);
  seg(ctx, mSWL, mSWM, 'rgba(42, 36, 30, 0.52)', 1.2);
  seg(ctx, P(-6.5, 6.8, 6.2), P(3.2, 5.9, 5.6), 'rgba(38, 33, 28, 0.45)', 1.0);

  // Loose Talus Scree Boulders & Alpine Moss Tufts around Cliff Foot!
  for (const [bx, by, br, col] of [[-9.4, 6.8, 3.2, '#a39b90'], [5.8, 5.8, 3.6, '#7d776f'], [7.4, 2.2, 2.8, '#6b655e']]) {
    const bp = P(bx, by, 0.4);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(35,30,25,0.55)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(bp.x - br, bp.y + 1);
    ctx.lineTo(bp.x - br * 0.5, bp.y - br * 0.85);
    ctx.lineTo(bp.x + br * 0.6, bp.y - br * 0.7);
    ctx.lineTo(bp.x + br, bp.y + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  for (const [mx, my, mz] of [[-6.2, 5.5, 11.6], [1.2, 4.2, 11.4], [-3.8, -0.5, 18.2]]) {
    const mp = P(mx, my, mz);
    ctx.fillStyle = '#4e8038';
    ctx.beginPath();
    ctx.ellipse(mp.x, mp.y, 3.2, 1.4, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Authentic Medieval Domed Golden-Brown Thatched Hayrick around Center Pole!
export function drawConicalHayrick(ctx, cx, cy, z0, r = 3.0, h = 6.2) {
  const base = iso(cx, cy, z0);
  const top = iso(cx, cy, z0 + h);
  const rx = r * IX_X * 1.15;
  const ry = r * IX_Y * 1.15;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(18, 14, 8, 0.30)';
  ctx.beginPath(); ctx.ellipse(base.x + 1.5, base.y + 1.0, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2); ctx.fill();

  // Center wooden hay-pole tip sticking out the top!
  seg(ctx, top, { x: top.x, y: top.y - 4.2 }, '#5c3919', 2.0);

  // Domed haystack body with warm sun-bleached golden side & rich tawny-ochre shadow side
  const g = ctx.createLinearGradient(base.x - rx, 0, base.x + rx, 0);
  g.addColorStop(0, '#ebd078');
  g.addColorStop(0.45, '#cfa446');
  g.addColorStop(1, '#8c6620');
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(65, 44, 14, 0.55)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, rx, ry, 0, 0, Math.PI);
  ctx.quadraticCurveTo(base.x - rx * 0.95, (base.y + top.y) * 0.5, top.x, top.y);
  ctx.quadraticCurveTo(base.x + rx * 0.95, (base.y + top.y) * 0.5, base.x + rx, base.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Textured straw wisps
  for (let i = -3; i <= 3; i++) {
    const sx = base.x + (i / 3.5) * rx * 0.82;
    seg(ctx, { x: top.x + i * 0.5, y: top.y + 1.5 }, { x: sx, y: base.y + 1.2 }, i < 0 ? 'rgba(255,236,168,0.45)' : 'rgba(92,64,18,0.38)', 1.1);
  }
}
