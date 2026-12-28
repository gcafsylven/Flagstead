// Flagstead v2 — Modular PNG Building Sprite & Animated Sub-Element Loader
// Keeps artwork (assets/buildings/<type>/base.png + shadow.png + anim/*.png) decoupled from code.

import { FACTION, FACTION_INFO } from './constants.js';
import { drawHumanSprite } from './humanSprites.js';
import { drawFxSprite, drawGroundDecal, drawShadowSprite } from './worldSprites.js';
import { ASSET_QUERY } from './version.js';

const resolveAssetUrl = (relPath) => new URL(`../${relPath}`, import.meta.url).href;
const MANIFEST_URL = `${resolveAssetUrl('assets/buildings/manifest.json')}?${ASSET_QUERY}`;

let manifestData = null;
let constructionData = null;
const imageCache = new Map(); // url -> { img, loaded, failed }
const buildingAnimStates = new Map(); // `${bldId}:${animIdx}` -> { lastTime, phase, vel }
const onReadyCallbacks = [];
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

export function whenBuildingSpritesReady(timeoutMs = 4500) {
  if (readyDone) return Promise.resolve();
  return Promise.race([
    readyPromise,
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export function onBuildingSpritesUpdated(cb) {
  if (typeof cb === 'function') onReadyCallbacks.push(cb);
}

function notifyUpdated() {
  for (const cb of onReadyCallbacks) {
    try { cb(); } catch { /* ignore */ }
  }
}

function loadImage(url) {
  if (imageCache.has(url)) return imageCache.get(url);
  const entry = { img: null, loaded: false, failed: false };
  imageCache.set(url, entry);
  if (typeof Image === 'undefined') return entry;

  const img = new Image();
  const p = new Promise((resolve) => {
    img.onload = () => {
      entry.img = img;
      entry.loaded = true;
      notifyUpdated();
      resolve();
    };
    img.onerror = () => {
      entry.failed = true;
      resolve();
    };
  });
  pendingImgPromises.push(p);
  img.src = /^https?:|^data:|^blob:/.test(url) ? url : resolveAssetUrl(url);
  return entry;
}

export function initBuildingSprites() {
  if (typeof fetch === 'undefined') {
    finishReady();
    return;
  }
  fetch(MANIFEST_URL)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || !data.buildings) {
        finishReady();
        return;
      }
      manifestData = data.buildings;
      constructionData = data.construction || null;
      if (constructionData) {
        if (constructionData.stage0) loadImage(`${constructionData.stage0}?${ASSET_QUERY}`);
        for (const [grp, urls] of Object.entries(constructionData)) {
          if (grp !== 'stage0' && Array.isArray(urls)) {
            for (const url of urls) loadImage(`${url}?${ASSET_QUERY}`);
          }
        }
      }
      for (const cfg of Object.values(manifestData)) {
        if (cfg.base) loadImage(`${cfg.base}?${ASSET_QUERY}`);
        if (cfg.base_ai) loadImage(`${cfg.base_ai}?${ASSET_QUERY}`);
        if (cfg.dirt) loadImage(`${cfg.dirt}?${ASSET_QUERY}`);
        if (cfg.shadow) loadImage(`${cfg.shadow}?${ASSET_QUERY}`);
        if (Array.isArray(cfg.animations)) {
          for (const anim of cfg.animations) {
            if (anim.strip) loadImage(`${anim.strip}?${ASSET_QUERY}`);
            if (anim.strip_ai) loadImage(`${anim.strip_ai}?${ASSET_QUERY}`);
            if (Array.isArray(anim.frames)) {
              for (const fUrl of anim.frames) loadImage(`${fUrl}?${ASSET_QUERY}`);
            }
          }
        }
      }
      notifyUpdated();
      Promise.allSettled(pendingImgPromises).then(finishReady);
    })
    .catch(() => { finishReady(); });
}

// Door position relative to the entrance flag (world px). Door sits just above the flag so roads
// and workers approach the front door head-on. Override per building via manifest doorDx / doorDy.
export function getBuildingDoorOffset(type) {
  const cfg = manifestData && manifestData[type];
  return { dx: cfg?.doorDx ?? 0, dy: cfg?.doorDy ?? -14 };
}

