// =========================================================================
// V2 HUMAN CHARACTER STRIP, TUNIC RECOLORING & PROFESSION HAT ENGINE
// Split from worldSprites.js so art/animation sessions stay tiny & focused.
// =========================================================================

import { getWorkFrameIdx } from './constants.js';
import { getCachedImage, getManifestSection } from './worldSprites.js';

const tintedStripCache = new Map(); // "stripKey:#hex" -> HTMLCanvasElement

const ROLE_APPEARANCE = {
  builder:       { tunicHex: '#dfa428', hatKey: 'builder' },
  carpenter:     { tunicHex: '#c27b2b', hatKey: 'builder' },
  woodcutter:    { tunicHex: '#2d752a', hatKey: 'woodsman' },
  forester:      { tunicHex: '#559e38', hatKey: 'woodsman' },
  hunter:        { tunicHex: '#226e4e', hatKey: 'woodsman' },
  scout:         { tunicHex: '#226e4e', hatKey: 'woodsman' },
  stonemason:    { tunicHex: '#7a8899', hatKey: 'miner' },
  miner:         { tunicHex: '#4c5561', hatKey: 'miner' },
  farmer:        { tunicHex: '#c98c30', hatKey: 'straw' },
  pigbreeder:    { tunicHex: '#8a5a34', hatKey: 'straw' },
  donkeybreeder: { tunicHex: '#8a5a34', hatKey: 'straw' },
  baker:         { tunicHex: '#dfd7c5', hatKey: 'baker' },
  miller:        { tunicHex: '#dfd7c5', hatKey: 'baker' },
  cook:          { tunicHex: '#cf5b27', hatKey: 'baker' },
  fisher:        { tunicHex: '#297ca3', hatKey: 'fisher' },
  wellworker:    { tunicHex: '#297ca3', hatKey: 'fisher' },
  smith:         { tunicHex: '#873528', hatKey: 'smith' },
  smelter:       { tunicHex: '#873528', hatKey: 'smith' },
  toolsmith:     { tunicHex: '#873528', hatKey: 'smith' },
  brewer:        { tunicHex: '#964c26', hatKey: 'smith' },
  butcher:       { tunicHex: '#964c26', hatKey: 'smith' },
  minter:        { tunicHex: '#964c26', hatKey: 'smith' },
  geologist:     { tunicHex: '#7a3fa8', hatKey: 'scholar' },
  teacher:       { tunicHex: '#355385', hatKey: 'scholar' },
};

export function getWorkerAppearance(s) {
  if (s.role === 'child') {
    return {
      tunicHex: s.gender === 'female' ? '#de6a6a' : '#469c68',
      hatKey: null,
    };
  }
  if (s.role === 'resident') {
    return s.gender === 'female'
      ? { tunicHex: '#c95a49', hatKey: null }
      : { tunicHex: '#587d44', hatKey: null };
  }
  if (s.role === 'carrier') {
    return {
      tunicHex: s.faction === 1 ? '#cc3535' : '#2d78e0',
      hatKey: null,
    };
  }
  return ROLE_APPEARANCE[s.role] || {
    tunicHex: s.faction === 1 ? '#cc3535' : '#2d78e0',
    hatKey: null,
  };
}

function getTintedHumanStrip(stripKey, baseImg, maskEntry, hexColor) {
  if (!hexColor || typeof document === 'undefined') return baseImg;
  if (!maskEntry || !maskEntry.loaded || !maskEntry.img.naturalWidth) return baseImg;

  const key = `${stripKey}:${hexColor}`;
  if (tintedStripCache.has(key)) return tintedStripCache.get(key);

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const maskImg = maskEntry.img;
  if (maskImg.naturalWidth !== w || maskImg.naturalHeight !== h) return baseImg;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const cctx = canvas.getContext('2d');
  cctx.drawImage(baseImg, 0, 0);
  const baseData = cctx.getImageData(0, 0, w, h);

  const mCanvas = document.createElement('canvas');
  mCanvas.width = w;
  mCanvas.height = h;
  const mctx = mCanvas.getContext('2d');
  mctx.drawImage(maskImg, 0, 0);
  const mData = mctx.getImageData(0, 0, w, h).data;

  const tr = parseInt(hexColor.slice(1, 3), 16);
  const tg = parseInt(hexColor.slice(3, 5), 16);
  const tb = parseInt(hexColor.slice(5, 7), 16);
  const bd = baseData.data;

  for (let i = 0; i < bd.length; i += 4) {
    const ma = mData[i + 3];
    if (ma === 0 || bd[i + 3] === 0) continue;
    const wgt = ma / 255;
    const shade = mData[i] / 180;
    const nr = Math.min(255, tr * shade);
    const ng = Math.min(255, tg * shade);
    const nb = Math.min(255, tb * shade);
    bd[i] = Math.round(bd[i] * (1 - wgt) + nr * wgt);
    bd[i + 1] = Math.round(bd[i + 1] * (1 - wgt) + ng * wgt);
    bd[i + 2] = Math.round(bd[i + 2] * (1 - wgt) + nb * wgt);
  }
  cctx.putImageData(baseData, 0, 0);
  tintedStripCache.set(key, canvas);
  return canvas;
}

