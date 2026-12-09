import { CANVAS_W, CANVAS_H, SEAM_X } from './assets.js?v=14';

let activeLowPowerPreview = false;

export const TOTAL_DURATION = 27.0;
export const TRANSITION_DURATION = 0.8;
export const PAGE1_END = 9.0;
export const PAGE2_END = 18.0;

export const PAGE3_HITBOXES = {
  self: { x: 132, y: 1084, w: 204, h: 56 },
  family: { x: 364, y: 1084, w: 232, h: 56 },
};

const PROGRAMME_EVENTS = [
  { title: 'Rasm-e-Haldi', time: 'on Wednesday, 16th December 2026 at 04:00 pm' },
  { title: 'Kheer Ceremony', time: 'on Thursday, 17th December 2026 at 04:00 pm' },
  { title: 'Mehendi', time: 'on Thursday, 17th December 2026 at 06:00 pm' },
  { title: 'Arrival of Barat', time: 'on Friday, 18th December 2026 at 11:30 am' },
  { title: 'Nikah', time: 'on Friday, 18th December 2026 at 02:00 pm' },
  { title: 'Lunch', time: 'on Friday, 18th December 2026 at 01:30 pm' },
  { title: 'Rukhsati', time: 'on Friday, 18th December 2026 at 05:30 pm' },
];

// Deterministic golden dust particle table
const DUST_PARTICLES = Array.from({ length: 48 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin((i + 17) * 78.233) * 19341.123;
  const s3 = Math.sin((i + 41) * 39.425) * 28471.771;
  const f1 = s1 - Math.floor(s1);
  const f2 = s2 - Math.floor(s2);
  const f3 = s3 - Math.floor(s3);
  return {
    x0: f1 * CANVAS_W,
    y0: f2 * CANVAS_H,
    r: 1.1 + f3 * 2.4,
    speedY: 9 + f1 * 18,
    driftAmp: 10 + f2 * 22,
    phase: f3 * Math.PI * 2,
    twinkleFreq: 1.2 + f1 * 2.0,
    maxAlpha: 0.25 + f2 * 0.55,
  };
});

// Deterministic warm bokeh lights
const BOKEH_ORBS = Array.from({ length: 14 }, (_, i) => {
  const s1 = Math.sin((i + 3) * 91.7) * 14921.3;
  const s2 = Math.sin((i + 11) * 47.2) * 31942.8;
  const f1 = s1 - Math.floor(s1);
  const f2 = s2 - Math.floor(s2);
  return {
    x0: 250 + f1 * (CANVAS_W - 260),
    y0: 80 + f2 * (CANVAS_H - 160),
    r: 26 + ((i * 17) % 48),
    phase: f1 * Math.PI * 2,
    alpha: 0.045 + f2 * 0.065,
  };
});

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t) {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function createGoldGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#D4A243');
  g.addColorStop(0.28, '#FCE8B2');
  g.addColorStop(0.55, '#E2B85B');
  g.addColorStop(0.78, '#FFF3CC');
  g.addColorStop(1, '#B38229');
  return g;
}

/**
 * Draws metallic gold text with a traveling luminous foil shimmer sweep.
 */
function drawShimmerGoldText(ctx, text, x, y, font, spanW, globalT, phase = 0) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const sweep = ((globalT * 0.34 + phase) % 1.8) - 0.4; // -0.4 .. 1.4
  const grad = ctx.createLinearGradient(x - spanW, y - 24, x + spanW, y + 24);
  grad.addColorStop(0, '#CFA03E');
  grad.addColorStop(0.28, '#F6DA95');
  grad.addColorStop(0.5, '#E2B85B');
  grad.addColorStop(0.78, '#F8E3AA');
  grad.addColorStop(1, '#B58328');

  // Traveling highlight stop inside [0, 1]
  if (sweep > 0.05 && sweep < 0.95) {
    grad.addColorStop(Math.max(0.01, sweep - 0.12), '#F5D68E');
    grad.addColorStop(sweep, '#FFFCEE');
    grad.addColorStop(Math.min(0.99, sweep + 0.12), '#F5D68E');
  }

  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Draws delicate twinkling 4-point starlight glints around key focal points.
 */
