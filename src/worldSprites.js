// =========================================================================
// V2 WORLD SPRITE, TERRAIN & ROAD TEXTURE LOADER + ANIMATION ENGINE
// Decouples terrain, roads, ground yard decals, shadows, FX, sites, nature,
// flags, and human PNG artwork from rendering code via assets/world_manifest.json.
// =========================================================================

import { ASSET_QUERY } from './version.js';

const resolveAssetUrl = (relPath) => new URL(`../${relPath}`, import.meta.url).href;
const MANIFEST_URL = `${resolveAssetUrl('assets/world_manifest.json')}?${ASSET_QUERY}`;

let manifest = null;
const imageCache = new Map(); // key -> { img, loaded, failed }
const patternCache = new WeakMap(); // ctx -> Map<key, CanvasPattern>
const onReadyCallbacks = [];
let notifyQueued = false;
const pendingImgPromises = [];
let resolveReady = null;
let readyDone = false;
const readyPromise = new Promise((resolve) => {
  resolveReady = resolve;
});

function finishReady() {
  if (readyDone) return;
  readyDone = true;
  if (resolveReady) resolveReady();
}

export function whenWorldSpritesReady(timeoutMs = 4500) {
  if (readyDone) return Promise.resolve();
  return Promise.race([
    readyPromise,
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export function onWorldSpritesUpdated(cb) {
  if (typeof cb === 'function') onReadyCallbacks.push(cb);
}

function scheduleNotify() {
  if (notifyQueued) return;
  notifyQueued = true;
  const flush = () => {
    notifyQueued = false;
    for (const cb of onReadyCallbacks) {
      try { cb(); } catch { /* ignore */ }
    }
  };
  if (typeof queueMicrotask === 'function') queueMicrotask(flush);
  else setTimeout(flush, 0);
}

function loadImage(key, src) {
  if (typeof Image === 'undefined') return;
  if (imageCache.has(key)) return;
  const entry = { img: new Image(), loaded: false, failed: false };
  imageCache.set(key, entry);
  const p = new Promise((resolve) => {
    entry.img.onload = () => {
      entry.loaded = true;
      scheduleNotify();
      resolve();
    };
    entry.img.onerror = () => {
      entry.failed = true;
      resolve();
    };
  });
  pendingImgPromises.push(p);
  entry.img.src = `${resolveAssetUrl(src)}?${ASSET_QUERY}`;
}

export async function initWorldSprites() {
  if (typeof fetch === 'undefined') {
    finishReady();
    return;
  }
  try {
    const res = await fetch(MANIFEST_URL);
    if (!res.ok) {
      finishReady();
      return;
    }
    manifest = await res.json();

    for (const cat of ['terrain', 'ground', 'shadows', 'fx', 'sites', 'nature', 'resources']) {
      if (!manifest[cat]) continue;
      for (const [k, def] of Object.entries(manifest[cat])) {
        if (def.base) loadImage(`${cat}:${k}`, def.base);
        if (def.windStrip) loadImage(`${cat}:${k}:wind`, def.windStrip);
      }
    }
    if (manifest.humans) {
      for (const [k, def] of Object.entries(manifest.humans)) {
        if (def.base) loadImage(`humans:${k}`, def.base);
        if (def.walkStrip) loadImage(`humans:${k}:strip`, def.walkStrip);
        if (def.walkTunic) loadImage(`humans:${k}:strip:tunic`, def.walkTunic);
        if (def.idleStrip) loadImage(`humans:${k}:idle`, def.idleStrip);
        if (def.idleTunic) loadImage(`humans:${k}:idle:tunic`, def.idleTunic);
        if (def.fightStrip) loadImage(`humans:${k}:fight`, def.fightStrip);
        if (def.fightTunic) loadImage(`humans:${k}:fight:tunic`, def.fightTunic);
        if (def.carryStrip) loadImage(`humans:${k}:carry`, def.carryStrip);
        if (def.carryTunic) loadImage(`humans:${k}:carry:tunic`, def.carryTunic);
        if (def.carryArmStrip) loadImage(`humans:${k}:carryArm`, def.carryArmStrip);
        if (def.carryArmTunic) loadImage(`humans:${k}:carryArm:tunic`, def.carryArmTunic);
        if (def.chopStrip) loadImage(`humans:${k}:chop`, def.chopStrip);
        if (def.chopTunic) loadImage(`humans:${k}:chop:tunic`, def.chopTunic);
        if (def.mineStrip) loadImage(`humans:${k}:mine`, def.mineStrip);
        if (def.mineTunic) loadImage(`humans:${k}:mine:tunic`, def.mineTunic);
        if (def.buildStrip) loadImage(`humans:${k}:build`, def.buildStrip);
        if (def.buildTunic) loadImage(`humans:${k}:build:tunic`, def.buildTunic);
        if (def.fishStrip) loadImage(`humans:${k}:fish`, def.fishStrip);
        if (def.fishTunic) loadImage(`humans:${k}:fish:tunic`, def.fishTunic);
        if (def.bowStrip) loadImage(`humans:${k}:bow`, def.bowStrip);
        if (def.bowTunic) loadImage(`humans:${k}:bow:tunic`, def.bowTunic);
        if (def.scytheStrip) loadImage(`humans:${k}:scythe`, def.scytheStrip);
        if (def.scytheTunic) loadImage(`humans:${k}:scythe:tunic`, def.scytheTunic);
        if (def.sowStrip) loadImage(`humans:${k}:sow`, def.sowStrip);
        if (def.sowTunic) loadImage(`humans:${k}:sow:tunic`, def.sowTunic);
        if (def.plantStrip) loadImage(`humans:${k}:plant`, def.plantStrip);
        if (def.plantTunic) loadImage(`humans:${k}:plant:tunic`, def.plantTunic);
        if (def.dressStrip) loadImage(`humans:${k}:dress`, def.dressStrip);
        if (def.dressTunic) loadImage(`humans:${k}:dress:tunic`, def.dressTunic);
        if (Array.isArray(def.animations)) {
          def.animations.forEach((src, idx) => loadImage(`humans:${k}:f${idx}`, src));
        }
      }
    }
    if (manifest.hats) {
      for (const [k, def] of Object.entries(manifest.hats)) {
        if (def.base) loadImage(`hats:${k}`, def.base);
      }
    }
    if (manifest.flags) {
      for (const [k, def] of Object.entries(manifest.flags)) {
        if (def.base) loadImage(`flags:${k}`, def.base);
        if (def.strip) loadImage(`flags:${k}:strip`, def.strip);
      }
    }
    if (manifest.animals) {
      for (const [k, def] of Object.entries(manifest.animals)) {
        if (def.strip) loadImage(`animals:${k}`, def.strip);
        if (def.idleStrip) loadImage(`animals:${k}:idle`, def.idleStrip);
        if (def.grazeStrip) loadImage(`animals:${k}:graze`, def.grazeStrip);
      }
    }
    if (manifest.roads) {
      for (const [k, src] of Object.entries(manifest.roads)) {
        if (typeof src === 'string') {
          loadImage(`roads:${k}`, src);
        } else if (src && typeof src === 'object') {
          if (src.segment) loadImage(`roads:${k}:seg`, src.segment);
          if (src.hub) loadImage(`roads:${k}:hub`, src.hub);
        }
      }
    }
    scheduleNotify();
    Promise.allSettled(pendingImgPromises).then(finishReady);
  } catch (err) {
    console.warn('[v2] Could not load world_manifest.json, using procedural fallback:', err);
    finishReady();
  }
}

if (typeof window !== 'undefined') {
  initWorldSprites();
}

export function getTerrainImage(key = 'grass') {
  const entry = imageCache.get(`terrain:${key}`);
  return entry && entry.loaded && entry.img.naturalWidth ? entry.img : null;
}

export function getTerrainPattern(ctx, key = 'grass') {
  const entry = imageCache.get(`terrain:${key}`);
  if (!entry || !entry.loaded) return null;

  let ctxMap = patternCache.get(ctx);
  if (!ctxMap) {
    ctxMap = new Map();
    patternCache.set(ctx, ctxMap);
  }
  let pat = ctxMap.get(key);
  if (!pat) {
    pat = ctx.createPattern(entry.img, 'repeat');
    const scale = manifest?.terrain?.[key]?.tileScale ?? 0.36;
    if (pat && typeof DOMMatrix !== 'undefined' && pat.setTransform) {
      pat.setTransform(new DOMMatrix().scale(scale, scale));
    }
    ctxMap.set(key, pat);
  }
  return pat;
}

export function getRoadAssets() {
  const g = imageCache.get('roads:gravel_tex');
  const s = imageCache.get('roads:stone_tex');
  const v = imageCache.get('roads:verge_tex');
  const sd = imageCache.get('roads:stamp_dirt');
  const ss = imageCache.get('roads:stamp_stone');
  if (
    !g?.loaded || !s?.loaded || !v?.loaded || !sd?.loaded || !ss?.loaded ||
    !g.img.naturalWidth || !s.img.naturalWidth
  ) {
    return null;
  }
  return {
    gravelImg: g.img,
    stoneImg: s.img,
    vergeImg: v.img,
    dirtStampImg: sd.img,
    stoneStampImg: ss.img,
  };
}

export function drawAnimalSprite(ctx, a, time = 0) {
  const key = a.kind === 'deer' && a.isStag ? 'stag' : a.kind;
  const def = manifest?.animals?.[key];
  const baseEntry = imageCache.get(`animals:${key}`);
  if (!def || !baseEntry || !baseEntry.loaded || !baseEntry.img.naturalWidth) return false;

  const drawW = def.width || 24;
  const anchorX = def.anchorX ?? 0.5;
  const anchorY = def.anchorY ?? 0.92;
  const getStrip = (variant) => {
    if (variant === 'idle' && def.idleStrip) {
      const e = imageCache.get(`animals:${key}:idle`);
      if (e && e.loaded && e.img.naturalWidth) return { img: e.img, frames: Math.max(1, def.idleFrames || 6) };
    } else if (variant === 'graze' && def.grazeStrip) {
      const e = imageCache.get(`animals:${key}:graze`);
      if (e && e.loaded && e.img.naturalWidth) return { img: e.img, frames: Math.max(1, def.grazeFrames || 6) };
    }
    return { img: baseEntry.img, frames: Math.max(1, def.frames || 4) };
  };

  if (a.state === 'fallen') {
    const src = getStrip('idle');
    const cellW = src.img.naturalWidth / src.frames;
    const cellH = src.img.naturalHeight;
    const drawH = (drawW * cellH) / cellW;
    drawShadowSprite(ctx, 'unit', 0, 1.0, drawW * 0.34, drawW * 0.13, 0.72);
    ctx.save();
    ctx.translate(0, -1.5);
    ctx.scale(a.facing || 1, 1);
    ctx.rotate(Math.PI * 0.46);
    ctx.drawImage(src.img, 0, 0, cellW, cellH, -drawW * anchorX, -drawH * 0.55, drawW, drawH);
    ctx.restore();
    return true;
  }

  const isFlyer = key === 'bird' || key === 'seagull' || key === 'eagle';
  if (isFlyer) {
    const img = baseEntry.img;
    const frameCount = Math.max(1, def.frames || 8);
    const cellW = img.naturalWidth / frameCount;
    const cellH = img.naturalHeight;
    const drawH = (drawW * cellH) / cellW;
    const alt = a.altitude || 64;
    const shadowScale = Math.max(0.68, 1.08 - alt * 0.003);
    drawShadowSprite(ctx, 'unit', 8, 6, drawW * 0.38 * shadowScale, drawW * 0.13 * shadowScale, 0.42 * shadowScale);

    const rate = key === 'bird' ? 1.35 : key === 'seagull' ? 1.25 : 1.15;
    const frameIdx = Math.floor(((a.phase * rate) % frameCount + frameCount) % frameCount);
    const bob = Math.sin(a.phase * 1.1) * 2.2;
    ctx.save();
    ctx.translate(0, -alt + bob);
    ctx.scale(a.facing || 1, 1);
    ctx.drawImage(img, frameIdx * cellW, 0, cellW, cellH, -drawW * anchorX, -drawH * anchorY, drawW, drawH);
    ctx.restore();
    return true;
  }

  if (key === 'butterfly') {
    const img = baseEntry.img;
    const frameCount = Math.max(1, def.frames || 8);
    const cellW = img.naturalWidth / frameCount;
    const cellH = img.naturalHeight;
    const drawH = (drawW * cellH) / cellW;
    const lift = 8 + Math.sin(a.phase * 0.75) * 3.5;
    const weaveX = Math.sin(a.phase * 0.4) * 1.4;
    drawShadowSprite(ctx, 'unit', weaveX + 2, 1.5, drawW * 0.22, drawW * 0.09, 0.28);
    const frameIdx = Math.floor(((a.phase * 1.9) % frameCount + frameCount) % frameCount);
    ctx.save();
    ctx.translate(weaveX, -lift);
    ctx.scale(a.facing || 1, 1);
    ctx.drawImage(img, frameIdx * cellW, 0, cellW, cellH, -drawW * anchorX, -drawH * anchorY, drawW, drawH);
    ctx.restore();
    return true;
  }

  if (key === 'duck' || key === 'swan') {
    const img = baseEntry.img;
    const frameCount = Math.max(1, def.frames || 8);
    const cellW = img.naturalWidth / frameCount;
    const cellH = img.naturalHeight;
    const drawH = (drawW * cellH) / cellW;
    // Dual staggered expanding water ripples
    for (let r = 0; r < 2; r++) {
      const rip = (time * 0.58 + (a.id || 0) * 0.31 + r * 0.5) % 1;
      ctx.strokeStyle = `rgba(218, 245, 255, ${(1 - rip) * 0.48})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0.6, drawW * 0.22 + rip * drawW * 0.42, drawW * 0.08 + rip * drawW * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (a.state === 'moving') {
      const dir = a.facing || 1;
      ctx.strokeStyle = 'rgba(225, 248, 255, 0.32)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-dir * drawW * 0.18, 0.2);
      ctx.lineTo(-dir * drawW * 0.68, -2.6);
      ctx.moveTo(-dir * drawW * 0.18, 1.0);
      ctx.lineTo(-dir * drawW * 0.68, 3.8);
      ctx.stroke();
    }

    const swimPhase = a.state === 'moving'
      ? time * 2.4 + (a.walkDist || 0) * 0.18 + (a.id || 0) * 0.9
      : time * 2.4 + (a.id || 0) * 0.9;
    const frameIdx = Math.floor((swimPhase % frameCount + frameCount) % frameCount);
    ctx.save();
    ctx.scale(a.facing || 1, 1);
    ctx.drawImage(img, frameIdx * cellW, 0, cellW, cellH, -drawW * anchorX, -drawH * anchorY, drawW, drawH);
    ctx.restore();
    return true;
  }

  // Land wildlife (deer, stag, rabbit, fox, boar, sheep, frog)
  let variant = 'walk';
  if (a.state === 'grazing' && def.grazeStrip) {
    variant = 'graze';
  } else if (a.state !== 'moving' && def.idleStrip) {
    variant = 'idle';
  }
  const src = getStrip(variant);
  const cellW = src.img.naturalWidth / src.frames;
  const cellH = src.img.naturalHeight;
  const drawH = (drawW * cellH) / cellW;
  const activeAnchorY = variant === 'graze' ? (def.grazeAnchorY ?? anchorY) : anchorY;

  let frameIdx = 0;
  let shadowScale = 1.0;
  let shadowAlpha = 0.86;
  if (a.state === 'moving') {
    if (key === 'rabbit' || key === 'frog') {
      // Lock hop frames 1:1 to sim's airborne/grounded hopPhase envelope (0..1)
      const hp = ((a.hopPhase || 0) % 1 + 1) % 1;
      frameIdx = Math.min(src.frames - 1, Math.floor(hp * src.frames));
      if (frameIdx >= 2 && frameIdx <= 5) {
        shadowScale = frameIdx === 4 ? 0.72 : 0.84;
        shadowAlpha = frameIdx === 4 ? 0.56 : 0.68;
      }
    } else {
      // Lock quadruped footsteps 1:1 to exact screen-space world pixels traveled!
      const stridePx = def.stridePx || 18;
      const walkDist = a.walkDist || 0;
      frameIdx = Math.floor(((walkDist / stridePx) * src.frames) % src.frames + src.frames) % src.frames;
    }
  } else if (variant === 'graze') {
    frameIdx = Math.floor(((time * 3.4 + (a.id || 0) * 1.1) % src.frames + src.frames) % src.frames);
  } else if (variant === 'idle') {
    frameIdx = Math.floor(((time * 3.0 + (a.id || 0) * 1.3) % src.frames + src.frames) % src.frames);
  } else if (a.state === 'grazing' && src.frames >= 4) {
    frameIdx = 3;
  }

  drawShadowSprite(ctx, 'unit', 0, -0.3, drawW * 0.36 * shadowScale, drawW * 0.14 * shadowScale, shadowAlpha);
  ctx.save();
  ctx.scale(a.facing || 1, 1);
  ctx.drawImage(src.img, frameIdx * cellW, 0, cellW, cellH, -drawW * anchorX, -drawH * activeAnchorY, drawW, drawH);
  ctx.restore();
  return true;
}

export function drawDonkeySprite(ctx, s, isMoving, phase, flipX, time, drawGoodIconFn) {
  const def = manifest?.animals?.donkey;
  const entry = imageCache.get('animals:donkey');
  if (!def || !entry || !entry.loaded || !entry.img.naturalWidth) return false;

  if (s.faction === 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 42, 42, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 13.5, 5.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const img = entry.img;
  const frameCount = Math.max(1, def.frames || 4);
  const cellW = img.naturalWidth / frameCount;
  const cellH = img.naturalHeight;
  const drawW = def.width || 32;
  const drawH = (drawW * cellH) / cellW;
  const dx = -drawW * (def.anchorX ?? 0.5);
  const dy = -drawH * (def.anchorY ?? 0.88);
  const frameIdx = isMoving
    ? Math.floor(((phase / (Math.PI * 0.5)) % frameCount + frameCount) % frameCount)
    : 0;

  ctx.save();
  ctx.scale(flipX, 1);
  ctx.drawImage(img, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawW, drawH);
  ctx.restore();

  if (s.carrying && drawGoodIconFn) {
    const saddleBob = isMoving && (frameIdx === 1 || frameIdx === 3) ? 1.1 : 0;
    drawGoodIconFn(ctx, -flipX * 1.2, -drawH * 0.56 - saddleBob, s.carrying.type, 0.88, false);
  }
  return true;
}

export function drawShadowSprite(ctx, kind, x, y, rx, ry, alpha = 1.0) {
  const entry = imageCache.get(`shadows:${kind}`);
  if (!entry || !entry.loaded || !entry.img.naturalWidth) return false;
  const def = manifest?.shadows?.[kind] || {};

  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  if (kind === 'flag') {
    const w = rx ?? def.width ?? 36;
    const h = ry ?? def.height ?? 22;
    const dx = x - w * (def.anchorX ?? 0.222);
    const dy = y - h * (def.anchorY ?? 0.318);
    ctx.drawImage(entry.img, dx, dy, w, h);
  } else {
    const w = rx * 2;
    const h = ry * 2;
    const dx = x - w * (def.anchorX ?? 0.5);
    const dy = y - h * (def.anchorY ?? 0.5);
    ctx.drawImage(entry.img, dx, dy, w, h);
  }
  ctx.restore();
  return true;
}

export function drawGroundDecal(ctx, key, cx, cy, w, h, alpha = 1.0) {
  const entry = imageCache.get(`ground:${key}`);
  if (!entry || !entry.loaded || !entry.img.naturalWidth) return false;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(entry.img, cx - w * 0.5, cy - h * 0.5, w, h);
  ctx.restore();
  return true;
}

export function drawFxSprite(ctx, key, cx, cy, w, h, alpha = 1.0, rotation = 0) {
  const entry = imageCache.get(`fx:${key}`);
  if (!entry || !entry.loaded || !entry.img.naturalWidth) return false;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate(rotation);
  ctx.drawImage(entry.img, -w * 0.5, -h * 0.5, w, h);
  ctx.restore();
  return true;
}

export function drawResourceSprite(ctx, key, cx = 0, cy = 0, size = 12.2) {
  const entry = imageCache.get(`resources:${key}`);
  if (!entry || !entry.loaded || !entry.img.naturalWidth) return false;
  const img = entry.img;
  const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
  const w = size;
  const h = size * aspect;
  ctx.drawImage(img, cx - w * 0.5, cy - h * 0.5, w, h);
  return true;
}

export function drawSiteSprite(ctx, key, wx, wy, hovered = false) {
  const def = manifest?.sites?.[key];
  const entry = imageCache.get(`sites:${key}`);
  if (!def || !entry || !entry.loaded || !entry.img.naturalWidth) return false;

  const img = entry.img;
  const s = hovered ? 1.22 : 1.0;
  const drawW = (def.width || 28) * s;
  const drawH = (drawW * img.naturalHeight) / img.naturalWidth;
  const dx = -drawW * (def.anchorX ?? 0.5);
  const dy = -drawH * (def.anchorY ?? 0.74);

  ctx.save();
  ctx.translate(wx, wy);
  ctx.globalAlpha = hovered ? 1.0 : key === 'flag' ? 0.80 : 0.92;
  if (hovered) {
    drawFxSprite(ctx, 'hover_ring_road', 0, 1.0, drawW * 1.15, drawW * 0.60, 0.95);
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
  return true;
}

function hashSeed(seed) {
  return Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
}

export function drawNatureSprite(ctx, key, wx, wy, scale, sway = 0, seed = 0, time = 0) {
  const def = manifest?.nature?.[key];
  const entry = imageCache.get(`nature:${key}`);
  if (!def || !entry || !entry.loaded || !entry.img.naturalWidth) return false;

  const h = hashSeed(seed);
  const isTreeSprite = key.startsWith('tree_');
  const isBushSprite = key === 'bush' || key === 'bush_autumn' || key === 'berries';
  // Micro-variation (0.88..1.12) & non-checkerboard 50% horizontal flip so forests never look stamped!
  const sizeVar = (isTreeSprite || isBushSprite) ? (0.88 + (((h >>> 8) & 255) / 255) * 0.24) : 1.0;
  const effScale = scale * sizeVar;

  const img = entry.img;
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  const drawW = def.width * effScale;
  const drawH = (drawW * natH) / natW;
  const flipX = ((h >>> 3) & 1) === 1 ? -1 : 1;

  ctx.save();
  ctx.translate(wx, wy);

  // Compact subtle root-soil blend under tree trunks so roots settle naturally into grass
  if (isTreeSprite) {
    drawGroundDecal(ctx, 'yard_small', 0, 1.2 * effScale, drawW * 0.34, drawW * 0.15, 0.20);
  }

  // Grounded PNG shadows aligned to the top-left sunlight (skip flat water/flower decals with shadowRx === 0)
  if ((def.shadowRx ?? 12) > 0) {
    if (isTreeSprite) {
      // Layer 1: wide soft cast canopy shadow shifted down-right
      const shX = 5.5 * effScale + sway * 0.08;
      const shY = 2.6 * effScale;
      const rx = (def.shadowRx || 18) * effScale * 1.42;
      const ry = (def.shadowRy || 8.5) * effScale * 1.48;
      if (!drawShadowSprite(ctx, 'canopy', shX, shY, rx, ry, 0.94)) {
        ctx.fillStyle = 'rgba(15, 30, 10, 0.30)';
        ctx.beginPath();
        ctx.ellipse(shX, shY, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Layer 2: tight dark root contact shadow anchoring flared roots to the ground
      if (!drawShadowSprite(ctx, 'canopy', 1.4 * effScale, 0.8 * effScale, rx * 0.44, ry * 0.44, 0.82)) {
        ctx.fillStyle = 'rgba(12, 24, 8, 0.34)';
        ctx.beginPath();
        ctx.ellipse(1.4 * effScale, 0.8 * effScale, rx * 0.44, ry * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isBushSprite) {
      const shX = 2.8 * effScale;
      const shY = 1.6 * effScale;
      const rx = (def.shadowRx || 12) * effScale * 1.24;
      const ry = (def.shadowRy || 5.5) * effScale * 1.28;
      if (!drawShadowSprite(ctx, 'ground', shX, shY, rx, ry, 0.88)) {
        ctx.fillStyle = 'rgba(15, 30, 10, 0.28)';
        ctx.beginPath();
        ctx.ellipse(shX, shY, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const shX = 3 * effScale + sway * 0.45;
      const shY = 1.5;
      const rx = (def.shadowRx || 12) * effScale * 1.25;
      const ry = (def.shadowRy || 5.5) * effScale * 1.35;
      if (!drawShadowSprite(ctx, 'ground', shX, shY, rx, ry, 0.92)) {
        ctx.fillStyle = 'rgba(10, 24, 8, 0.26)';
        ctx.beginPath();
        ctx.ellipse(4 * effScale + sway * 0.55, 1.5, (def.shadowRx || 13) * effScale, (def.shadowRy || 5.5) * effScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const dx = -drawW * (def.anchorX ?? 0.5);
  const dy = -drawH * (def.anchorY ?? 0.92);

  if (isTreeSprite) {
    // Pause wind-strip playback unless def.windEnabled === true (keeps trees crisp until redrawn frames land)
    const windEntry = def.windEnabled && def.windStrip ? imageCache.get(`nature:${key}:wind`) : null;
    ctx.scale(flipX, 1);
    if (windEntry && windEntry.loaded && windEntry.img.naturalWidth) {
      const wImg = windEntry.img;
      const frames = Math.max(1, def.windFrames || 12);
      const cw = wImg.naturalWidth / frames;
      const ch = wImg.naturalHeight;
      const gustSlow = Math.sin(time * 0.22 - wx * 0.003 - wy * 0.002) * 0.03;
      const rawPhase = time * 0.28 - wx * 0.0028 - wy * 0.0020 + (seed % 97) * 0.173 + gustSlow;
      const normPhase = ((rawPhase % 1) + 1) % 1;
      const frameIdx = Math.floor(normPhase * frames) % frames;
      const padX = def.windPadX || 0;
      const padTop = def.windPadTop || 0;
      const pxScale = drawW / natW;
      const wDrawW = drawW + padX * 2 * pxScale;
      const wDrawH = drawH + padTop * pxScale;
      const wDx = dx - padX * pxScale;
      const wDy = dy - padTop * pxScale;
      ctx.drawImage(wImg, frameIdx * cw, 0, cw, ch, wDx, wDy, wDrawW, wDrawH);
    } else {
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }
  } else if (def.sway && sway !== 0) {
    ctx.transform(flipX, 0, sway * 0.08, 1, 0, 0);
    ctx.drawImage(img, dx, dy, drawW, drawH);
  } else {
    ctx.transform(flipX, 0, 0, 1, 0, 0);
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  ctx.restore();
  return true;
}


export function getManifestSection(name) {
  return manifest ? manifest[name] : null;
}

export function getCachedImage(key) {
  return imageCache.get(key) || null;
}

export function loadSpriteImage(key, src) {
  loadImage(key, src);
}


export function drawFlagSprite(ctx, key, seed = 0, time = 0) {
  const def = manifest?.flags?.[key];
  if (!def) return false;

  const stripEntry = def.strip ? imageCache.get(`flags:${key}:strip`) : null;
  const baseEntry = def.base ? imageCache.get(`flags:${key}`) : null;
  const stripReady = stripEntry && stripEntry.loaded && stripEntry.img.naturalWidth;
  const baseReady = baseEntry && baseEntry.loaded && baseEntry.img.naturalWidth;
  if (!stripReady && !baseReady) return false;

  const img = stripReady ? stripEntry.img : baseEntry.img;
  const frameCount = stripReady ? Math.max(1, def.frames || 6) : 1;
  const cellW = img.naturalWidth / frameCount;
  const cellH = img.naturalHeight;
  const drawH = def.height || 34;
  const drawW = (drawH * cellW) / cellH;

  // Stand-free pre-baked PNG pole + cast banner shadow
  drawShadowSprite(ctx, 'flag', 0, 0.5, null, null, 0.96);

  const fps = def.fps || 6.5;
  const frameIdx = Math.floor(((time * fps + seed * 1.37) % frameCount + frameCount) % frameCount);
  const dx = -drawW * (def.anchorX ?? 0.355);
  const dy = -drawH * (def.anchorY ?? 0.789);

  ctx.drawImage(
    img,
    frameIdx * cellW, 0, cellW, cellH,
    dx, dy, drawW, drawH
  );

  return true;
}

export function getRoadSprites(key) {
  const def = manifest?.roads?.[key];
  if (!def) return null;
  const segEntry = def.segment ? imageCache.get(`roads:${key}:seg`) : null;
  const hubEntry = def.hub ? imageCache.get(`roads:${key}:hub`) : null;
  if (!segEntry || !segEntry.loaded || !segEntry.img.naturalWidth) return null;
  return {
    segImg: segEntry.img,
    hubImg: hubEntry && hubEntry.loaded && hubEntry.img.naturalWidth ? hubEntry.img : null,
    width: def.width || 18,
  };
}

export { drawHumanSprite, getWorkerAppearance } from './humanSprites.js';