export function getPngBuildingConfig(type) {
  if (!manifestData || !manifestData[type]) return null;
  const cfg = manifestData[type];
  const baseEntry = cfg.base ? imageCache.get(`${cfg.base}?${ASSET_QUERY}`) : null;
  if (!baseEntry || !baseEntry.loaded || !baseEntry.img) return null;
  return { cfg, img: baseEntry.img };
}

function drawSoftSmoke(ctx, cx, cy, time) {
  for (let i = 0; i < 4; i++) {
    const p = (time * 0.45 + i / 4) % 1;
    const alpha = Math.sin(p * Math.PI) * 0.52;
    const sx = cx + p * 14 + Math.sin(p * 6 + i) * 2.4;
    const sy = cy - p * 26;
    const sz = 9 + p * 16;
    if (!drawFxSprite(ctx, 'smoke_puff', sx, sy, sz, sz, alpha, p * 1.4 + i)) {
      ctx.fillStyle = `rgba(242, 238, 230, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sz * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBuildingYardAndShadow(ctx, type, cfg, drawW, drawH, ox, oy, shadowAlpha = 1.0) {
  const yardCx = ox + drawW * 0.50;
  const isMine = type.endsWith('_mine');
  const isHQ = type === 'headquarters';
  const yardW = drawW * (isHQ ? 1.62 : isMine ? 1.28 : 1.66);
  const yardH = drawW * (isHQ ? 0.80 : isMine ? 0.64 : 0.82);
  const yardCy = oy + drawH - yardH * (isHQ ? 0.38 : 0.32);

  // 1a. Wide organic packed-earth, pebble & mossy-edge yard apron to blend buildings smoothly into grass
  const yardKey = isHQ || cfg.yard === 'large' ? 'yard_large' : cfg.yard === 'medium' ? 'yard_medium' : 'yard_small';
  const yardAlpha = isMine ? 0.78 : type === 'well' ? 0.84 : 0.98;
  drawGroundDecal(ctx, yardKey, yardCx, yardCy, yardW, yardH, yardAlpha);

  // 1b. Per-building PNG ground-contact dirt skirt hugging walls & doorstep
  const dirtEntry = cfg.dirt && cfg.dirtBox ? imageCache.get(`${cfg.dirt}?${ASSET_QUERY}`) : null;
  if (dirtEntry && dirtEntry.loaded && dirtEntry.img.naturalWidth) {
    const db = cfg.dirtBox;
    ctx.save();
    ctx.globalAlpha *= 0.92;
    ctx.drawImage(dirtEntry.img, db.x * drawW, db.y * drawW, db.w * drawW, db.h * drawW);
    ctx.restore();
  }

  // 1c. Pre-baked Forest-Moss PNG cast shadow + contact occlusion
  if (cfg.shadow && cfg.shadowBox) {
    const shEntry = imageCache.get(`${cfg.shadow}?${ASSET_QUERY}`);
    if (shEntry && shEntry.loaded && shEntry.img.naturalWidth) {
      const sb = cfg.shadowBox;
      ctx.save();
      if (shadowAlpha < 1.0) ctx.globalAlpha *= shadowAlpha;
      ctx.drawImage(shEntry.img, sb.x * drawW, sb.y * drawW, sb.w * drawW, sb.h * drawW);
      ctx.restore();
      return;
    }
  }
  drawShadowSprite(ctx, 'ground', yardCx, yardCy, drawW * 0.44, drawW * 0.22, shadowAlpha);
}

function drawAnimParticles(ctx, particles, ox, oy, drawW, drawH, time, alpha = 1) {
  if (!particles || particles.kind !== 'zzz' || alpha <= 0.01) return;
  const px = ox + drawW * (particles.x ?? 0.5);
  const py = oy + drawH * (particles.y ?? 0.5);
  const chars = ['z', 'z', 'Z'];
  const cycle = particles.cycleSec || 2.6;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const p = (time / cycle + i / 3) % 1;
    const a = Math.sin(p * Math.PI) * (p < 0.15 ? p / 0.15 : 1) * alpha;
    if (a <= 0.02) continue;
    const dx = p * 12 + Math.sin(p * Math.PI * 2 + i) * 2.1;
    const dy = -p * 24;
    const fontSize = 5.2 + p * 4.0;
    const rot = -0.18 + Math.sin(p * Math.PI * 2 + i) * 0.16;

    ctx.save();
    ctx.translate(px + dx, py + dy);
    ctx.rotate(rot);
    ctx.globalAlpha *= Math.max(0, Math.min(1, a));
    ctx.font = `bold ${fontSize.toFixed(1)}px Georgia, serif`;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#352110';
    ctx.strokeText(chars[i], 0, 0);
    ctx.fillStyle = '#fff8dd';
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function getAnimPhaseAlpha(anim, bldCtx) {
  if (anim.phaseStart === undefined || anim.phaseEnd === undefined) return 1;
  if (!bldCtx || typeof bldCtx.workProgress !== 'number') return 0;
  const p = bldCtx.workProgress;
  const fade = anim.fadePhase ?? 0.05;
  if (p < anim.phaseStart || p > anim.phaseEnd) return 0;
  if (fade <= 0) return 1;
  const fadeIn = Math.min(1, (p - anim.phaseStart) / fade);
  const fadeOut = Math.min(1, (anim.phaseEnd - p) / fade);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

function evalWalkRoute(route, workProgress, ox, oy, drawW, drawH) {
  if (!route || !Array.isArray(route.waypoints) || route.waypoints.length < 2) return null;
  let u = -1;
  let reversed = false;
  if (workProgress >= route.enterStart && workProgress <= route.enterEnd) {
    u = (workProgress - route.enterStart) / Math.max(0.001, route.enterEnd - route.enterStart);
    reversed = false;
  } else if (workProgress >= route.exitStart && workProgress <= route.exitEnd) {
    u = (workProgress - route.exitStart) / Math.max(0.001, route.exitEnd - route.exitStart);
    reversed = true;
  } else {
    return null;
  }

  const pts = (reversed ? [...route.waypoints].reverse() : route.waypoints).map((pt) => ({
    x: ox + drawW * pt.x,
    y: oy + drawH * pt.y,
  }));
  const segLens = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen < 0.01) return null;

  const targetDist = Math.max(0, Math.min(1, u)) * totalLen;
  let acc = 0;
  let wx = pts[0].x;
  let wy = pts[0].y;
  let segDX = pts[pts.length - 1].x - pts[0].x;
  const overallDX = segDX;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (acc + len >= targetDist || i === segLens.length - 1) {
      const f = len > 0.001 ? Math.max(0, Math.min(1, (targetDist - acc) / len)) : 0;
      wx = pts[i].x + (pts[i + 1].x - pts[i].x) * f;
      wy = pts[i].y + (pts[i + 1].y - pts[i].y) * f;
      segDX = pts[i + 1].x - pts[i].x;
      break;
    }
    acc += len;
  }

  const flipX = (Math.abs(segDX) >= 3 ? segDX : overallDX) < 0 ? -1 : 1;
  const fadeAlpha = !reversed
    ? (u < 0.15 ? u / 0.15 : 1)
    : (u > 0.85 ? (1 - u) / 0.15 : 1);
  return { wx, wy, flipX, walkDist: targetDist, alpha: Math.max(0, Math.min(1, fadeAlpha)) };
}

function drawWalkRouteWorker(ctx, route, faction, ox, oy, drawW, drawH, time, bldCtx) {
  const pos = evalWalkRoute(route, bldCtx.workProgress, ox, oy, drawW, drawH);
  if (!pos || pos.alpha <= 0.01) return;
  const fakeSettler = {
    id: (bldCtx.id || 1) * 13,
    role: route.role || 'carrier',
    faction,
    state: 'walking',
    walkDist: pos.walkDist,
  };
  ctx.save();
  ctx.translate(pos.wx, pos.wy);
  ctx.globalAlpha *= pos.alpha;
  drawShadowSprite(ctx, 'unit', 0, 1, 12, 5.5, 0.55);
  drawHumanSprite(ctx, 'villager', fakeSettler, true, pos.walkDist, pos.flipX, 0.95, time);
  ctx.restore();
}

function drawBuildingAnimOverlay(ctx, anim, animIdx, faction, ox, oy, drawW, drawH, time, active, bldCtx) {
  const mode = anim.mode || (anim.onlyWhenActive ? 'active' : 'always');
  if (active && anim.walkRoute && bldCtx && typeof bldCtx.workProgress === 'number') {
    drawWalkRouteWorker(ctx, anim.walkRoute, faction, ox, oy, drawW, drawH, time, bldCtx);
  }
  let layerAlpha = 1;
  if (mode === 'active') {
    if (!active) return;
    layerAlpha = getAnimPhaseAlpha(anim, bldCtx);
    if (layerAlpha <= 0.01) return;
  } else if (mode === 'inactive') {
    if (active) return;
    layerAlpha = getAnimPhaseAlpha(anim, bldCtx);
    if (layerAlpha <= 0.01) return;
  }

  const fps = anim.fps || 8;
  const isStrip = !!anim.strip;
  const frameCount = isStrip
    ? Math.max(1, anim.frameCount || 1)
    : (Array.isArray(anim.frames) ? anim.frames.length : 0);
  if (frameCount <= 0) return;

  let frameIdx = 0;
  if (mode === 'spin') {
    if (bldCtx && bldCtx.id !== undefined) {
      const key = `${bldCtx.id}:${animIdx}`;
      let st = buildingAnimStates.get(key);
      if (!st) {
        st = { lastTime: time, phase: 0, vel: active ? 1 : 0 };
        buildingAnimStates.set(key, st);
      }
      const dt = Math.max(0, Math.min(0.1, time - st.lastTime));
      st.lastTime = time;
      const coastSec = Math.max(0.1, anim.coastSec || 0.6);
      const rate = dt / coastSec;
      if (active) st.vel = Math.min(1, st.vel + rate * 1.4);
      else st.vel = Math.max(0, st.vel - rate);
      st.phase = (st.phase + fps * st.vel * dt) % frameCount;
      frameIdx = ((Math.floor(st.phase) % frameCount) + frameCount) % frameCount;
    } else if (active) {
      frameIdx = ((Math.floor(time * fps) % frameCount) + frameCount) % frameCount;
    } else {
      frameIdx = 0;
    }
  } else {
    frameIdx = ((Math.floor(time * fps) % frameCount) + frameCount) % frameCount;
  }

  const ancX = anim.anchorX ?? 0.5;
  const ancY = anim.anchorY ?? 0.5;

  ctx.save();
  if (layerAlpha < 1) ctx.globalAlpha *= layerAlpha;
  if (isStrip) {
    const stripUrl = (faction === FACTION.AI && anim.strip_ai) ? anim.strip_ai : anim.strip;
    const sEntry = imageCache.get(`${stripUrl}?${ASSET_QUERY}`);
    if (sEntry && sEntry.loaded && sEntry.img && sEntry.img.naturalWidth) {
      const img = sEntry.img;
      const cw = img.naturalWidth / frameCount;
      const ch = img.naturalHeight;
      const aw = drawW * (anim.w ?? 0.25);
      const ah = aw * (ch / Math.max(1, cw));
      const ax = ox + drawW * (anim.x ?? 0.5) - aw * ancX;
      const ay = oy + drawH * (anim.y ?? 0.5) - ah * ancY;
      ctx.drawImage(img, frameIdx * cw, 0, cw, ch, ax, ay, aw, ah);
    }
  } else {
    const fEntry = imageCache.get(`${anim.frames[frameIdx]}?${ASSET_QUERY}`);
    if (fEntry && fEntry.loaded && fEntry.img && fEntry.img.naturalWidth) {
      const img = fEntry.img;
      const aw = drawW * (anim.w ?? 0.25);
      const ah = aw * (img.naturalHeight / Math.max(1, img.naturalWidth));
      const ax = ox + drawW * (anim.x ?? 0.5) - aw * ancX;
      const ay = oy + drawH * (anim.y ?? 0.5) - ah * ancY;
      ctx.drawImage(img, ax, ay, aw, ah);
    }
  }
  ctx.restore();

  if (anim.particles) {
    drawAnimParticles(ctx, anim.particles, ox, oy, drawW, drawH, time, layerAlpha);
  }
}

// Draw a PNG building sprite (with PNG yard, PNG cast shadow, and multi-frame animated elements)
export function drawPngBuilding(ctx, type, faction, time = 0, active = true, bldCtx = null) {
  const ready = getPngBuildingConfig(type);
  if (!ready) return false;

  const { cfg, img } = ready;
  let drawImg = img;
  if (faction === FACTION.AI && cfg.base_ai) {
    const aiEntry = imageCache.get(`${cfg.base_ai}?${ASSET_QUERY}`);
    if (aiEntry && aiEntry.loaded && aiEntry.img) drawImg = aiEntry.img;
  }

  const drawW = cfg.width || 140;
  const aspect = drawImg.naturalHeight / Math.max(1, drawImg.naturalWidth);
  const drawH = drawW * aspect;
  const ox = -drawW * (cfg.anchorX ?? 0.5);
  const oy = -drawH * (cfg.anchorY ?? 0.8);

  drawBuildingYardAndShadow(ctx, type, cfg, drawW, drawH, ox, oy, 1.0);

  // 2. Main static high-res transparent PNG building sprite
  ctx.drawImage(drawImg, ox, oy, drawW, drawH);

  // 3. Multi-frame animated sub-element PNG overlays (strips or frame arrays, optional phase, walkRoute & particles)
  if (Array.isArray(cfg.animations)) {
    for (let i = 0; i < cfg.animations.length; i++) {
      drawBuildingAnimOverlay(ctx, cfg.animations[i], i, faction, ox, oy, drawW, drawH, time, active, bldCtx);
    }
  }

  // 4. Subtle live chimney smoke when active
  if (active && Array.isArray(cfg.smoke)) {
    for (const sm of cfg.smoke) {
      drawSoftSmoke(ctx, ox + drawW * sm.x, oy + drawH * sm.y, time);
    }
  }

  // 5. Rival AI faction heraldic banner marker so red vs blue buildings are unmistakable
  const hasFactionAnim = Array.isArray(cfg.animations) && cfg.animations.some((a) => a.strip_ai);
  if (faction === FACTION.AI && !hasFactionAnim) {
    const fInfo = FACTION_INFO[faction];
    const bx = ox + drawW * 0.52;
    const by = oy + drawH * 0.16;
    const wave = Math.sin(time * 4) * 2;
    ctx.strokeStyle = '#3b2410';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by + 10); ctx.lineTo(bx, by - 10); ctx.stroke();
    ctx.fillStyle = fInfo.color;
    ctx.beginPath();
    ctx.moveTo(bx, by - 10);
    ctx.lineTo(bx + 15, by - 6 + wave);
    ctx.lineTo(bx, by - 1);
    ctx.closePath();
    ctx.fill();
  }

  return true;
}

// 4-Stage PNG Framing Construction:
//   Stage 0 (p < 0.05): Wooden construction sign + square stone block
//   Stage 1 (0.05..0.36): Foundation stone blocks, sill beams & rising corner posts
//   Stage 2 (0.36..0.68): Full open wall timber framing, braces & doorway
//   Stage 3 (0.68..0.99): Open roof rafters, trusses & builder scaffold
//   Stage 4 (active): Ready building facade (base.png)
export function drawPngBuildingConstruction(ctx, bld, def, fInfo) {
  if (!manifestData || !manifestData[bld.type] || !constructionData) return false;

  const cfg = manifestData[bld.type];
  const rawP = Math.max(0, Math.min(1, bld.buildProgress || 0));
  let barY = -34;

  if (rawP < 0.05) {
    // Stage 0: Just a sign and a square stone!
    const s0Entry = constructionData.stage0 ? imageCache.get(`${constructionData.stage0}?${ASSET_QUERY}`) : null;
    if (!s0Entry || !s0Entry.loaded || !s0Entry.img.naturalWidth) return false;

    const sImg = s0Entry.img;
    drawGroundDecal(ctx, 'yard_small', 0, -2, 48, 24, 0.42);
    const drawW = Math.min(84, Math.max(66, (cfg.width || 100) * 0.70));
    const drawH = drawW * (sImg.naturalHeight / Math.max(1, sImg.naturalWidth));
    const ox = -drawW * 0.5;
    const oy = -drawH * 0.72;
    ctx.drawImage(sImg, ox, oy, drawW, drawH);
    barY = oy + drawH * 0.34 - 8;
  } else {
    // Stages 1..3: Reusable open skeleton timber framing per shape group
    const grp = cfg.frameGroup || 'cottage';
    const stages = constructionData[grp] || constructionData.cottage;
    const stageIdx = rawP < 0.36 ? 0 : rawP < 0.68 ? 1 : 2;
    const fUrl = Array.isArray(stages) ? stages[stageIdx] : null;
    const fEntry = fUrl ? imageCache.get(`${fUrl}?${ASSET_QUERY}`) : null;
    if (!fEntry || !fEntry.loaded || !fEntry.img.naturalWidth) return false;

    const fImg = fEntry.img;
    const drawW = cfg.width || 110;
    const drawH = drawW * (fImg.naturalHeight / Math.max(1, fImg.naturalWidth));
    const ox = -drawW * (cfg.anchorX ?? 0.5);
    const oy = -drawH * (cfg.anchorY ?? 0.74);

    drawBuildingYardAndShadow(ctx, bld.type, cfg, drawW, drawH, ox, oy, 0.22 + 0.38 * rawP);
    ctx.drawImage(fImg, ox, oy, drawW, drawH);
    barY = oy + drawH * (stageIdx === 0 ? 0.44 : stageIdx === 1 ? 0.20 : 0.05) - 8;
  }

  // Warm carved-wood progress bar floating cleanly above construction stage
  ctx.fillStyle = 'rgba(20, 15, 10, 0.84)';
  ctx.beginPath();
  ctx.roundRect(-24, barY - 4.5, 48, 8, 3.5);
  ctx.fill();
  ctx.fillStyle = fInfo.light;
  ctx.beginPath();
  ctx.roundRect(-22.5, barY - 3.0, 45 * Math.max(0.05, rawP), 5, 2.5);
  ctx.fill();
  return true;
}

// Clean translucent deployment ghost (base PNG + resting spin/thumb overlays, no muddy dirt/shadow blob)
export function drawPngBuildingGhost(ctx, type, ok = true) {
  const ready = getPngBuildingConfig(type);
  if (!ready) return false;

  const { cfg, img } = ready;
  const drawW = cfg.width || 140;
  const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
  const drawH = drawW * aspect;
  const ox = -drawW * (cfg.anchorX ?? 0.5);
  const oy = -drawH * (cfg.anchorY ?? 0.8);

  ctx.save();
  ctx.globalAlpha = ok ? 0.62 : 0.34;
  if ('filter' in ctx) {
    ctx.filter = ok
      ? 'grayscale(0.65) brightness(1.12) contrast(1.04)'
      : 'grayscale(1) brightness(0.95) sepia(0.35) hue-rotate(-35deg)';
  }
  ctx.drawImage(img, ox, oy, drawW, drawH);

  if (Array.isArray(cfg.animations)) {
    for (const anim of cfg.animations) {
      if (!anim.showInThumb && anim.mode !== 'spin') continue;
      const fc = anim.strip ? Math.max(1, anim.frameCount || 1) : 1;
      const url = anim.strip || anim.frames?.[0];
      const entry = url ? imageCache.get(`${url}?${ASSET_QUERY}`) : null;
      if (!entry || !entry.loaded || !entry.img || !entry.img.naturalWidth) continue;
      const cw = entry.img.naturalWidth / fc;
      const ch = entry.img.naturalHeight;
      const aw = drawW * (anim.w ?? 0.25);
      const ah = aw * (ch / Math.max(1, cw));
      const ax = ox + drawW * (anim.x ?? 0.5) - aw * (anim.anchorX ?? 0.5);
      const ay = oy + drawH * (anim.y ?? 0.5) - ah * (anim.anchorY ?? 0.5);
      ctx.drawImage(entry.img, 0, 0, cw, ch, ax, ay, aw, ah);
    }
  }
  ctx.restore();
  return true;
}

// Render crisp Build Menu thumbnail directly from the building's PNG sprite (+ resting spin/thumb overlays)!
export function drawPngBuildingThumb(ctx, type, canvasW, canvasH) {
  const ready = getPngBuildingConfig(type);
  if (!ready) return false;

  const { cfg, img } = ready;
  const padX = 12;
  const padY = 10;
  const maxW = canvasW - padX * 2;
  const maxH = canvasH - padY * 2;

  // Include resting showInThumb/spin overlays in thumbnail bounds so protruding windmill sails aren't clipped
  let minU = 0, maxU = 1, minV = 0, maxV = 1;
  const baseAspect = img.naturalHeight / Math.max(1, img.naturalWidth);
  const thumbOverlays = Array.isArray(cfg.animations)
    ? cfg.animations.filter((a) => a.showInThumb || a.mode === 'spin')
    : [];
  for (const anim of thumbOverlays) {
    const fc = anim.strip ? Math.max(1, anim.frameCount || 1) : 1;
    const url = anim.strip || anim.frames?.[0];
    const entry = url ? imageCache.get(`${url}?${ASSET_QUERY}`) : null;
    if (!entry || !entry.loaded || !entry.img || !entry.img.naturalWidth) continue;
    const cw = entry.img.naturalWidth / fc;
    const ch = entry.img.naturalHeight;
    const awNorm = anim.w ?? 0.25;
    const ahNorm = (awNorm * (ch / Math.max(1, cw))) / baseAspect;
    const ancX = anim.anchorX ?? 0.5;
    const ancY = anim.anchorY ?? 0.5;
    const x0 = (anim.x ?? 0.5) - awNorm * ancX;
    const y0 = (anim.y ?? 0.5) - ahNorm * ancY;
    minU = Math.min(minU, x0);
    maxU = Math.max(maxU, x0 + awNorm);
    minV = Math.min(minV, y0);
    maxV = Math.max(maxV, y0 + ahNorm);
  }

  const spanW = img.naturalWidth * (maxU - minU);
  const spanH = img.naturalHeight * (maxV - minV);
  const scale = Math.min(maxW / spanW, maxH / spanH);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const x = (canvasW - (maxU - minU) * w) * 0.5 - minU * w;
  const y = (canvasH - (maxV - minV) * h) * 0.5 - minV * h + 2;

  // Soft PNG shadow inside thumbnail
  if (!drawShadowSprite(ctx, 'ground', x + w * 0.5, y + h * 0.84, w * 0.42, h * 0.17, 0.85)) {
    ctx.fillStyle = 'rgba(10, 24, 8, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.84, w * 0.38, h * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.drawImage(img, x, y, w, h);

  for (const anim of thumbOverlays) {
    const fc = anim.strip ? Math.max(1, anim.frameCount || 1) : 1;
    const url = anim.strip || anim.frames?.[0];
    const entry = url ? imageCache.get(`${url}?${ASSET_QUERY}`) : null;
    if (!entry || !entry.loaded || !entry.img || !entry.img.naturalWidth) continue;
    const cw = entry.img.naturalWidth / fc;
    const ch = entry.img.naturalHeight;
    const aw = w * (anim.w ?? 0.25);
    const ah = aw * (ch / Math.max(1, cw));
    const ax = x + w * (anim.x ?? 0.5) - aw * (anim.anchorX ?? 0.5);
    const ay = y + h * (anim.y ?? 0.5) - ah * (anim.anchorY ?? 0.5);
    ctx.drawImage(entry.img, 0, 0, cw, ch, ax, ay, aw, ah);
  }
  return true;
}

// Kick off manifest & sprite loading immediately in browser environments
initBuildingSprites();