function drawStarlightGlints(ctx, globalT, points) {
  ctx.save();
  for (const pt of points) {
    const pulse = Math.max(0, Math.sin(globalT * pt.freq + pt.phase));
    const intensity = Math.pow(pulse, 2.2);
    if (intensity < 0.08) continue;

    const r = pt.size * (0.65 + 0.55 * intensity);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(globalT * 0.4 + pt.phase);
    ctx.globalAlpha *= intensity * 0.85;

    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
    glow.addColorStop(0, 'rgba(255, 246, 208, 0.9)');
    glow.addColorStop(0.4, 'rgba(242, 200, 108, 0.35)');
    glow.addColorStop(1, 'rgba(242, 200, 108, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 4-point diamond star
    ctx.fillStyle = '#FFF9DF';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.4);
    ctx.quadraticCurveTo(0, 0, r * 1.4, 0);
    ctx.quadraticCurveTo(0, 0, 0, r * 1.4);
    ctx.quadraticCurveTo(0, 0, -r * 1.4, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r * 1.4);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Helper for smoothstep fade-in + 16px float-up reveal of text blocks.
 */
function withReveal(ctx, localT, startT, duration, drawFn) {
  const p = smoothstep(startT, startT + duration, localT);
  if (p <= 0.001) return;
  const dy = (1 - p) * 16;
  ctx.save();
  ctx.globalAlpha *= p;
  ctx.translate(0, dy);
  drawFn(p);
  ctx.restore();
}

function drawBokehAndDust(ctx, globalT, fullWidth = false) {
  // Warm bokeh lights
  ctx.save();
  for (const orb of BOKEH_ORBS) {
    const ox = fullWidth
      ? ((orb.x0 - 250) / (CANVAS_W - 260)) * CANVAS_W
      : orb.x0;
    const x = ox + Math.sin(globalT * 0.35 + orb.phase) * 18;
    const y = orb.y0 + Math.cos(globalT * 0.28 + orb.phase) * 14;
    const pulse = 0.75 + 0.25 * Math.sin(globalT * 0.9 + orb.phase);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, orb.r);
    grad.addColorStop(0, `rgba(255, 214, 130, ${orb.alpha * pulse})`);
    grad.addColorStop(0.5, `rgba(226, 168, 75, ${orb.alpha * 0.45 * pulse})`);
    grad.addColorStop(1, 'rgba(226, 168, 75, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating golden dust particles
  for (const p of DUST_PARTICLES) {
    const y = ((p.y0 - globalT * p.speedY) % CANVAS_H + CANVAS_H) % CANVAS_H;
    const x = p.x0 + Math.sin(globalT * 0.7 + p.phase) * p.driftAmp;
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(globalT * p.twinkleFreq + p.phase));
    const a = p.maxAlpha * twinkle;
    ctx.fillStyle = `rgba(249, 229, 172, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOrnamentalDivider(ctx, cx, y, halfWidth = 110) {
  ctx.save();
  ctx.strokeStyle = createGoldGradient(ctx, cx - halfWidth, y, cx + halfWidth, y);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, y);
  ctx.lineTo(cx - 14, y);
  ctx.moveTo(cx + 14, y);
  ctx.lineTo(cx + halfWidth, y);
  ctx.stroke();

  // Center diamond + side dots
  ctx.fillStyle = '#F5DC9B';
  ctx.beginPath();
  ctx.moveTo(cx, y - 4.5);
  ctx.lineTo(cx + 5.5, y);
  ctx.lineTo(cx, y + 4.5);
  ctx.lineTo(cx - 5.5, y);
  ctx.closePath();
  ctx.fill();

  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + dir * 12, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the ornate metallic-gold Urdu Mughal Dome calligraphy emblem ("خانہ آبادی شادی").
 */
function drawMughalDomeEmblem(ctx, img, cx, topY, globalT = 0) {
  ctx.save();
  const targetH = 148;
  const targetW = (img.width / img.height) * targetH;
  const breath = 1 + Math.sin(globalT * 1.1) * 0.01;

  // Soft warm ambient glow behind calligraphy
  const glow = ctx.createRadialGradient(
    cx,
    topY + targetH * 0.52,
    8,
    cx,
    topY + targetH * 0.52,
    targetW * 0.72
  );
  glow.addColorStop(0, 'rgba(226, 184, 91, 0.16)');
  glow.addColorStop(1, 'rgba(226, 184, 91, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, topY + targetH * 0.52, targetW * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, topY + targetH * 0.5);
  ctx.scale(breath, breath);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(img, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
  ctx.restore();
}

/**
 * Draws a botanical floral heart crest monogram with initials B & A.
 */
function drawFloralHeartMonogram(ctx, cx, cy, globalT = 0) {
  ctx.save();
  ctx.translate(cx, cy);

  const gold = createGoldGradient(ctx, -64, -64, 64, 64);
  const goldSoft = createGoldGradient(ctx, -56, -56, 56, 56);

  // 1. Subtle warm radial glow behind the floral heart
  const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
  halo.addColorStop(0, 'rgba(226, 184, 91, 0.16)');
  halo.addColorStop(0.55, 'rgba(138, 22, 42, 0.14)');
  halo.addColorStop(1, 'rgba(226, 184, 91, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 9;

  // 2. Ornate Double-Line Filigree Heart (Outer & Inner Hairline)
  const traceHeart = (s, yOff = 0) => {
    ctx.beginPath();
    ctx.moveTo(0, 44 * s + yOff);
    ctx.bezierCurveTo(-58 * s, 8 * s + yOff, -64 * s, -34 * s + yOff, -32 * s, -44 * s + yOff);
    ctx.bezierCurveTo(-12 * s, -50 * s + yOff, -2 * s, -34 * s + yOff, 0, -24 * s + yOff);
    ctx.bezierCurveTo(2 * s, -34 * s + yOff, 12 * s, -50 * s + yOff, 32 * s, -44 * s + yOff);
    ctx.bezierCurveTo(64 * s, -34 * s + yOff, 58 * s, 8 * s + yOff, 0, 44 * s + yOff);
    ctx.closePath();
  };

  // Subtle dark burgundy fill inside heart
  traceHeart(1.0, 4);
  ctx.fillStyle = 'rgba(34, 3, 8, 0.48)';
  ctx.fill();

  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.1;
  traceHeart(1.0, 4);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 220, 155, 0.58)';
  ctx.lineWidth = 1.0;
  traceHeart(0.88, 3);
  ctx.stroke();

  // 3. Botanical Floral Leaves & Pearl Berries hugging the heart curves
  const drawLeaf = (x, y, ang, len, wid, filled = true) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
    if (filled) {
      ctx.fillStyle = goldSoft;
      ctx.fill();
    } else {
      ctx.strokeStyle = gold;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  };

  const sprayCoords = [
    [-46, -12, -2.05, 13, 4.0, true],
    [-48, 2, -2.55, 12, 3.8, false],
    [-40, 17, -2.85, 12.5, 4.0, true],
    [-26, 31, 2.75, 11.5, 3.6, false],
    [-12, 41, 2.35, 10.5, 3.4, true],
  ];
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    for (const [lx, ly, ang, len, wid, filled] of sprayCoords) {
      drawLeaf(lx, ly, ang, len, wid, filled);
    }
    for (const [bx, by] of [
      [-54, -4],
      [-45, 24],
      [-21, 40],
    ]) {
      ctx.fillStyle = '#FFF2C6';
      ctx.beginPath();
      ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Delicate 5-petal gold rosette blossom at top cleft & bottom tip
  const drawRosette = (rx, ry, sc) => {
    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(sc, sc);
    ctx.rotate(Math.sin(globalT * 0.8) * 0.06);
    for (let k = 0; k < 5; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI * 2) / 5);
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.ellipse(0, -6.2, 3.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawRosette(0, -24, 0.92);
  drawRosette(0, 48, 0.7);

  // 5. Initials "B & A" centered cleanly inside the heart
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '700 25px "Cinzel", serif';
  ctx.fillText('B', -15, -3);
  ctx.fillText('A', 15, 2);

  ctx.fillStyle = '#FFF4CE';
  ctx.font = '400 20px "Great Vibes", cursive';
  ctx.fillText('&', 0, 0);

  ctx.restore();
}

/**
 * Draws an animated burgundy-and-gold botanical floral PNG with staggered bloom-in
 * scale/unfurl rotation, gentle drift entrance, and continuous breathing/sway motion.
 */
function drawAnimatedFloral(
  ctx,
  img,
  x,
  y,
  w,
  h,
  {
    localT = 10,
    globalT = 0,
    startT = 0,
    duration = 1.0,
    enterDx = 0,
    enterDy = 0,
    enterRot = 0.09,
    startScale = 0.72,
    swayAmp = 0.018,
    breathAmp = 0.014,
    flipX = false,
    flipY = false,
    rotation = 0,
    alpha = 1,
    shadow = true,
    phase = 0,
  } = {}
) {
  const raw = clamp01((localT - startT) / duration);
  if (raw <= 0.001) return;

  const fade = smoothstep(0, 0.75, raw);
  const bloom = easeOutBack(raw);
  const glide = easeOutCubic(raw);

  const curScale = startScale + (1 - startScale) * bloom;
  const breath = 1 + Math.sin(globalT * 1.15 + phase) * breathAmp * glide;
  const sway = Math.sin(globalT * 0.9 + phase) * swayAmp * glide;
  const curRot = rotation + enterRot * (1 - glide) + sway;
  const curDx = enterDx * (1 - glide);
  const curDy = enterDy * (1 - glide);

  ctx.save();
  const cx = x + w * 0.5 + curDx;
  const cy = y + h * 0.5 + curDy;

  ctx.globalAlpha *= alpha * fade;
  ctx.translate(cx, cy);
  ctx.rotate(curRot);
  ctx.scale((flipX ? -1 : 1) * curScale * breath, (flipY ? -1 : 1) * curScale * breath);

  if (shadow && !activeLowPowerPreview) {
    ctx.shadowColor = 'rgba(18, 2, 5, 0.36)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 8;
  }

  ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
  ctx.restore();
}

/**
 * Draws the split-seam reference floral cascade aligned pixel-accurately to SEAM_X,
 * keeping right-side burgundy overhang delicate and balanced so text stays spacious.
 */
function drawSeamReferenceFloral(ctx, img, localT, globalT, scale = 0.92) {
  const reveal = easeOutCubic(clamp01(localT / 1.05));
  if (reveal <= 0.005) return;

  const srcSeamX = 608;
  const srcLeftW = srcSeamX;
  const srcRightW = img.width - srcSeamX;

  // Keep left side generous on the ivory panel while keeping right burgundy overhang graceful & minimal (~30px)
  const leftW = 224 * scale;
  const rightW = leftW * (srcRightW / srcLeftW) * 0.48;
  const h = (img.height / srcLeftW) * leftW;
  const xLeft = SEAM_X - leftW;
  const breathY = Math.sin(globalT * 0.95) * 3.0 * reveal;
  const floatDy = -12 * (1 - reveal);
  const y = -6 + breathY + floatDy;

  ctx.save();
  ctx.globalAlpha *= smoothstep(0, 0.85, reveal);
  if (!activeLowPowerPreview) {
    ctx.shadowColor = 'rgba(18, 2, 5, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 6;
  }
  // Left ivory-panel portion up to SEAM_X (+0.6px join overlap)
  ctx.drawImage(img, 0, 0, srcLeftW, img.height, xLeft, y, leftW + 0.6, h);
  // Tucked right-seam portion softly hugging SEAM_X
  ctx.drawImage(img, srcSeamX, 0, srcRightW, img.height, SEAM_X - 0.2, y, rightW + 0.2, h);
  ctx.restore();
}

/* ==========================================================================
 * PAGE 1: COVER (0.0s to 7.0s)
 * ========================================================================== */
function renderPage1(ctx, assets, state, localT, globalT) {
  ctx.drawImage(assets.backdrops.splitBackdrop, 0, 0, CANVAS_W, CANVAS_H);
  drawBokehAndDust(ctx, globalT, false);

  // Editorial Luxury Left-Column Floral Arrangement (wine-burgundy velvet + champagne gold):
  // 1. Soft upper-left floral drape framing the top-left ivory margin behind the gold foliage
  drawAnimatedFloral(ctx, assets.flowers.userRoseTop, -124, 24, 340, 161, {
    localT,
    globalT,
    startT: 0.28,
    duration: 0.95,
    enterDx: -16,
    enterDy: -10,
    enterRot: -0.06,
    rotation: 1.24,
    swayAmp: 0.012,
    phase: 0.6,
  });

  // 2. Lower-mid velvet rose garland sweeping smoothly down from behind seam bouquet
  drawAnimatedFloral(ctx, assets.flowers.userRoseBottom, -74, 652, 390, 158, {
    localT,
    globalT,
    startT: 0.5,
    duration: 0.95,
    enterDx: -14,
    enterDy: 14,
    enterRot: 0.08,
    rotation: 1.18,
    swayAmp: 0.014,
    phase: 1.6,
  });

  // 3. Mid-seam accent cluster tucked beside the velvet rose curve
  drawAnimatedFloral(ctx, assets.flowers.bgCluster, 50, 728, 178, 162, {
    localT,
    globalT,
    startT: 0.62,
    duration: 0.95,
    enterDx: 10,
    enterDy: 12,
    enterRot: 0.08,
    rotation: 0.68,
    swayAmp: 0.014,
    phase: 2.3,
  });

  // 4. Lush bottom-left floral corner flush to the bottom edge
  drawAnimatedFloral(ctx, assets.flowers.bgCorner, -34, CANVAS_H - 356, 300, 366, {
    localT,
    globalT,
    startT: 0.72,
    duration: 1.0,
    enterDx: -24,
    enterDy: 24,
    enterRot: 0.1,
    flipX: true,
    flipY: true,
    rotation: -0.02,
    phase: 3.8,
  });

  // 5. Hero split-seam floral cascade anchored delicately to SEAM_X on top
  drawSeamReferenceFloral(ctx, assets.flowers.refSeamFloral, localT, globalT, 0.92);

  const cx = 482; // Center of Right Burgundy Panel (238 .. 720)

  // 1. Ornate Urdu Mughal Dome Calligraphy Emblem
  withReveal(ctx, localT, 0.25, 0.85, () => {
    drawMughalDomeEmblem(ctx, assets.urduCalligraphy, cx, 58, globalT);
  });

  // 2. Couple Names: Batul / weds / Amaan
  withReveal(ctx, localT, 0.85, 0.95, () => {
    drawShimmerGoldText(ctx, 'Batul', cx, 272, '400 76px "Great Vibes", cursive', 150, globalT, 0.0);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 600 26px "Cormorant Garamond", serif';
    ctx.fillStyle = '#FAF5EC';
    ctx.fillText('weds', cx, 336);

    ctx.strokeStyle = createGoldGradient(ctx, cx - 142, 336, cx + 142, 336);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 142, 336);
    ctx.lineTo(cx - 46, 336);
    ctx.moveTo(cx + 46, 336);
    ctx.lineTo(cx + 142, 336);
    ctx.stroke();

    ctx.fillStyle = '#F5DC9B';
    for (const dx of [-46, 46]) {
      ctx.beginPath();
      ctx.arc(cx + dx, 336, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawShimmerGoldText(ctx, 'Amaan', cx, 402, '400 76px "Great Vibes", cursive', 165, globalT, 0.55);
  });

  // 3. Date Ribbon
  withReveal(ctx, localT, 1.45, 0.85, () => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F7E7C4';
    ctx.font = '600 18.5px "Cinzel", serif';
    ctx.fillText('on Friday, 18th December 2026', cx, 476);

    ctx.strokeStyle = 'rgba(226, 184, 91, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 156, 454);
    ctx.lineTo(cx + 156, 454);
    ctx.moveTo(cx - 156, 498);
    ctx.lineTo(cx + 156, 498);
    ctx.stroke();
    ctx.restore();
  });

  // 4. Guest Name Section ("To," + 2 live-updating metallic-gold underlines)
  withReveal(ctx, localT, 2.05, 0.85, () => {
    ctx.save();
    const lineStart = 362;
    const lineEnd = 668;
    const lineCenter = (lineStart + lineEnd) * 0.5;
    const lineFadeGold = (y) => {
      const g = ctx.createLinearGradient(lineStart, y, lineEnd, y);
      g.addColorStop(0, 'rgba(226, 184, 91, 0.25)');
      g.addColorStop(0.15, '#E2B85B');
      g.addColorStop(0.5, '#FFF1C2');
      g.addColorStop(0.85, '#E2B85B');
      g.addColorStop(1, 'rgba(226, 184, 91, 0.25)');
      return g;
    };

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 600 25px "Cormorant Garamond", "Georgia", serif';
    ctx.fillStyle = '#F5DC9B';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 4;
    ctx.fillText('To,', 322, 594);

    ctx.lineWidth = 1.15;
    ctx.strokeStyle = lineFadeGold(608);
    ctx.beginPath();
    ctx.moveTo(lineStart, 608);
    ctx.lineTo(lineEnd, 608);
    ctx.stroke();

    ctx.strokeStyle = lineFadeGold(668);
    ctx.beginPath();
    ctx.moveTo(lineStart, 668);
    ctx.lineTo(lineEnd, 668);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 7;

    if (state.guestLine1.trim()) {
      const g1 = createGoldGradient(ctx, lineStart + 25, 572, lineEnd - 25, 606);
      ctx.fillStyle = g1;
      ctx.font = 'italic 600 29px "Playfair Display", "Cormorant Garamond", "Georgia", serif';
      ctx.fillText(state.guestLine1.trim(), lineCenter, 601, lineEnd - lineStart - 16);
    }
    if (state.guestLine2.trim()) {
      const g2 = createGoldGradient(ctx, lineStart + 25, 634, lineEnd - 25, 666);
      ctx.fillStyle = g2;
      ctx.font = 'italic 600 26px "Playfair Display", "Cormorant Garamond", "Georgia", serif';
      ctx.fillText(state.guestLine2.trim(), lineCenter, 661, lineEnd - lineStart - 16);
    }
    ctx.restore();
  });

  // 5. Bottom Host Block (finishes at 3.35s)
  withReveal(ctx, localT, 2.55, 0.8, () => {
    ctx.save();
    const hx = 266;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 5;

    ctx.font = 'italic 600 22px "Cormorant Garamond", serif';
    ctx.fillStyle = '#F5DC9B';
    ctx.fillText('A cordial Invitation From :', hx, 868);

    ctx.font = '700 18.5px "Cinzel", serif';
    ctx.fillStyle = '#FAF5EC';
    ctx.fillText('MAHAFUZ KHAN', hx, 900);

    ctx.font = '500 14px "Montserrat", sans-serif';
    ctx.fillStyle = '#EFE2CE';
    ctx.fillText('H. No. 77, Road No. 4', hx, 926);
    ctx.fillText('Ali Bagh, Behind Jesu Bhawan', hx, 949);
    ctx.fillText('Old Purulia Road, Mango, Jamshedpur', hx, 972);

    ctx.font = '600 13px "Montserrat", sans-serif';
    ctx.fillStyle = '#F5DC9B';
    ctx.fillText('Mob. : 9234727105, 9709229645, 9204406911', hx, 999);
    ctx.restore();
  });

  // 6. Luxury Botanical Floral Heart Monogram (finishes at 3.80s -> 4.40s hold before wipe)
  withReveal(ctx, localT, 2.95, 0.85, () => {
    drawFloralHeartMonogram(ctx, 604, 1130, globalT);
  });

  // Twinkling gold starlight glints
  drawStarlightGlints(ctx, globalT, [
    { x: 185, y: 205, size: 7, freq: 1.7, phase: 0.2 },
    { x: 215, y: 495, size: 8, freq: 1.4, phase: 1.8 },
    { x: 482, y: 58, size: 7.5, freq: 1.5, phase: 0.9 },
    { x: 652, y: 1080, size: 6.5, freq: 1.6, phase: 2.4 },
  ]);
}

/* ==========================================================================
 * PAGE 2: MAIN INVITATION (9.0s to 18.0s)
 * ========================================================================== */
function renderPage2(ctx, assets, _state, localT, globalT) {
  ctx.drawImage(assets.backdrops.splitBackdrop, 0, 0, CANVAS_W, CANVAS_H);
  drawBokehAndDust(ctx, globalT, false);

  // Editorial Luxury Left-Column Floral Arrangement above the Bride & Groom:
  // 1. Soft upper-left velvet rose drape framing the top-left ivory margin
  drawAnimatedFloral(ctx, assets.flowers.userRoseTop, -124, 24, 340, 161, {
    localT,
    globalT,
    startT: 0.28,
    duration: 0.95,
    enterDx: -16,
    enterDy: -10,
    enterRot: -0.06,
    rotation: 1.24,
    swayAmp: 0.012,
    phase: 0.6,
  });

  // 2. Wine-burgundy & champagne-gold velvet rose arch curving cleanly above the couple
  drawAnimatedFloral(ctx, assets.flowers.userRoseBottom, -78, 626, 376, 152, {
    localT,
    globalT,
    startT: 0.5,
    duration: 0.95,
    enterDx: -14,
    enterDy: 12,
    enterRot: 0.08,
    rotation: 1.15,
    swayAmp: 0.013,
    phase: 1.6,
  });

  drawAnimatedFloral(ctx, assets.flowers.bgCluster, 46, 680, 174, 159, {
    localT,
    globalT,
    startT: 0.62,
    duration: 0.95,
    enterDx: 10,
    enterDy: 12,
    enterRot: 0.08,
    rotation: 0.64,
    swayAmp: 0.014,
    phase: 2.3,
  });

  // 3. Hero split-seam floral cascade anchored delicately to SEAM_X on top
  drawSeamReferenceFloral(ctx, assets.flowers.refSeamFloral, localT, globalT, 0.92);

  // Real Extracted Bride & Groom PNG standing flush at bottom-left
  withReveal(ctx, localT, 0.15, 0.95, () => {
    const coupleImg = assets.couple;
    const targetH = 342;
    const targetW = (coupleImg.width / coupleImg.height) * targetH;
    const cx = 6;
    const cy = CANVAS_H - targetH + 2;
    const breath = 1 + Math.sin(globalT * 1.1) * 0.005;

    ctx.save();
    const gShadow = ctx.createRadialGradient(
      cx + targetW * 0.52,
      CANVAS_H - 12,
      10,
      cx + targetW * 0.52,
      CANVAS_H - 12,
      targetW * 0.52
    );
    gShadow.addColorStop(0, 'rgba(18, 2, 4, 0.42)');
    gShadow.addColorStop(0.6, 'rgba(18, 2, 4, 0.16)');
    gShadow.addColorStop(1, 'rgba(18, 2, 4, 0)');
    ctx.fillStyle = gShadow;
    ctx.beginPath();
    ctx.ellipse(cx + targetW * 0.52, CANVAS_H - 10, targetW * 0.48, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx + targetW * 0.5, cy + targetH);
    ctx.scale(breath, breath);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = -2;
    ctx.drawImage(coupleImg, -targetW * 0.5, -targetH, targetW, targetH);
    ctx.restore();
  });

  // Right Burgundy Panel Content (centered at rx = 492)
  const rx = 492;

  // 1. RTL Arabic Bismillah & Subtitle
  withReveal(ctx, localT, 0.45, 0.75, () => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 8;

    ctx.direction = 'rtl';
    ctx.fillStyle = createGoldGradient(ctx, rx - 150, 50, rx + 150, 110);
    ctx.font = '700 35px "Amiri", serif';
    ctx.fillText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', rx, 82);

    ctx.direction = 'ltr';
    ctx.fillStyle = '#EFE0C6';
    ctx.font = '500 13.5px "Montserrat", sans-serif';
    ctx.fillText('In the name of Allah, the most Merciful and Beneficent', rx, 122, 438);
    ctx.restore();
  });

  // 2. Host: Mrs. Faiza Khatoon + Invitation Phrase
  withReveal(ctx, localT, 1.0, 0.75, () => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6;

    ctx.fillStyle = '#F9E6B3';
    ctx.font = '700 26px "Playfair Display", serif';
    ctx.fillText('Mrs. Faiza Khatoon', rx, 174);

    ctx.fillStyle = '#FAF5EC';
    ctx.font = 'italic 600 19px "Cormorant Garamond", serif';
    ctx.fillText('Request the honour of your gracious presence', rx, 212);
    ctx.fillText('at the Nikah of her Loving Granddaughter', rx, 238);
    ctx.restore();
  });

  // 3. Bride: Batul Aafrin
  withReveal(ctx, localT, 1.6, 0.8, () => {
    drawShimmerGoldText(
      ctx,
      'Batul Aafrin',
      rx,
      314,
      '400 56px "Great Vibes", cursive',
      195,
      globalT,
      0.1
    );

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EFE0C6';
    ctx.font = '500 14.5px "Montserrat", sans-serif';
    ctx.fillText('D/o. Mr. Sheikh Shahnawaz', rx, 354);
    ctx.restore();
  });

  // 4. Connector + Groom: Amaan Iqbal
  withReveal(ctx, localT, 2.25, 0.8, () => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;

    ctx.fillStyle = '#F5DC9B';
    ctx.font = 'italic 600 22px "Cormorant Garamond", serif';
    ctx.fillText('With', rx, 394);
    ctx.restore();

    drawShimmerGoldText(
      ctx,
      'Amaan Iqbal',
      rx,
      452,
      '400 56px "Great Vibes", cursive',
      195,
      globalT,
      0.6
    );

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EFE0C6';
    ctx.font = '500 14.5px "Montserrat", sans-serif';
    ctx.fillText('S/o. Mr. Haroon Rasheed (Ranchi)', rx, 492);
    ctx.restore();
  });

  // 5. "In sha Allah On" + Framed Date Showcase + Timing + Venue
  withReveal(ctx, localT, 2.95, 0.85, () => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6;

    ctx.fillStyle = '#FAF5EC';
    ctx.font = 'italic 600 20px "Cormorant Garamond", serif';
    ctx.fillText('In sha Allah On', rx, 540);

    const goldRule = createGoldGradient(ctx, 298, 575, 686, 650);
    ctx.strokeStyle = goldRule;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(304, 576);
    ctx.lineTo(432, 576);
    ctx.moveTo(552, 576);
    ctx.lineTo(680, 576);
    ctx.moveTo(304, 636);
    ctx.lineTo(432, 636);
    ctx.moveTo(552, 636);
    ctx.lineTo(680, 636);
    ctx.stroke();

    ctx.fillStyle = '#FAF5EC';
    ctx.font = '600 20px "Cinzel", serif';
    ctx.fillText('Friday', 368, 607);
    ctx.fillText('December 2026', 616, 607);

    ctx.fillStyle = goldRule;
    ctx.font = '700 62px "Cinzel", serif';
    ctx.fillText('18', rx, 607);

    ctx.fillStyle = '#F9E6B3';
    ctx.font = '600 15px "Montserrat", sans-serif';
    ctx.fillText('Nikah: 02:00 pm  •  Lunch: 01:30 pm', rx, 676);

    ctx.fillStyle = '#FAF5EC';
    ctx.font = '600 14.5px "Montserrat", sans-serif';
    ctx.fillText('Venue: Apna Marriage Hall,', rx, 720);
    ctx.font = '500 14px "Montserrat", sans-serif';
    ctx.fillText('Old Purulia Road, Mango, Jamshedpur', rx, 744);
    ctx.restore();
  });

  // 6. Clean Two-Column Footer (finishes at localT=4.60s -> 4.40s hold before wipe)
  withReveal(ctx, localT, 3.75, 0.85, () => {
    ctx.save();
    const cardX = 324;
    const cardY = 824;
    const dividerX = cardX + 148;

    ctx.strokeStyle = 'rgba(226, 184, 91, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dividerX, cardY + 8);
    ctx.lineTo(dividerX, cardY + 266);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 4;

    const lx = cardX;
    ctx.fillStyle = '#F9E6B3';
    ctx.font = 'italic 600 17px "Cormorant Garamond", serif';
    ctx.fillText('R.S.V.P. :', lx, cardY + 22);

    ctx.fillStyle = '#EFE2CE';
    ctx.font = '500 12.6px "Montserrat", sans-serif';
    const rsvpLines = [
      'Anwarul Hassan,',
      'Mahafuz Khan,',
      'Muhit Khan,',
      'Arafat Khan &',
      'All Khan Family',
    ];
    rsvpLines.forEach((line, idx) => {
      ctx.fillText(line, lx, cardY + 54 + idx * 27);
    });

    const rxCol = dividerX + 16;
    ctx.fillStyle = '#F9E6B3';
    ctx.font = 'italic 600 17px "Cormorant Garamond", serif';
    ctx.fillText('With Regards :', rxCol, cardY + 22);

    ctx.fillStyle = '#FAF5EC';
    ctx.font = '600 12.8px "Montserrat", sans-serif';
    ctx.fillText('Mahafuz Khan,', rxCol, cardY + 54);

    ctx.fillStyle = '#EFE2CE';
    ctx.font = '400 12px "Montserrat", sans-serif';
    const regardsLines = [
      'H. No- 77, Road no-4,',
      'Ali Bagh,',
      'Behind Jesu Bhawan,',
      'Old Purulia Road,',
      'Mango, Jamshedpur.',
    ];
    regardsLines.forEach((line, idx) => {
      ctx.fillText(line, rxCol, cardY + 78 + idx * 22);
    });

    ctx.fillStyle = '#F5DC9B';
    ctx.font = '600 12px "Montserrat", sans-serif';
    ctx.fillText('Contact -', rxCol, cardY + 206);
    ctx.fillText('9234727105,', rxCol, cardY + 227);
    ctx.fillText('9709229645, 9204406911', rxCol, cardY + 248);
    ctx.restore();
  });

  drawStarlightGlints(ctx, globalT, [
    { x: 185, y: 240, size: 7, freq: 1.6, phase: 0.4 },
    { x: 215, y: 425, size: 8, freq: 1.4, phase: 2.1 },
    { x: 145, y: 610, size: 6.5, freq: 1.8, phase: 3.4 },
    { x: 492, y: 552, size: 6, freq: 1.5, phase: 1.1 },
    { x: 660, y: 1180, size: 6.5, freq: 1.3, phase: 2.8 },
  ]);
}

/* ==========================================================================
 * PAGE 3: PROGRAMME & INTERACTIVE TICK BOXES (18.0s to 27.0s)
 * ========================================================================== */
function renderPage3(ctx, assets, state, localT, globalT) {
  ctx.drawImage(assets.backdrops.fullBurgundyBackdrop, 0, 0, CANVAS_W, CANVAS_H);
  drawBokehAndDust(ctx, globalT, true);

  // Animated User-Provided Top Floral Garland spanning cleanly across the top
  drawAnimatedFloral(ctx, assets.flowers.userTopGarland, 54, 28, 612, 253, {
    localT,
    globalT,
    startT: 0.15,
    duration: 1.05,
    enterDx: 0,
    enterDy: -26,
    enterRot: 0,
    startScale: 0.84,
    swayAmp: 0.005,
    breathAmp: 0.009,
    phase: 0.3,
  });

  // Animated Burgundy & Gold Corner Florals flush to the bottom corners
  drawAnimatedFloral(ctx, assets.flowers.bgCorner, -28, CANVAS_H - 234, 248, 254, {
    localT,
    globalT,
    startT: 0.55,
    duration: 1.0,
    enterDx: -24,
    enterDy: 24,
    enterRot: 0.08,
    flipX: true,
    flipY: true,
    phase: 1.4,
  });
  drawAnimatedFloral(ctx, assets.flowers.bgCorner, CANVAS_W - 220, CANVAS_H - 234, 248, 254, {
    localT,
    globalT,
    startT: 0.65,
    duration: 1.0,
    enterDx: 24,
    enterDy: 24,
    enterRot: -0.08,
    flipY: true,
    phase: 2.6,
  });

  const cx = CANVAS_W * 0.5;

  // Heading: "Programme" with traveling gold shimmer
  withReveal(ctx, localT, 0.55, 0.8, () => {
    drawShimmerGoldText(
      ctx,
      'Programme',
      cx,
      292,
      '400 58px "Great Vibes", cursive',
      175,
      globalT,
      0.25
    );
    drawOrnamentalDivider(ctx, cx, 328, 145);
  });

  // 7 Wedding Events (staggered reveal with thin gold dividers)
  const startY = 364;
  const rowStep = 78;
  PROGRAMME_EVENTS.forEach((ev, idx) => {
    const rowT = 0.95 + idx * 0.43;
    const y = startY + idx * rowStep;
    withReveal(ctx, localT, rowT, 0.72, () => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 5;

      ctx.fillStyle = '#F9E6B3';
      ctx.font = 'italic 700 22.5px "Playfair Display", serif';
      ctx.fillText(ev.title, cx, y);

      ctx.fillStyle = '#FAF5EC';
      ctx.font = '500 14px "Montserrat", sans-serif';
      ctx.fillText(ev.time, cx, y + 25);

      if (idx < PROGRAMME_EVENTS.length - 1) {
        drawOrnamentalDivider(ctx, cx, y + 49, 136);
      }
      ctx.restore();
    });
  });

  // Framed Venue Box
  withReveal(ctx, localT, 4.2, 0.75, () => {
    ctx.save();
    const vx = 118;
    const vy = 900;
    const vw = CANVAS_W - 236;
    const vh = 108;
    const gold = createGoldGradient(ctx, vx, vy, vx + vw, vy + vh);

    ctx.fillStyle = 'rgba(20, 2, 4, 0.58)';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(vx, vy, vw, vh, 10);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 184, 91, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(vx + 6, vy + 6, vw - 12, vh - 12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F9E6B3';
    ctx.font = '700 16px "Cinzel", serif';
    ctx.fillText('VENUE : APNA MARRIAGE HALL', cx, vy + 38);

    ctx.fillStyle = '#FAF5EC';
    ctx.font = '500 14.5px "Montserrat", sans-serif';
    ctx.fillText('Old Purulia Road, Mango, Jamshedpur', cx, vy + 74);
    ctx.restore();
  });

  // Bottom Interactive Pill Badges (finishes at localT=5.40s -> 4.40s hold until 27.0s)
  withReveal(ctx, localT, 4.65, 0.75, () => {
    const drawTickPill = (box, label, isChecked) => {
      ctx.save();
      const gold = createGoldGradient(ctx, box.x, box.y, box.x + box.w, box.y + box.h);

      if (isChecked) {
        ctx.shadowColor = 'rgba(226, 184, 91, 0.55)';
        ctx.shadowBlur = 16;
      }

      ctx.fillStyle = isChecked
        ? 'rgba(226, 184, 91, 0.22)'
        : 'rgba(22, 2, 4, 0.65)';
      ctx.strokeStyle = gold;
      ctx.lineWidth = isChecked ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, 28);
      ctx.fill();
      ctx.stroke();

      const cbX = box.x + 30;
      const cbY = box.y + box.h * 0.5;
      ctx.shadowBlur = 0;
      ctx.fillStyle = isChecked ? '#F7DC94' : 'rgba(250, 245, 236, 0.08)';
      ctx.strokeStyle = gold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cbX, cbY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isChecked) {
        ctx.strokeStyle = '#2B0207';
        ctx.lineWidth = 3.0;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cbX - 6, cbY + 0.5);
        ctx.lineTo(cbX - 1.5, cbY + 5);
        ctx.lineTo(cbX + 6.5, cbY - 5);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isChecked ? '#FFF4CE' : '#FAF5EC';
      ctx.font = '700 15.5px "Cinzel", serif';
      ctx.fillText(label, box.x + 52 + (box.w - 58) * 0.5, cbY + 1);
      ctx.restore();
    };

    drawTickPill(PAGE3_HITBOXES.self, 'SELF', state.tickMode === 'self');
    drawTickPill(PAGE3_HITBOXES.family, 'WITH FAMILY', state.tickMode === 'family');
  });

  drawStarlightGlints(ctx, globalT, [
    { x: 112, y: 120, size: 6.5, freq: 1.5, phase: 0.2 },
    { x: 608, y: 120, size: 6.5, freq: 1.7, phase: 1.4 },
    { x: 108, y: 1140, size: 6, freq: 1.4, phase: 2.5 },
    { x: 612, y: 1140, size: 6, freq: 1.6, phase: 1.1 },
  ]);
}

/**
 * Offscreen canvases for smooth 0.80s book-fold page-turn wipe transitions at native scale.
 */
let offscreenPrev = null;
let offscreenNext = null;

function getOffscreenPair(scale = 1) {
  const targetW = Math.round(CANVAS_W * scale);
  const targetH = Math.round(CANVAS_H * scale);

  if (!offscreenPrev) offscreenPrev = document.createElement('canvas');
  if (!offscreenNext) offscreenNext = document.createElement('canvas');

  if (offscreenPrev.width !== targetW || offscreenPrev.height !== targetH) {
    offscreenPrev.width = targetW;
    offscreenPrev.height = targetH;
  }
  if (offscreenNext.width !== targetW || offscreenNext.height !== targetH) {
    offscreenNext.width = targetW;
    offscreenNext.height = targetH;
  }

  const prevCtx = offscreenPrev.getContext('2d');
  const nextCtx = offscreenNext.getContext('2d');
  prevCtx.setTransform(scale, 0, 0, scale, 0, 0);
  nextCtx.setTransform(scale, 0, 0, scale, 0, 0);
  prevCtx.imageSmoothingEnabled = true;
  prevCtx.imageSmoothingQuality = 'high';
  nextCtx.imageSmoothingEnabled = true;
  nextCtx.imageSmoothingQuality = 'high';

  return { prevCtx, nextCtx };
}

function drawBookFoldWipe(ctx, prevCanvas, nextCanvas, rawProgress) {
  const p = easeInOutCubic(rawProgress);
  const foldX = CANVAS_W * (1 - p);

  // 1. Incoming page underneath with subtle luxury depth scale (0.965 -> 1.0)
  const bgScale = 0.965 + 0.035 * p;
  ctx.save();
  ctx.translate(CANVAS_W * 0.5, CANVAS_H * 0.5);
  ctx.scale(bgScale, bgScale);
  ctx.drawImage(nextCanvas, -CANVAS_W * 0.5, -CANVAS_H * 0.5, CANVAS_W, CANVAS_H);
  ctx.restore();

  // Dim incoming page slightly under the departing sheet
  const underDim = 0.32 * (1 - p);
  if (underDim > 0.005) {
    ctx.fillStyle = `rgba(14, 1, 4, ${underDim.toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // Soft drop shadow cast rightward by the sliding page onto the incoming page
  if (foldX > 0 && foldX < CANVAS_W) {
    const dropShadow = ctx.createLinearGradient(foldX, 0, Math.min(CANVAS_W, foldX + 58), 0);
    dropShadow.addColorStop(0, `rgba(8, 0, 2, ${(0.62 * (1 - p * 0.3)).toFixed(3)})`);
    dropShadow.addColorStop(0.45, `rgba(8, 0, 2, ${(0.24 * (1 - p * 0.3)).toFixed(3)})`);
    dropShadow.addColorStop(1, 'rgba(8, 0, 2, 0)');
    ctx.fillStyle = dropShadow;
    ctx.fillRect(foldX, 0, 58, CANVAS_H);
  }

  // 2. Outgoing page gliding smoothly leftward
  if (foldX > 1) {
    const shiftX = foldX - CANVAS_W;
    ctx.save();
    ctx.drawImage(prevCanvas, shiftX, 0, CANVAS_W, CANVAS_H);

    const edgeGlow = ctx.createLinearGradient(Math.max(0, foldX - 22), 0, foldX, 0);
    edgeGlow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeGlow.addColorStop(0.7, 'rgba(20, 2, 5, 0.22)');
    edgeGlow.addColorStop(0.95, `rgba(249, 226, 168, ${(0.42 * Math.sin(p * Math.PI)).toFixed(3)})`);
    edgeGlow.addColorStop(1, 'rgba(226, 184, 91, 0.55)');
    ctx.fillStyle = edgeGlow;
    ctx.fillRect(Math.max(0, foldX - 22), 0, 22, CANVAS_H);
    ctx.restore();
  }
}

export function getActivePageAtTime(timeSec) {
  if (timeSec < PAGE1_END) return 1;
  if (timeSec < PAGE2_END) return 2;
  return 3;
}

/**
 * Main deterministic frame renderer for any timestamp t in [0, 27.0].
 * Auto-scales cleanly to whatever canvas resolution is passed (720p or 1080p).
 */
export function renderInvitationFrame(ctx, assets, state, timeSec) {
  const t = Math.max(0, Math.min(TOTAL_DURATION, timeSec));
  const scale = ctx.canvas.width / CANVAS_W;
  activeLowPowerPreview = Boolean(assets && assets.isLowEnd && !(state && state.isExporting));

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = activeLowPowerPreview ? 'medium' : 'high';
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const wipe1Start = PAGE1_END - TRANSITION_DURATION; // 6.20s -> 7.00s
  const wipe2Start = PAGE2_END - TRANSITION_DURATION; // 16.70s -> 17.50s

  if (t < wipe1Start) {
    renderPage1(ctx, assets, state, t, t);
  } else if (t < PAGE1_END) {
    const { prevCtx, nextCtx } = getOffscreenPair(scale);
    prevCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    nextCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    renderPage1(prevCtx, assets, state, t, t);
    renderPage2(nextCtx, assets, state, t - wipe1Start, t);
    drawBookFoldWipe(ctx, offscreenPrev, offscreenNext, (t - wipe1Start) / TRANSITION_DURATION);
  } else if (t < wipe2Start) {
    renderPage2(ctx, assets, state, t - wipe1Start, t);
  } else if (t < PAGE2_END) {
    const { prevCtx, nextCtx } = getOffscreenPair(scale);
    prevCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    nextCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    renderPage2(prevCtx, assets, state, t - wipe1Start, t);
    renderPage3(nextCtx, assets, state, t - wipe2Start, t);
    drawBookFoldWipe(ctx, offscreenPrev, offscreenNext, (t - wipe2Start) / TRANSITION_DURATION);
  } else {
    renderPage3(ctx, assets, state, t - wipe2Start, t);
  }

  ctx.restore();
}
