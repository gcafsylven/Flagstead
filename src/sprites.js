// =========================================================================
// V2 SPRITE DISPATCHERS (PNG-first, with legacy fallbacks quarantined in src/legacy/)
// Active procedural elements: wheat crops, swimming fish, prospect signs, garrison badges.
// =========================================================================

import {
  BUILDING_DEFS,
  FACTION,
  FACTION_INFO,
  GOOD_INFO,
  MINERAL,
  MINERAL_INFO,
  OBJECT_TYPE,
  SITE_TYPE,
  SOLDIER_RANKS,
} from './constants.js';
import {
  drawPngBuilding,
  drawPngBuildingConstruction,
  drawPngBuildingThumb,
  onBuildingSpritesUpdated,
} from './buildingSprites.js';
import {
  drawAnimalSprite,
  drawDonkeySprite,
  drawFlagSprite,
  drawFxSprite,
  drawHumanSprite,
  drawNatureSprite,
  drawResourceSprite,
  drawShadowSprite,
  drawSiteSprite,
} from './worldSprites.js';
import {
  drawIsometricBuilding,
  drawMonumentalConstruction,
  getIsometricBuildingThumbUrl,
} from './legacy/buildingArtFallback.js';
import {
  computeActionRig,
  drawPainterlyDonkey,
  getRoleCostume,
  renderFrontBackHuman,
  renderSideHuman,
} from './legacy/humanArtFallback.js';
import {
  drawBushFallback,
  drawFlagFallback,
  drawGoodIconFallback,
  drawGraniteFallback,
  drawNatureDecorFallback,
  drawSiteIndicatorFallback,
  drawTreeFallback,
  drawWildlifeFallback,
} from './legacy/worldArtFallback.js';