function drawWorkerHat(ctx, hatKey, def, animName, frameIdx, dx, dy, drawW, drawH, charScale) {
  if (!hatKey) return;
  const hatDef = getManifestSection('hats')?.[hatKey];
  const hatEntry = getCachedImage(`hats:${hatKey}`);
  const anchor = def?.headAnchors?.[animName]?.[frameIdx];
  if (!hatDef || !hatEntry || !hatEntry.loaded || !hatEntry.img.naturalWidth || !anchor) return;

  const hImg = hatEntry.img;
  const sizeRatio = (def?.height || 25) / 36;
  const hw = (hatDef.width || 20) * sizeRatio * charScale;
  const hh = (hw * hImg.naturalHeight) / Math.max(1, hImg.naturalWidth);
  const hx = dx + anchor.x * drawW;
  const hy = dy + anchor.y * drawH;

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(anchor.rot || 0);
  ctx.drawImage(hImg, -hw * (hatDef.anchorX ?? 0.5), -hh * (hatDef.anchorY ?? 0.65), hw, hh);
  ctx.restore();
}

function drawWalkingRoleTool(ctx, role, charScale, sizeRatio, frameIdx, isMoving) {
  let tool = null;
  if (role === 'fisher') tool = 'rod';
  else if (role === 'hunter') tool = 'bow';
  else if (role === 'scout') tool = 'staff';
  else if (role === 'woodcutter') tool = 'axe';
  else if (role === 'stonemason' || role === 'miner' || role === 'geologist') tool = 'pickaxe';
  else if (role === 'farmer') tool = 'scythe';
  else if (role === 'forester') tool = 'spade';
  else if (role === 'builder' || role === 'carpenter') tool = 'hammer';
  if (!tool) return;

  const sc = sizeRatio * charScale;
  const swing = isMoving ? Math.sin((frameIdx / 8) * Math.PI * 2) * 0.14 : 0;
  ctx.save();
  ctx.translate(4.8 * sc, -13.0 * sc);
  ctx.rotate(swing);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'rod') {
    ctx.strokeStyle = '#a87c3e';
    ctx.lineWidth = 1.65 * sc;
    ctx.beginPath();
    ctx.moveTo(-2.5 * sc, 3.0 * sc);
    ctx.lineTo(13.5 * sc, -11.0 * sc);
    ctx.stroke();
    // Tiny dangling line & red-white bobber while walking
    ctx.strokeStyle = 'rgba(232, 244, 252, 0.85)';
    ctx.lineWidth = 0.7 * sc;
    ctx.beginPath();
    ctx.moveTo(13.5 * sc, -11.0 * sc);
    ctx.lineTo(13.5 * sc, -5.0 * sc);
    ctx.stroke();
    ctx.fillStyle = '#dd342c';
    ctx.beginPath();
    ctx.arc(13.5 * sc, -4.4 * sc, 1.35 * sc, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f2ec';
    ctx.beginPath();
    ctx.arc(13.5 * sc, -4.4 * sc, 1.35 * sc, 0, Math.PI);
    ctx.fill();
  } else if (tool === 'bow') {
    ctx.strokeStyle = '#7c4c24';
    ctx.lineWidth = 1.65 * sc;
    ctx.beginPath();
    ctx.arc(1.5 * sc, -1.5 * sc, 7.6 * sc, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    ctx.strokeStyle = '#ebe2cc';
    ctx.lineWidth = 0.7 * sc;
    ctx.beginPath();
    ctx.moveTo(2.9 * sc, -8.9 * sc);
    ctx.lineTo(2.9 * sc, 5.9 * sc);
    ctx.stroke();
  } else if (tool === 'staff') {
    ctx.strokeStyle = '#6f4824';
    ctx.lineWidth = 1.7 * sc;
    ctx.beginPath();
    ctx.moveTo(2.2 * sc, 12.2 * sc);
    ctx.lineTo(5.2 * sc, -13.5 * sc);
    ctx.stroke();
  } else if (tool === 'scythe') {
    ctx.strokeStyle = '#7d5228';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(-2.2 * sc, 7.5 * sc);
    ctx.lineTo(6.2 * sc, -10.5 * sc);
    ctx.stroke();
    ctx.strokeStyle = '#c8d6e2';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(6.2 * sc, -10.5 * sc);
    ctx.quadraticCurveTo(10.8 * sc, -9.2 * sc, 12.0 * sc, -4.2 * sc);
    ctx.stroke();
  } else if (tool === 'spade') {
    ctx.strokeStyle = '#7d5228';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(-1.5 * sc, 6.8 * sc);
    ctx.lineTo(6.0 * sc, -7.8 * sc);
    ctx.stroke();
    ctx.fillStyle = '#bccad6';
    ctx.beginPath();
    ctx.moveTo(4.2 * sc, -7.2 * sc);
    ctx.lineTo(8.0 * sc, -6.4 * sc);
    ctx.lineTo(7.4 * sc, -11.4 * sc);
    ctx.closePath();
    ctx.fill();
  } else if (tool === 'axe') {
    ctx.strokeStyle = '#764d26';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(-1.6 * sc, 4.8 * sc);
    ctx.lineTo(5.6 * sc, -7.4 * sc);
    ctx.stroke();
    ctx.fillStyle = '#c5d3df';
    ctx.beginPath();
    ctx.moveTo(4.0 * sc, -5.8 * sc);
    ctx.lineTo(7.6 * sc, -9.2 * sc);
    ctx.lineTo(9.0 * sc, -4.8 * sc);
    ctx.closePath();
    ctx.fill();
  } else if (tool === 'pickaxe') {
    ctx.strokeStyle = '#764d26';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.moveTo(-1.6 * sc, 4.8 * sc);
    ctx.lineTo(5.6 * sc, -7.6 * sc);
    ctx.stroke();
    ctx.strokeStyle = '#c8d4de';
    ctx.lineWidth = 1.65 * sc;
    ctx.beginPath();
    ctx.moveTo(1.2 * sc, -7.6 * sc);
    ctx.quadraticCurveTo(5.8 * sc, -9.4 * sc, 9.8 * sc, -5.4 * sc);
    ctx.stroke();
  } else if (tool === 'hammer') {
    ctx.strokeStyle = '#764d26';
    ctx.lineWidth = 1.55 * sc;
    ctx.beginPath();
    ctx.moveTo(-1.0 * sc, 3.6 * sc);
    ctx.lineTo(4.6 * sc, -5.8 * sc);
    ctx.stroke();
    ctx.fillStyle = '#aebbc7';
    ctx.beginPath();
    ctx.roundRect(2.2 * sc, -8.2 * sc, 5.2 * sc, 3.4 * sc, 0.8 * sc);
    ctx.fill();
  }
  ctx.restore();
}

export function drawHumanSprite(ctx, key, s, isMoving, phase, flipX, charScale, time, drawGoodIconFn) {
  const def = getManifestSection('humans')?.[key];
  if (!def) return false;

  const { tunicHex, hatKey } = getWorkerAppearance(s);
  const sizeRatio = (def.height || 25) / 36;

  const isWorking =
    (s.state === 'building' && s.isHammering !== false) ||
    s.state === 'outdoor_working' ||
    s.state === 'hunter_aiming' ||
    s.state === 'hunter_dressing' ||
    s.state === 'prospecting' ||
    s.state === 'fighting';

  const workWave = Math.sin(time * 8.8 + s.id * 1.3);

  // -----------------------------------------------------------------------
  // PATH A: Multi-Frame Articulated Style-4 Strip Engine (Work / Carry / Walk)
  // -----------------------------------------------------------------------
  const drawRivalRing = () => {
    if (s.faction === 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 42, 42, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 1.4, 9.5 * sizeRatio * charScale, 4.0 * sizeRatio * charScale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  // -----------------------------------------------------------------------
  // PATH S: Multi-Frame Articulated Armored Knight Strips (Soldier)
  // -----------------------------------------------------------------------
  if (key === 'soldier') {
    const soldierHex = s.faction === 1 ? '#cc3030' : '#2b70d6';
    const mode = s.state === 'fighting' ? 'fight' : isMoving ? 'strip' : 'idle';
    const sEntry = getCachedImage(`humans:soldier:${mode}`);
    const sTunic = getCachedImage(`humans:soldier:${mode}:tunic`);
    if (sEntry && sEntry.loaded && sEntry.img.naturalWidth) {
      const sImg = getTintedHumanStrip(`soldier:${mode}`, sEntry.img, sTunic, soldierHex);
      const fc = mode === 'fight' ? (def.fightFrames || 8) : mode === 'idle' ? (def.idleFrames || 6) : (def.frames || 8);
      const cellW = sEntry.img.naturalWidth / fc;
      const cellH = sEntry.img.naturalHeight;
      const drawH = (def.height || 29) * 1.14 * charScale;
      const drawW = (drawH * cellW) / cellH;
      let frameIdx = 0;
      if (mode === 'fight') {
        // Sync sword lunge peak (frame 3) right with clash sparks!
        const ap = typeof s.attackAnimPhase === 'number' ? s.attackAnimPhase : ((time * 1.45 + s.id * 0.3) % 1);
        frameIdx = Math.min(fc - 1, Math.floor(((ap + 0.38) % 1) * fc));
      } else if (mode === 'strip') {
        const stridePx = def.stridePx || 19;
        const dist = (s.walkDist || 0) + (s.id % 4) * (stridePx * 0.25);
        frameIdx = Math.floor(((dist / stridePx) * fc) % fc + fc) % fc;
      } else {
        frameIdx = Math.floor(((time * 3.0 + (s.id || 0) * 1.1) % fc + fc) % fc);
      }
      const dx = -drawW * (def.anchorX ?? 0.5);
      const dy = -drawH * (def.anchorY ?? 0.922);

      drawRivalRing();
      ctx.save();
      ctx.scale(flipX, 1);
      ctx.drawImage(sImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawW, drawH);

      // Subtle sculpted rank plume crest atop helmet for promoted soldiers (ranks 1..4)!
      if ((s.rank || 0) >= 1) {
        const plumeCol = s.rank >= 4 ? '#ff5c4a' : s.rank === 3 ? '#ffd84d' : s.rank === 2 ? '#e5b340' : '#d5dce3';
        const px = 0.2 * charScale;
        const py = dy + drawH * 0.10;
        const sway = Math.sin(time * 5.2 + s.id) * 1.2 * charScale;
        ctx.fillStyle = plumeCol;
        ctx.beginPath();
        ctx.moveTo(px - 1.2, py + 1.5);
        ctx.quadraticCurveTo(px - 3.5 + sway, py - 4.2, px - 6.8 + sway, py - 1.2);
        ctx.quadraticCurveTo(px - 3.2, py + 0.5, px - 1.2, py + 1.5);
        ctx.fill();
      }
      if (s.hitFlash > 0) {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath();
        ctx.ellipse(0, dy + drawH * 0.50, drawW * 0.28, drawH * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return true;
    }
  }

  // A1: Dedicated Multi-Frame Working Strip (Fish / Bow / Scythe / Sow / Plant / Dress / Chop / Mine / Build!)
  if (isWorking) {
    let workKind = 'build';
    if (s.state === 'hunter_aiming') workKind = 'bow';
    else if (s.state === 'hunter_dressing') workKind = 'dress';
    else if (s.workSub === 'chop') workKind = 'chop';
    else if (s.workSub === 'quarry' || s.workSub === 'till' || s.state === 'prospecting') workKind = 'mine';
    else if (s.workSub === 'fish') workKind = 'fish';
    else if (s.workSub === 'harvest') workKind = 'scythe';
    else if (s.workSub === 'water_sow' || s.workSub === 'sow') workKind = 'sow';
    else if (s.workSub === 'plant') workKind = 'plant';

    const workEntry = getCachedImage(`humans:${key}:${workKind}`);
    const workTunic = getCachedImage(`humans:${key}:${workKind}:tunic`);
    if (workEntry && workEntry.loaded && workEntry.img.naturalWidth) {
      const workImg = getTintedHumanStrip(`${key}:${workKind}`, workEntry.img, workTunic, tunicHex);
      const workCount = Math.max(1, def.workFrames || 6);
      const cellW = workEntry.img.naturalWidth / workCount;
      const cellH = workEntry.img.naturalHeight;
      const drawH = def.height * (cellH / 160) * charScale;
      const drawW = (drawH * cellW) / cellH;
      const frameIdx = getWorkFrameIdx(time, s.id, workKind, workCount);
      const hipAnchor = workKind === 'fish' ? 0.30 : (workKind === 'bow' || workKind === 'scythe') ? 0.38 : 0.41;
      const dx = -drawW * hipAnchor;
      const dy = -drawH * (def.anchorY ?? 0.94);

      drawRivalRing();
      ctx.save();
      ctx.scale(flipX, 1);

      // Calm expanding translucent water ripples beneath the fishing bobber (zero woodchips!)
      if (workKind === 'fish') {
        const bx = drawW * 0.56;
        const by = 1.6 * charScale;
        for (let r = 0; r < 2; r++) {
          const rip = (time * 0.62 + (s.id || 0) * 0.29 + r * 0.5) % 1;
          ctx.strokeStyle = `rgba(220, 246, 255, ${(1 - rip) * 0.58})`;
          ctx.lineWidth = (0.95 - rip * 0.3) * charScale;
          ctx.beginPath();
          ctx.ellipse(bx, by, (2.2 + rip * 7.2) * charScale, (1.0 + rip * 3.1) * charScale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.drawImage(workImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawW, drawH);
      drawWorkerHat(ctx, hatKey, def, workKind, frameIdx, dx, dy, drawW, drawH, charScale);

      // Accurate per-occupation strike/action particles!
      if ((workKind === 'chop' || workKind === 'build') && frameIdx === 4) {
        ctx.fillStyle = '#f2c879';
        for (let k = 0; k < 3; k++) {
          const px = (12 + k * 2.5) * sizeRatio * charScale;
          const py = (-drawH * 0.28 - (2 - k) * 3.2) * charScale;
          ctx.beginPath();
          ctx.arc(px, py, 1.3 * sizeRatio * charScale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (workKind === 'mine' && frameIdx === 4) {
        ctx.fillStyle = s.workSub === 'till' ? '#8c6239' : '#e8e2d5';
        for (let k = 0; k < 3; k++) {
          const px = (12 + k * 2.5) * sizeRatio * charScale;
          const py = (-drawH * 0.28 - (2 - k) * 3.0) * charScale;
          ctx.beginPath();
          ctx.arc(px, py, 1.3 * sizeRatio * charScale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (workKind === 'scythe' && (frameIdx === 3 || frameIdx === 4)) {
        ctx.fillStyle = '#f2ca4b';
        for (let k = 0; k < 3; k++) {
          const px = (13 + k * 3.0) * sizeRatio * charScale;
          const py = (-drawH * 0.22 - k * 2.6) * charScale;
          ctx.beginPath();
          ctx.arc(px, py, 1.25 * sizeRatio * charScale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (workKind === 'sow' && (frameIdx === 3 || frameIdx === 4)) {
        ctx.fillStyle = s.workSub === 'water_sow' ? '#78d0ff' : '#f2d16b';
        for (let k = 0; k < 3; k++) {
          const px = (12 + k * 3.4) * sizeRatio * charScale;
          const py = (-drawH * 0.34 + k * 3.2) * charScale;
          ctx.beginPath();
          ctx.arc(px, py, 1.2 * sizeRatio * charScale, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (workKind === 'plant' && frameIdx === 4) {
        ctx.fillStyle = '#6fd458';
        for (let k = 0; k < 3; k++) {
          const px = (11 + k * 2.4) * sizeRatio * charScale;
          const py = (-drawH * 0.16 - k * 2.6) * charScale;
          ctx.beginPath();
          ctx.arc(px, py, 1.2 * sizeRatio * charScale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return true;
    }
  }

  // A2: Dedicated 8-Frame Carrying Strip (arms raised forward + near hand rendered OVER carried good!)
  if (s.carrying) {
    const carryEntry = getCachedImage(`humans:${key}:carry`);
    const carryTunic = getCachedImage(`humans:${key}:carry:tunic`);
    const carryArmEntry = getCachedImage(`humans:${key}:carryArm`);
    const carryArmTunic = getCachedImage(`humans:${key}:carryArm:tunic`);
    if (carryEntry && carryEntry.loaded && carryEntry.img.naturalWidth) {
      const cImg = getTintedHumanStrip(`${key}:carry`, carryEntry.img, carryTunic, tunicHex);
      const cCount = Math.max(1, def.carryFrames || 8);
      const cellW = carryEntry.img.naturalWidth / cCount;
      const cellH = carryEntry.img.naturalHeight;
      const drawH = def.height * charScale;
      const drawW = (drawH * cellW) / cellH;
      let frameIdx = def.idleFrame ?? 2;
      if (isMoving) {
        const stridePx = def.stridePx || 28;
        const dist = (s.walkDist || 0) + (s.id % 4) * (stridePx * 0.25);
        frameIdx = Math.floor(((dist / stridePx) * cCount) % cCount + cCount) % cCount;
      }
      const strideDist = (s.walkDist || 0) + (s.id % 4) * ((def.stridePx || 28) * 0.25);
      const passingLift = isMoving ? Math.abs(Math.sin((strideDist / (def.stridePx || 28)) * Math.PI * 2)) * 0.9 * charScale : 0;
      const breathScaleY = !isMoving ? 1.0 + Math.sin(time * 2.4 + s.id) * 0.015 : 1.0;
      const dx = -drawW * 0.45;
      const dy = -drawH * (def.anchorY ?? 0.94);

      drawRivalRing();
      ctx.save();
      ctx.translate(0, -passingLift);
      ctx.scale(flipX, breathScaleY);
      ctx.drawImage(cImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawW, drawH);
      drawWorkerHat(ctx, hatKey, def, 'carry', frameIdx, dx, dy, drawW, drawH, charScale);
      ctx.restore();

      // Carried PNG resource cradled inside cupped hands (no ground shadow floating on chest!)
      if (drawGoodIconFn) {
        const carryX = flipX * 5.6 * sizeRatio * charScale;
        const carryY = -drawH * 0.41 - passingLift;
        drawGoodIconFn(ctx, carryX, carryY, s.carrying.type, 0.78 * charScale, false);
      }

      // Near forearm & hand overlaid cleanly in front of the cargo!
      if (carryArmEntry && carryArmEntry.loaded && carryArmEntry.img.naturalWidth) {
        const aImg = getTintedHumanStrip(`${key}:carryArm`, carryArmEntry.img, carryArmTunic, tunicHex);
        const aCellW = carryArmEntry.img.naturalWidth / cCount;
        const aCellH = carryArmEntry.img.naturalHeight;
        ctx.save();
        ctx.translate(0, -passingLift);
        ctx.scale(flipX, breathScaleY);
        ctx.drawImage(aImg, frameIdx * aCellW, 0, aCellW, aCellH, dx, dy, drawW, drawH);
        ctx.restore();
      }
      return true;
    }
  }

  // A3: Full 8-Frame Natural Alternating Walk-Cycle Strip
  const stripEntry = def.walkStrip ? getCachedImage(`humans:${key}:strip`) : null;
  const stripTunic = def.walkTunic ? getCachedImage(`humans:${key}:strip:tunic`) : null;
  if (stripEntry && stripEntry.loaded && stripEntry.img.naturalWidth) {
    const stripImg = getTintedHumanStrip(`${key}:strip`, stripEntry.img, stripTunic, tunicHex);
    const frameCount = Math.max(1, def.frames || 8);
    const cellW = stripEntry.img.naturalWidth / frameCount;
    const cellH = stripEntry.img.naturalHeight;
    const drawH = def.height * charScale;
    const drawW = (drawH * cellW) / cellH;

    let frameIdx = def.idleFrame ?? 2;
    if (isMoving) {
      const stridePx = def.stridePx || 28;
      const dist = (s.walkDist || 0) + (s.id % 4) * (stridePx * 0.25);
      frameIdx = Math.floor(((dist / stridePx) * frameCount) % frameCount + frameCount) % frameCount;
    } else if (isWorking) {
      frameIdx = workWave > 0 ? 0 : 4;
    }

    const walkPhaseDist = (s.walkDist || 0) + (s.id % 4) * ((def.stridePx || 28) * 0.25);
    const passingLift = isMoving ? Math.abs(Math.sin((walkPhaseDist / (def.stridePx || 28)) * Math.PI * 2)) * 0.9 * charScale : 0;
    const breathScaleY = !isMoving && !isWorking ? 1.0 + Math.sin(time * 2.4 + s.id) * 0.018 : 1.0;
    const dx = -drawW * 0.45;
    const dy = -drawH * (def.anchorY ?? 0.94);

    drawRivalRing();
    ctx.save();
    ctx.translate(0, -passingLift);
    ctx.scale(flipX, breathScaleY);
    ctx.drawImage(stripImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawW, drawH);
    drawWorkerHat(ctx, hatKey, def, 'walk', frameIdx, dx, dy, drawW, drawH, charScale);
    if (!s.carrying && !isWorking) {
      drawWalkingRoleTool(ctx, s.role, charScale, sizeRatio, frameIdx, isMoving);
    }

    if (s.hitFlash > 0) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.ellipse(0, dy + drawH * 0.48, drawW * 0.34, drawH * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (s.carrying && drawGoodIconFn) {
      const carryX = flipX * 5.8 * sizeRatio * charScale;
      const carryY = -drawH * 0.42 - passingLift;
      drawGoodIconFn(ctx, carryX, carryY, s.carrying.type, 0.78 * charScale, false);
    }
    return true;
  }

  // -----------------------------------------------------------------------
  // PATH B: Single-frame PNG fallback (e.g. Soldier) with 3-part motion
  // -----------------------------------------------------------------------
  const baseEntry = getCachedImage(`humans:${key}`);
  if (!baseEntry || !baseEntry.loaded || !baseEntry.img.naturalWidth) return false;

  let img = baseEntry.img;
  if (Array.isArray(def.animations) && def.animations.length > 0 && isMoving) {
    const frameIdx = Math.floor(((phase / Math.PI) % def.animations.length + def.animations.length) % def.animations.length);
    const animEntry = getCachedImage(`humans:${key}:f${frameIdx}`);
    if (animEntry && animEntry.loaded && animEntry.img.naturalWidth) {
      img = animEntry.img;
    }
  }

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  const drawH = def.height * charScale;
  const drawW = (drawH * natW) / natH;

  // Sync stride animation smoothly to ground distance walked!
  const sinP = Math.sin(phase);
  const absSinP = Math.abs(sinP);

  const bob = isMoving
    ? absSinP * 2.4 * charScale
    : isWorking
      ? Math.abs(workWave) * 1.1 * charScale
      : Math.sin(time * 2.6 + s.id) * 0.45 * charScale;

  // Faction ring for Rival AI so red-team soldiers/villagers stand out clearly
  if (s.faction === 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 42, 42, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 9.5 * sizeRatio * charScale, 4.0 * sizeRatio * charScale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const dx = -drawW * (def.anchorX ?? 0.5);
  const dy = -drawH * (def.anchorY ?? 0.94);

  // 3-part articulated sprite slicing (Legs / Torso / Head) for lively stride & work motion!
  const headEnd = 0.27;
  const torsoEnd = 0.64;

  const srcHeadH = Math.round(natH * headEnd);
  const srcTorsoY = Math.round(natH * (headEnd - 0.03));
  const srcTorsoH = Math.round(natH * (torsoEnd - headEnd + 0.06));
  const srcLegsY = Math.round(natH * (torsoEnd - 0.03));
  const srcLegsH = natH - srcLegsY;

  const dstHeadH = drawH * headEnd;
  const dstTorsoY = dy + drawH * (headEnd - 0.03);
  const dstTorsoH = drawH * (torsoEnd - headEnd + 0.06);
  const dstLegsY = dy + drawH * (torsoEnd - 0.03);
  const dstLegsH = drawH * (1 - (torsoEnd - 0.03));

  const hipPivotY = dy + drawH * torsoEnd;
  const neckPivotY = dy + drawH * headEnd;

  const legShear = isMoving ? sinP * 0.30 : 0;
  const legSquash = isMoving ? 1.0 - absSinP * 0.06 : 1.0;
  const torsoLean = isWorking
    ? workWave * 0.22
    : isMoving
      ? 0.06 + sinP * 0.07
      : Math.sin(time * 1.9 + s.id) * 0.025;
  const headNod = isWorking
    ? workWave * 0.14
    : isMoving
      ? -sinP * 0.06
      : Math.sin(time * 2.2 + s.id * 2.1) * 0.05;

  ctx.save();
  ctx.scale(flipX, 1);

  // 1. LEGS (stride shear anchored at hip so feet step visibly across the ground!)
  ctx.save();
  ctx.translate(0, hipPivotY - bob * 0.45);
  ctx.transform(1, 0, legShear, legSquash, 0, 0);
  ctx.drawImage(
    img,
    0, srcLegsY, natW, srcLegsH,
    dx, dstLegsY - hipPivotY, drawW, dstLegsH
  );
  ctx.restore();

  // 2. TORSO & ARMS (bounces with stride, leans & swings energetically when working!)
  ctx.save();
  ctx.translate(0, hipPivotY - bob);
  ctx.rotate(torsoLean);
  ctx.drawImage(
    img,
    0, srcTorsoY, natW, srcTorsoH,
    dx, dstTorsoY - hipPivotY, drawW, dstTorsoH
  );
  ctx.restore();

  // 3. HEAD (cheerful subtle bob & friendly tilt)
  ctx.save();
  ctx.translate(Math.sin(torsoLean) * (hipPivotY - neckPivotY) * -0.45, neckPivotY - bob * 1.08);
  ctx.rotate(headNod);
  ctx.drawImage(
    img,
    0, 0, natW, srcHeadH + 3,
    dx, dy - neckPivotY, drawW, dstHeadH + 0.8
  );
  ctx.restore();

  // 4. ANIMATED WORKING TOOL & SPARKS/CHIPS (visible chopping, hammering, quarrying, combat!)
  if (isWorking) {
    const swing = workWave;
    const handX = 6.5 * charScale;
    const handY = -drawH * 0.54 - bob;
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(-0.55 + swing * 1.15);

    if (s.state === 'fighting') {
      // Gleaming sword slash arc
      ctx.strokeStyle = 'rgba(255, 250, 220, 0.85)';
      ctx.lineWidth = 2.0 * charScale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(11 * charScale, -5 * charScale);
      ctx.stroke();
    } else {
      // Wooden handle + steel tool head (axe / hammer / pickaxe)
      ctx.strokeStyle = '#6e4722';
      ctx.lineWidth = 2.0 * charScale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2 * charScale, 3 * charScale);
      ctx.lineTo(8 * charScale, -8 * charScale);
      ctx.stroke();

      ctx.fillStyle = '#d4dce3';
      ctx.strokeStyle = '#38414a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(5.5 * charScale, -10.5 * charScale, 5.2 * charScale, 3.8 * charScale, 1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Flying woodchips / stone sparks at the strike peak!
    if (swing > 0.55) {
      const burst = (swing - 0.55) / 0.45;
      ctx.fillStyle = s.workSub === 'quarry' ? '#e8e2d5' : '#f2c879';
      for (let k = 0; k < 3; k++) {
        const px = (10 + burst * (5 + k * 2.5)) * charScale;
        const py = (-drawH * 0.42 - burst * (4 - k * 2.5)) * charScale;
        ctx.beginPath();
        ctx.arc(px, py, 1.3 * charScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Brief crimson combat hit flash
  if (s.hitFlash > 0) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.ellipse(0, dy + drawH * 0.48 - bob, drawW * 0.36, drawH * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Carried good icon neatly held in front of torso
  if (s.carrying && drawGoodIconFn) {
    const carryX = flipX * 5.6 * sizeRatio * charScale;
    const carryY = -drawH * 0.48 - bob;
    drawGoodIconFn(ctx, carryX, carryY, s.carrying.type, 0.78 * charScale, false);
  }

  return true;
}
