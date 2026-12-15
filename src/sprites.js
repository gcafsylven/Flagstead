import {
  BUILDING_DEFS,
  FACTION,
  FACTION_INFO,
  GOODS,
  GOOD_INFO,
  MINERAL,
  MINERAL_INFO,
  OBJECT_TYPE,
  SITE_TYPE,
  SOLDIER_RANKS,
} from './constants.js';
import {
  drawIsometricBuilding,
  drawMonumentalConstruction,
  getIsometricBuildingThumbUrl,
} from './buildingArt.js?v=12';
import { drawDetailedSettler } from './humanArt.js?v=12';

// =========================================================================
// NATURAL WORLD OBJECTS (Trees, Granite, Wheat, Bushes, Prospecting Signs)
// =========================================================================

export function drawTree(ctx, wx, wy, type, stage, time, seed) {
  const scale = stage === 1 ? 0.42 : stage === 2 ? 0.72 : 1.0;

  // Sweeping traveling wind gust wave across the entire forest!
  const gustWave = Math.sin(time * 1.15 - wx * 0.011 - wy * 0.008);
  const flutter = Math.sin(time * 3.1 + seed * 1.7) * 0.45;
  const gustStrength = 0.65 + 0.55 * Math.sin(time * 0.48 - wx * 0.004);
  const sway = (gustWave * 3.4 + flutter * 1.4) * gustStrength * scale;

  ctx.save();
  ctx.translate(wx, wy);

  // Subtle shifting canopy shadow
  ctx.fillStyle = 'rgba(15, 25, 10, 0.28)';
  ctx.beginPath();
  ctx.ellipse(5 * scale + sway * 0.35, 2, 11.5 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (type === OBJECT_TYPE.TREE_PINE) {
    // Gently flexing trunk
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 4 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(sway * 0.12, -5 * scale, sway * 0.28, -11 * scale);
    ctx.stroke();

    const layers = [
      { y: -11, w: 13.5, h: 13, col: '#1f5429', lag: 0.45 },
      { y: -19, w: 11, h: 12.5, col: '#286b33', lag: 0.78 },
      { y: -26.5, w: 7.8, h: 10.5, col: '#388c43', lag: 1.15 },
    ];
    for (let k = 0; k < layers.length; k++) {
      const l = layers[k];
      const sw = sway * l.lag + Math.sin(time * 3.8 + seed + k) * 0.5 * scale;
      ctx.fillStyle = l.col;
      ctx.beginPath();
      ctx.moveTo(sw, (l.y - l.h) * scale);
      ctx.lineTo(-l.w * scale + sw * 0.32, l.y * scale);
      ctx.lineTo(l.w * scale + sw * 0.32, l.y * scale);
      ctx.closePath();
      ctx.fill();
    }
  } else if (type === OBJECT_TYPE.TREE_BIRCH) {
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 3.6 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(sway * 0.18, -7 * scale, sway * 0.42, -15 * scale);
    ctx.stroke();
    ctx.fillStyle = '#4a453f';
    ctx.fillRect(-1.4 * scale + sway * 0.14, -9 * scale, 2 * scale, 1.3 * scale);
    ctx.fillRect(0.2 * scale + sway * 0.08, -5 * scale, 1.8 * scale, 1.2 * scale);

    const puffs = [
      { x: -6.5, y: -17, r: 7.5, c: '#549635', lag: 0.85 },
      { x: 6.2, y: -16, r: 7.2, c: '#48852c', lag: 0.72 },
      { x: 0, y: -23.5, r: 8.8, c: '#72b846', lag: 1.1 },
      { x: -2.2, y: -20.5, r: 6.5, c: '#8fd457', lag: 1.0 },
    ];
    for (let k = 0; k < puffs.length; k++) {
      const p = puffs[k];
      const rustle = Math.sin(time * 4.2 + seed + k * 1.3) * 0.85 * scale;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x * scale + sway * p.lag + rustle, p.y * scale + Math.abs(sway) * 0.08, p.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === OBJECT_TYPE.TREE_CYPRESS) {
    // Tall slender Mediterranean cypress spire
    ctx.strokeStyle = '#52341d';
    ctx.lineWidth = 3.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(sway * 0.14, -7 * scale, sway * 0.3, -12 * scale);
    ctx.stroke();

    const tiers = [
      { y: -12, rx: 5.8, ry: 7.5, c: '#1c4a26', lag: 0.45 },
      { y: -21, rx: 5.0, ry: 8.5, c: '#245e30', lag: 0.78 },
      { y: -30, rx: 3.6, ry: 7.5, c: '#2f733b', lag: 1.08 },
      { y: -37, rx: 2.0, ry: 4.5, c: '#3d8a48', lag: 1.3 },
    ];
    for (const t of tiers) {
      ctx.fillStyle = t.c;
      ctx.beginPath();
      ctx.ellipse(sway * t.lag, t.y * scale, t.rx * scale, t.ry * scale, sway * 0.015, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === OBJECT_TYPE.TREE_PALM) {
    // Curved coastal / desert oasis date palm with swaying fronds & coconuts!
    const lean = (seed % 2 === 0 ? 1 : -1) * 5.5 * scale;
    const tipX = lean + sway * 1.05;
    const tipY = -27 * scale;
    ctx.strokeStyle = '#7c5733';
    ctx.lineWidth = 4.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(lean * 0.25 + sway * 0.35, -14 * scale, tipX, tipY);
    ctx.stroke();
    // Palm bark rings
    ctx.strokeStyle = '#573a1f';
    ctx.lineWidth = 1.0;
    for (let r = 0.2; r <= 0.85; r += 0.16) {
      const rx = lean * r * r + sway * r * 0.7;
      const ry = -27 * r * scale;
      ctx.beginPath(); ctx.moveTo(rx - 2 * scale, ry); ctx.lineTo(rx + 2 * scale, ry); ctx.stroke();
    }
    // Cluster of coconuts under crown
    ctx.fillStyle = '#5c3818';
    ctx.beginPath();
    ctx.arc(tipX - 1.5 * scale, tipY + 2 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.arc(tipX + 1.8 * scale, tipY + 2.2 * scale, 1.7 * scale, 0, Math.PI * 2);
    ctx.fill();
    // 6 graceful arched palm fronds
    const fronds = [-2.55, -2.0, -1.25, -0.5, 0.15, 0.65];
    for (let k = 0; k < fronds.length; k++) {
      const ang = fronds[k] + Math.sin(time * 2.8 + seed + k) * 0.08 + sway * 0.025;
      const len = (11.5 + (k % 2) * 2.5) * scale;
      const mx = tipX + Math.cos(ang) * len * 0.58;
      const my = tipY + Math.sin(ang) * len * 0.42 - 2.2 * scale;
      const ex = tipX + Math.cos(ang) * len;
      const ey = tipY + Math.sin(ang) * len * 0.52 + 3.2 * scale;
      ctx.strokeStyle = k % 2 === 0 ? '#3e8a38' : '#58a844';
      ctx.lineWidth = 2.8 * scale;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
    }
  } else if (type === OBJECT_TYPE.TREE_AUTUMN) {
    // Golden highland beech / maple in warm amber, russet & gold foliage!
    ctx.strokeStyle = '#573720';
    ctx.lineWidth = 4.8 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(sway * 0.15, -6.5 * scale, sway * 0.35, -14 * scale);
    ctx.stroke();
    const pal = seed % 2 === 0
      ? ['#9c3f1c', '#b8501e', '#d67c22', '#f0b238']
      : ['#873422', '#a84426', '#cc6b23', '#e89d2e'];
    const puffs = [
      { x: -7.5, y: -16, r: 8.6, c: pal[0], lag: 0.82 },
      { x: 7.2, y: -15, r: 8.3, c: pal[1], lag: 0.74 },
      { x: 0, y: -22.5, r: 9.6, c: pal[2], lag: 1.08 },
      { x: -2.8, y: -20.8, r: 7.0, c: pal[3], lag: 1.0 },
    ];
    for (let k = 0; k < puffs.length; k++) {
      const p = puffs[k];
      const rustle = Math.sin(time * 3.8 + seed + k * 1.4) * 0.8 * scale;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x * scale + sway * p.lag + rustle, p.y * scale + Math.abs(sway) * 0.06, p.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Classic Oak flexing & rustling in the wind!
    ctx.strokeStyle = '#633e22';
    ctx.lineWidth = 5 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(sway * 0.15, -6.5 * scale, sway * 0.35, -14 * scale);
    ctx.stroke();

    const puffs = [
      { x: -7.5, y: -16, r: 8.8, c: '#296324', lag: 0.82 },
      { x: 7.2, y: -15, r: 8.6, c: '#23571e', lag: 0.74 },
      { x: 0, y: -22.5, r: 9.8, c: '#387d2e', lag: 1.08 },
      { x: -3, y: -20.5, r: 7.2, c: '#51a340', lag: 1.0 },
    ];
    for (let k = 0; k < puffs.length; k++) {
      const p = puffs[k];
      const rustle = Math.sin(time * 3.7 + seed + k * 1.5) * 0.8 * scale;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x * scale + sway * p.lag + rustle, p.y * scale + Math.abs(sway) * 0.06, p.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Occasional drifting sunlit leaf blown off mature trees during strong gusts!
  if (stage >= 3 && (seed % 5 === 0) && type !== OBJECT_TYPE.TREE_PALM) {
    const leafT = (time * 0.38 + seed * 0.73) % 1;
    if (leafT < 0.75) {
      const lx = (leafT * 24 - 4) + Math.sin(leafT * 10 + seed) * 3;
      const ly = -22 + leafT * 24 + Math.cos(leafT * 8) * 2;
      ctx.fillStyle =
        type === OBJECT_TYPE.TREE_AUTUMN
          ? 'rgba(236, 138, 42, 0.9)'
          : type === OBJECT_TYPE.TREE_BIRCH
            ? 'rgba(185, 224, 92, 0.85)'
            : 'rgba(116, 178, 72, 0.82)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 1.8, 1.0, leafT * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawGranite(ctx, wx, wy, stage) {
  const s = 0.45 + (stage / 6) * 0.65;
  ctx.save();
  ctx.translate(wx, wy);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(2, 2, 13 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#7e878f';
  ctx.beginPath();
  ctx.moveTo(-12 * s, 2);
  ctx.lineTo(-9 * s, -10 * s);
  ctx.lineTo(0, -14 * s);
  ctx.lineTo(10 * s, -9 * s);
  ctx.lineTo(12 * s, 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#adb6bd';
  ctx.beginPath();
  ctx.moveTo(-11 * s, 1);
  ctx.lineTo(-9 * s, -10 * s);
  ctx.lineTo(0, -14 * s);
  ctx.lineTo(2 * s, -4 * s);
  ctx.closePath();
  ctx.fill();

  if (stage >= 3) {
    ctx.fillStyle = '#929ba3';
    ctx.beginPath();
    ctx.moveTo(4 * s, 4);
    ctx.lineTo(7 * s, -4 * s);
    ctx.lineTo(14 * s, -2 * s);
    ctx.lineTo(15 * s, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Large, lush, multi-stage tilled-furrow crop field (unbuildable once created!)
export function drawWheat(ctx, wx, wy, stage, time, seed = 0) {
  const windWave = Math.sin(time * 1.85 - wx * 0.018 - wy * 0.012);
  const gust = windWave * 2.9 + Math.sin(time * 3.6 + seed) * 0.7;

  ctx.save();
  ctx.translate(wx, wy + 2);

  // Broad, rich isometric tilled-soil plot (~52x26px) that joins seamlessly with adjacent farm plots!
  const soilGrad = ctx.createRadialGradient(-4, -2, 3, 0, 0, 27);
  soilGrad.addColorStop(0, '#785734');
  soilGrad.addColorStop(0.72, '#5c4023');
  soilGrad.addColorStop(1, 'rgba(72, 50, 28, 0.78)');
  ctx.fillStyle = soilGrad;
  ctx.beginPath();
  ctx.moveTo(0, -13.5);
  ctx.quadraticCurveTo(18, -11, 26.5, 0);
  ctx.quadraticCurveTo(18, 11, 0, 13.5);
  ctx.quadraticCurveTo(-18, 11, -26.5, 0);
  ctx.quadraticCurveTo(-18, -11, 0, -13.5);
  ctx.closePath();
  ctx.fill();

  // Carved diagonal plowed furrows across the soil bed
  ctx.strokeStyle = 'rgba(42, 26, 12, 0.55)';
  ctx.lineWidth = 1.45;
  for (let row = -3; row <= 3; row++) {
    const ry = row * 3.2;
    const hw = Math.max(8, 23 - Math.abs(row) * 4.2);
    ctx.beginPath();
    ctx.moveTo(-hw, ry + 1.4);
    ctx.lineTo(hw, ry - 1.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(138, 104, 64, 0.35)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-hw + 1, ry + 0.3);
    ctx.lineTo(hw - 1, ry - 2.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(42, 26, 12, 0.55)';
    ctx.lineWidth = 1.45;
  }

  if (stage === 0) {
    // Stage 0: Recently harvested fallow furrows with warm golden cut stubble!
    ctx.strokeStyle = '#bfa052';
    ctx.lineWidth = 1.2;
    for (let row = -2; row <= 2; row++) {
      const ry = row * 3.6;
      const hw = Math.max(6, 18 - Math.abs(row) * 4.4);
      for (let sx = -hw; sx <= hw; sx += 5.2) {
        const py = ry - (sx / 24) * 1.3;
        ctx.beginPath();
        ctx.moveTo(sx, py);
        ctx.lineTo(sx + 0.8, py - 2.6);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // Stage 1: Emerald sprouts | Stage 2: Knee-high green-gold grain | Stage 3: Tall billowing golden wheat!
  const stalkH = stage === 1 ? 6.2 : stage === 2 ? 12.0 : 17.5;
  const stalkBase = stage === 1 ? '#3b7a29' : stage === 2 ? '#788f28' : '#b8841e';
  const stalkMid = stage === 1 ? '#5db33b' : stage === 2 ? '#a9b533' : '#e0ab2b';
  const earCol = stage === 2 ? '#d9db58' : '#f7cf48';
  const earTip = stage === 2 ? '#eef089' : '#fff39e';
  const swayAmt = gust * (stage === 1 ? 0.32 : stage === 2 ? 0.72 : 1.15);

  for (let row = -3; row <= 3; row++) {
    const ry = row * 3.1;
    const hw = Math.max(7, 21.5 - Math.abs(row) * 4.1);
    const stepX = stage === 3 ? 3.4 : 4.1;
    for (let sx = -hw; sx <= hw; sx += stepX) {
      const jitter = Math.sin(sx * 1.7 + row * 3.1 + seed) * 1.25;
      const bx = sx + jitter;
      const by = ry - (sx / 24) * 1.2 + Math.cos(sx * 2.1 + seed) * 0.6;
      const h = stalkH + Math.sin(sx * 0.9 + row * 2.3 + seed) * (stage === 3 ? 2.4 : 1.1);
      const localSway = swayAmt + Math.sin(time * 2.8 + bx * 0.14 + row) * (stage * 0.35);

      // Base shadowed stalk
      ctx.strokeStyle = (row + Math.round(sx)) % 2 === 0 ? stalkBase : stalkMid;
      ctx.lineWidth = stage === 3 ? 1.55 : 1.35;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + localSway * 0.45, by - h * 0.55, bx + localSway, by - h);
      ctx.stroke();

      // Plump golden wheat ears bending gently at the top!
      if (stage >= 2) {
        const tx = bx + localSway;
        const ty = by - h;
        const bend = Math.atan2(localSway * 0.45, h) + 0.15;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(bend);
        ctx.fillStyle = earCol;
        ctx.beginPath();
        ctx.ellipse(0, -1.5, stage === 3 ? 1.85 : 1.3, stage === 3 ? 3.7 : 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        if (stage === 3) {
          ctx.fillStyle = earTip;
          ctx.beginPath();
          ctx.ellipse(-0.3, -2.5, 0.95, 1.9, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Charming scarlet poppies & blue cornflowers peeking along ripe field borders!
  if (stage === 3) {
    const fl = [
      { x: -13, y: 5, c: '#e33b32' },
      { x: 11, y: 4, c: '#3f7ee6' },
      { x: -2, y: 8.5, c: '#e8483c' },
    ];
    for (let k = 0; k < fl.length; k++) {
      if ((seed + k) % 2 === 0) {
        ctx.fillStyle = fl[k].c;
        ctx.beginPath();
        ctx.arc(fl[k].x + swayAmt * 0.4, fl[k].y - 5.5, 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Visible animated ocean / lake fish shoals showing whether waters still hold fish!
export function drawWaterFish(ctx, wx, wy, amount, time, seed = 0) {
  if (amount <= 0) return;
  ctx.save();
  ctx.translate(wx, wy);

  // Subtle shimmering water ripple ring signaling fish below
  const rip1 = (time * 0.55 + seed * 0.37) % 1;
  ctx.strokeStyle = `rgba(215, 246, 255, ${(1 - rip1) * 0.52})`;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.ellipse(0, 0, 4 + rip1 * 11, 2 + rip1 * 5.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (amount >= 8) {
    const rip2 = (time * 0.55 + seed * 0.37 + 0.5) % 1;
    ctx.strokeStyle = `rgba(195, 238, 255, ${(1 - rip2) * 0.38})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(3, -1, 3 + rip2 * 9, 1.5 + rip2 * 4.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 1 to 3 circling / darting silver-blue fish silhouettes!
  const fishCount = amount >= 11 ? 3 : amount >= 5 ? 2 : 1;
  for (let k = 0; k < fishCount; k++) {
    const ang = time * (1.2 + k * 0.25) + seed * 1.9 + k * 2.15;
    const rx = 7.5 + k * 2.2;
    const ry = 3.4 + k * 0.9;
    const fx = Math.cos(ang) * rx;
    const fy = Math.sin(ang) * ry;
    const vx = -Math.sin(ang);
    const vy = Math.cos(ang) * 0.45;
    const heading = Math.atan2(vy, vx);
    const leap = Math.max(0, Math.sin(time * 2.1 + seed + k * 3.1) - 0.84) * 28;

    ctx.save();
    ctx.translate(fx, fy - leap);
    ctx.rotate(heading);
    ctx.fillStyle = leap > 0.8 ? '#dff4ff' : 'rgba(28, 78, 118, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.6, 1.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail fin
    ctx.beginPath();
    ctx.moveTo(-3.2, 0);
    ctx.lineTo(-5.4, -1.6);
    ctx.lineTo(-5.4, 1.6);
    ctx.closePath();
    ctx.fill();
    if (leap > 0.8) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0.2, -0.8, 1.8, 0.6);
    }
    ctx.restore();
  }
  ctx.restore();
}

// Scenic natural landmarks: animal bones, mushrooms, wildflowers, reeds, cacti, fallen logs, fieldstones!
export function drawNatureDecor(ctx, wx, wy, obj, time, seed = 0) {
  ctx.save();
  ctx.translate(wx, wy);

  if (obj === OBJECT_TYPE.BONES) {
    // Sun-bleached animal skull with horns & curved ribcage arches
    ctx.fillStyle = 'rgba(40, 28, 14, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    // Ribcage spine & arcs
    ctx.strokeStyle = '#e8dfc9';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(1, -1); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let r = -6; r <= -1; r += 2.3) {
      ctx.beginPath();
      ctx.arc(r, 0.5, 3.1, Math.PI * 1.1, Math.PI * 1.95);
      ctx.stroke();
    }
    // Bleached skull & curved horns
    ctx.fillStyle = '#f2ead6';
    ctx.strokeStyle = '#8c7e65';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(5, -1, 3.4, 2.3, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4f4434';
    ctx.beginPath(); ctx.arc(4.6, -1.3, 0.75, 0, Math.PI * 2); ctx.arc(6.6, -0.7, 0.65, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#dfd4ba';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(3.8, -2.8); ctx.quadraticCurveTo(1.8, -6.5, 4.5, -7.2);
    ctx.moveTo(6.0, -2.5); ctx.quadraticCurveTo(8.5, -5.8, 10.2, -4.4);
    ctx.stroke();
  } else if (obj === OBJECT_TYPE.MUSHROOMS) {
    // Charming woodland / swamp cluster of red-capped spotted toadstools & honey caps
    const caps = [
      { x: -4.2, y: 0, h: 4.5, r: 3.1, c: '#d9382e', spots: true },
      { x: 2.2, y: 1.5, h: 5.8, r: 3.8, c: seed % 2 === 0 ? '#cc342b' : '#cf8c3c', spots: seed % 2 === 0 },
      { x: -0.5, y: 2.6, h: 3.2, r: 2.2, c: '#e09b42', spots: false },
    ];
    for (const m of caps) {
      ctx.fillStyle = 'rgba(15, 22, 10, 0.22)';
      ctx.beginPath(); ctx.ellipse(m.x, m.y + 1, m.r * 0.9, 1.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#efe5cf';
      ctx.fillRect(m.x - 1.0, m.y - m.h, 2.0, m.h + 0.6);
      ctx.fillStyle = m.c;
      ctx.strokeStyle = '#5c2018';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(m.x, m.y - m.h, m.r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (m.spots) {
        ctx.fillStyle = '#fff9eb';
        ctx.beginPath();
        ctx.arc(m.x - m.r * 0.4, m.y - m.h - m.r * 0.45, 0.7, 0, Math.PI * 2);
        ctx.arc(m.x + m.r * 0.3, m.y - m.h - m.r * 0.55, 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (obj === OBJECT_TYPE.FLOWERS) {
    // Lively meadow wildflower cluster swaying gently
    const sw = Math.sin(time * 2.4 + seed) * 1.1;
    const palette = ['#ffdf4a', '#ffffff', '#f06256', '#8cb8ff', '#e88cf2'];
    for (let k = 0; k < 5; k++) {
      const fx = Math.cos(k * 1.35 + seed) * 6.5;
      const fy = Math.sin(k * 1.35 + seed) * 3.1;
      ctx.strokeStyle = '#3d7a2b';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(fx, fy + 1); ctx.lineTo(fx + sw * 0.6, fy - 3.6); ctx.stroke();
      ctx.fillStyle = palette[(seed + k) % palette.length];
      ctx.beginPath(); ctx.arc(fx + sw * 0.6, fy - 4.0, 1.75, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe56b';
      ctx.beginPath(); ctx.arc(fx + sw * 0.6, fy - 4.0, 0.65, 0, Math.PI * 2); ctx.fill();
    }
  } else if (obj === OBJECT_TYPE.REEDS) {
    // Swaying marsh reeds & velvety cattails
    const sw = Math.sin(time * 2.0 + seed) * 2.2;
    for (let k = -2; k <= 2; k++) {
      const rx = k * 2.6;
      const h = 9 + ((k * k + seed) % 4) * 1.6;
      ctx.strokeStyle = k % 2 === 0 ? '#467031' : '#5e8c3d';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(rx, 2);
      ctx.quadraticCurveTo(rx + sw * 0.4, 2 - h * 0.5, rx + sw, 2 - h);
      ctx.stroke();
      if (k === -1 || k === 1) {
        ctx.strokeStyle = '#5c3318';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx + sw * 0.78, 2 - h * 0.72);
        ctx.lineTo(rx + sw * 0.95, 2 - h * 0.94);
        ctx.stroke();
      }
    }
  } else if (obj === OBJECT_TYPE.CACTUS) {
    // Ribbed desert saguaro cactus with side arms & tiny pink crown bloom
    ctx.fillStyle = 'rgba(40, 26, 12, 0.22)';
    ctx.beginPath(); ctx.ellipse(2, 2, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2d6b34';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(0, -15); ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(-5.2, -7); ctx.lineTo(-5.2, -12.5);
    ctx.moveTo(0, -9.5); ctx.lineTo(4.8, -9.5); ctx.lineTo(4.8, -14);
    ctx.stroke();
    // Sunlit rib highlight
    ctx.strokeStyle = '#59a653';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(-1, -14.5); ctx.stroke();
    if (seed % 2 === 0) {
      ctx.fillStyle = '#ff6b93';
      ctx.beginPath(); ctx.arc(0, -16.8, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (obj === OBJECT_TYPE.FALLEN_LOG) {
    // Weathered mossy fallen woodland trunk with shelf fungi
    ctx.fillStyle = 'rgba(15, 22, 10, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 2.5, 11.5, 3.6, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(-0.18);
    ctx.fillStyle = '#6b4528';
    ctx.strokeStyle = '#38210f';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.roundRect(-10, -2.5, 19, 5.2, 2); ctx.fill(); ctx.stroke();
    // Hollow cut end
    ctx.fillStyle = '#c49864';
    ctx.beginPath(); ctx.ellipse(9, 0.1, 1.9, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Moss patches + tiny woodland mushroom
    ctx.fillStyle = '#589438';
    ctx.beginPath(); ctx.ellipse(-4, -2.2, 4.2, 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0a94f';
    ctx.beginPath(); ctx.arc(2.5, -2.8, 1.5, Math.PI, 0); ctx.fill();
    ctx.restore();
  } else if (obj === OBJECT_TYPE.PEBBLES) {
    if (seed % 5 === 0) {
      // Romantic weathered ancient Roman broken fluted marble pillar!
      ctx.fillStyle = 'rgba(20, 22, 16, 0.25)';
      ctx.beginPath(); ctx.ellipse(2, 2, 7.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d4ccb8';
      ctx.strokeStyle = '#6e6656';
      ctx.lineWidth = 0.85;
      ctx.fillRect(-3.8, -11, 7.6, 12);
      ctx.strokeRect(-3.8, -11, 7.6, 12);
      ctx.fillStyle = '#ebe4d3';
      ctx.beginPath(); ctx.ellipse(0, -11, 3.9, 1.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#bfb6a2';
      ctx.fillRect(-5.2, -0.5, 10.4, 2.6);
      ctx.strokeRect(-5.2, -0.5, 10.4, 2.6);
    } else {
      // Cluster of weathered fieldstones
      ctx.fillStyle = '#8b9296';
      ctx.strokeStyle = '#474c4f';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(-3, 0.5, 4.0, 2.4, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#adb5ba';
      ctx.beginPath(); ctx.ellipse(2.8, 1.2, 3.1, 1.9, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#747b80';
      ctx.beginPath(); ctx.ellipse(0.2, -1.3, 2.3, 1.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (obj === OBJECT_TYPE.RUINS) {
    // Moss-draped ancient Roman stone archway ruin!
    ctx.fillStyle = 'rgba(18, 22, 12, 0.28)';
    ctx.beginPath(); ctx.ellipse(1, 2.5, 13, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfc7b4';
    ctx.strokeStyle = '#635c4e';
    ctx.lineWidth = 0.9;
    // Left & right weathered stone piers
    ctx.fillRect(-9, -12, 4.4, 13.5); ctx.strokeRect(-9, -12, 4.4, 13.5);
    ctx.fillRect(4.6, -9.5, 4.4, 11.0); ctx.strokeRect(4.6, -9.5, 4.4, 11.0);
    // Cracked Roman arch lintel spanning between piers
    ctx.beginPath();
    ctx.moveTo(-10, -12);
    ctx.quadraticCurveTo(0, -18.5, 9.6, -9.5);
    ctx.lineTo(5.2, -9.5);
    ctx.quadraticCurveTo(0, -13.5, -5.2, -12);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Fallen stone block & hanging emerald ivy
    ctx.fillStyle = '#bab29f';
    ctx.fillRect(9.8, -1.5, 3.8, 2.8); ctx.strokeRect(9.8, -1.5, 3.8, 2.8);
    ctx.fillStyle = '#488235';
    ctx.beginPath();
    ctx.arc(-6.8, -12.5, 2.6, 0, Math.PI * 2);
    ctx.arc(-4.2, -14.2, 2.0, 0, Math.PI * 2);
    ctx.arc(6.5, -9.8, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (obj === OBJECT_TYPE.BERRIES) {
    // Lush woodland berry bramble dotted with crimson or indigo berries!
    ctx.fillStyle = 'rgba(15, 22, 10, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 1.5, 8, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a5e25';
    ctx.beginPath(); ctx.arc(-4, -2.2, 4.4, 0, Math.PI * 2); ctx.arc(4, -1.8, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3e8234';
    ctx.beginPath(); ctx.arc(0, -4.4, 4.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = seed % 2 === 0 ? '#e63946' : '#4a6fe3';
    for (const [bx, by] of [[-4.2, -3.0], [-1.2, -5.8], [2.4, -4.6], [4.5, -2.0], [0.4, -2.4]]) {
      ctx.beginPath(); ctx.arc(bx, by, 1.25, 0, Math.PI * 2); ctx.fill();
    }
  } else if (obj === OBJECT_TYPE.STUMP) {
    // Weathered mossy tree stump with growth rings & tiny toadstool
    ctx.fillStyle = 'rgba(15, 22, 10, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 2, 7.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e4727';
    ctx.strokeStyle = '#38210f';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-6, 1.5); ctx.lineTo(-4.6, -5.2); ctx.lineTo(4.6, -5.2); ctx.lineTo(6.2, 1.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d4a66e';
    ctx.beginPath(); ctx.ellipse(0, -5.2, 4.7, 2.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8f6033'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.ellipse(0, -5.2, 2.4, 1.0, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#538f35';
    ctx.beginPath(); ctx.arc(-4.8, 0.6, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (obj === OBJECT_TYPE.FERNS) {
    // Lush unfurling woodland fern fronds swaying gently!
    const sw = Math.sin(time * 2.2 + seed) * 1.4;
    for (let k = -2; k <= 2; k++) {
      const ang = -Math.PI * 0.5 + k * 0.44 + sw * 0.04;
      const len = 8.5 - Math.abs(k) * 1.0;
      ctx.strokeStyle = k % 2 === 0 ? '#32782c' : '#4da13f';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(Math.cos(ang) * len * 0.5, 1 + Math.sin(ang) * len * 0.65, Math.cos(ang) * len + sw * 0.5, 1 + Math.sin(ang) * len * 0.55);
      ctx.stroke();
    }
  } else if (obj === OBJECT_TYPE.LILYPADS) {
    // Floating emerald water lily pads & pink/white lotus blossom on calm coves!
    const bob = Math.sin(time * 1.8 + seed) * 0.8;
    for (const [lx, ly, r, gap] of [[-4.5, 0.5, 4.0, 0.4], [3.5, 1.5, 3.4, 2.5], [0.5, -2.5, 3.0, 4.8]]) {
      ctx.fillStyle = '#3b8c40';
      ctx.strokeStyle = '#1e5222';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(lx, ly + bob);
      ctx.arc(lx, ly + bob, r, gap, gap + Math.PI * 1.82);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    // Delicate pink / ivory water-lily flower
    ctx.fillStyle = seed % 2 === 0 ? '#ffb3c9' : '#fff9e6';
    ctx.beginPath(); ctx.arc(-4.2, -0.4 + bob, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe052';
    ctx.beginPath(); ctx.arc(-4.2, -0.4 + bob, 0.7, 0, Math.PI * 2); ctx.fill();
  } else if (obj === OBJECT_TYPE.DRIFTWOOD) {
    // Sun-bleached coastal driftwood log & tiny sea shells on sandy shores
    ctx.fillStyle = 'rgba(40, 32, 18, 0.2)';
    ctx.beginPath(); ctx.ellipse(0, 2, 10, 3, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9beaa';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8.5, 0.5); ctx.quadraticCurveTo(0, -1.8, 8.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#a39782';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(1.5, -0.6); ctx.lineTo(5.8, -3.8); ctx.stroke();
    // Tiny pink & cream seashells
    ctx.fillStyle = '#f7e5dc';
    ctx.beginPath(); ctx.arc(-5, 3.2, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c2b3';
    ctx.beginPath(); ctx.arc(4.2, 3.5, 1.2, 0, Math.PI * 2); ctx.fill();
  } else if (obj === OBJECT_TYPE.CAIRN) {
    // Alpine stacked stone trail cairn!
    ctx.fillStyle = 'rgba(18, 22, 26, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 2, 6.5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    const stones = [
      { y: 0, rx: 5.2, ry: 2.5, c: '#8c949c' },
      { y: -3.2, rx: 4.0, ry: 2.0, c: '#a4adb5' },
      { y: -5.8, rx: 2.8, ry: 1.5, c: '#bcc4cc' },
      { y: -7.8, rx: 1.8, ry: 1.1, c: '#dce3e8' },
    ];
    for (const st of stones) {
      ctx.fillStyle = st.c; ctx.strokeStyle = '#474e54'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(0, st.y, st.rx, st.ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (obj === OBJECT_TYPE.MILESTONE) {
    // Ancient weathered Roman carved stone milestone plinth
    ctx.fillStyle = 'rgba(20, 22, 14, 0.24)';
    ctx.beginPath(); ctx.ellipse(1, 2, 5.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d6cebc'; ctx.strokeStyle = '#635c4d'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.roundRect(-3.2, -11.5, 6.4, 12.5, [3, 3, 0, 0]); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#7d7463'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-1.8, -7.8); ctx.lineTo(1.8, -7.8); ctx.moveTo(-1.4, -5.8); ctx.lineTo(1.4, -5.8); ctx.stroke();
    ctx.fillStyle = '#4b8536';
    ctx.beginPath(); ctx.arc(-2.6, 0.6, 1.7, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}

export function drawBush(ctx, wx, wy) {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.fillStyle = '#2f6b29';
  ctx.beginPath();
  ctx.arc(-3, -2, 4.5, 0, Math.PI * 2);
  ctx.arc(3, -1, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#478f3b';
  ctx.arc(0, -4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 3-Tier Mineral Prospecting Signs (Small = 1 gem, Medium = 2 gems, Rich Motherlode = 3 gems + golden crown!)
export function drawProspectSign(ctx, wx, wy, mineral, size) {
  ctx.save();
  ctx.translate(wx, wy);
  const tier = Math.max(1, Math.min(3, size || 1));
  const postH = mineral === 99 ? 13 : 13 + tier * 2.5;

  ctx.strokeStyle = '#573a1e';
  ctx.lineWidth = tier === 3 ? 2.4 : 2.0;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, -postH);
  ctx.stroke();

  if (mineral === 99) {
    ctx.fillStyle = '#857d73';
    ctx.beginPath();
    ctx.arc(0, -postH, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#332f2a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.2, -postH - 2.2);
    ctx.lineTo(2.2, -postH + 2.2);
    ctx.moveTo(2.2, -postH - 2.2);
    ctx.lineTo(-2.2, -postH + 2.2);
    ctx.stroke();
  } else {
    const info = MINERAL_INFO[mineral] || MINERAL_INFO[MINERAL.NONE];
    const r = 4.6 + tier * 1.9;
    ctx.fillStyle = tier === 3 ? '#fff6d1' : '#f5ebd1';
    ctx.strokeStyle = tier === 3 ? '#c98d14' : tier === 2 ? '#785422' : '#574a38';
    ctx.lineWidth = tier === 3 ? 1.9 : 1.4;
    ctx.beginPath();
    ctx.arc(0, -postH, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw 1, 2, or 3 distinct mineral nuggets inside the sign matching the 3 richness tiers!
    ctx.fillStyle = info.color;
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.45)';
    ctx.lineWidth = 0.7;
    const spots =
      tier === 1
        ? [[0, 0, 2.5]]
        : tier === 2
          ? [[-2.6, 0.5, 2.3], [2.6, -0.5, 2.3]]
          : [[0, -2.9, 2.4], [-3.0, 2.1, 2.4], [3.0, 2.1, 2.4]];
    for (const [sx, sy, sr] of spots) {
      ctx.beginPath();
      ctx.arc(sx, -postH + sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Extra gleaming golden star pips above Medium (★★) & Rich (★★★) signs!
    if (tier >= 2) {
      ctx.fillStyle = tier === 3 ? '#ffe852' : '#f5cf6e';
      ctx.strokeStyle = '#694608';
      ctx.lineWidth = 0.6;
      const starXs = tier === 3 ? [-4.2, 0, 4.2] : [-2.4, 2.4];
      for (const sx of starXs) {
        ctx.beginPath();
        ctx.arc(sx, -postH - r - 2.2, 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// =========================================================================
// DISTINCT IN-WORLD RESOURCE BUNDLES (on flags & carried by settlers!)
// =========================================================================

export function drawGoodIcon(ctx, x, y, goodType, scale = 1) {
  const info = GOOD_INFO[goodType];
  if (!info) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (goodType) {
    case GOODS.WOOD:
      ctx.fillStyle = '#754621';
      ctx.strokeStyle = '#361e0c';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-4.5, -2.5, 8, 3.6);
      ctx.strokeRect(-4.5, -2.5, 8, 3.6);
      ctx.fillStyle = '#dba86e';
      ctx.beginPath();
      ctx.ellipse(3.5, -0.7, 1.3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case GOODS.PLANK:
      ctx.fillStyle = '#e0a553';
      ctx.strokeStyle = '#543312';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-4.5, -3.2, 9, 2);
      ctx.strokeRect(-4.5, -3.2, 9, 2);
      ctx.fillStyle = '#f2c77c';
      ctx.fillRect(-4.5, -1, 9, 2);
      ctx.strokeRect(-4.5, -1, 9, 2);
      break;
    case GOODS.STONE:
      ctx.fillStyle = '#8d969e';
      ctx.strokeStyle = '#33383d';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-4, 1); ctx.lineTo(-3, -3.2); ctx.lineTo(1.5, -4); ctx.lineTo(4.2, -1); ctx.lineTo(3.5, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c4cdd4';
      ctx.beginPath();
      ctx.moveTo(-3, -3.2); ctx.lineTo(1.5, -4); ctx.lineTo(1, -1); ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
      break;
    case GOODS.GRAIN:
      ctx.fillStyle = '#f2ca44';
      ctx.strokeStyle = '#856010';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -1.5, 3.8, 2.5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b83d28';
      ctx.fillRect(-1, -3, 2, 3.2);
      break;
    case GOODS.FLOUR:
      ctx.fillStyle = '#f5efe0';
      ctx.strokeStyle = '#6e604a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -1, 3.4, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#a86d32';
      ctx.beginPath();
      ctx.moveTo(-2, -3.5); ctx.lineTo(2, -3.5);
      ctx.stroke();
      break;
    case GOODS.WATER:
      ctx.fillStyle = '#2e97eb';
      ctx.strokeStyle = '#12426b';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -4.8);
      ctx.quadraticCurveTo(3.8, -0.5, 2.8, 1.2);
      ctx.arc(0, 0.5, 2.8, 0.2, Math.PI - 0.2);
      ctx.quadraticCurveTo(-3.8, -0.5, 0, -4.8);
      ctx.fill();
      ctx.stroke();
      break;
    case GOODS.BREAD:
      ctx.fillStyle = '#d18232';
      ctx.strokeStyle = '#5c320d';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -0.8, 4.3, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2b161';
      ctx.beginPath();
      ctx.ellipse(-0.5, -1.6, 2.6, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case GOODS.FISH:
      ctx.fillStyle = '#6bb6de';
      ctx.strokeStyle = '#1e4a63';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(-0.6, -1, 3.6, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2.8, -1); ctx.lineTo(5, -2.8); ctx.lineTo(5, 0.8); ctx.closePath();
      ctx.fill();
      break;
    case GOODS.PIG:
      ctx.fillStyle = '#f2a2ab';
      ctx.strokeStyle = '#753942';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -1, 3.8, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case GOODS.MEAL:
      ctx.fillStyle = '#d9cbb0';
      ctx.strokeStyle = '#574630';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.ellipse(0, 0.2, 4.4, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bd4c1e';
      ctx.strokeStyle = '#4d1c08';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(0, -1.2, 3.3, 2.0, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-1.2, -3.4); ctx.lineTo(-0.6, -5.0);
      ctx.moveTo(1.2, -3.5); ctx.lineTo(1.8, -5.1);
      ctx.stroke();
      break;
    case GOODS.MEAT:
      ctx.fillStyle = '#bf3737';
      ctx.strokeStyle = '#4d1313';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(-0.8, -1.2, 3.4, 2.4, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#f5eedc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2, 0); ctx.lineTo(4.2, 1.4);
      ctx.stroke();
      break;
    case GOODS.COAL:
      ctx.fillStyle = '#25282e';
      ctx.strokeStyle = '#0e1012';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-3.6, 1); ctx.lineTo(-2.5, -3.5); ctx.lineTo(2, -3.8); ctx.lineTo(3.8, -0.5); ctx.lineTo(2.4, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#565d69';
      ctx.fillRect(-1.5, -2.6, 2.2, 1.4);
      break;
    case GOODS.IRON_ORE:
    case GOODS.GOLD_ORE:
      ctx.fillStyle = '#69625b';
      ctx.strokeStyle = '#292521';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, -1, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = goodType === GOODS.GOLD_ORE ? '#ffd433' : '#d17347';
      ctx.fillRect(-2, -2.5, 2, 2);
      ctx.fillRect(0.6, -1.2, 2, 1.8);
      break;
    case GOODS.IRON:
      ctx.fillStyle = '#8b99a8';
      ctx.strokeStyle = '#2e3640';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-4.2, 1); ctx.lineTo(-2.8, -2.8); ctx.lineTo(2.8, -2.8); ctx.lineTo(4.2, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4e2f0';
      ctx.fillRect(-2.2, -2.2, 4.4, 1.1);
      break;
    case GOODS.GOLD:
      ctx.fillStyle = '#e0a414';
      ctx.strokeStyle = '#634305';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, -1.2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff080';
      ctx.beginPath();
      ctx.arc(-0.8, -2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case GOODS.SWORD:
      ctx.strokeStyle = '#e3f0fc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.2, 1.2); ctx.lineTo(3.5, -4.5);
      ctx.stroke();
      ctx.strokeStyle = '#e0a926';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-2.5, -1.2); ctx.lineTo(0, 1.2);
      ctx.stroke();
      break;
    case GOODS.SHIELD:
      ctx.fillStyle = '#2d78e0';
      ctx.strokeStyle = '#ffd230';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-3, -4); ctx.lineTo(3, -4); ctx.lineTo(3, 0); ctx.lineTo(0, 2.2); ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case GOODS.BEER:
      ctx.fillStyle = '#bd6d24';
      ctx.strokeStyle = '#472508';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-2.8, -3, 5.2, 4.5);
      ctx.strokeRect(-2.8, -3, 5.2, 4.5);
      ctx.fillStyle = '#fff7db';
      ctx.fillRect(-3, -4.4, 5.6, 1.8);
      break;
    case GOODS.DONKEY:
      ctx.fillStyle = '#9c8a78';
      ctx.strokeStyle = '#3d3228';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(0, -1.2, 3.8, 2.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(3.2, -2.8, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b3492b';
      ctx.fillRect(-1.8, -2.8, 3.2, 1.8);
      break;
    case GOODS.TOOL_AXE:
    case GOODS.TOOL_SAW:
    case GOODS.TOOL_PICKAXE:
    case GOODS.TOOL_HAMMER:
    case GOODS.TOOL_SCYTHE:
    case GOODS.TOOL_SHOVEL:
    case GOODS.TOOL_ROD:
    case GOODS.TOOL_BOW:
    case GOODS.TOOL_CLEAVER:
    case GOODS.TOOL_ROLLING_PIN:
    case GOODS.TOOL_TONGS:
      // Distinct wooden handle + gleaming forged iron tool head!
      ctx.strokeStyle = '#8c5528';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.4, 1.6);
      ctx.lineTo(2.4, -3.4);
      ctx.stroke();
      ctx.fillStyle = goodType === GOODS.TOOL_ROLLING_PIN ? '#eab676' : '#c6d6e6';
      ctx.strokeStyle = '#2d3742';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(2.2, -3.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    default:
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.arc(0, -1, 3.3, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

export function drawFlag(ctx, wx, wy, flag, time, selected = false) {
  const fInfo = FACTION_INFO[flag.faction];
  const wave = Math.sin(time * 5 + flag.id) * 2.5;

  ctx.save();
  ctx.translate(wx, wy);

  if (selected) {
    ctx.strokeStyle = '#ffeb73';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 15, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Carved Roman flagstone plinth + soft shadow
  ctx.fillStyle = 'rgba(15, 18, 10, 0.28)';
  ctx.beginPath();
  ctx.ellipse(1.5, 2.2, 8.5, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();

  const pg = ctx.createRadialGradient(-2, -0.5, 1, 0, 1, 8);
  pg.addColorStop(0, '#dbd3c1');
  pg.addColorStop(1, '#8f8674');
  ctx.fillStyle = pg;
  ctx.strokeStyle = '#474034';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.ellipse(0, 1, 7.6, 3.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Turned oak flagpole with shadow & highlight
  ctx.strokeStyle = '#382210';
  ctx.lineWidth = 3.0;
  ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(0, -23); ctx.stroke();
  ctx.strokeStyle = '#784c27';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-0.3, 1); ctx.lineTo(-0.3, -23); ctx.stroke();

  // Shaded billowing Roman swallowtail pennant!
  const fg = ctx.createLinearGradient(0, -23, 15, -13);
  fg.addColorStop(0, fInfo.light);
  fg.addColorStop(0.55, fInfo.color);
  fg.addColorStop(1, fInfo.dark);
  ctx.fillStyle = fg;
  ctx.strokeStyle = 'rgba(20, 14, 8, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.quadraticCurveTo(7.5, -22 + wave * 0.4, 15, -19.5 + wave * 0.7);
  ctx.lineTo(11.5, -16.5 + wave * 0.55);
  ctx.lineTo(15, -13.5 + wave * 0.45);
  ctx.quadraticCurveTo(7.5, -14.5 + wave * 0.25, 0, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold finial orb
  ctx.fillStyle = '#ffe066';
  ctx.strokeStyle = '#704d07';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, -23.8, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Waiting goods arranged cleanly around flagstone base (scaled nicely!)
  const offsets = [
    [-11, 3.5], [11, 3.5], [-7, 7.5], [7, 7.5],
    [-13, -1.5], [13, -1.5], [0, 9.0], [-5, -3.5],
  ];
  for (let i = 0; i < Math.min(flag.goods.length, 8); i++) {
    const [ox, oy] = offsets[i];
    drawGoodIcon(ctx, ox, oy, flag.goods[i].type, 1.15);
  }

  ctx.restore();
}

// Crisp 3D isometric Settlers II architectural build-site emblems!
// Clearly differentiates Flag, Small, Medium, Large, and 3-Tier Mountain Mine richness sites at a glance!
export function drawSiteIndicator(ctx, wx, wy, siteType, hovered = false, mineRichness = 0) {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.globalAlpha = hovered ? 1.0 : siteType === SITE_TYPE.FLAG ? 0.56 : 0.78;
  const s = hovered ? 1.28 : 0.96;
  ctx.scale(s, s);

  if (hovered) {
    ctx.fillStyle = 'rgba(255, 240, 145, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 242, 165, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Soft isometric diamond base shadow under building emblems
  if (siteType !== SITE_TYPE.FLAG) {
    ctx.fillStyle = 'rgba(12, 18, 10, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, 4.8);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, -4.8);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fill();
  }

  if (siteType === SITE_TYPE.FLAG) {
    // 3D isometric brass & ivory survey pin
    ctx.fillStyle = 'rgba(15, 20, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, 1.2, 5.2, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e6c56c';
    ctx.strokeStyle = '#523b10';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, 2.8); ctx.lineTo(4.6, 0.2); ctx.lineTo(0, -2.4); ctx.lineTo(-4.6, 0.2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff5d1';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -6.2); ctx.stroke();
    ctx.fillStyle = '#ffe875';
    ctx.beginPath(); ctx.arc(0, -6.6, 1.7, 0, Math.PI * 2); ctx.fill();
  } else if (siteType === SITE_TYPE.SMALL) {
    // 3D isometric small green-roofed timber hut
    // Left sunlit wall
    ctx.fillStyle = '#e8f5df';
    ctx.strokeStyle = '#1b4722';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-6.5, -1.5); ctx.lineTo(0, 2.2); ctx.lineTo(0, -4.5); ctx.lineTo(-6.5, -7.8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Right shaded wall
    ctx.fillStyle = '#b4d6a3';
    ctx.beginPath();
    ctx.moveTo(0, 2.2); ctx.lineTo(6.5, -1.5); ctx.lineTo(6.5, -7.8); ctx.lineTo(0, -4.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Emerald isometric pitched roof
    ctx.fillStyle = '#4ad161';
    ctx.beginPath();
    ctx.moveTo(0, -13.2); ctx.lineTo(-8.2, -7.2); ctx.lineTo(0, -3.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2fa344';
    ctx.beginPath();
    ctx.moveTo(0, -13.2); ctx.lineTo(0, -3.5); ctx.lineTo(8.2, -7.2); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (siteType === SITE_TYPE.MEDIUM) {
    // 3D isometric amber-roofed two-story half-timbered guildhouse!
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = '#523407';
    ctx.lineWidth = 1.0;
    // Left wall
    ctx.beginPath();
    ctx.moveTo(-8.4, -1.2); ctx.lineTo(0, 3.2); ctx.lineTo(0, -6.2); ctx.lineTo(-8.4, -10.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Right wall
    ctx.fillStyle = '#dfc38c';
    ctx.beginPath();
    ctx.moveTo(0, 3.2); ctx.lineTo(8.4, -1.2); ctx.lineTo(8.4, -10.2); ctx.lineTo(0, -6.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Half-timber crossbeam accent
    ctx.strokeStyle = '#7a4d18';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-8.2, -5.6); ctx.lineTo(0, -1.6); ctx.lineTo(8.2, -5.6);
    ctx.stroke();
    // Golden-amber gable roof
    ctx.strokeStyle = '#523407';
    ctx.lineWidth = 1.0;
    ctx.fillStyle = '#f7c744';
    ctx.beginPath();
    ctx.moveTo(0, -16.5); ctx.lineTo(-9.8, -9.5); ctx.lineTo(0, -5.0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d4951e';
    ctx.beginPath();
    ctx.moveTo(0, -16.5); ctx.lineTo(0, -5.0); ctx.lineTo(9.8, -9.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (siteType === SITE_TYPE.LARGE) {
    // 3D isometric terracotta & gold fortified castle keep!
    ctx.strokeStyle = '#4f2008';
    ctx.lineWidth = 1.0;
    // Left keep wall
    ctx.fillStyle = '#ffead4';
    ctx.beginPath();
    ctx.moveTo(-10.2, -1.0); ctx.lineTo(0, 4.0); ctx.lineTo(0, -8.5); ctx.lineTo(-10.2, -13.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Right keep wall
    ctx.fillStyle = '#d4a67d';
    ctx.beginPath();
    ctx.moveTo(0, 4.0); ctx.lineTo(10.2, -1.0); ctx.lineTo(10.2, -13.2); ctx.lineTo(0, -8.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Terracotta rampart deck
    ctx.fillStyle = '#f28b30';
    ctx.beginPath();
    ctx.moveTo(0, -18.2); ctx.lineTo(10.2, -13.2); ctx.lineTo(0, -8.5); ctx.lineTo(-10.2, -13.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 3D crenellated battlements + miniature gold pennant!
    ctx.fillStyle = '#d9681c';
    for (const [bx, by] of [[-9.8, -15.2], [-1.8, -11.4], [6.4, -15.2], [-1.8, -19.8]]) {
      ctx.fillRect(bx, by, 3.6, 3.0);
      ctx.strokeRect(bx, by, 3.6, 3.0);
    }
    ctx.strokeStyle = '#4f2008';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(0, -13.5); ctx.lineTo(0, -22.5); ctx.stroke();
    ctx.fillStyle = '#ffe359';
    ctx.beginPath(); ctx.moveTo(0, -22.5); ctx.lineTo(6.5, -20.2); ctx.lineTo(0, -18.2); ctx.closePath(); ctx.fill();
  } else if (siteType === SITE_TYPE.MINE) {
    // 3D isometric mountain mine medallion styled for 3 richness tiers (Small ★, Medium ★★, Rich Motherlode ★★★)!
    const tier = Math.max(0, Math.min(3, mineRichness || 0));
    const outerCol = tier === 3 ? '#d99e1a' : tier === 2 ? '#3f84bd' : '#59748c';
    const innerCol = tier === 3 ? '#ffdf6b' : tier === 2 ? '#6ec2ff' : '#8da9bf';
    const scaleM = tier === 3 ? 1.12 : tier === 2 ? 1.0 : 0.88;
    ctx.save();
    ctx.scale(scaleM, scaleM);
    ctx.fillStyle = outerCol;
    ctx.strokeStyle = tier === 3 ? '#5c3c05' : '#122f4a';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(9.8, -6.5); ctx.lineTo(0, 0.5); ctx.lineTo(-9.8, -6.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = innerCol;
    ctx.beginPath();
    ctx.moveTo(0, -11.2); ctx.lineTo(7.4, -6.5); ctx.lineTo(0, -1.6); ctx.lineTo(-7.4, -6.5);
    ctx.closePath(); ctx.fill();
    // Crossed pickaxe emblem
    ctx.strokeStyle = tier === 3 ? '#4a2e04' : '#14334d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.5); ctx.lineTo(3.6, -9.5);
    ctx.moveTo(-2.4, -10.2); ctx.quadraticCurveTo(2.4, -10.0, 4.4, -6.2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.5); ctx.lineTo(3.6, -9.5);
    ctx.moveTo(-2.4, -10.2); ctx.quadraticCurveTo(2.4, -10.0, 4.4, -6.2);
    ctx.stroke();

    // 1, 2, or 3 gleaming richness pips perched cleanly above the mine diamond!
    if (tier >= 1) {
      const pipXs = tier === 3 ? [-4.6, 0, 4.6] : tier === 2 ? [-2.5, 2.5] : [0];
      ctx.fillStyle = tier === 3 ? '#fff066' : tier === 2 ? '#ffd95e' : '#dbe8f2';
      ctx.strokeStyle = '#382506';
      ctx.lineWidth = 0.7;
      for (const px of pipXs) {
        ctx.beginPath();
        ctx.arc(px, -15.4, tier === 3 ? 1.85 : 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

// =========================================================================
// ALL 24 MONUMENTAL ARCHITECTURAL BUILDING ILLUSTRATIONS!
// =========================================================================

export function drawBuilding(ctx, wx, wy, bld, time, selected = false) {
  const def = BUILDING_DEFS[bld.type];
  const fInfo = FACTION_INFO[bld.faction];

  ctx.save();
  ctx.translate(wx, wy);

  if (selected) {
    const rx = def.size === SITE_TYPE.LARGE ? 76 : def.size === SITE_TYPE.MEDIUM ? 60 : 48;
    ctx.strokeStyle = '#ffeb73';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(-10, -10, rx, rx * 0.49, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (bld.state === 'constructing') {
    drawMonumentalConstruction(ctx, bld, def, fInfo);
    ctx.restore();
    return;
  }

  const isActiveAnim =
    bld.isWorking !== undefined
      ? !!bld.isWorking && !bld.paused
      : !bld.paused && bld.workerPresent;
  drawBuildingArchitecture(ctx, bld.type, fInfo, time, isActiveAnim, bld.depleted);

  // Status & Garrison badges positioned cleanly above our grand taller buildings!
  if (def.isMilitary && bld.state === 'active') {
    drawGarrisonBadge(ctx, bld, def, fInfo);
  } else if (bld.paused) {
    ctx.fillStyle = 'rgba(26, 20, 14, 0.86)';
    ctx.beginPath(); ctx.roundRect(-11, -68, 22, 14, 4); ctx.fill();
    ctx.fillStyle = '#ffd94a';
    ctx.fillRect(-5, -64.5, 3.6, 7);
    ctx.fillRect(1.5, -64.5, 3.6, 7);
  } else if (bld.missingTool) {
    ctx.fillStyle = 'rgba(54, 32, 10, 0.9)';
    ctx.strokeStyle = '#f2b84b';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(-24, -74, 48, 15, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe38f';
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Need Tool', 0, -63.5);
  } else if (bld.depleted) {
    ctx.fillStyle = 'rgba(168, 28, 28, 0.92)';
    ctx.beginPath(); ctx.arc(-4, -58, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', -4, -54.2);
  }

  ctx.restore();
}

export function drawBuildingArchitecture(ctx, type, fInfo, time = 0, active = true, depleted = false) {
  const faction = fInfo === FACTION_INFO[FACTION.AI] ? FACTION.AI : FACTION.PLAYER;
  drawIsometricBuilding(ctx, type, faction, time, active, depleted);
}

export function getBuildingThumbnailUrl(type, faction = FACTION.PLAYER) {
  return getIsometricBuildingThumbUrl(type, faction);
}

function drawGarrisonBadge(ctx, bld, def, fInfo) {
  const count = bld.soldiers.length;
  const maxRank = bld.soldiers.reduce((m, s) => Math.max(m, s.rank), 0);
  const y =
    bld.type === 'watchtower' ? -152 :
    bld.type === 'headquarters' ? -168 :
    bld.type === 'fortress' ? -138 :
    bld.type === 'guardhouse' ? -118 : -94;

  ctx.fillStyle = 'rgba(22, 18, 13, 0.88)';
  ctx.beginPath();
  ctx.roundRect(-22, y - 10, 44, 15.5, 5);
  ctx.fill();
  ctx.strokeStyle = '#e6bd5a';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.fillStyle = count > 0 ? '#fff9e6' : '#ff8585';
  ctx.font = 'bold 10.5px sans-serif';
  ctx.textAlign = 'center';
  const target = bld.faction === FACTION.PLAYER ? Math.max(1, Math.min(def.maxSoldiers, bld.targetSoldiers ?? 1)) : def.maxSoldiers;
  const badge = bld.type === 'headquarters' ? `${count}` : `${count}/${target}`;
  const star = maxRank >= 3 ? '★ ' : maxRank >= 1 ? '▲ ' : '';
  ctx.fillText(`${star}${badge}`, -8, y + 1.5);
}

export function drawSettler(ctx, wx, wy, s, time) {
  drawDetailedSettler(ctx, wx, wy, s, time);
}

// =========================================================================
// LIVING WILDLIFE SPRITES (Deer, Rabbits, Ducks, Butterflies, Soaring Birds)
// =========================================================================

export function drawWildlife(ctx, wx, wy, a, time) {
  ctx.save();
  ctx.translate(wx, wy);

  if (a.kind === 'deer') {
    if (a.state === 'fallen') {
      // Felled deer lying on its side in the grass waiting for the Hunter to harvest!
      ctx.fillStyle = 'rgba(15, 22, 10, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 0.5, 8.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(a.facing, 1);
      ctx.fillStyle = a.isStag ? '#8f5b30' : '#a8703e';
      ctx.strokeStyle = '#472c14'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(-1, -1.8, 6.4, 3.0, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(5.8, -0.8, 2.8, 1.8, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#5c3b1e'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4, 0.2); ctx.lineTo(-6.5, 2.4);
      ctx.moveTo(2, 0.4); ctx.lineTo(4.5, 2.5);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const walking = a.state === 'moving';
    const grazing = a.state === 'grazing';
    const stride = walking ? Math.sin(a.phase * 2.1) * 2.6 : 0;
    const bob = walking ? Math.abs(Math.sin(a.phase * 2.1)) * 1.1 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 22, 10, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 1.5, 7, 2.8, 0, 0, Math.PI * 2); ctx.fill();

    ctx.scale(a.facing, 1);
    // Slender legs
    ctx.strokeStyle = '#5c3b1e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -4); ctx.lineTo(-4 - stride, 1.5);
    ctx.moveTo(-2, -4); ctx.lineTo(-2 + stride, 1.5);
    ctx.moveTo(3, -4); ctx.lineTo(3 + stride, 1.5);
    ctx.moveTo(4.5, -4); ctx.lineTo(4.5 - stride, 1.5);
    ctx.stroke();

    // Warm russet-brown body + white tail
    ctx.fillStyle = a.isStag ? '#8f5b30' : '#a8703e';
    ctx.beginPath(); ctx.ellipse(0, -6.5 - bob, 6.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5efe2';
    ctx.beginPath(); ctx.arc(-6.2, -7 - bob, 1.4, 0, Math.PI * 2); ctx.fill();

    // Neck & expressive head (dips down to nibble grass when grazing!)
    const headX = grazing ? 8.2 : 6.4;
    const headY = grazing ? -3.2 + Math.sin(time * 4 + a.id) * 0.8 : -11.2 - bob;
    ctx.strokeStyle = a.isStag ? '#8f5b30' : '#a8703e';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(4.2, -7.2 - bob); ctx.lineTo(headX, headY); ctx.stroke();

    ctx.fillStyle = a.isStag ? '#996436' : '#b37a46';
    ctx.beginPath(); ctx.ellipse(headX + 1, headY, 2.6, 1.9, grazing ? 0.45 : 0, 0, Math.PI * 2); ctx.fill();
    // Cute eye & dark nose
    ctx.fillStyle = '#1c140e';
    ctx.beginPath(); ctx.arc(headX + 1.6, headY - 0.4, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(headX + 3.4, headY + 0.2, 0.6, 0, Math.PI * 2); ctx.fill();

    // Antlers on stags!
    if (a.isStag) {
      ctx.strokeStyle = '#efe4c8';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(headX, headY - 1.5); ctx.lineTo(headX - 1.5, headY - 5.5);
      ctx.moveTo(headX - 0.8, headY - 3.6); ctx.lineTo(headX + 1.5, headY - 5.2);
      ctx.stroke();
    }
  } else if (a.kind === 'rabbit') {
    if (a.state === 'fallen') {
      const fur = a.colorVariant === 0 ? '#c4b8a6' : a.colorVariant === 1 ? '#997a5b' : '#ebe6dc';
      ctx.fillStyle = 'rgba(15, 22, 10, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 0.6, 4.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(a.facing, 1);
      ctx.fillStyle = fur; ctx.strokeStyle = '#52473c'; ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.ellipse(0, -1.0, 3.6, 1.9, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(3.0, -0.8, 1.7, 1.3, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      return;
    }
    const hopping = a.state === 'moving';
    const hopArc = hopping ? Math.abs(Math.sin(a.phase * 2.5)) * 4.5 : 0;

    ctx.fillStyle = 'rgba(15, 22, 10, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 1, 3.6 - hopArc * 0.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.scale(a.facing, 1);
    const fur = a.colorVariant === 0 ? '#c4b8a6' : a.colorVariant === 1 ? '#997a5b' : '#ebe6dc';
    ctx.fillStyle = fur;
    ctx.strokeStyle = '#52473c';
    ctx.lineWidth = 0.6;
    // Plump little body
    ctx.beginPath(); ctx.ellipse(0, -2.5 - hopArc, 3.2, 2.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Fluffy white cotton tail
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-3.2, -2.4 - hopArc, 1.2, 0, Math.PI * 2); ctx.fill();
    // Head + twitching long ears + eye
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(2.6, -4.0 - hopArc, 1.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const twitch = Math.sin(time * 9 + a.id) * 0.5;
    ctx.strokeStyle = fur;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(2.1, -5.5 - hopArc); ctx.lineTo(1.2 - twitch, -8.8 - hopArc);
    ctx.moveTo(2.9, -5.5 - hopArc); ctx.lineTo(3.4 + twitch, -8.5 - hopArc);
    ctx.stroke();
    ctx.fillStyle = '#1f1812';
    ctx.beginPath(); ctx.arc(3.3, -4.3 - hopArc, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (a.kind === 'duck') {
    // Expanding water ripple ring!
    const rip = (time * 0.7 + a.id * 0.3) % 1;
    ctx.strokeStyle = `rgba(200, 238, 255, ${(1 - rip) * 0.55})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(0, 0.5, 4 + rip * 7, 1.8 + rip * 3.2, 0, 0, Math.PI * 2); ctx.stroke();

    const bob = Math.sin(time * 3.2 + a.id) * 0.8;
    ctx.scale(a.facing, 1);
    ctx.fillStyle = '#d9d2c3';
    ctx.beginPath(); ctx.ellipse(0, -1.2 + bob, 4.2, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    // Mallard green head & orange bill
    ctx.fillStyle = '#256b42';
    ctx.beginPath(); ctx.arc(3.4, -3.6 + bob, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0a224';
    ctx.beginPath(); ctx.ellipse(5.5, -3.3 + bob, 1.4, 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(3.6, -4.2 + bob, 0.7, 0.7);
  } else if (a.kind === 'fox') {
    if (a.state === 'fallen') {
      ctx.fillStyle = 'rgba(15, 22, 10, 0.25)';
      ctx.beginPath(); ctx.ellipse(0, 0.6, 6.2, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(a.facing, 1);
      ctx.fillStyle = '#cf5c22'; ctx.strokeStyle = '#5c250b'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(0, -1.3, 4.8, 2.2, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f5eee1';
      ctx.beginPath(); ctx.ellipse(-5.2, -1.2, 2.2, 1.1, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    const walking = a.state === 'moving';
    const stride = walking ? Math.sin(a.phase * 2.4) * 2.2 : 0;
    const bob = walking ? Math.abs(Math.sin(a.phase * 2.4)) * 0.9 : 0;
    ctx.fillStyle = 'rgba(15, 22, 10, 0.24)';
    ctx.beginPath(); ctx.ellipse(0, 1.2, 6, 2.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(a.facing, 1);
    ctx.strokeStyle = '#362319';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3, -3); ctx.lineTo(-3 - stride, 1.2);
    ctx.moveTo(2.5, -3); ctx.lineTo(2.5 + stride, 1.2);
    ctx.stroke();
    // Bushy white-tipped orange tail!
    ctx.fillStyle = '#d45a1e';
    ctx.beginPath(); ctx.ellipse(-6.5, -4.2 - bob, 3.8, 1.6, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath(); ctx.arc(-9.4, -5.0 - bob, 1.35, 0, Math.PI * 2); ctx.fill();
    // Sleek russet body & pointed ears
    ctx.fillStyle = '#db6223';
    ctx.beginPath(); ctx.ellipse(0, -4.4 - bob, 4.8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.6, -6.2 - bob, 2.4, 1.8, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff5e4';
    ctx.beginPath(); ctx.ellipse(5.8, -5.6 - bob, 1.4, 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#db6223';
    ctx.beginPath(); ctx.moveTo(3.2, -7.4 - bob); ctx.lineTo(2.5, -10.2 - bob); ctx.lineTo(4.6, -7.8 - bob); ctx.fill();
    ctx.fillStyle = '#1b1410';
    ctx.beginPath(); ctx.arc(5.1, -6.5 - bob, 0.5, 0, Math.PI * 2); ctx.arc(7.1, -5.8 - bob, 0.55, 0, Math.PI * 2); ctx.fill();
  } else if (a.kind === 'boar') {
    if (a.state === 'fallen') {
      ctx.fillStyle = 'rgba(15, 22, 10, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 0.6, 7.2, 3.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(a.facing, 1);
      ctx.fillStyle = '#574336'; ctx.strokeStyle = '#291f19'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(0, -1.8, 5.8, 3.0, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      return;
    }
    const walking = a.state === 'moving';
    const stride = walking ? Math.sin(a.phase * 2.2) * 1.9 : 0;
    const bob = walking ? Math.abs(Math.sin(a.phase * 2.2)) * 0.8 : 0;
    ctx.fillStyle = 'rgba(15, 22, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, 1.4, 6.8, 2.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(a.facing, 1);
    ctx.strokeStyle = '#2b211b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.5, -2.5); ctx.lineTo(-3.5 - stride, 1.4);
    ctx.moveTo(3.0, -2.5); ctx.lineTo(3.0 + stride, 1.4);
    ctx.stroke();
    // Bristly dark brown barrel body + pale curved tusks
    ctx.fillStyle = '#5c4638';
    ctx.strokeStyle = '#2b2019';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.ellipse(0, -4.8 - bob, 5.8, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3d2e24';
    ctx.beginPath(); ctx.ellipse(0, -7.8 - bob, 4.2, 1.1, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b5343';
    ctx.beginPath(); ctx.ellipse(5.5, -4.6 - bob, 2.7, 2.2, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f5eedc';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(6.8, -3.5 - bob); ctx.quadraticCurveTo(8.8, -4.2 - bob, 8.2, -5.8 - bob); ctx.stroke();
    ctx.fillStyle = '#1c1510';
    ctx.beginPath(); ctx.arc(5.8, -5.2 - bob, 0.55, 0, Math.PI * 2); ctx.fill();
  } else if (a.kind === 'sheep') {
    const walking = a.state === 'moving';
    const grazing = a.state === 'grazing';
    const stride = walking ? Math.sin(a.phase * 2.0) * 1.5 : 0;
    const bob = walking ? Math.abs(Math.sin(a.phase * 2.0)) * 0.7 : 0;
    ctx.fillStyle = 'rgba(15, 22, 10, 0.24)';
    ctx.beginPath(); ctx.ellipse(0, 1.2, 5.8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(a.facing, 1);
    ctx.strokeStyle = '#332e2a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3, -2.5); ctx.lineTo(-3 - stride, 1.2);
    ctx.moveTo(2.5, -2.5); ctx.lineTo(2.5 + stride, 1.2);
    ctx.stroke();
    // Fluffy cream-white wool cloud body!
    const wool = a.colorVariant === 2 ? '#e3dccb' : '#f7f4eb';
    ctx.fillStyle = wool;
    ctx.strokeStyle = '#9c9586';
    ctx.lineWidth = 0.65;
    for (const [wx2, wy2, r] of [[-2.5, -4.8, 2.6], [0.2, -5.6, 3.0], [2.4, -4.7, 2.5], [0, -3.9, 2.8]]) {
      ctx.beginPath(); ctx.arc(wx2, wy2 - bob, r, 0, Math.PI * 2); ctx.fill();
    }
    // Dark gentle face
    const hx = grazing ? 6.0 : 5.2;
    const hy = grazing ? -2.4 : -5.4 - bob;
    ctx.fillStyle = '#38332e';
    ctx.beginPath(); ctx.ellipse(hx, hy, 2.1, 1.5, grazing ? 0.45 : 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hx + 0.4, hy - 0.5, 0.7, 0.7);
  } else if (a.kind === 'frog') {
    const hopping = a.state === 'moving';
    const hop = hopping ? Math.abs(Math.sin(a.phase * 2.6)) * 4.2 : 0;
    ctx.fillStyle = 'rgba(10, 22, 8, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0.8, 2.8, 1.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(a.facing, 1);
    ctx.fillStyle = '#3ea838';
    ctx.strokeStyle = '#1b5418';
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.ellipse(0, -1.6 - hop, 2.7, 1.8, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f5e45b';
    ctx.beginPath(); ctx.arc(1.7, -3.1 - hop, 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141a12';
    ctx.beginPath(); ctx.arc(1.9, -3.1 - hop, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (a.kind === 'swan') {
    const rip = (time * 0.55 + a.id * 0.3) % 1;
    ctx.strokeStyle = `rgba(215, 245, 255, ${(1 - rip) * 0.55})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(0, 0.8, 5 + rip * 8.5, 2.1 + rip * 3.8, 0, 0, Math.PI * 2); ctx.stroke();
    const bob = Math.sin(time * 2.4 + a.id) * 0.7;
    ctx.scale(a.facing, 1);
    ctx.fillStyle = '#fcfaf5';
    ctx.strokeStyle = '#b5b0a5';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.ellipse(0, -1.5 + bob, 5.5, 2.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Graceful S-curved swan neck
    ctx.strokeStyle = '#fcfaf5';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3.8, -2.0 + bob);
    ctx.bezierCurveTo(6.2, -5.2 + bob, 2.8, -8.2 + bob, 5.5, -8.8 + bob);
    ctx.stroke();
    ctx.fillStyle = '#f08c24';
    ctx.beginPath(); ctx.ellipse(7.0, -8.4 + bob, 1.4, 0.65, 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (a.kind === 'butterfly') {
    const flap = Math.abs(Math.sin(a.phase * 2.2));
    const lift = 8 + Math.sin(a.phase * 0.8) * 3.5;
    const wingCol = a.colorVariant === 0 ? '#ffe052' : a.colorVariant === 1 ? '#70c8ff' : '#ff9852';
    ctx.fillStyle = wingCol;
    ctx.beginPath();
    ctx.ellipse(-1.5 * flap, -lift, 2.4 * flap + 0.5, 1.6, -0.3, 0, Math.PI * 2);
    ctx.ellipse(1.5 * flap, -lift, 2.4 * flap + 0.5, 1.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (a.kind === 'bird' || a.kind === 'seagull' || a.kind === 'eagle') {
    // High soaring birds, coastal seagulls & broad-winged mountain eagles + soft ground shadow!
    const isEagle = a.kind === 'eagle';
    const isGull = a.kind === 'seagull';
    const span = isEagle ? 12.5 : isGull ? 8.8 : 7.0;
    ctx.fillStyle = 'rgba(10, 15, 20, 0.16)';
    ctx.beginPath(); ctx.ellipse(8, 6, span * 0.72, 2.4, 0, 0, Math.PI * 2); ctx.fill();

    const flap = Math.sin(a.phase * (isEagle ? 0.9 : 1.4)) * (isEagle ? 4.2 : 5.2);
    const alt = a.altitude;
    ctx.strokeStyle = isEagle ? '#57371d' : isGull ? '#ffffff' : a.colorVariant === 0 ? '#f5f2ea' : '#3a3e45';
    ctx.lineWidth = isEagle ? 2.8 : 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, -alt + flap);
    ctx.quadraticCurveTo(-span * 0.45, -alt - 3.0, 0, -alt);
    ctx.quadraticCurveTo(span * 0.45, -alt - 3.0, span, -alt + flap);
    ctx.stroke();
    if (isGull) {
      // Dark wingtips on seagulls
      ctx.strokeStyle = '#333d47';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-span, -alt + flap); ctx.lineTo(-span * 0.76, -alt + flap * 0.65);
      ctx.moveTo(span, -alt + flap); ctx.lineTo(span * 0.76, -alt + flap * 0.65);
      ctx.stroke();
    } else if (isEagle) {
      // Golden eagle head highlight
      ctx.fillStyle = '#e8c47a';
      ctx.beginPath(); ctx.arc(0, -alt, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  ctx.restore();
}