const STRIDE_WORLD_PX = 18;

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

  // V2 PNG Nature Sprites for all tree species (Pine/Cypress, Birch, Autumn, Palm, Oak)
  let spriteKey = null;
  if (type === OBJECT_TYPE.TREE_PINE || type === OBJECT_TYPE.TREE_CYPRESS) {
    spriteKey = 'tree_pine';
  } else if (type === OBJECT_TYPE.TREE_BIRCH) {
    spriteKey = 'tree_birch';
  } else if (type === OBJECT_TYPE.TREE_AUTUMN) {
    spriteKey = 'tree_autumn';
  } else if (type === OBJECT_TYPE.TREE_PALM) {
    spriteKey = 'tree_palm';
  } else if (type === OBJECT_TYPE.TREE_OAK) {
    spriteKey = 'tree_oak';
  }
  if (spriteKey && drawNatureSprite(ctx, spriteKey, wx, wy, scale, sway, seed, time)) {
    // Keep occasional drifting sunlit leaf blown off mature trees
    if (stage >= 3 && (seed % 5 === 0)) {
      const leafT = (time * 0.38 + seed * 0.73) % 1;
      if (leafT < 0.75) {
        ctx.save();
        ctx.translate(wx, wy);
        const lx = (leafT * 24 - 4) + Math.sin(leafT * 10 + seed) * 3;
        const ly = -24 + leafT * 26 + Math.cos(leafT * 8) * 2;
        ctx.fillStyle = type === OBJECT_TYPE.TREE_AUTUMN
          ? 'rgba(224, 134, 48, 0.85)'
          : type === OBJECT_TYPE.TREE_BIRCH
            ? 'rgba(185, 224, 92, 0.85)'
            : 'rgba(116, 178, 72, 0.82)';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 1.8, 1.0, leafT * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    return;
  }


  drawTreeFallback(ctx, wx, wy, type, stage, time, seed, scale, sway);
}

export function drawGranite(ctx, wx, wy, stage) {
  const st = Math.max(1, Math.min(6, Math.round(stage || 6)));
  if (drawNatureSprite(ctx, `granite_${st}`, wx, wy, 1.0, 0, Math.round(wx + wy))) {
    return;
  }
  const s = 0.45 + (st / 6) * 0.65;
  if (drawNatureSprite(ctx, 'granite', wx, wy, s, 0, Math.round(wx + wy))) {
    return;
  }
  drawGraniteFallback(ctx, wx, wy, s, st);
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

const NATURE_DECOR_SPRITES = {
  [OBJECT_TYPE.BONES]: 'bones',
  [OBJECT_TYPE.MUSHROOMS]: 'mushrooms',
  [OBJECT_TYPE.FLOWERS]: 'flowers',
  [OBJECT_TYPE.REEDS]: 'reeds',
  [OBJECT_TYPE.CACTUS]: 'cactus',
  [OBJECT_TYPE.FALLEN_LOG]: 'fallen_log',
  [OBJECT_TYPE.PEBBLES]: 'pebbles',
  [OBJECT_TYPE.RUINS]: 'ruins',
  [OBJECT_TYPE.BERRIES]: 'berries',
  [OBJECT_TYPE.STUMP]: 'stump',
  [OBJECT_TYPE.FERNS]: 'ferns',
  [OBJECT_TYPE.LILYPADS]: 'lilypads',
  [OBJECT_TYPE.DRIFTWOOD]: 'driftwood',
  [OBJECT_TYPE.CAIRN]: 'cairn',
  [OBJECT_TYPE.MILESTONE]: 'milestone',
};

// Scenic natural landmarks: PNG decals first, procedural fallback only before PNGs finish loading

export function drawNatureDecor(ctx, wx, wy, obj, time, seed = 0) {
  const spriteKey = NATURE_DECOR_SPRITES[obj];
  if (spriteKey) {
    const sway = Math.sin(time * 2.2 + seed) * 1.1;
    if (drawNatureSprite(ctx, spriteKey, wx, wy, 1.0, sway, seed, time)) {
      return;
    }
  }
  drawNatureDecorFallback(ctx, wx, wy, obj, time, seed);
}

export function drawBush(ctx, wx, wy, seed = 0) {
  const h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  const key = (h % 100) < 35 ? 'bush_autumn' : 'bush';
  if (drawNatureSprite(ctx, key, wx, wy, 1.0, 0, seed)) {
    return;
  }
  drawBushFallback(ctx, wx, wy);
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

// =========================================================================
// GOODS, FLAGS & BUILD SITE INDICATORS
// =========================================================================

export function drawGoodIcon(ctx, x, y, goodType, scale = 1, withShadow = true) {
  const info = GOOD_INFO[goodType];
  if (!info) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle Forest-Moss PNG shadow when sitting on the ground at a flag (omitted when held in hands)
  if (withShadow && !drawShadowSprite(ctx, 'ground', 0, 2.2, 5.2, 2.6, 0.78)) {
    ctx.fillStyle = 'rgba(10, 24, 8, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 4.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (drawResourceSprite(ctx, goodType, 0, -1.2, 12.2)) {
    ctx.restore();
    return;
  }


  drawGoodIconFallback(ctx, goodType, info);
  ctx.restore();
}

export function drawFlag(ctx, wx, wy, flag, time, selected = false) {
  const fInfo = FACTION_INFO[flag.faction];
  const wave = Math.sin(time * 5 + flag.id) * 2.5;

  ctx.save();
  ctx.translate(wx, wy);

  if (selected) {
    if (!drawFxSprite(ctx, 'hover_ring_road', 0, 1.5, 34, 18, 0.95)) {
      ctx.strokeStyle = '#ffeb73';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 15, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const flagKey = flag.faction === FACTION.AI ? 'red' : 'blue';
  const usedPng = drawFlagSprite(ctx, flagKey, flag.id, time);


  if (!usedPng) {
    drawFlagFallback(ctx, fInfo, wave);
  }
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



export function drawSiteIndicator(ctx, wx, wy, siteType, hovered = false, mineRichness = 0) {
  let siteKey = null;
  if (siteType === SITE_TYPE.FLAG) siteKey = 'flag';
  else if (siteType === SITE_TYPE.SMALL) siteKey = 'small';
  else if (siteType === SITE_TYPE.MEDIUM) siteKey = 'medium';
  else if (siteType === SITE_TYPE.LARGE) siteKey = 'large';
  else if (siteType === SITE_TYPE.MINE) siteKey = `mine_${Math.max(0, Math.min(3, mineRichness || 0))}`;

  if (siteKey && drawSiteSprite(ctx, siteKey, wx, wy, hovered)) {
    return;
  }
  drawSiteIndicatorFallback(ctx, wx, wy, siteType, hovered, mineRichness);
}

// =========================================================================
// BUILDINGS, SETTLERS & WILDLIFE
// =========================================================================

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
    if (!drawFxSprite(ctx, 'hover_ring_road', -6, -4, rx * 2.1, rx * 1.08, 0.92)) {
      ctx.strokeStyle = '#ffeb73';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(-10, -10, rx, rx * 0.49, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (bld.state === 'constructing') {
    if (!drawPngBuildingConstruction(ctx, bld, def, fInfo)) {
      drawMonumentalConstruction(ctx, bld, def, fInfo);
    }
    ctx.restore();
    return;
  }

  const isActiveAnim =
    bld.isWorking !== undefined
      ? !!bld.isWorking && !bld.paused
      : !bld.paused && bld.workerPresent;
  const bldCtx = {
    id: bld.id,
    workProgress: def.cycleTime > 0 ? Math.max(0, Math.min(1, (bld.workTimer || 0) / def.cycleTime)) : 0,
    workerPresent: !!bld.workerPresent,
  };
  drawBuildingArchitecture(ctx, bld.type, fInfo, time, isActiveAnim, bld.depleted, bldCtx);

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

export function drawBuildingArchitecture(ctx, type, fInfo, time = 0, active = true, depleted = false, bldCtx = null) {
  const faction = fInfo === FACTION_INFO[FACTION.AI] ? FACTION.AI : FACTION.PLAYER;
  if (drawPngBuilding(ctx, type, faction, time, active, bldCtx)) return;
  drawIsometricBuilding(ctx, type, faction, time, active, depleted);
}

const buildingThumbCache = new Map();
onBuildingSpritesUpdated(() => {
  buildingThumbCache.clear();
});

export function getBuildingThumbnailUrl(type, faction = FACTION.PLAYER) {
  const key = `${type}:${faction}`;
  if (buildingThumbCache.has(key)) return buildingThumbCache.get(key);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 120;
    c.height = 96;
    const g = c.getContext('2d');
    if (drawPngBuildingThumb(g, type, c.width, c.height)) {
      const url = c.toDataURL('image/png');
      buildingThumbCache.set(key, url);
      return url;
    }
  }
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


export function drawWildlife(ctx, wx, wy, a, time) {
  ctx.save();
  ctx.translate(wx, wy);

  if (drawAnimalSprite(ctx, a, time)) {
    ctx.restore();
    return;
  }
  drawWildlifeFallback(ctx, a, time);
  ctx.restore();
}

export function drawSettler(ctx, wx, wy, s, time) {
  const fInfo = FACTION_INFO[s.faction];
  const isMoving = s.waypoints && s.waypointIdx < s.waypoints.length;
  const walkDist = s.walkDist || 0;
  const phase = (walkDist / STRIDE_WORLD_PX) * Math.PI * 2 + (s.id % 7) * 0.45;

  const angle = s.moveAngle ?? Math.PI * 0.5;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  const isWorkingAction =
    s.state === 'building' ||
    s.state === 'outdoor_working' ||
    s.state === 'hunter_aiming' ||
    s.state === 'hunter_dressing' ||
    s.state === 'prospecting' ||
    s.state === 'fighting';

  let view = 'side';
  let flipX = 1;
  if (s.state === 'fighting') {
    view = 'side';
    flipX = s.faction === 0 ? 1 : -1;
  } else if (isWorkingAction) {
    // Always show clear 3/4 side action silhouette when chopping, hammering, reaping, fishing, prospecting!
    view = 'side';
    flipX = cosA < -0.1 ? -1 : 1;
  } else if (Math.abs(cosA) >= 0.42) {
    view = 'side';
    flipX = cosA >= 0 ? 1 : -1;
  } else if (sinA < -0.25) {
    view = 'back';
    flipX = 1;
  } else {
    view = 'front';
    flipX = 1;
  }

  ctx.save();
  ctx.translate(wx, wy);

  // Soft Forest-Moss PNG contact shadow
  const shRx = s.role === 'donkey' ? 11.2 : 7.4;
  const shRy = s.role === 'donkey' ? 4.3 : 3.5;
  if (!drawShadowSprite(ctx, 'unit', 0, 1.4, shRx, shRy, 0.90)) {
    ctx.fillStyle = 'rgba(10, 24, 8, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 1.4, s.role === 'donkey' ? 9.8 : 6.6, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (s.role === 'donkey') {
    if (!drawDonkeySprite(ctx, s, isMoving, phase, cosA >= 0 ? 1 : -1, time, drawGoodIcon)) {
      ctx.save();
      ctx.scale(1.22, 1.22);
      drawPainterlyDonkey(ctx, s, fInfo, isMoving, phase, cosA >= 0 ? 1 : -1, time);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  const isChild = s.role === 'child';
  const charScale = isChild ? 0.63 : 0.88;
  const bob = isMoving ? Math.abs(Math.sin(phase)) * (isChild ? 2.1 : 1.25) : Math.sin(time * (isChild ? 4.2 : 2.1) + s.id) * (isChild ? 0.65 : 0.22);
  const hipY = -8.6 - bob;

  // V2 PNG Human Sprites (Villager & Soldier) — with horizontal flip, stride bob/tilt, and carried goods!
  const spriteFlip = s.state === 'fighting'
    ? (s.faction === 0 ? 1 : -1)
    : (cosA < -0.05 ? -1 : 1);
  const humanKey = s.role === 'soldier' ? 'soldier' : 'villager';
  const usedHumanPng = drawHumanSprite(
    ctx,
    humanKey,
    s,
    isMoving,
    phase,
    spriteFlip,
    isChild ? 0.72 : 1.0,
    time,
    drawGoodIcon
  );

  if (!usedHumanPng) {
    const c = getRoleCostume(s, fInfo);
    const skin = '#fad4a8';
    const skinOutline = '#6e4526';
    const hairCol = c.isFemale
      ? (s.id % 4 === 0 ? '#d9a145' : s.id % 4 === 1 ? '#a34824' : s.id % 4 === 2 ? '#593317' : '#2e1c0f')
      : (s.id % 4 === 0 ? '#b5742f' : s.id % 4 === 1 ? '#5e3819' : s.id % 4 === 2 ? '#332011' : '#855327');
    const rig = computeActionRig(s, time, phase, isMoving);
    const fbHipY = hipY + rig.crouch;
    const isBlinking = ((time * 1.05 + s.id * 1.73) % 4.3) < 0.14;
    const isHurt = s.hitFlash > 0;

    ctx.save();
    ctx.scale(flipX * charScale, charScale);

    if (view === 'side') {
      renderSideHuman(ctx, s, fInfo, c, rig, phase, isMoving, fbHipY, skin, skinOutline, hairCol, isBlinking, isHurt, time);
    } else {
      renderFrontBackHuman(ctx, s, fInfo, c, rig, phase, isMoving, fbHipY, skin, skinOutline, hairCol, view === 'back', isBlinking, isHurt, time);
    }

    ctx.restore(); // undo flipX
  }

  // Expressive floating speech / mood bubble when a villager hums, laughs, works, or discovers ore!
  if (s.emote && s.emoteTimer > 0) {
    const floatY = (hipY - 21.5) * charScale - Math.min(4.5, (2.2 - Math.min(2.2, s.emoteTimer)) * 2.2);
    const alpha = Math.min(1, s.emoteTimer * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
    ctx.strokeStyle = '#755328';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-8.5, floatY - 12, 17, 13, 5.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = s.emote === '♥' ? '#d93848' : s.emote === '!' ? '#c97810' : '#3b2410';
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.emote, 0, floatY - 2.3);
    ctx.restore();
  }

  // Non-mirrored Soldier HP bar & Rank Star above helmet!
  if (s.role === 'soldier') {
    const topY = (hipY - 19.5) * 1.26;
    if (s.state === 'fighting' || s.hp < s.maxHp) {
      ctx.fillStyle = 'rgba(12, 10, 8, 0.82)';
      ctx.beginPath(); ctx.roundRect(-9, topY - 6, 18, 4, 1.5); ctx.fill();
      ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#4ce062' : '#ff4d4d';
      ctx.beginPath(); ctx.roundRect(-8.2, topY - 5.3, 16.4 * Math.max(0, s.hp / s.maxHp), 2.6, 1); ctx.fill();
    }
    if (s.rank >= 1) {
      ctx.fillStyle = '#241808';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(SOLDIER_RANKS[s.rank].badge, 0.6, topY - 0.4);
      ctx.fillStyle = '#ffe052';
      ctx.fillText(SOLDIER_RANKS[s.rank].badge, 0, topY - 1.0);
    }
  }

  ctx.restore();
}

