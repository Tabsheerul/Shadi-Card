/**
 * Asset loader, font preloader, and pre-baked Full HD (1080x1920) silk/velvet textures.
 */

export const CANVAS_W = 720;
export const CANVAS_H = 1280;
export const SEAM_X = 238; // ~33% split panel seam

export function isLowEndDevice() {
  const mem = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
  if (typeof mem === 'number' && mem <= 4) return true;
  if (typeof cores === 'number' && cores <= 4) return true;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches &&
    typeof mem !== 'number'
  ) {
    // Unknown memory mobile/iOS device: use safe 720p tier when RAM isn't reported
    return typeof cores === 'number' ? cores <= 6 : true;
  }
  return false;
}

function getBackdropSize(lowEnd) {
  const scale = lowEnd ? 1.0 : 1.5;
  return {
    scale,
    w: Math.round(CANVAS_W * scale),
    h: Math.round(CANVAS_H * scale),
  };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load asset: ${src}`));
    img.src = src;
  });
}

async function ensureFontsReady() {
  if (!document.fonts) return;
  const descriptors = [
    '400 72px "Great Vibes"',
    '700 42px "Cinzel"',
    '600 28px "Playfair Display"',
    'italic 600 29px "Playfair Display"',
    'italic 400 24px "Cormorant Garamond"',
    'italic 600 26px "Cormorant Garamond"',
    '600 18px "Montserrat"',
    '700 40px "Amiri"',
  ];

  const fontPromises = descriptors.map((d) =>
    document.fonts.load(d).catch(() => null)
  );
  await Promise.race([
    Promise.all([document.fonts.ready, ...fontPromises]),
    new Promise((res) => setTimeout(res, 3500)),
  ]);
}

function createSilkGrainPattern(w, h, alphaScale = 0.055) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const imgData = ctx.createImageData(w, h);
  const data = imgData.data;

  let seed = 18122026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < h; y++) {
    const rowWave = Math.sin(y * 0.22) * 0.5 + 0.5;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const diag = Math.sin((x + y * 0.6) * 0.08) * 0.5 + 0.5;
      const grain = rand();
      const val = Math.floor((grain * 0.65 + rowWave * 0.2 + diag * 0.15) * 255);
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = Math.floor(255 * alphaScale);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

function buildSplitBackdrop(silkTile, size) {
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  const ctx = c.getContext('2d');
  ctx.scale(size.scale, size.scale);

  // 1. Left Ivory / Champagne Silk Panel
  const ivoryGrad = ctx.createLinearGradient(0, 0, SEAM_X, CANVAS_H);
  ivoryGrad.addColorStop(0, '#FAF5EC');
  ivoryGrad.addColorStop(0.45, '#F3E9D7');
  ivoryGrad.addColorStop(1, '#E7D8BE');
  ctx.fillStyle = ivoryGrad;
  ctx.fillRect(0, 0, SEAM_X, CANVAS_H);

  const ivoryGlow = ctx.createRadialGradient(90, 260, 10, 110, 320, 360);
  ivoryGlow.addColorStop(0, 'rgba(255, 252, 245, 0.72)');
  ivoryGlow.addColorStop(1, 'rgba(255, 252, 245, 0)');
  ctx.fillStyle = ivoryGlow;
  ctx.fillRect(0, 0, SEAM_X, CANVAS_H);

  // 2. Right Deep Velvet Burgundy Panel
  const burgGrad = ctx.createLinearGradient(SEAM_X, 0, CANVAS_W, CANVAS_H);
  burgGrad.addColorStop(0, '#5A0814');
  burgGrad.addColorStop(0.35, '#6B0C1A');
  burgGrad.addColorStop(0.75, '#46050E');
  burgGrad.addColorStop(1, '#2B0207');
  ctx.fillStyle = burgGrad;
  ctx.fillRect(SEAM_X, 0, CANVAS_W - SEAM_X, CANVAS_H);

  const velvetSpot = ctx.createRadialGradient(485, 520, 40, 485, 560, 480);
  velvetSpot.addColorStop(0, 'rgba(138, 22, 42, 0.42)');
  velvetSpot.addColorStop(0.6, 'rgba(72, 6, 16, 0.15)');
  velvetSpot.addColorStop(1, 'rgba(20, 1, 4, 0.55)');
  ctx.fillStyle = velvetSpot;
  ctx.fillRect(SEAM_X, 0, CANVAS_W - SEAM_X, CANVAS_H);

  const pat = ctx.createPattern(silkTile, 'repeat');
  if (pat) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  // 3. Soft drop shadow from ivory fold onto burgundy
  const seamShadow = ctx.createLinearGradient(SEAM_X, 0, SEAM_X + 26, 0);
  seamShadow.addColorStop(0, 'rgba(12, 0, 2, 0.58)');
  seamShadow.addColorStop(0.35, 'rgba(12, 0, 2, 0.25)');
  seamShadow.addColorStop(1, 'rgba(12, 0, 2, 0)');
  ctx.fillStyle = seamShadow;
  ctx.fillRect(SEAM_X, 0, 26, CANVAS_H);

  // 4. Hairline metallic gold seam
  const goldSeam = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  goldSeam.addColorStop(0, '#B98A32');
  goldSeam.addColorStop(0.25, '#F5DC9B');
  goldSeam.addColorStop(0.55, '#E2B85B');
  goldSeam.addColorStop(0.8, '#FFF0BE');
  goldSeam.addColorStop(1, '#A67827');
  ctx.fillStyle = goldSeam;
  ctx.fillRect(SEAM_X - 1.5, 0, 3, CANVAS_H);

  return c;
}

function buildFullBurgundyBackdrop(silkTile, size) {
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  const ctx = c.getContext('2d');
  ctx.scale(size.scale, size.scale);

  const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  bg.addColorStop(0, '#580813');
  bg.addColorStop(0.35, '#6B0C1A');
  bg.addColorStop(0.75, '#41040C');
  bg.addColorStop(1, '#2B0207');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const radial = ctx.createRadialGradient(
    CANVAS_W * 0.5,
    CANVAS_H * 0.45,
    60,
    CANVAS_W * 0.5,
    CANVAS_H * 0.5,
    680
  );
  radial.addColorStop(0, 'rgba(145, 24, 44, 0.38)');
  radial.addColorStop(0.65, 'rgba(65, 6, 15, 0.15)');
  radial.addColorStop(1, 'rgba(18, 1, 3, 0.65)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const pat = ctx.createPattern(silkTile, 'repeat');
  if (pat) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  return c;
}

async function loadInvitationAudio(url, targetDuration = 27.0, targetSampleRate = 48000) {
  try {
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtx) return null;

    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();

    const targetSamples = Math.round(targetDuration * targetSampleRate);
    const decodeCtx = new OfflineCtx(2, targetSamples, targetSampleRate);
    const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));

    // Re-render into an exact 48kHz stereo buffer cleanly without relying on speaker/output volume
    const renderCtx = new OfflineCtx(2, targetSamples, targetSampleRate);
    const src = renderCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(renderCtx.destination);
    src.start(0, 0, targetDuration);

    const rendered = await renderCtx.startRendering();
    return {
      buffer: rendered,
      sampleRate: rendered.sampleRate,
      numberOfChannels: rendered.numberOfChannels,
      duration: targetDuration,
    };
  } catch (_err) {
    return null;
  }
}

export async function loadStudioAssets() {
  const lowEnd = isLowEndDevice();
  const backdropSize = getBackdropSize(lowEnd);

  const [couple, urduCalligraphy, refSeamFloral, bgCluster, bgCorner, userTopGarland, userRoseTop, userRoseBottom, audio] =
    await Promise.all([
      loadImage('assets/couple-cutout.png?v=14'),
      loadImage('assets/urdu-dome-calligraphy.png?v=14'),
      loadImage('assets/flowers/ref-seam-floral.png?v=14'),
      loadImage('assets/flowers/burgundy-gold-cluster.png?v=14'),
      loadImage('assets/flowers/burgundy-gold-corner.png?v=14'),
      loadImage('assets/flowers/user-top-garland.png?v=14'),
      loadImage('assets/flowers/user-rose-top.png?v=14'),
      loadImage('assets/flowers/user-rose-bottom.png?v=14'),
      loadInvitationAudio('assets/audio/invitation-song.mp3?v=14'),
      ensureFontsReady(),
    ]);

  const silkTile = createSilkGrainPattern(240, 240, 0.055);
  const splitBackdrop = buildSplitBackdrop(silkTile, backdropSize);
  const fullBurgundyBackdrop = buildFullBurgundyBackdrop(silkTile, backdropSize);

  return {
    couple,
    urduCalligraphy,
    audio,
    isLowEnd: lowEnd,
    flowers: {
      refSeamFloral,
      bgCluster,
      bgCorner,
      userTopGarland,
      userRoseTop,
      userRoseBottom,
    },
    backdrops: {
      splitBackdrop,
      fullBurgundyBackdrop,
    },
  };
}
