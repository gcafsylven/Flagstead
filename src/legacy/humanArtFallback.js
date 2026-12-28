// Painterly Anatomical Character & Full-Body Kinematic Tool Engine
// Replaces primitive stick-limbs with sculpted two-tone shaded anatomical volumes,
// colored outlines, layered Roman/medieval outfits, appealing illustrated faces,
// and coordinated full-body tool & carrying rigs (goods cradled in arms/shoulder,
// two-handed axe/pickaxe/scythe swings, peg-and-mallet hammering, bow drawing, shield lunges).

import { FACTION_INFO, GOODS, SOLDIER_RANKS } from '../constants.js';
import { shadePainterly } from './isoMaterials.js';
import { drawGoodIcon } from '../sprites.js';
import { drawDonkeySprite, drawHumanSprite, drawShadowSprite } from '../worldSprites.js';

const STRIDE_WORLD_PX = 18;

// =========================================================================
// SCULPTED VOLUMETRIC ANATOMY & 2-BONE IK SOLVERS
// =========================================================================

// Solve 2-bone limb IK (shoulder/hip -> elbow/knee -> hand/ankle)
function solve2BoneIK(ox, oy, tx, ty, len1, len2, bendDir = 1) {
  const dx = tx - ox;
  const dy = ty - oy;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = len1 + len2 - 0.08;
  const dist = Math.max(0.6, Math.min(maxReach, rawDist));
  const cosA = Math.max(-1, Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)));
  const baseAng = Math.atan2(dy, dx);
  const jointAng = baseAng - bendDir * Math.acos(cosA);
  const jx = ox + Math.cos(jointAng) * len1;
  const jy = oy + Math.sin(jointAng) * len1;
  const ux = rawDist > 0.001 ? dx / rawDist : 0;
  const uy = rawDist > 0.001 ? dy / rawDist : 1;
  return {
    jx,
    jy,
    ex: ox + ux * dist,
    ey: oy + uy * dist,
  };
}

// Draw a sculpted tapered capsule limb with painterly cylindrical shading & colored outline!
function drawSculptedLimb(ctx, x1, y1, r1, x2, y2, r2, lightCol, darkCol, outlineCol) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.2) return;
  const nx = -dy / len;
  const ny = dx / len;

  // Ensure normal points toward NW light (-0.7, -0.7) for consistent sunlit side!
  const dot = nx * -0.7 + ny * -0.7;
  const lx = dot >= 0 ? nx : -nx;
  const ly = dot >= 0 ? ny : -ny;

  const grad = ctx.createLinearGradient(
    (x1 + x2) * 0.5 + lx * Math.max(r1, r2),
    (y1 + y2) * 0.5 + ly * Math.max(r1, r2),
    (x1 + x2) * 0.5 - lx * Math.max(r1, r2),
    (y1 + y2) * 0.5 - ly * Math.max(r1, r2)
  );
  grad.addColorStop(0, lightCol);
  grad.addColorStop(1, darkCol);

  const ang = Math.atan2(dy, dx);
  ctx.fillStyle = grad;
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(x1, y1, r1, ang + Math.PI * 0.5, ang - Math.PI * 0.5);
  ctx.arc(x2, y2, r2, ang - Math.PI * 0.5, ang + Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function getFootTarget(phase, strideHalf, liftH, isMoving, restX) {
  if (!isMoving) return { x: restX, y: 0, pitch: 0 };
  const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (p < Math.PI) {
    const t = p / Math.PI;
    return { x: strideHalf * (1 - 2 * t), y: 0, pitch: t > 0.75 ? (t - 0.75) * 1.3 : 0 };
  }
  const t = (p - Math.PI) / Math.PI;
  const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
  return {
    x: strideHalf * (-1 + 2 * ease),
    y: -Math.sin(t * Math.PI) * liftH,
    pitch: (0.45 - t) * 0.55,
  };
}

function drawAnatomicalLeg(ctx, hipX, hipY, foot, trouserLight, trouserDark, bootLight, bootDark, outline) {
  const { jx, jy, ex, ey } = solve2BoneIK(hipX, hipY, foot.x, foot.y - 1.1, 4.6, 4.4, 1);

  // Sculpted thigh
  drawSculptedLimb(ctx, hipX, hipY, 2.15, jx, jy, 1.65, trouserLight, trouserDark, outline);
  // Sculpted calf / boot shaft
  drawSculptedLimb(ctx, jx, jy, 1.6, ex, ey, 1.35, bootLight, bootDark, '#29170a');

  // Folded leather boot cuff
  ctx.fillStyle = shadePainterly(bootLight, 12);
  ctx.strokeStyle = '#29170a';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.ellipse((jx + ex) * 0.5, (jy + ey) * 0.5, 1.75, 0.95, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shaped leather boot with heel, arch & rounded toe!
  ctx.save();
  ctx.translate(ex, ey + 0.6);
  ctx.rotate(foot.pitch || 0);
  const bg = ctx.createLinearGradient(-1.8, -1.6, 2.8, 1.0);
  bg.addColorStop(0, shadePainterly(bootLight, 16));
  bg.addColorStop(0.6, bootLight);
  bg.addColorStop(1, bootDark);
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#211207';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-1.7, -1.5);
  ctx.lineTo(1.2, -1.3);
  ctx.quadraticCurveTo(3.4, -0.7, 3.3, 0.45);
  ctx.lineTo(1.2, 0.7);
  ctx.lineTo(-0.2, 0.45);
  ctx.lineTo(-0.5, 0.7);
  ctx.lineTo(-1.8, 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAnatomicalArm(ctx, shX, shY, handX, handY, bendDir, sleeveLight, sleeveDark, forearmLight, forearmDark, skin, skinOutline) {
  const { jx, jy, ex, ey } = solve2BoneIK(shX, shY, handX, handY, 4.1, 3.8, bendDir);

  // Upper sleeved arm
  drawSculptedLimb(ctx, shX, shY, 1.85, jx, jy, 1.45, sleeveLight, sleeveDark, 'rgba(32,20,10,0.75)');
  // Forearm (rolled cuff or armored vambrace)
  drawSculptedLimb(ctx, jx, jy, 1.45, ex, ey, 1.15, forearmLight, forearmDark, skinOutline);

  // Sculpted hand with warm highlight & finger grip contour
  const hg = ctx.createRadialGradient(ex - 0.4, ey - 0.5, 0.2, ex, ey, 1.7);
  hg.addColorStop(0, shadePainterly(skin, 16));
  hg.addColorStop(1, shadePainterly(skin, -16));
  ctx.fillStyle = hg;
  ctx.strokeStyle = skinOutline;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(ex, ey, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return { x: ex, y: ey, elbowX: jx, elbowY: jy };
}

// Asymmetric strike curve: smooth realistic wind-up -> crisp fast downstroke -> brief impact hold -> recovery!
function strikeCurve(t) {
  const p = ((t % 1) + 1) % 1;
  if (p < 0.52) {
    // Wind-up from 0 -> -1 (raised high)
    const u = p / 0.52;
    return -(0.5 - 0.5 * Math.cos(u * Math.PI));
  }
  if (p < 0.68) {
    // Fast power downstroke from -1 -> +1 (impact!)
    const u = (p - 0.52) / 0.16;
    return -1 + 2 * (u * u * (3 - 2 * u));
  }
  if (p < 0.80) {
    // Impact follow-through hold near +1
    return 1.0 - ((p - 0.68) / 0.12) * 0.18;
  }
  // Smooth recovery from +0.82 -> 0
  const u = (p - 0.80) / 0.20;
  return 0.82 * (1 - u);
}

// =========================================================================
// PROFESSION COSTUME PALETTES
// =========================================================================

export function getRoleCostume(s, fInfo) {
  const c = {
    tunic: fInfo.color,
    tunicLight: fInfo.light,
    tunicDark: fInfo.dark,
    outline: '#1d2d47',
    shirt: '#f7efe0',
    trouserLight: '#6b5845',
    trouserDark: '#47392b',
    bootLight: '#6e4523',
    bootDark: '#422812',
    apron: null,
    vest: null,
    cape: null,
    armor: false,
    beard: false,
    mustache: false,
    satchel: false,
    bareForearms: true,
  };

  if (s.faction === 1) c.outline = '#4f1616';

  switch (s.role) {
    case 'carrier':
      c.satchel = true;
      break;
    case 'builder':
      c.tunic = '#e0a92b';
      c.tunicLight = '#fad36b';
      c.tunicDark = '#9e7012';
      c.outline = '#4d3507';
      c.apron = '#9c622e';
      break;
    case 'woodcutter':
      c.tunic = '#3c732c';
      c.tunicLight = '#5fa14a';
      c.tunicDark = '#244a19';
      c.outline = '#193311';
      c.vest = '#784c26';
      c.beard = true;
      break;
    case 'forester':
      c.tunic = '#488737';
      c.tunicLight = '#70b55b';
      c.tunicDark = '#2b5720';
      c.outline = '#1a3613';
      c.cape = '#2f6324';
      c.satchel = true;
      break;
    case 'stonemason':
    case 'miner':
      c.tunic = '#75818f';
      c.tunicLight = '#9fadbd';
      c.tunicDark = '#4c5561';
      c.outline = '#293038';
      c.apron = '#665240';
      c.mustache = true;
      break;
    case 'geologist':
      c.tunic = '#7842a3';
      c.tunicLight = '#a86fd4';
      c.tunicDark = '#4b246b';
      c.outline = '#2c1342';
      c.cape = '#582b7d';
      c.satchel = true;
      c.beard = true;
      c.bareForearms = false;
      break;
    case 'scout':
    case 'hunter':
      c.tunic = '#2e7d47';
      c.tunicLight = '#52ab6e';
      c.tunicDark = '#1b4f2b';
      c.outline = '#12361d';
      c.cape = '#255e36';
      break;
    case 'farmer':
    case 'miller':
    case 'baker':
    case 'cook':
      c.tunic = '#c98e3a';
      c.tunicLight = '#ebb665';
      c.tunicDark = '#8c5d1c';
      c.outline = '#472e0c';
      c.apron = s.role === 'baker' || s.role === 'miller' ? '#f7f1e3' : null;
      break;
    case 'fisher':
      c.tunic = '#3678a3';
      c.tunicLight = '#62a4cf';
      c.tunicDark = '#204d6b';
      c.outline = '#133045';
      c.vest = '#855a33';
      break;
    case 'smith':
    case 'smelter':
    case 'toolsmith':
      c.tunic = '#7d4436';
      c.tunicLight = '#ab6554';
      c.tunicDark = '#4f271e';
      c.outline = '#331711';
      c.apron = '#45382e';
      c.beard = true;
      break;
    case 'donkeybreeder':
    case 'pigbreeder':
      c.tunic = '#8c6139';
      c.tunicLight = '#ba8a5c';
      c.tunicDark = '#593b1f';
      c.outline = '#382410';
      c.apron = '#e6d8be';
      break;
    case 'teacher':
      c.tunic = '#395a85';
      c.tunicLight = '#5e84b5';
      c.tunicDark = '#233854';
      c.outline = '#142236';
      c.cape = '#2a4366';
      c.bareForearms = false;
      break;
    case 'child':
      c.tunic = s.gender === 'female' ? '#d96b6b' : '#4a9e6a';
      c.tunicLight = s.gender === 'female' ? '#f59898' : '#73c792';
      c.tunicDark = s.gender === 'female' ? '#9e3e3e' : '#2e6e46';
      c.outline = s.gender === 'female' ? '#571f1f' : '#183d26';
      c.apron = s.gender === 'female' ? '#fff6e3' : null;
      c.ribbonCol = '#ffe052';
      break;
    case 'soldier':
      c.armor = true;
      c.cape = fInfo.color;
      c.trouserLight = '#8a3c2e';
      c.trouserDark = '#592319';
      c.bootLight = '#78441e';
      c.bootDark = '#47260e';
      c.bareForearms = false;
      break;
    default:
      c.apron = '#e8dcc5';
      break;
  }

  // Female peasant styling: cinched bodice, flared pleated skirt, linen apron & ribbon accent!
  c.isFemale = s.gender === 'female' && !c.armor;
  if (c.isFemale) {
    c.beard = false;
    c.mustache = false;
    if (s.role === 'carrier') {
      c.apron = '#f5ecd9';
      c.ribbonCol = s.id % 3 === 0 ? '#e34e44' : s.id % 3 === 1 ? '#f2c346' : '#f2ede1';
    } else {
      c.ribbonCol = '#f2d06b';
    }
    c.skirtLight = shadePainterly(c.tunic, 10);
    c.skirtDark = shadePainterly(c.tunic, -22);
  }

  if (s.hitFlash > 0) {
    c.tunic = '#ffffff';
    c.tunicLight = '#ffffff';
    c.tunicDark = '#e6e6e6';
  }
  return c;
}

// =========================================================================
// MAIN SETTLER & DONKEY ENTRY POINT
// =========================================================================

export function drawDetailedSettler(ctx, wx, wy, s, time) {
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

  const c = getRoleCostume(s, fInfo);
  const skin = '#fad4a8';
  const skinOutline = '#6e4526';
  const hairCol = c.isFemale
    ? (s.id % 4 === 0 ? '#d9a145' : s.id % 4 === 1 ? '#a34824' : s.id % 4 === 2 ? '#593317' : '#2e1c0f')
    : (s.id % 4 === 0 ? '#b5742f' : s.id % 4 === 1 ? '#5e3819' : s.id % 4 === 2 ? '#332011' : '#855327');

  // Full-body kinematic coordination: compute spine pitch, knee crouch, and hand targets!
  const rig = computeActionRig(s, time, phase, isMoving);

  const isChild = s.role === 'child';
  const charScale = isChild ? 0.63 : 0.88;
  const bob = isMoving ? Math.abs(Math.sin(phase)) * (isChild ? 2.1 : 1.25) : Math.sin(time * (isChild ? 4.2 : 2.1) + s.id) * (isChild ? 0.65 : 0.22);
  const hipY = -8.6 - bob + rig.crouch;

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
    const isBlinking = ((time * 1.05 + s.id * 1.73) % 4.3) < 0.14;
    const isHurt = s.hitFlash > 0;

    ctx.save();
    ctx.scale(flipX * charScale, charScale);

    if (view === 'side') {
      renderSideHuman(ctx, s, fInfo, c, rig, phase, isMoving, hipY, skin, skinOutline, hairCol, isBlinking, isHurt, time);
    } else {
      renderFrontBackHuman(ctx, s, fInfo, c, rig, phase, isMoving, hipY, skin, skinOutline, hairCol, view === 'back', isBlinking, isHurt, time);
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

// =========================================================================
// FULL-BODY COORDINATED KINEMATIC RIG (Spine, Knees, Both Hands & Tool!)
// =========================================================================

export function computeActionRig(s, time, phase, isMoving) {
  const rig = {
    spinePitch: isMoving ? 0.09 : 0.02,
    crouch: 0,
    headPitch: 0,
    lungeX: 0,
    carryMode: null, // 'shoulder' | 'chest' | null
    actionKind: 'none',
    strikeVal: 0,
    backHand: null,
    frontHand: null,
  };

  // 1. Carrying goods in arms or hoisted on shoulder!
  if (s.carrying) {
    const gt = s.carrying.type;
    if (gt === GOODS.WOOD || gt === GOODS.PLANK) {
      rig.carryMode = 'shoulder';
      rig.spinePitch = 0.11;
      // Shoulder carry: front hand grips forward end at shoulder level, back hand steadies
      rig.frontHand = { x: 4.5, y: -15.2 };
      rig.backHand = { x: 2.0, y: -14.5 };
    } else {
      rig.carryMode = 'chest';
      rig.spinePitch = -0.05; // Slight counterbalance lean when cradling heavy crate/stone/sack!
      rig.frontHand = { x: 5.4, y: -11.4 };
      rig.backHand = { x: 4.8, y: -12.0 };
    }
    return rig;
  }

  // 2. Woodcutter Two-Handed Axe Cleave!
  if (s.role === 'woodcutter' && s.state === 'outdoor_working') {
    const sv = strikeCurve(time * 1.15 + s.id * 0.2); // -1 (wind-up) -> +1 (impact)
    rig.actionKind = 'axe';
    rig.strikeVal = sv;
    rig.spinePitch = sv * 0.26 + 0.08;
    rig.crouch = Math.max(0, sv) * 1.8;
    rig.headPitch = sv * 0.16;
    // Natural axe swing arc: -1.72 rad (poised cleanly overhead!) -> +0.34 rad (cleaving forward into tree trunk!)
    const ang = -0.69 + sv * 1.03;
    const pommelX = 2.0 + Math.cos(ang) * 4.2;
    const pommelY = -14.6 + Math.sin(ang) * 4.2;
    const midGripX = pommelX + Math.cos(ang - 0.12) * 3.0;
    const midGripY = pommelY + Math.sin(ang - 0.12) * 3.0;
    rig.backHand = { x: pommelX, y: pommelY };
    rig.frontHand = { x: midGripX, y: midGripY };
    rig.toolAngle = ang - 0.12;
    return rig;
  }

  // 3. Builder Peg-and-Mallet Hammering!
  if (s.role === 'builder' && s.state === 'building') {
    const sv = strikeCurve(time * 1.85 + s.id * 0.3);
    rig.actionKind = 'hammer';
    rig.strikeVal = sv;
    rig.spinePitch = 0.14 + Math.max(0, sv) * 0.14;
    rig.crouch = 0.8 + Math.max(0, sv) * 0.9;
    // Left (back) hand holds timber peg/chisel steady in front; right (front) hand swings mallet!
    rig.backHand = { x: 6.0, y: -12.0 };
    const mAng = -1.05 + sv * 1.15;
    rig.frontHand = { x: 2.2 + Math.cos(mAng) * 5.0, y: -14.8 + Math.sin(mAng) * 5.0 };
    rig.toolAngle = mAng + 0.22;
    return rig;
  }

  // 4. Stonemason & Geologist Two-Handed Overhead Pickaxe / Hammer!
  if ((s.role === 'stonemason' || s.role === 'geologist' || s.role === 'miner') && (s.state === 'outdoor_working' || s.state === 'prospecting')) {
    const sv = strikeCurve(time * 1.35 + s.id * 0.2);
    rig.actionKind = 'pickaxe';
    rig.strikeVal = sv;
    rig.spinePitch = sv * 0.28 + 0.08;
    rig.crouch = Math.max(0, sv) * 2.2;
    // Overhead-to-boulder arc: -1.75 rad (overhead) -> +0.45 rad (striking boulder face!)
    const ang = -0.65 + sv * 1.10;
    rig.backHand = { x: 1.8 + Math.cos(ang) * 4.4, y: -14.8 + Math.sin(ang) * 4.4 };
    rig.frontHand = { x: rig.backHand.x + Math.cos(ang) * 2.7, y: rig.backHand.y + Math.sin(ang) * 2.7 };
    rig.toolAngle = ang;
    return rig;
  }

  // 5. Farmer Preparing Soil with Pick, Watering & Sowing Crops, or Reaping Wheat with Scythe!
  if (s.role === 'farmer' && s.state === 'outdoor_working') {
    if (s.workSub === 'harvest') {
      const sw = Math.sin(time * 3.8 + s.id);
      rig.actionKind = 'scythe';
      rig.spinePitch = 0.24;
      rig.crouch = 1.5;
      rig.backHand = { x: 2.4 + sw * 1.8, y: -12.4 };
      rig.frontHand = { x: 5.2 + sw * 2.4, y: -9.8 };
      rig.toolAngle = sw;
    } else if (s.workSub === 'till') {
      // Farmer preparing soil with a two-handed overhead farming pick / mattock!
      const sv = strikeCurve(time * 1.25 + s.id * 0.25);
      rig.actionKind = 'pickaxe';
      rig.strikeVal = sv;
      rig.spinePitch = sv * 0.28 + 0.10;
      rig.crouch = Math.max(0, sv) * 2.3;
      const ang = -0.62 + sv * 1.12;
      rig.backHand = { x: 1.8 + Math.cos(ang) * 4.3, y: -14.6 + Math.sin(ang) * 4.3 };
      rig.frontHand = { x: rig.backHand.x + Math.cos(ang) * 2.7, y: rig.backHand.y + Math.sin(ang) * 2.7 };
      rig.toolAngle = ang;
    } else if (s.workSub === 'water_sow') {
      // Farmer tipping a wooden watering pail to water & sow the prepared soil!
      const tilt = Math.sin(time * 3.2 + s.id) * 0.25;
      rig.actionKind = 'water';
      rig.spinePitch = 0.16;
      rig.crouch = 0.7;
      rig.backHand = { x: 3.0, y: -12.2 };
      rig.frontHand = { x: 5.8, y: -11.0 + tilt * 2.2 };
      rig.toolAngle = 0.55 + tilt;
    } else {
      const toss = Math.sin(time * 4.5 + s.id);
      rig.actionKind = 'sow';
      rig.spinePitch = 0.1;
      rig.backHand = { x: 2.2, y: -10.8 }; // holding seed pouch
      rig.frontHand = { x: 4.5 + Math.max(0, toss) * 3.8, y: -12.5 - Math.max(0, toss) * 2.0 };
    }
    return rig;
  }

  // 6. Forester Kneeling & Planting Sapling!
  if (s.role === 'forester' && s.state === 'outdoor_working') {
    const pat = Math.sin(time * 5 + s.id);
    rig.actionKind = 'plant';
    rig.spinePitch = 0.34;
    rig.crouch = 3.0;
    rig.backHand = { x: 4.8, y: -7.5 };
    rig.frontHand = { x: 5.6, y: -8.2 + pat * 1.1 };
    return rig;
  }

  // 7. Fisher Holding Ash Fishing Rod!
  if (s.role === 'fisher' && s.state === 'outdoor_working') {
    const bob = Math.sin(time * 2.6 + s.id) * 0.12;
    rig.actionKind = 'fish';
    rig.spinePitch = 0.06;
    rig.backHand = { x: 3.4, y: -11.6 };
    rig.frontHand = { x: 5.2, y: -12.6 + bob * 3 };
    rig.toolAngle = -0.62 + bob;
    return rig;
  }

  // 8. Hunter Aiming Recurve Bow at Real Deer/Rabbit or Kneeling to Dress Harvested Game!
  if (s.role === 'hunter' && (s.state === 'hunter_aiming' || s.state === 'outdoor_working')) {
    const draw = s.state === 'hunter_aiming'
      ? Math.min(1, Math.max(0.15, (1.15 - (s.actionTimer || 0)) / 0.82))
      : 0.5 + 0.5 * Math.sin(time * 2.8 + s.id);
    rig.actionKind = 'bow';
    rig.spinePitch = 0.04;
    rig.backHand = { x: 7.2, y: -14.4 };
    rig.frontHand = { x: 3.8 - draw * 2.8, y: -14.8 };
    rig.strikeVal = draw;
    return rig;
  }
  if (s.role === 'hunter' && s.state === 'hunter_dressing') {
    const work = Math.sin(time * 6.5 + s.id);
    rig.actionKind = 'none';
    rig.spinePitch = 0.36;
    rig.crouch = 3.2;
    rig.backHand = { x: 4.5, y: -7.2 };
    rig.frontHand = { x: 5.8 + work * 0.9, y: -7.8 - work * 0.6 };
    return rig;
  }

  // 9. Roman Soldier Sword-and-Shield Duel Lunge!
  if (s.role === 'soldier' && s.state === 'fighting') {
    const sv = strikeCurve(time * 1.55 + s.id * 0.45);
    rig.actionKind = 'combat';
    rig.strikeVal = sv;
    rig.lungeX = Math.max(0, sv) * 2.4;
    rig.spinePitch = 0.10 + Math.max(0, sv) * 0.18;
    rig.crouch = 1.0 + Math.max(0, sv) * 1.2;
    rig.backHand = { x: 4.5 + Math.max(0, -sv) * 1.2, y: -13.2 }; // shield guard hand
    const sAng = -0.8 + sv * 1.05;
    rig.frontHand = { x: 2.5 + rig.lungeX + Math.cos(sAng) * 5.6, y: -14.2 + Math.sin(sAng) * 4.5 };
    rig.toolAngle = sAng - 0.25;
    return rig;
  }

  return rig;
}

// =========================================================================
// SIDE 3/4 VIEW PAINTERLY HUMAN RENDERER
// =========================================================================

export function renderSideHuman(ctx, s, fInfo, c, rig, phase, isMoving, hipY, skin, skinOutline, hairCol, isBlinking, isHurt, time) {
  const hipX = rig.lungeX;
  const shX = hipX + Math.sin(rig.spinePitch) * 7.8;
  const shY = hipY - Math.cos(rig.spinePitch) * 7.8;
  const headX = shX + Math.sin(rig.spinePitch * 0.7) * 5.0;
  const headY = shY - Math.cos(rig.spinePitch * 0.7) * 5.0;

  const forearmL = c.armor ? '#c4ced9' : c.bareForearms ? shadePainterly(skin, 8) : c.tunicLight;
  const forearmD = c.armor ? '#8b96a3' : c.bareForearms ? shadePainterly(skin, -16) : c.tunicDark;

  // 1. Flowing Cape behind shoulders
  if (c.cape) {
    const wave = Math.sin(time * 6.5 + phase) * (isMoving ? 2.2 : 0.8);
    const cg = ctx.createLinearGradient(shX - 2, shY, hipX - 8, hipY + 4);
    cg.addColorStop(0, shadePainterly(c.cape, 12));
    cg.addColorStop(1, shadePainterly(c.cape, -22));
    ctx.fillStyle = cg;
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(shX - 2.0, shY + 0.5);
    ctx.quadraticCurveTo(shX - 6.8 - wave * 0.4, (shY + hipY) * 0.5, hipX - 7.8 - wave, hipY + 4.2);
    ctx.lineTo(hipX - 2.4, hipY + 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Back Arm (IK to rig.backHand or natural counter-swing!)
  const defaultBackHand = {
    x: shX + (isMoving ? Math.cos(phase) * 4.2 : 0.8),
    y: shY + 6.4 - (isMoving ? Math.abs(Math.cos(phase)) * 1.0 : 0),
  };
  const bTarget = rig.backHand ? { x: rig.backHand.x, y: rig.backHand.y - (isMoving ? 0 : 0) } : defaultBackHand;
  const backHandPos = drawAnatomicalArm(
    ctx,
    shX - 0.8,
    shY + 1.0,
    bTarget.x,
    bTarget.y,
    -1,
    c.tunicDark,
    shadePainterly(c.tunicDark, -18),
    shadePainterly(forearmL, -14),
    forearmD,
    shadePainterly(skin, -10),
    skinOutline
  );

  // Back-hand held sub-items (builder's peg, farmer's seed pouch, hunter's bow, soldier's shield!)
  drawBackHandProps(ctx, s, fInfo, rig, backHandPos, shX, shY, time);

  // 3. Back Leg & Front Leg (Grounded 2-bone IK!)
  const wideStance = rig.actionKind !== 'none';
  const fBack = getFootTarget(phase + Math.PI, 5.2, 2.5, isMoving, hipX - (wideStance ? 2.4 : 1.3));
  const fFront = getFootTarget(phase, 5.2, 2.5, isMoving, hipX + (wideStance ? 2.8 : 1.4));
  drawAnatomicalLeg(ctx, hipX - 0.7, hipY, fBack, shadePainterly(c.trouserLight, -14), c.trouserDark, c.bootDark, '#241409', '#24180e');
  drawAnatomicalLeg(ctx, hipX + 0.8, hipY, fFront, c.trouserLight, c.trouserDark, c.bootLight, c.bootDark, '#291a0e');

  // 4. Sculpted Painterly Torso (pitched naturally with spinePitch!)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(rig.spinePitch);
  drawSculptedTorsoSide(ctx, c, s, fInfo);
  ctx.restore();

  // 5. Sculpted Neck & Detailed 3/4 Profile Head + Hair/Helmet!
  drawSculptedLimb(ctx, shX, shY + 0.5, 1.5, headX - 0.2, headY + 2.5, 1.4, skin, shadePainterly(skin, -18), skinOutline);
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(rig.headPitch);
  drawPainterlyHeadSide(ctx, skin, skinOutline, hairCol, c, s, fInfo, isBlinking, rig.actionKind !== 'none' || !!s.carrying, s.state === 'fighting', isHurt);
  ctx.restore();

  // 6. Carried Good (drawn BEFORE front arm so front arm & hand wrap naturally around/over it!!)
  if (s.carrying) {
    if (rig.carryMode === 'shoulder') {
      // Heavy timber log or plank stack resting right on their shoulder!
      ctx.save();
      ctx.translate(shX + 1.4, shY - 1.6);
      ctx.rotate(-0.18);
      drawDetailedCarriedBundle(ctx, s.carrying.type, 1.25);
      ctx.restore();
    } else {
      // Crate, stone, sack, bread, ore, coin, mug cradled right against their chest!
      ctx.save();
      ctx.translate(shX + 4.8, shY + 2.8);
      drawDetailedCarriedBundle(ctx, s.carrying.type, 1.18);
      ctx.restore();
    }
  }

  // 7. Two-handed Tool Shaft (drawn between torso/back-hand and front-hand so front fingers grip OVER the handle!)
  const defaultFrontHand = {
    x: shX + (isMoving ? Math.cos(phase + Math.PI) * 4.4 : 1.4),
    y: shY + 6.4 - (isMoving ? Math.abs(Math.cos(phase + Math.PI)) * 1.0 : 0),
  };
  const fTarget = rig.frontHand || defaultFrontHand;

  drawActiveTool(ctx, s, fInfo, rig, backHandPos, fTarget, time);

  // 8. Front Arm & Hand (wrapping cleanly around tool handle or carried bundle!)
  const frontHandPos = drawAnatomicalArm(
    ctx,
    shX + 0.4,
    shY + 1.1,
    fTarget.x,
    fTarget.y,
    -1,
    c.tunicLight,
    c.tunic,
    forearmL,
    forearmD,
    skin,
    skinOutline
  );

  // Walking Soldier carries gladius & shield cleanly even when marching!
  if (s.role === 'soldier' && s.state !== 'fighting' && !s.carrying) {
    drawSoldierMarchGear(ctx, s, fInfo, frontHandPos, shX, shY, 'side');
  }
}

// =========================================================================
// FRONT & BACK 3/4 VIEW PAINTERLY HUMAN RENDERER
// =========================================================================

export function renderFrontBackHuman(ctx, s, fInfo, c, rig, phase, isMoving, hipY, skin, skinOutline, hairCol, isBack, isBlinking, isHurt, time) {
  const shY = hipY - 7.8;
  const headY = shY - 5.0;
  const hipShift = isMoving ? Math.sin(phase) * 0.6 : 0;

  const footL = getFootTarget(phase, 1.8, 2.3, isMoving, 0);
  const footR = getFootTarget(phase + Math.PI, 1.8, 2.3, isMoving, 0);

  // Grounded sculpted front/back legs & boots
  for (const [lx, ft] of [[-2.2, footL], [2.2, footR]]) {
    const ky = (hipY + ft.y) * 0.52;
    drawSculptedLimb(ctx, lx + hipShift * 0.35, hipY, 2.1, lx, ky, 1.6, c.trouserLight, c.trouserDark, '#291a0e');
    drawSculptedLimb(ctx, lx, ky, 1.55, lx, ft.y - 0.6, 1.35, c.bootLight, c.bootDark, '#241409');
    ctx.fillStyle = c.bootLight;
    ctx.strokeStyle = '#211207';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.ellipse(lx, ft.y + 0.3, 2.0, 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // If walking away ('back') and carrying in chest, draw bundle behind torso; if front, draw in front!
  if (isBack && s.carrying && rig.carryMode === 'chest') {
    drawDetailedCarriedBundle(ctx, s.carrying.type, 1.12, 0, shY + 2.2);
  }

  // Sculpted Torso Front/Back
  drawSculptedTorsoFrontBack(ctx, shY, hipY, c, s, fInfo, isBack, time);

  // Arms swinging in natural opposition (or holding carried bundle in front of chest / on shoulder!)
  const forearmL = c.armor ? '#c4ced9' : c.bareForearms ? shadePainterly(skin, 8) : c.tunicLight;
  const forearmD = c.armor ? '#8b96a3' : c.bareForearms ? shadePainterly(skin, -16) : c.tunicDark;
  const swL = isMoving ? Math.cos(phase + Math.PI) * 2.0 : 0;
  const swR = isMoving ? Math.cos(phase) * 2.0 : 0;

  if (s.carrying) {
    if (!isBack) {
      const cy = rig.carryMode === 'shoulder' ? shY - 1.8 : shY + 3.2;
      const cx = rig.carryMode === 'shoulder' ? 2.6 : 0;
      drawDetailedCarriedBundle(ctx, s.carrying.type, 1.18, cx, cy);
    }
    drawAnatomicalArm(ctx, -4.2, shY + 1.0, -2.6, shY + 3.6, 1, c.tunicLight, c.tunicDark, forearmL, forearmD, skin, skinOutline);
    drawAnatomicalArm(ctx, 4.2, shY + 1.0, 2.6, shY + 3.6, -1, c.tunicLight, c.tunicDark, forearmL, forearmD, skin, skinOutline);
    if (isBack && rig.carryMode === 'shoulder') {
      drawDetailedCarriedBundle(ctx, s.carrying.type, 1.18, 2.4, shY - 1.8);
    }
  } else {
    drawAnatomicalArm(ctx, -4.3, shY + 1.0, -5.0, shY + 6.6 + swL, 1, c.tunicLight, c.tunicDark, forearmL, forearmD, skin, skinOutline);
    const rHand = drawAnatomicalArm(ctx, 4.3, shY + 1.0, 5.0, shY + 6.6 + swR, -1, c.tunicLight, c.tunicDark, forearmL, forearmD, skin, skinOutline);
    if (s.role === 'soldier') {
      drawSoldierMarchGear(ctx, s, fInfo, rHand, 0, shY, isBack ? 'back' : 'front');
    }
  }

  // Neck & Head Front/Back
  drawSculptedLimb(ctx, 0, shY + 0.5, 1.5, 0, headY + 2.5, 1.4, skin, shadePainterly(skin, -18), skinOutline);
  drawPainterlyHeadFrontBack(ctx, headY, skin, skinOutline, hairCol, c, s, fInfo, isBack, isBlinking, !!s.carrying, isHurt);
}

// =========================================================================
// SCULPTED TORSO, HEADS & EXPRESSIVE FACES
// =========================================================================

function drawSculptedTorsoSide(ctx, c, s, fInfo) {
  const grad = ctx.createLinearGradient(-4.0, -8.5, 4.5, 1.5);
  if (c.armor) {
    grad.addColorStop(0, '#eef5fc');
    grad.addColorStop(0.45, '#bac5d1');
    grad.addColorStop(1, '#6f7a87');
  } else {
    grad.addColorStop(0, c.tunicLight);
    grad.addColorStop(0.55, c.tunic);
    grad.addColorStop(1, c.tunicDark);
  }

  ctx.fillStyle = grad;
  ctx.strokeStyle = c.outline;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  if (c.isFemale) {
    // Graceful cinched peasant bodice + flared pleated skirt extending smoothly over thighs!
    ctx.moveTo(-3.1, -8.1);
    ctx.quadraticCurveTo(0.3, -8.6, 3.2, -7.8);
    ctx.quadraticCurveTo(3.4, -4.6, 2.7, -2.0);
    ctx.quadraticCurveTo(5.3, 1.4, 5.2, 4.4);
    ctx.quadraticCurveTo(0.2, 5.2, -5.0, 4.2);
    ctx.quadraticCurveTo(-4.6, 1.2, -2.8, -2.0);
    ctx.quadraticCurveTo(-3.5, -4.8, -3.1, -8.1);
  } else {
    ctx.moveTo(-3.4, -8.2);
    ctx.quadraticCurveTo(0.4, -8.8, 3.6, -8.0);
    ctx.quadraticCurveTo(4.6, -3.5, 4.4, 1.6);
    ctx.quadraticCurveTo(0, 2.2, -4.1, 1.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (c.armor) {
    // Segmented Roman Lorica steel bands + golden officer pauldrons!
    ctx.strokeStyle = '#4a535e';
    ctx.lineWidth = 0.75;
    for (const py of [-6.0, -4.0, -2.0]) {
      ctx.beginPath(); ctx.moveTo(-3.4, py); ctx.lineTo(3.9, py); ctx.stroke();
    }
    ctx.fillStyle = fInfo.color;
    ctx.fillRect(-3.9, -0.2, 8.1, 2.0);
    if (s.rank >= 3) {
      ctx.fillStyle = '#ffd230';
      ctx.fillRect(-3.4, -8.1, 7.0, 2.0);
    }
  } else {
    // Laced linen V-neck collar, draped cloth folds & embroidered hem trim!
    ctx.fillStyle = c.shirt;
    ctx.beginPath();
    ctx.moveTo(-0.3, -8.2);
    ctx.lineTo(3.1, -8.0);
    ctx.lineTo(1.6, -5.8);
    ctx.closePath();
    ctx.fill();
    if (c.vest) {
      ctx.fillStyle = c.vest;
      ctx.strokeStyle = 'rgba(30,18,8,0.45)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.roundRect(-2.7, -7.8, 5.4, 6.2, 0.8);
      ctx.fill();
      ctx.stroke();
    } else {
      // Subtle painterly cloth drape folds
      ctx.strokeStyle = 'rgba(20, 14, 8, 0.22)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-1.2, -5.8); ctx.lineTo(-1.6, -2.3);
      ctx.moveTo(1.4, -5.2); ctx.lineTo(1.8, -2.3);
      ctx.stroke();
    }
    if (c.isFemale) {
      // Cream peasant blouse neckline & subtle pleated skirt folds
      ctx.fillStyle = '#fff7e8';
      ctx.beginPath();
      ctx.ellipse(0.6, -7.4, 2.6, 1.3, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 12, 8, 0.24)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-1.4, -1.6); ctx.lineTo(-2.6, 4.2);
      ctx.moveTo(1.2, -1.6); ctx.lineTo(2.4, 4.4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 232, 156, 0.78)';
      ctx.fillRect(-4.6, 3.2, 9.4, 0.95);
    } else {
      ctx.fillStyle = 'rgba(255, 224, 130, 0.72)';
      ctx.fillRect(-3.9, 0.45, 8.1, 0.95);
    }
  }

  if (c.apron) {
    ctx.fillStyle = c.apron;
    ctx.strokeStyle = 'rgba(35,20,10,0.45)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    if (c.isFemale) {
      ctx.moveTo(-0.4, -2.0);
      ctx.lineTo(3.2, -2.0);
      ctx.lineTo(4.6, 3.8);
      ctx.quadraticCurveTo(1.8, 4.5, -0.8, 3.7);
      ctx.closePath();
    } else {
      ctx.roundRect(-0.8, -5.8, 5.0, 7.4, 1.0);
    }
    ctx.fill();
    ctx.stroke();
  }

  if (c.satchel) {
    ctx.strokeStyle = '#5e3818';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(2.6, -8.0); ctx.lineTo(-3.0, -1.2); ctx.stroke();
    ctx.fillStyle = '#8c5627';
    ctx.strokeStyle = '#3b210c';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.roundRect(-4.6, -2.8, 3.5, 3.2, 0.8); ctx.fill(); ctx.stroke();
  }

  // Leather belt, hip pouch & gleaming brass buckle!
  ctx.fillStyle = '#472a12';
  ctx.fillRect(-4.1, -2.1, 8.4, 1.75);
  ctx.fillStyle = '#6e421d';
  ctx.strokeStyle = '#2b1808';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(-1.8, -1.7, 2.2, 2.3, 0.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2c549';
  ctx.fillRect(2.0, -2.0, 1.65, 1.55);
}

function drawSculptedTorsoFrontBack(ctx, shY, hipY, c, s, fInfo, isBack, time) {
  const grad = ctx.createLinearGradient(-4.6, shY, 4.6, hipY);
  if (c.armor) {
    grad.addColorStop(0, '#eef5fc');
    grad.addColorStop(0.5, '#bac5d1');
    grad.addColorStop(1, '#6f7a87');
  } else {
    grad.addColorStop(0, c.tunicLight);
    grad.addColorStop(0.55, c.tunic);
    grad.addColorStop(1, c.tunicDark);
  }

  ctx.fillStyle = grad;
  ctx.strokeStyle = c.outline;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  if (c.isFemale) {
    const waistY = hipY - 1.8;
    ctx.moveTo(-3.9, shY);
    ctx.quadraticCurveTo(0, shY - 0.6, 3.9, shY);
    ctx.lineTo(3.2, waistY);
    ctx.lineTo(5.6, hipY + 4.4);
    ctx.quadraticCurveTo(0, hipY + 5.2, -5.6, hipY + 4.4);
    ctx.lineTo(-3.2, waistY);
  } else {
    ctx.moveTo(-4.4, shY);
    ctx.quadraticCurveTo(0, shY - 0.6, 4.4, shY);
    ctx.lineTo(4.9, hipY + 1.6);
    ctx.quadraticCurveTo(0, hipY + 2.2, -4.9, hipY + 1.6);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isBack && !c.armor) {
    ctx.fillStyle = c.shirt;
    ctx.beginPath(); ctx.arc(0, shY + 0.2, c.isFemale ? 2.3 : 1.9, 0, Math.PI); ctx.fill();
    if (c.apron) {
      ctx.fillStyle = c.apron;
      ctx.beginPath();
      if (c.isFemale) {
        ctx.moveTo(-2.5, hipY - 1.5);
        ctx.lineTo(2.5, hipY - 1.5);
        ctx.lineTo(3.6, hipY + 4.0);
        ctx.quadraticCurveTo(0, hipY + 4.6, -3.6, hipY + 4.0);
        ctx.closePath();
      } else {
        ctx.roundRect(-3.0, shY + 2.5, 6.0, hipY - shY - 1.0, 1.0);
      }
      ctx.fill();
    }
  }

  if (isBack && c.cape) {
    const sw = Math.sin(time * 6 + s.id) * 1.1;
    ctx.fillStyle = c.cape;
    ctx.strokeStyle = 'rgba(20,14,10,0.5)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-4.3, shY + 0.4);
    ctx.lineTo(4.3, shY + 0.4);
    ctx.lineTo(5.3 + sw, hipY + 3.8);
    ctx.lineTo(-5.3 + sw, hipY + 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#472a12';
  ctx.fillRect(-4.6, hipY - 1.9, 9.2, 1.6);
  if (!isBack) {
    ctx.fillStyle = '#f0c246';
    ctx.fillRect(-0.9, hipY - 1.8, 1.8, 1.4);
  }
}

function drawPainterlyHeadSide(ctx, skin, skinOutline, hairCol, c, s, fInfo, isBlinking, focused, fierce, hurt) {
  // 3-tone painterly cranium & cheek volume
  const hg = ctx.createRadialGradient(1.4, -1.4, 0.6, 0, 0, 4.8);
  hg.addColorStop(0, '#ffebd0');
  hg.addColorStop(0.62, skin);
  hg.addColorStop(1, '#d69d6b');

  ctx.fillStyle = hg;
  ctx.strokeStyle = skinOutline;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  // Sculpted head with subtle chin & cheek contour (not a plain circle!)
  ctx.moveTo(-3.6, -1.2);
  ctx.quadraticCurveTo(-3.8, -4.4, 0.2, -4.4);
  ctx.quadraticCurveTo(4.0, -4.3, 4.1, -0.6);
  ctx.quadraticCurveTo(4.2, 2.8, 1.6, 4.0);
  ctx.quadraticCurveTo(-2.8, 3.8, -3.6, -1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sculpted 3/4 profile nose
  ctx.fillStyle = shadePainterly(skin, 8);
  ctx.strokeStyle = skinOutline;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(3.8, -1.2);
  ctx.lineTo(5.1, 0.3);
  ctx.quadraticCurveTo(4.6, 1.0, 3.8, 0.9);
  ctx.fill();
  ctx.stroke();

  // Warm rosy cheek blush
  ctx.fillStyle = 'rgba(230, 108, 96, 0.34)';
  ctx.beginPath(); ctx.ellipse(1.9, 1.3, 1.15, 0.85, 0, 0, Math.PI * 2); ctx.fill();

  // Sculpted Beard / Mustache
  if (c.beard) {
    const bg = ctx.createLinearGradient(0, 1, 3, 5);
    bg.addColorStop(0, shadePainterly(hairCol, 14));
    bg.addColorStop(1, shadePainterly(hairCol, -18));
    ctx.fillStyle = bg;
    ctx.strokeStyle = 'rgba(35,20,10,0.6)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-0.8, 0.8);
    ctx.quadraticCurveTo(1.2, 1.4, 4.2, 1.4);
    ctx.quadraticCurveTo(4.4, 4.6, 1.4, 5.2);
    ctx.quadraticCurveTo(-1.2, 4.2, -0.8, 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (c.mustache) {
    ctx.fillStyle = hairCol;
    ctx.beginPath(); ctx.ellipse(3.0, 1.5, 1.5, 0.65, 0.15, 0, Math.PI * 2); ctx.fill();
  }

  // Almond Eye with Upper Lash, Iris & Bright Catchlight!
  if (hurt) {
    ctx.strokeStyle = '#29180d'; ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(1.2, -1.2); ctx.lineTo(2.8, -0.5); ctx.lineTo(1.2, 0.2); ctx.stroke();
  } else if (isBlinking && !fierce) {
    ctx.strokeStyle = '#331e10'; ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.quadraticCurveTo(2.1, -0.2, 3.0, -0.6); ctx.moveTo(1.3, -0.6); ctx.lineTo(3.0, -0.6); ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(2.2, -0.7, 1.15, 0.92, 0, 0, Math.PI * 2); ctx.fill();
    // Warm hazel/blue iris + dark pupil
    ctx.fillStyle = s.id % 2 === 0 ? '#4a3018' : '#2b5278';
    ctx.beginPath(); ctx.arc(2.45, -0.7, 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#140d08';
    ctx.beginPath(); ctx.arc(2.5, -0.7, 0.42, 0, Math.PI * 2); ctx.fill();
    // Upper lash line
    ctx.strokeStyle = '#2b190d'; ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.arc(2.2, -0.6, 1.15, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    // Crisp catchlight sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(2.2, -1.0, 0.28, 0, Math.PI * 2); ctx.fill();
  }

  // Expressive Eyebrow & Mouth
  ctx.strokeStyle = shadePainterly(hairCol, -16);
  ctx.lineWidth = 0.85;
  if (fierce) {
    ctx.beginPath(); ctx.moveTo(1.0, -2.3); ctx.lineTo(3.3, -1.6); ctx.stroke();
    ctx.fillStyle = '#731d15';
    ctx.beginPath(); ctx.ellipse(2.9, 2.2, 1.0, 0.8, 0, 0, Math.PI * 2); ctx.fill();
  } else if (focused) {
    ctx.beginPath(); ctx.moveTo(1.2, -2.1); ctx.lineTo(3.2, -1.8); ctx.stroke();
    if (!c.beard) {
      ctx.strokeStyle = '#63331b';
      ctx.beginPath(); ctx.moveTo(2.1, 2.1); ctx.lineTo(3.4, 2.0); ctx.stroke();
    }
  } else {
    ctx.beginPath(); ctx.quadraticCurveTo(2.1, -2.3, 3.1, -1.9); ctx.stroke();
    if (!c.beard) {
      ctx.strokeStyle = '#69341b';
      ctx.beginPath(); ctx.arc(2.3, 1.5, 1.15, 0.12 * Math.PI, 0.72 * Math.PI); ctx.stroke();
    }
  }

  drawPainterlyHeadgear(ctx, s, fInfo, hairCol, 'side', c);

  // Sculpted ear nestled naturally against hair/sideburn (when not covered by soldier cheek-plate)
  if (s.role !== 'soldier') {
    ctx.fillStyle = skin;
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.ellipse(-1.1, 0.45, 0.95, 1.25, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawPainterlyHeadFrontBack(ctx, headY, skin, skinOutline, hairCol, c, s, fInfo, isBack, isBlinking, focused, hurt) {
  ctx.save();
  ctx.translate(0, headY);

  if (isBack) {
    const bg = ctx.createRadialGradient(-1, -1.5, 0.5, 0, 0, 4.6);
    bg.addColorStop(0, shadePainterly(hairCol, 18));
    bg.addColorStop(1, shadePainterly(hairCol, -20));
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#29180b';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawPainterlyHeadgear(ctx, s, fInfo, hairCol, 'back', c);
    ctx.restore();
    return;
  }

  const hg = ctx.createRadialGradient(-1.0, -1.4, 0.6, 0, 0, 4.8);
  hg.addColorStop(0, '#ffebd0');
  hg.addColorStop(0.65, skin);
  hg.addColorStop(1, '#d69d6b');

  ctx.fillStyle = hg;
  ctx.strokeStyle = skinOutline;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.1, 4.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ears & rosy cheeks
  ctx.fillStyle = '#dba372';
  ctx.beginPath(); ctx.arc(-4.1, 0.2, 0.9, 0, Math.PI * 2); ctx.arc(4.1, 0.2, 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(230, 108, 96, 0.32)';
  ctx.beginPath(); ctx.arc(-2.3, 1.1, 0.95, 0, Math.PI * 2); ctx.arc(2.3, 1.1, 0.95, 0, Math.PI * 2); ctx.fill();

  // Subtle shaded nose tip
  ctx.fillStyle = '#d99e6c';
  ctx.beginPath(); ctx.ellipse(0, 0.45, 0.6, 0.85, 0, 0, Math.PI * 2); ctx.fill();

  if (c.beard) {
    ctx.fillStyle = hairCol;
    ctx.beginPath(); ctx.arc(0, 2.1, 3.2, 0.08 * Math.PI, 0.92 * Math.PI); ctx.fill();
  }

  if (!hurt) {
    if (isBlinking) {
      ctx.strokeStyle = '#331e10'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-2.3, -0.6); ctx.lineTo(-0.9, -0.6);
      ctx.moveTo(0.9, -0.6); ctx.lineTo(2.3, -0.6);
      ctx.stroke();
    } else {
      for (const ex of [-1.55, 1.55]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(ex, -0.65, 1.05, 0.86, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = s.id % 2 === 0 ? '#4a3018' : '#2b5278';
        ctx.beginPath(); ctx.arc(ex, -0.65, 0.65, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#140d08';
        ctx.beginPath(); ctx.arc(ex, -0.65, 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex - 0.24, -0.95, 0.25, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (!c.beard) {
      ctx.strokeStyle = '#69341b'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      if (focused) {
        ctx.moveTo(-1.0, 2.0); ctx.lineTo(1.0, 2.0);
      } else {
        ctx.arc(0, 1.3, 1.35, 0.18 * Math.PI, 0.82 * Math.PI);
      }
      ctx.stroke();
    }
  }

  drawPainterlyHeadgear(ctx, s, fInfo, hairCol, 'front', c);
  ctx.restore();
}

function drawHairNapeUnderHat(ctx, hairCol, view) {
  if (view === 'back') return;
  ctx.fillStyle = hairCol;
  ctx.strokeStyle = 'rgba(30,18,8,0.6)';
  ctx.lineWidth = 0.65;
  if (view === 'side') {
    ctx.beginPath();
    ctx.moveTo(-4.0, -1.5);
    ctx.quadraticCurveTo(-4.4, 1.2, -3.3, 2.8);
    ctx.quadraticCurveTo(-1.8, 2.4, -1.3, 0.4);
    ctx.lineTo(-1.4, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(-3.8, -0.8, 0.85, 1.6, 0.1, 0, Math.PI * 2);
    ctx.ellipse(3.8, -0.8, 0.85, 1.6, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFemaleHairExtension(ctx, s, hairCol, ribbonCol, view) {
  const style = s.id % 3;
  const darkHair = shadePainterly(hairCol, -22);
  ctx.fillStyle = hairCol;
  ctx.strokeStyle = 'rgba(28, 16, 7, 0.72)';
  ctx.lineWidth = 0.7;

  if (view === 'side') {
    if (style === 0) {
      // Long braided plait cascading down past the back of the shoulder + ribbon tie!
      ctx.beginPath();
      ctx.moveTo(-3.4, 1.2);
      ctx.quadraticCurveTo(-5.6, 3.6, -4.8, 7.2);
      ctx.quadraticCurveTo(-3.2, 6.8, -2.2, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = darkHair;
      ctx.lineWidth = 0.65;
      for (const py of [3.2, 4.8, 6.2]) {
        ctx.beginPath(); ctx.moveTo(-4.8, py); ctx.lineTo(-3.2, py - 0.5); ctx.stroke();
      }
      ctx.fillStyle = ribbonCol || '#e34e44';
      ctx.beginPath(); ctx.ellipse(-4.3, 6.8, 1.5, 0.85, 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (style === 1) {
      // Sculpted classic braided chignon bun at the back of the head!
      ctx.beginPath();
      ctx.arc(-4.6, -0.6, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ribbonCol || '#f2c346';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-3.4, -2.5); ctx.lineTo(-3.4, 1.2); ctx.stroke();
    } else {
      // Flowing wavy shoulder-length locks!
      ctx.beginPath();
      ctx.moveTo(-3.6, -0.5);
      ctx.quadraticCurveTo(-5.8, 2.4, -4.4, 5.8);
      ctx.quadraticCurveTo(-2.0, 5.4, -1.5, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (view === 'back') {
    if (style === 0) {
      // Center braided plait hanging down back
      ctx.beginPath();
      ctx.moveTo(-1.8, 2.8);
      ctx.lineTo(1.8, 2.8);
      ctx.lineTo(1.2, 8.2);
      ctx.lineTo(-1.2, 8.2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = ribbonCol || '#e34e44';
      ctx.fillRect(-1.7, 7.2, 3.4, 1.2);
    } else if (style === 1) {
      ctx.beginPath(); ctx.arc(0, 0.2, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = ribbonCol || '#f2c346';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(0, 0.2, 2.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4.0, 0.5);
      ctx.quadraticCurveTo(-4.6, 5.2, -2.6, 6.4);
      ctx.quadraticCurveTo(0, 7.2, 2.6, 6.4);
      ctx.quadraticCurveTo(4.6, 5.2, 4.0, 0.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  } else {
    // Front view: twin braided or wavy side locks framing the cheeks!
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 3.6, -0.8);
      ctx.quadraticCurveTo(sx * 5.0, 2.2, sx * 3.8, 5.2);
      ctx.quadraticCurveTo(sx * 2.5, 4.2, sx * 2.9, 0.8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }
}

function drawPainterlyHeadgear(ctx, s, fInfo, hairCol, view, c = null) {
  const isFemale = !!(c && c.isFemale);
  const ribbonCol = (c && c.ribbonCol) || '#e34e44';
  if (isFemale && s.role !== 'soldier') {
    drawFemaleHairExtension(ctx, s, hairCol, ribbonCol, view);
  }
  if (s.role === 'soldier') {
    // Sculpted Roman Galea Helmet with Specular Metallic Sheen, Brow Visor, Cheek-plate & Horsehair Plume!
    const isGold = s.rank >= 3;
    const mg = ctx.createLinearGradient(-3, -5, 4, 1);
    mg.addColorStop(0, isGold ? '#fff5a6' : '#ffffff');
    mg.addColorStop(0.5, isGold ? '#e6ad20' : '#bac6d4');
    mg.addColorStop(1, isGold ? '#8f6206' : '#5f6b78');

    ctx.fillStyle = mg;
    ctx.strokeStyle = '#333b42';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, -1.1, 4.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass brow trim & neck guard
    ctx.fillStyle = '#e8b938';
    ctx.fillRect(-4.6, -1.5, 9.2, 1.0);
    if (view === 'side') {
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.roundRect(-2.4, -0.7, 2.5, 3.4, 0.8); ctx.fill(); ctx.stroke();
      ctx.fillRect(-5.2, -0.8, 2.4, 1.4);
    }

    // Sweeping Roman Plume Crest!
    const plumeCol = s.rank >= 4 ? '#ffd230' : fInfo.color;
    ctx.fillStyle = plumeCol;
    ctx.strokeStyle = 'rgba(25,15,10,0.5)';
    ctx.lineWidth = 0.7;
    if (view === 'side') {
      ctx.beginPath();
      ctx.moveTo(-4.2, -4.5);
      ctx.quadraticCurveTo(-1.0, -9.2, 3.8, -5.8);
      ctx.quadraticCurveTo(0.2, -4.6, -4.2, -4.5);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.roundRect(-1.4, -8.5, 2.8, 4.4, 1.0); ctx.fill(); ctx.stroke();
    }
  } else if (s.role === 'builder') {
    drawHairNapeUnderHat(ctx, hairCol, view);
    // Broad sun-lit craftsman cap with stitched brim
    const cg = ctx.createLinearGradient(-3, -5, 3, -1);
    cg.addColorStop(0, '#ffe47a');
    cg.addColorStop(1, '#cf961d');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#634306';
    ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.arc(0, -1.3, 4.4, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b57e12';
    ctx.beginPath(); ctx.ellipse(0.4, -1.4, 5.2, 1.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (s.role === 'geologist') {
    drawHairNapeUnderHat(ctx, hairCol, view);
    // Scholar's wide-brimmed felt explorer hat with gold band
    ctx.fillStyle = '#5c2d80';
    ctx.strokeStyle = '#29103d';
    ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.roundRect(-3.1, -6.5, 6.2, 3.8, 1.2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8b938';
    ctx.fillRect(-3.1, -3.5, 6.2, 0.9);
    ctx.fillStyle = '#6b3694';
    ctx.beginPath(); ctx.ellipse(0, -2.6, 6.0, 1.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (s.role === 'scout' || s.role === 'forester' || s.role === 'hunter') {
    drawHairNapeUnderHat(ctx, hairCol, view);
    // Pointed woodland robin-hood cap with golden pheasant feather!
    ctx.fillStyle = '#2f6e33';
    ctx.strokeStyle = '#163818';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-4.8, -1.6); ctx.lineTo(-0.4, -6.8); ctx.lineTo(4.8, -1.6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffe059'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-2.2, -3.5); ctx.quadraticCurveTo(-4.5, -6.5, -6.2, -7.2); ctx.stroke();
  } else if (s.role === 'baker') {
    drawHairNapeUnderHat(ctx, hairCol, view);
    // Classic puffy white linen baker's toque!
    ctx.fillStyle = '#fcfaf2';
    ctx.strokeStyle = '#8c806b';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(-1.4, -4.5, 2.4, 0, Math.PI * 2);
    ctx.arc(1.4, -4.5, 2.4, 0, Math.PI * 2);
    ctx.arc(0, -5.4, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-3.6, -3.6, 7.2, 2.0);
    ctx.strokeRect(-3.6, -3.6, 7.2, 2.0);
  } else if (view !== 'back') {
    // Full, voluminous sculpted hair wrapping crown, back of head to nape, sideburn & forelock!
    const hg = ctx.createLinearGradient(-3.5, -5.5, 3.5, 2.5);
    hg.addColorStop(0, shadePainterly(hairCol, 24));
    hg.addColorStop(0.55, hairCol);
    hg.addColorStop(1, shadePainterly(hairCol, -22));
    ctx.fillStyle = hg;
    ctx.strokeStyle = 'rgba(28, 16, 7, 0.75)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    if (view === 'side') {
      // Nape -> full back of skull -> lush crown -> swept forelock -> temple -> sideburn!
      ctx.moveTo(-3.4, 2.9);
      ctx.quadraticCurveTo(-4.8, 0.8, -4.6, -2.0);
      ctx.quadraticCurveTo(-4.1, -5.0, -0.4, -5.2);
      ctx.quadraticCurveTo(3.0, -5.2, 4.1, -2.3);
      ctx.quadraticCurveTo(2.4, -2.8, 0.4, -2.5);
      ctx.quadraticCurveTo(-1.0, -2.0, -1.1, 0.2);
      ctx.quadraticCurveTo(-1.5, 2.2, -3.4, 2.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Warm sunlit hair-strand highlight across crown
      ctx.strokeStyle = shadePainterly(hairCol, 34);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-2.8, -3.3);
      ctx.quadraticCurveTo(0.2, -4.3, 2.5, -3.2);
      ctx.stroke();
    } else {
      // Sculpted side-parted front hair with temple locks!
      ctx.moveTo(-4.3, 0.4);
      ctx.quadraticCurveTo(-4.7, -2.8, -2.4, -4.6);
      ctx.quadraticCurveTo(0.2, -5.4, 2.6, -4.5);
      ctx.quadraticCurveTo(4.7, -2.8, 4.3, 0.4);
      ctx.lineTo(3.5, 0.2);
      ctx.quadraticCurveTo(3.2, -2.1, 0.8, -2.4);
      ctx.quadraticCurveTo(-0.8, -1.8, -2.2, -2.3);
      ctx.quadraticCurveTo(-3.4, -1.8, -3.5, 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = shadePainterly(hairCol, 34);
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-2.2, -3.6);
      ctx.quadraticCurveTo(0.4, -4.4, 2.4, -3.4);
      ctx.stroke();
    }
    if (isFemale) {
      // Woven cloth hairband ribbon across the crown!
      ctx.strokeStyle = ribbonCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (view === 'side') {
        ctx.moveTo(-2.8, -4.4);
        ctx.quadraticCurveTo(-1.0, -2.2, -1.6, 0.2);
      } else {
        ctx.arc(0, -1.2, 4.15, Math.PI * 1.15, Math.PI * 1.85);
      }
      ctx.stroke();
    }
  }
}

// =========================================================================
// TWO-HANDED & SINGLE-HANDED TOOLS, WEAPONS & CRADLED CARGO BUNDLES
// =========================================================================

function drawBackHandProps(ctx, s, fInfo, rig, backHand, shX, shY, time) {
  if (rig.actionKind === 'hammer') {
    // Wooden stake/peg held steady by the builder's left hand!
    ctx.fillStyle = '#cfa063';
    ctx.strokeStyle = '#523414';
    ctx.lineWidth = 0.7;
    ctx.fillRect(backHand.x - 0.8, backHand.y - 2.8, 2.0, 5.2);
    ctx.strokeRect(backHand.x - 0.8, backHand.y - 2.8, 2.0, 5.2);
  } else if (rig.actionKind === 'sow') {
    // Open burlap seed pouch held in left hand
    ctx.fillStyle = '#dfd0b0';
    ctx.strokeStyle = '#635239';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.ellipse(backHand.x, backHand.y + 1.2, 2.4, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (rig.actionKind === 'plant') {
    // Tiny green pine sapling being planted into the earth!
    ctx.fillStyle = '#3ca838';
    ctx.beginPath();
    ctx.moveTo(backHand.x + 2.5, -6.5);
    ctx.lineTo(backHand.x + 0.2, -0.5);
    ctx.lineTo(backHand.x + 4.8, -0.5);
    ctx.closePath();
    ctx.fill();
  } else if (rig.actionKind === 'combat') {
    // Curved Roman Scutum Shield strapped to left guard forearm!
    drawRomanScutum(ctx, backHand.x - 1.0, backHand.y - 3.6, fInfo);
  }
}

function drawActiveTool(ctx, s, fInfo, rig, backHand, frontTarget, time) {
  if (rig.actionKind === 'axe') {
    // Long ash felling-axe handle passing strictly through backHand -> frontTarget!
    const ang = Math.atan2(frontTarget.y - backHand.y, frontTarget.x - backHand.x);
    const tipX = backHand.x + Math.cos(ang) * 11.2;
    const tipY = backHand.y + Math.sin(ang) * 11.2;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3b220c';
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(backHand.x - Math.cos(ang) * 1.3, backHand.y - Math.sin(ang) * 1.3);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = '#b07239';
    ctx.lineWidth = 1.65;
    ctx.stroke();

    // Forged dark-iron collar + sleek gleaming steel bearded felling-axe blade!
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(ang);
    // Forged iron socket eye wrapped around handle end
    ctx.fillStyle = '#3c454f';
    ctx.strokeStyle = '#1c2126';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.roundRect(-2.1, -1.4, 3.0, 2.7, 0.5);
    ctx.fill();
    ctx.stroke();

    // Curved steel cutting bit (compact, sharp, unmistakable axe silhouette!)
    const bg = ctx.createLinearGradient(-1.8, 0.8, 1.6, 4.6);
    bg.addColorStop(0, '#5a6673');
    bg.addColorStop(0.55, '#b8c6d4');
    bg.addColorStop(1, '#ffffff');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#232b33';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-1.8, 0.9);
    ctx.lineTo(0.8, 0.9);
    ctx.quadraticCurveTo(2.0, 2.6, 1.3, 4.4);
    ctx.quadraticCurveTo(-0.8, 4.7, -2.5, 3.4);
    ctx.quadraticCurveTo(-1.8, 2.0, -1.8, 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright specular cutting-edge bevel
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(1.2, 4.1);
    ctx.quadraticCurveTo(-0.7, 4.3, -2.2, 3.3);
    ctx.stroke();
    ctx.restore();
  } else if (rig.actionKind === 'hammer') {
    // Builder's heavy iron-banded carpenter's mallet held in front hand!
    ctx.save();
    ctx.translate(frontTarget.x, frontTarget.y);
    ctx.rotate(rig.toolAngle);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#361f0b';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-1.0, 1.0); ctx.lineTo(5.5, -5.5); ctx.stroke();
    ctx.strokeStyle = '#a36833';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.translate(5.3, -5.3);
    ctx.rotate(0.78);
    ctx.fillStyle = '#8c98a6';
    ctx.strokeStyle = '#252c33';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.roundRect(-3.0, -1.7, 6.0, 3.4, 0.7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dce7f2';
    ctx.fillRect(-2.4, -1.1, 4.8, 0.9);
    ctx.restore();
  } else if (rig.actionKind === 'pickaxe') {
    const ang = Math.atan2(frontTarget.y - backHand.y, frontTarget.x - backHand.x);
    const tipX = backHand.x + Math.cos(ang) * 10.6;
    const tipY = backHand.y + Math.sin(ang) * 10.6;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#38200b';
    ctx.lineWidth = 2.7;
    ctx.beginPath(); ctx.moveTo(backHand.x - Math.cos(ang), backHand.y - Math.sin(ang)); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = '#a16632';
    ctx.lineWidth = 1.55;
    ctx.stroke();

    // Outlined twin-pointed curved steel/brass pickaxe head!
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(ang);
    ctx.strokeStyle = '#232a30';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.7, -4.4);
    ctx.quadraticCurveTo(1.1, 0, -0.8, 4.8);
    ctx.stroke();
    ctx.strokeStyle = s.role === 'geologist' ? '#f5ca56' : '#dce7f2';
    ctx.lineWidth = 1.85;
    ctx.stroke();
    ctx.fillStyle = '#3c454f';
    ctx.fillRect(-1.4, -1.2, 2.4, 2.4);
    ctx.restore();
  } else if (rig.actionKind === 'scythe') {
    // Curved ash snath passing strictly through backHand -> frontTarget down to ground-skimming reaper blade!
    const ang = Math.atan2(frontTarget.y - backHand.y, frontTarget.x - backHand.x);
    const tipX = backHand.x + Math.cos(ang) * 11.8;
    const tipY = Math.min(-1.2, backHand.y + Math.sin(ang) * 11.8);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3b230d'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(backHand.x - 0.8, backHand.y - 0.8); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = '#ab6f38'; ctx.lineWidth = 1.5;
    ctx.stroke();
    // Long sweeping crescent silver scythe blade skimming parallel to ground!
    ctx.strokeStyle = '#2b343d'; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo(tipX + 4.8, tipY + 0.5, tipX + 8.2, tipY - 2.2); ctx.stroke();
    ctx.strokeStyle = '#eef6ff'; ctx.lineWidth = 1.7;
    ctx.stroke();
  } else if (rig.actionKind === 'water') {
    // Wooden oak watering pail tipped forward, pouring shimmering blue water droplets onto tilled soil!
    ctx.save();
    ctx.translate(frontTarget.x + 1.4, frontTarget.y + 0.6);
    ctx.rotate(rig.toolAngle || 0.65);
    ctx.fillStyle = '#8f5b2b';
    ctx.strokeStyle = '#3b220d';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-2.4, -2.2); ctx.lineTo(2.4, -2.2); ctx.lineTo(1.8, 2.8); ctx.lineTo(-1.8, 2.8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#4a525c'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-2.2, -0.4); ctx.lineTo(2.2, -0.4); ctx.stroke();
    ctx.restore();
    // Pouring stream of shimmering blue water droplets!
    for (let k = 0; k < 5; k++) {
      const t = (time * 3.4 + k * 0.2) % 1;
      ctx.fillStyle = k % 2 === 0 ? '#7ad4ff' : '#d6f2ff';
      ctx.beginPath();
      ctx.arc(frontTarget.x + 3.2 + t * 5.2, frontTarget.y + 1.2 + t * t * 10.5, 1.15 - t * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rig.actionKind === 'sow') {
    // Golden grain seeds scattering in an arc from tossing hand!
    ctx.fillStyle = '#ffe05c';
    for (let k = 0; k < 4; k++) {
      const t = ((time * 3.5 + k * 0.25) % 1);
      ctx.beginPath();
      ctx.arc(frontTarget.x + 2 + t * 7, frontTarget.y + t * t * 9, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rig.actionKind === 'fish') {
    const tipX = backHand.x + Math.cos(rig.toolAngle) * 18;
    const tipY = backHand.y + Math.sin(rig.toolAngle) * 18;
    ctx.strokeStyle = '#9c6631'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(backHand.x, backHand.y); ctx.quadraticCurveTo((backHand.x + tipX) * 0.5, tipY + 2, tipX, tipY); ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 242, 255, 0.82)'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(tipX + 1.5, 1.5); ctx.stroke();
    // Red-and-white bobber float on water!
    ctx.fillStyle = '#e63939';
    ctx.beginPath(); ctx.arc(tipX + 1.5, 1.2 + Math.sin(time * 4) * 0.7, 1.3, 0, Math.PI * 2); ctx.fill();
  } else if (rig.actionKind === 'bow') {
    // Curved yew hunting bow + taut bowstring + feathered arrow!
    const bx = backHand.x;
    const by = backHand.y;
    ctx.strokeStyle = '#78481f'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(bx - 1.2, by - 6.5); ctx.quadraticCurveTo(bx + 2.8, by, bx - 1.2, by + 6.5); ctx.stroke();
    ctx.strokeStyle = '#e8dfc8'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(bx - 1.2, by - 6.5); ctx.lineTo(frontTarget.x, frontTarget.y); ctx.lineTo(bx - 1.2, by + 6.5); ctx.stroke();
    ctx.strokeStyle = '#c49a5e'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(frontTarget.x, frontTarget.y); ctx.lineTo(bx + 3.8, by); ctx.stroke();
  } else if (rig.actionKind === 'combat') {
    // Gleaming Roman Gladius thrusting/slashing from front hand!
    drawGladiusSword(ctx, frontTarget.x, frontTarget.y, rig.toolAngle);
  }
}

function drawRomanScutum(ctx, x, y, fInfo) {
  const g = ctx.createLinearGradient(x - 3, y, x + 4, y + 8);
  g.addColorStop(0, fInfo.light);
  g.addColorStop(0.5, fInfo.color);
  g.addColorStop(1, fInfo.dark);
  ctx.fillStyle = g;
  ctx.strokeStyle = '#ffd230';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.roundRect(x - 2.4, y, 5.2, 9.2, 1.4);
  ctx.fill();
  ctx.stroke();
  // Golden central umbo boss
  ctx.fillStyle = '#ffe066';
  ctx.strokeStyle = '#855b08';
  ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.arc(x + 0.2, y + 4.6, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawGladiusSword(ctx, hx, hy, angle) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(angle);
  // Tapered double-edged steel blade with fuller highlight
  ctx.fillStyle = '#eef6ff';
  ctx.strokeStyle = '#3a4654';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(1.2, -1.1);
  ctx.lineTo(9.2, -0.9);
  ctx.lineTo(11.4, 0);
  ctx.lineTo(9.2, 0.9);
  ctx.lineTo(1.2, 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Brass crossguard & pommel
  ctx.fillStyle = '#ebba38';
  ctx.fillRect(0.4, -2.3, 1.3, 4.6);
  ctx.beginPath(); ctx.arc(-1.2, 0, 1.0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSoldierMarchGear(ctx, s, fInfo, hand, shX, shY, view) {
  if (view === 'side') {
    drawRomanScutum(ctx, shX - 4.2, shY + 0.8, fInfo);
    drawGladiusSword(ctx, hand.x, hand.y, -0.75);
  } else {
    drawRomanScutum(ctx, -6.2, shY + 0.8, fInfo);
    if (view === 'front') drawGladiusSword(ctx, hand.x, hand.y, -1.15);
  }
}

function drawDetailedCarriedBundle(ctx, goodType, scale = 1.15, ox = 0, oy = 0) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  switch (goodType) {
    case GOODS.WOOD: {
      // Heavy freshly felled pine log hoisted across shoulder with bark & golden cut end!
      const lg = ctx.createLinearGradient(0, -2.4, 0, 2.4);
      lg.addColorStop(0, '#ab703b');
      lg.addColorStop(0.55, '#7d4d23');
      lg.addColorStop(1, '#4f2f13');
      ctx.fillStyle = lg;
      ctx.strokeStyle = '#2b1808';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.roundRect(-5.6, -2.2, 11.2, 4.4, 1.8);
      ctx.fill();
      ctx.stroke();
      // Fresh golden heartwood cut face
      ctx.fillStyle = '#f2cf8d';
      ctx.beginPath();
      ctx.ellipse(5.0, 0, 1.35, 2.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case GOODS.PLANK: {
      // Rope-lashed stack of sawn golden lumber planks on shoulder!
      for (const [py, col] of [[0.9, '#c7903a'], [-0.6, '#ebb85e'], [-2.0, '#ffd480']]) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#52350e';
        ctx.lineWidth = 0.65;
        ctx.fillRect(-5.6, py, 11.2, 1.55);
        ctx.strokeRect(-5.6, py, 11.2, 1.55);
      }
      // Hemp binding cord
      ctx.strokeStyle = '#634119';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-1.8, -2.2); ctx.lineTo(-1.8, 2.6);
      ctx.moveTo(2.0, -2.2); ctx.lineTo(2.0, 2.6);
      ctx.stroke();
      break;
    }
    case GOODS.STONE: {
      // Dressed beveled grey ashlar masonry block cradled in arms!
      const sg = ctx.createLinearGradient(-3.5, -3.2, 3.5, 2.6);
      sg.addColorStop(0, '#eef3f7');
      sg.addColorStop(0.5, '#b8c2cc');
      sg.addColorStop(1, '#7c8691');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#2d343b';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(-3.8, -3.0, 7.6, 5.4, 1.0);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.moveTo(-2.8, -2.1); ctx.lineTo(2.8, -2.1); ctx.stroke();
      break;
    }
    case GOODS.FLOUR: {
      // Plump tied cream linen flour sack cradled against chest!
      const fg = ctx.createRadialGradient(-0.8, -0.8, 0.5, 0, 0, 4.2);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.7, '#ebe3cf');
      fg.addColorStop(1, '#b8ad95');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#5c5240';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 3.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tied sack neck ears & red twine
      ctx.beginPath();
      ctx.moveTo(-1.5, -2.4); ctx.lineTo(0, -4.0); ctx.lineTo(1.5, -2.4);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#a83c28'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-1.4, -2.4); ctx.lineTo(1.4, -2.4); ctx.stroke();
      break;
    }
    case GOODS.GRAIN: {
      // Bound golden wheat sheaf cradled in arms!
      ctx.fillStyle = '#f5ca45';
      ctx.strokeStyle = '#735309';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(0, -0.4, 4.4, 2.5, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#a83820'; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-0.3, -2.7); ctx.lineTo(0.4, 1.9); ctx.stroke();
      break;
    }
    case GOODS.BREAD: {
      // Warm crusted artisan loaf with baker's slash marks!
      const bg = ctx.createRadialGradient(-1, -1.5, 0.4, 0, -0.5, 4.2);
      bg.addColorStop(0, '#ffd478');
      bg.addColorStop(0.6, '#d9872b');
      bg.addColorStop(1, '#8c4b11');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#4a2406';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(0, -0.3, 4.0, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffeab3'; ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-1.6, -1.6); ctx.lineTo(-0.6, -0.2);
      ctx.moveTo(0.4, -1.7); ctx.lineTo(1.4, -0.3);
      ctx.stroke();
      break;
    }
    case GOODS.BEER: {
      // Iron-hooped oak ale keg cradled in both hands!
      const kg = ctx.createLinearGradient(0, -3.2, 0, 2.8);
      kg.addColorStop(0, '#c78342');
      kg.addColorStop(0.6, '#8f5622');
      kg.addColorStop(1, '#573211');
      ctx.fillStyle = kg;
      ctx.strokeStyle = '#2b1706';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.roundRect(-3.6, -2.8, 7.2, 5.2, 1.6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#363e47'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-1.9, -2.7); ctx.lineTo(-1.9, 2.3);
      ctx.moveTo(1.9, -2.7); ctx.lineTo(1.9, 2.3);
      ctx.stroke();
      break;
    }
    case GOODS.COAL:
    case GOODS.IRON_ORE:
    case GOODS.GOLD_ORE: {
      // Wooden mining hod box brimming with mineral chunks!
      ctx.fillStyle = goodType === GOODS.COAL ? '#282c33' : goodType === GOODS.GOLD_ORE ? '#ffd438' : '#c96b3e';
      ctx.strokeStyle = '#1f1c18';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(-1.2, -1.8, 2.1, 0, Math.PI * 2);
      ctx.arc(1.3, -1.7, 2.0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9c6633';
      ctx.strokeStyle = '#3d240c';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.roundRect(-3.8, -1.2, 7.6, 3.6, 0.7);
      ctx.fill(); ctx.stroke();
      break;
    }
    default:
      drawGoodIcon(ctx, 0, 0, goodType, 1.0);
      break;
  }

  ctx.restore();
}

// =========================================================================
// PAINTERLY PACK DONKEY (Sculpted Coat, Faction Saddlecloth & Oak Panniers!)
// =========================================================================

export function drawPainterlyDonkey(ctx, s, fInfo, isMoving, phase, flipX, time) {
  const bob = isMoving ? Math.abs(Math.sin(phase)) * 1.0 : 0;
  const earFlap = Math.sin(time * 5.8 + s.id) * 0.45;

  ctx.save();
  ctx.scale(flipX * 1.08, 1.08);

  // 4 IK-jointed trotting legs locked to ground!
  const fFL = getFootTarget(phase, 3.8, 2.0, isMoving, 4.5);
  const fBR = getFootTarget(phase, 3.8, 2.0, isMoving, -4.4);
  const fFR = getFootTarget(phase + Math.PI, 3.8, 2.0, isMoving, 5.4);
  const fBL = getFootTarget(phase + Math.PI, 3.8, 2.0, isMoving, -5.6);

  const drawDonkeyLeg = (hx, hy, ft, light, dark) => {
    const tx = hx + ft.x * 0.65;
    const { jx, jy, ex, ey } = solve2BoneIK(hx, hy, tx, ft.y - 0.6, 3.3, 3.1, -1);
    drawSculptedLimb(ctx, hx, hy, 1.5, jx, jy, 1.15, light, dark, '#362b22');
    drawSculptedLimb(ctx, jx, jy, 1.1, ex, ey, 0.95, light, dark, '#362b22');
    ctx.fillStyle = '#241c16';
    ctx.beginPath(); ctx.roundRect(ex - 1.1, ey - 0.3, 2.5, 1.3, 0.4); ctx.fill();
  };

  drawDonkeyLeg(-5.2, -5.8 - bob, fBL, '#786552', '#524335');
  drawDonkeyLeg(4.4, -5.8 - bob, fFR, '#786552', '#524335');
  drawDonkeyLeg(-3.8, -5.8 - bob, fBR, '#9c846d', '#6e5b49');
  drawDonkeyLeg(5.5, -5.8 - bob, fFL, '#9c846d', '#6e5b49');

  // Swishing tufted tail
  ctx.strokeStyle = '#594838'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8.8, -8.2 - bob);
  ctx.quadraticCurveTo(-11.2, -6.5 - bob, -11.6, -3.5 + Math.sin(time * 5 + s.id));
  ctx.stroke();

  // Sculpted donkey barrel torso with pale cream underbelly!
  const bg = ctx.createLinearGradient(0, -13, 0, -4);
  bg.addColorStop(0, '#b89e84');
  bg.addColorStop(0.68, '#8f7862');
  bg.addColorStop(1, '#ded0be');
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#453629';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(0, -8.0 - bob, 9.5, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Embroidered Roman Saddlecloth + Slatted Oak Pannier Basket!
  ctx.fillStyle = fInfo.color;
  ctx.strokeStyle = '#ffd230';
  ctx.lineWidth = 0.95;
  ctx.beginPath(); ctx.roundRect(-4.8, -12.8 - bob, 9.0, 5.6, 1.0); ctx.fill(); ctx.stroke();

  // Cargo resting right inside the donkey's pack basket!
  if (s.carrying) {
    drawGoodIcon(ctx, -0.4, -13.2 - bob, s.carrying.type, 1.2);
  }

  ctx.fillStyle = '#9e6834';
  ctx.strokeStyle = '#42270d';
  ctx.lineWidth = 0.85;
  ctx.beginPath(); ctx.roundRect(-3.5, -10.5 - bob, 6.6, 4.4, 1.0); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.5, -8.3 - bob); ctx.lineTo(3.1, -8.3 - bob);
  ctx.stroke();

  // Sculpted Neck, Dark Mane, Head, Pale Muzzle & Expressive Eye!
  ctx.fillStyle = '#a88f77';
  ctx.beginPath();
  ctx.moveTo(5.6, -10.2 - bob);
  ctx.lineTo(9.8, -14.2 - bob);
  ctx.lineTo(11.6, -10.5 - bob);
  ctx.lineTo(7.5, -7.2 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(10.4, -12.5 - bob, 4.2, 3.1, 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft cream muzzle & nostril
  ctx.fillStyle = '#ebe0ce';
  ctx.beginPath(); ctx.ellipse(13.4, -11.4 - bob, 1.9, 1.65, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#47382b';
  ctx.beginPath(); ctx.arc(14.2, -11.6 - bob, 0.45, 0, Math.PI * 2); ctx.fill();

  // Gentle shiny eye
  ctx.fillStyle = '#1c140e';
  ctx.beginPath(); ctx.arc(10.8, -13.2 - bob, 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(10.6, -13.5 - bob, 0.3, 0, Math.PI * 2); ctx.fill();

  // Long expressive ears
  ctx.fillStyle = '#947c65';
  ctx.strokeStyle = '#453629';
  ctx.lineWidth = 0.85;
  for (const [ex, tilt] of [[8.8, -0.25 - earFlap * 0.2], [10.2, 0.15 + earFlap * 0.2]]) {
    ctx.save();
    ctx.translate(ex, -14.8 - bob);
    ctx.rotate(tilt);
    ctx.beginPath(); ctx.ellipse(0, -2.6, 1.15, 3.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
