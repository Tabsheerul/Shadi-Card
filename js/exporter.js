import { isLowEndDevice } from './assets.js?v=21';
import { renderInvitationFrame, TOTAL_DURATION, PAGE1_END, PAGE2_END } from './renderer.js?v=21';

const EXPORT_FPS = 24;
const VIDEO_BITRATE_1080P = 4_000_000;
const VIDEO_BITRATE_720P = 4_000_000; // ~13.5 MB razor-sharp WhatsApp HD 720x1280 MP4
const CACHE_VERSION = 'v21';
const SEG1_END_FRAME = Math.round(PAGE1_END * EXPORT_FPS); // 216 (9.000s exact IDR boundary)
const SEG2_END_FRAME = 17 * EXPORT_FPS; // 408 (17.000s exact IDR boundary, right before Page 2->3 wipe at 17.20s)
const TOTAL_FRAMES = Math.round(TOTAL_DURATION * EXPORT_FPS); // 648 (27.000s)

const RECORDER_FALLBACK_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

function hasWebCodecs() {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

export function selectSupportedMimeType() {
  if (hasWebCodecs()) return 'video/mp4';
  if (typeof MediaRecorder === 'undefined') return 'video/mp4';
  for (const mime of RECORDER_FALLBACK_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return 'video/mp4';
}

export function buildVideoFilename(guestLine1, guestLine2, mimeType = 'video/mp4') {
  const raw = (guestLine1 || '').trim() || (guestLine2 || '').trim();
  const slug = raw
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  const prefix = slug || 'Batul-Amaan';
  const ext = mimeType.includes('webm') ? 'webm' : 'mp4';
  return `${prefix}-Wedding-Invitation.${ext}`;
}

async function loadMp4Muxer() {
  if (window.Mp4Muxer && window.Mp4Muxer.Muxer) {
    return window.Mp4Muxer;
  }
  const urls = [
    'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.mjs',
    'https://unpkg.com/mp4-muxer@5.2.2/build/mp4-muxer.mjs',
  ];
  for (const url of urls) {
    try {
      const mod = await import(url);
      if (mod && mod.Muxer) return mod;
    } catch (_err) {
      // Try next CDN
    }
  }
  return null;
}

function fixWebmDurationAsync(blob, durationMs) {
  return new Promise((resolve) => {
    if (typeof window.ysFixWebmDuration === 'function') {
      try {
        window.ysFixWebmDuration(blob, durationMs, (fixedBlob) => {
          resolve(fixedBlob || blob);
        });
        return;
      } catch (_err) {
        // Fallback
      }
    }
    resolve(blob);
  });
}

function probeVideoBlob(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const done = (info) => {
      URL.revokeObjectURL(url);
      resolve(info);
    };
    const timer = setTimeout(() => done(null), 2500);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      done({
        duration: Number.isFinite(v.duration) ? v.duration : null,
        width: v.videoWidth || 0,
        height: v.videoHeight || 0,
      });
    };
    v.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    v.src = url;
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 90_000);
  return url;
}

function isMobileOrLowEndForExport() {
  if (isLowEndDevice()) return true;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(max-width: 900px) and (pointer: coarse)').matches
  ) {
    return true;
  }
  return false;
}

async function pickAllH264Configs() {
  if (!hasWebCodecs()) return [];

  const configs1080 = [
    { codec: 'avc1.42E028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.420028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.4d0028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.42E028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'prefer-software' },
  ];

  const configs720 = [
    // Best quality + Hardware GPU speed (Main Profile)
    {
      codec: 'avc1.4d001f',
      width: 720,
      height: 1280,
      bitrate: VIDEO_BITRATE_720P,
      framerate: EXPORT_FPS,
      avc: { format: 'avc' },
      hardwareAcceleration: 'prefer-hardware',
    },
    // Universal Baseline Hardware fallback
    {
      codec: 'avc1.42E01F',
      width: 720,
      height: 1280,
      bitrate: VIDEO_BITRATE_720P,
      framerate: EXPORT_FPS,
      avc: { format: 'avc' },
      hardwareAcceleration: 'prefer-hardware',
    },
    // Last resort software fallback
    {
      codec: 'avc1.42001f',
      width: 720,
      height: 1280,
      bitrate: 3_200_000,
      framerate: EXPORT_FPS,
      latencyMode: 'realtime',
      avc: { format: 'avc' },
      hardwareAcceleration: 'prefer-software',
    },
  ];

  // Fast 720x1280 WhatsApp HD default across all devices (sharp Main Profile + GPU zero-copy!)
  const candidates = [...configs720, ...configs1080];

  const supported = [];
  for (const cfg of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported(cfg);
      if (res && res.supported) {
        supported.push({ ...cfg, ...(res.config || {}) });
        if (supported.length >= 3) break;
      }
    } catch (_err) {
      // Try next candidate
    }
  }
  return supported;
}

async function pickSilentAacConfig() {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }
  const candidates = [
    { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 },
    { codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2, bitrate: 128000 },
    { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 1, bitrate: 64000 },
  ];
  for (const cfg of candidates) {
    try {
      const res = await AudioEncoder.isConfigSupported(cfg);
      if (res && res.supported) {
        return { ...cfg, ...(res.config || {}) };
      }
    } catch (_err) {
      // Try next
    }
  }
  return null;
}

// Precomputed BT.709 limited-range LUTs (avoids inner-loop multiplies & guarantees TV-range yuv420p)
const YR = new Int32Array(256);
const YG = new Int32Array(256);
const YB = new Int32Array(256);
const UR = new Int32Array(256);
const UG = new Int32Array(256);
const UB = new Int32Array(256);
const VR = new Int32Array(256);
const VG = new Int32Array(256);
const VB = new Int32Array(256);
for (let i = 0; i < 256; i++) {
  YR[i] = 188 * i;
  YG[i] = 631 * i;
  YB[i] = 64 * i;
  UR[i] = -103 * i;
  UG[i] = -347 * i;
  UB[i] = 450 * i;
  VR[i] = 450 * i;
  VG[i] = -409 * i;
  VB[i] = -41 * i;
}

/**
 * Unrolled 2x2 LUT conversion from RGBA canvas pixels into standard BT.709 TV-range I420 (yuv420p),
 * avoiding deprecated full-range yuvj420p that triggers WhatsApp/Android decoder truncation.
 */
function rgbaToBt709I420(rgba, width, height, outBuf) {
  const yPlaneSize = width * height;
  const uvWidth = width >> 1;
  const uOffset = yPlaneSize;
  const vOffset = yPlaneSize + uvWidth * (height >> 1);
  const strideBytes = width << 2;

  for (let row = 0; row < height; row += 2) {
    const yRow0 = row * width;
    const yRow1 = yRow0 + width;
    const rgbaRow0 = yRow0 << 2;
    const rgbaRow1 = rgbaRow0 + strideBytes;
    const uvRowBase = (row >> 1) * uvWidth;

    for (let col = 0; col < width; col += 2) {
      const p00 = rgbaRow0 + (col << 2);
      const r00 = rgba[p00];
      const g00 = rgba[p00 + 1];
      const b00 = rgba[p00 + 2];

      let yVal = ((YR[r00] + YG[g00] + YB[b00]) >> 10) + 16;
      outBuf[yRow0 + col] = yVal < 16 ? 16 : yVal > 235 ? 235 : yVal;

      const p01 = p00 + 4;
      yVal = ((YR[rgba[p01]] + YG[rgba[p01 + 1]] + YB[rgba[p01 + 2]]) >> 10) + 16;
      outBuf[yRow0 + col + 1] = yVal < 16 ? 16 : yVal > 235 ? 235 : yVal;

      const p10 = rgbaRow1 + (col << 2);
      yVal = ((YR[rgba[p10]] + YG[rgba[p10 + 1]] + YB[rgba[p10 + 2]]) >> 10) + 16;
      outBuf[yRow1 + col] = yVal < 16 ? 16 : yVal > 235 ? 235 : yVal;

      const p11 = p10 + 4;
      yVal = ((YR[rgba[p11]] + YG[rgba[p11 + 1]] + YB[rgba[p11 + 2]]) >> 10) + 16;
      outBuf[yRow1 + col + 1] = yVal < 16 ? 16 : yVal > 235 ? 235 : yVal;

      const uvIdx = uvRowBase + (col >> 1);
      const uVal = ((UR[r00] + UG[g00] + UB[b00]) >> 10) + 128;
      const vVal = ((VR[r00] + VG[g00] + VB[b00]) >> 10) + 128;
      outBuf[uOffset + uvIdx] = uVal < 16 ? 16 : uVal > 240 ? 240 : uVal;
      outBuf[vOffset + uvIdx] = vVal < 16 ? 16 : vVal > 240 ? 240 : vVal;
    }
  }
}

/**
 * Primary Engine: Standard non-fragmented MP4 (WebCodecs H.264 Baseline/Main yuv420p + silent AAC + fastStart).
 */
async function exportWithWebCodecs({
  canvas,
  ctx,
  assets,
  state,
  onProgress,
  onTimeSync,
}) {
  if (!hasWebCodecs()) {
    const reason = !window.isSecureContext
      ? 'WebCodecs off (HTTPS ya localhost chahiye)'
      : 'Browser me WebCodecs supported nahi hai';
    return { skipped: true, reason };
  }

  const Mp4Muxer = await loadMp4Muxer();
  if (!Mp4Muxer) {
    return { skipped: true, reason: 'mp4-muxer library load nahi hui' };
  }

  const configs = await pickAllH264Configs();
  if (configs.length === 0) {
    return { skipped: true, reason: 'Device par H.264 WebCodecs encoder nahi mila' };
  }

  // Try each supported H.264 config (e.g. 1080p hardware -> 720p software) before falling back
  let lastError = null;
  for (const encoderConfig of configs) {
    try {
      return await runWebCodecsPass({
        Mp4Muxer,
        encoderConfig,
        canvas,
        ctx,
        assets,
        state,
        onProgress,
        onTimeSync,
      });
    } catch (err) {
      lastError = err;
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[Export] WebCodecs config failed, trying next:', err);
      }
    }
  }
  return { skipped: true, reason: (lastError && lastError.message) || 'WebCodecs encoder failed' };
}

// In-memory + IndexedDB cache for static Page 2, Page 3 (blank/self/family), and Audio chunks
const memSegmentCache = new Map();
let cachedDbPromise = null;
let prewarmRunning = false;
let prewarmAbortRequested = false;

function getCachePrefix(encoderConfig) {
  return `${CACHE_VERSION}_${encoderConfig.width}x${encoderConfig.height}_${encoderConfig.codec}_${encoderConfig.bitrate}`;
}

function openSegmentDb() {
  if (cachedDbPromise) return cachedDbPromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open('shadi_video_cache', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('segments')) {
          db.createObjectStore('segments');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_e) {
      resolve(null);
    }
  });
  return cachedDbPromise;
}

async function readCachedSegment(key) {
  if (memSegmentCache.has(key)) return memSegmentCache.get(key);
  const db = await openSegmentDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('segments', 'readonly');
      const req = tx.objectStore('segments').get(key);
      req.onsuccess = () => {
        const val = req.result || null;
        if (val) memSegmentCache.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch (_e) {
      resolve(null);
    }
  });
}

async function writeCachedSegment(key, value) {
  memSegmentCache.set(key, value);
  const db = await openSegmentDb();
  if (!db) return;
  try {
    const tx = db.transaction('segments', 'readwrite');
    tx.objectStore('segments').put(value, key);
  } catch (_e) {
    // Ignore quota errors cleanly
  }
}

function cloneDecoderConfig(cfg) {
  if (!cfg) return null;
  const copy = { ...cfg };
  if (cfg.description) {
    copy.description = new Uint8Array(cfg.description);
  }
  return copy;
}

function createExportSurface(encoderConfig) {
  const { width, height } = encoderConfig;
  const useSoftware = encoderConfig.hardwareAcceleration === 'prefer-software';
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const exportCtx = exportCanvas.getContext(
    '2d',
    useSoftware ? { alpha: false, willReadFrequently: true } : { alpha: false }
  );
  const i420Buf = useSoftware ? new Uint8Array(Math.floor((width * height * 3) / 2)) : null;
  return { exportCanvas, exportCtx, i420Buf, useSoftware };
}

async function encodeVideoSegment({
  encoderConfig,
  exportAssets,
  surface,
  state,
  startFrame,
  endFrame,
  yieldEachFrame = false,
  abortCheck = null,
  onFrameProgress = null,
}) {
  const { width, height } = encoderConfig;
  const { exportCanvas, exportCtx } = surface;
  let useSoftware = surface.useSoftware;
  let i420Buf = surface.i420Buf;
  let readbackCtx = useSoftware ? exportCtx : null;
  const chunks = [];
  let decoderConfig = null;
  let encoderError = null;

  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (!decoderConfig && meta && meta.decoderConfig) {
        decoderConfig = cloneDecoderConfig(meta.decoderConfig);
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({
        type: chunk.type,
        timestamp: chunk.timestamp,
        duration: chunk.duration,
        data,
      });
    },
    error: (err) => {
      encoderError = err;
    },
  });
  encoder.configure(encoderConfig);

  const lowEnd = isMobileOrLowEndForExport();
  const maxQueue = lowEnd ? 4 : 8;
  let lastYield = performance.now();
  let lastProgressMs = 0;

  for (let i = startFrame; i < endFrame; i++) {
    if (encoderError) throw encoderError;
    if (abortCheck && abortCheck()) {
      try {
        encoder.close();
      } catch (_e) {
        // Ignore close
      }
      return null;
    }

    const t = i / EXPORT_FPS;
    const timestampUs = Math.round((i * 1_000_000) / EXPORT_FPS);
    const nextTimestampUs = Math.round(((i + 1) * 1_000_000) / EXPORT_FPS);
    const durationUs = nextTimestampUs - timestampUs;

    renderInvitationFrame(exportCtx, exportAssets, state, t);

    let frame = null;
    if (!useSoftware) {
      try {
        // Zero-copy GPU path (5x-10x faster on phones)
        frame = new VideoFrame(exportCanvas, {
          timestamp: timestampUs,
          duration: durationUs,
        });
      } catch (_err) {
        useSoftware = true;
      }
    }

    if (!frame) {
      if (!i420Buf) {
        i420Buf = new Uint8Array(Math.floor((width * height * 3) / 2));
        surface.i420Buf = i420Buf;
      }
      if (!readbackCtx) {
        readbackCtx = exportCanvas.getContext('2d', { alpha: false, willReadFrequently: true }) || exportCtx;
      }
      const imgData = readbackCtx.getImageData(0, 0, width, height);
      rgbaToBt709I420(imgData.data, width, height, i420Buf);
      frame = new VideoFrame(i420Buf, {
        format: 'I420',
        codedWidth: width,
        codedHeight: height,
        timestamp: timestampUs,
        duration: durationUs,
        colorSpace: {
          primaries: 'bt709',
          transfer: 'bt709',
          matrix: 'bt709',
          fullRange: false,
        },
      });
    }

    // 1-second IDR keyframes + guaranteed IDR keyframe at startFrame
    encoder.encode(frame, { keyFrame: i === startFrame || i % EXPORT_FPS === 0 });
    frame.close();

    while (encoder.encodeQueueSize > maxQueue) {
      if (encoderError) throw encoderError;
      await new Promise((r) => setTimeout(r, 4));
    }

    const now = performance.now();
    if (onFrameProgress && (now - lastProgressMs >= 90 || i === endFrame - 1)) {
      onFrameProgress(i - startFrame + 1, endFrame - startFrame, t);
      lastProgressMs = now;
    }

    if (yieldEachFrame) {
      await new Promise((r) => setTimeout(r, 6));
      lastYield = performance.now();
    } else if (now - lastYield >= 22) {
      await new Promise((r) => setTimeout(r, 0));
      lastYield = performance.now();
    }
  }

  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;

  return { chunks, decoderConfig };
}

async function encodeAudioSegment(audioConfig, assets) {
  if (!audioConfig) return null;
  const chunks = [];
  let decoderConfig = null;
  let audioError = null;

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      if (!decoderConfig && meta && meta.decoderConfig) {
        decoderConfig = cloneDecoderConfig(meta.decoderConfig);
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({
        type: chunk.type,
        timestamp: chunk.timestamp,
        duration: chunk.duration,
        data,
      });
    },
    error: (err) => {
      audioError = err;
    },
  });
  audioEncoder.configure(audioConfig);

  const sr = audioConfig.sampleRate;
  const ch = audioConfig.numberOfChannels;
  const totalSamples = Math.round(TOTAL_DURATION * sr);
  const chunkFrames = 1024;

  let channelArrays = null;
  if (assets.audio && assets.audio.buffer) {
    let srcBuffer = assets.audio.buffer;
    if (srcBuffer.sampleRate !== sr || srcBuffer.numberOfChannels !== ch) {
      const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (OfflineCtx) {
        const resampleCtx = new OfflineCtx(ch, totalSamples, sr);
        const bs = resampleCtx.createBufferSource();
        bs.buffer = srcBuffer;
        bs.connect(resampleCtx.destination);
        bs.start(0, 0, TOTAL_DURATION);
        srcBuffer = await resampleCtx.startRendering();
      }
    }
    channelArrays = [];
    for (let c = 0; c < ch; c++) {
      channelArrays.push(srcBuffer.getChannelData(Math.min(c, srcBuffer.numberOfChannels - 1)));
    }
  }

  const silentData = new Float32Array(chunkFrames * ch);
  for (let sampleOffset = 0; sampleOffset < totalSamples; sampleOffset += chunkFrames) {
    if (audioError) throw audioError;
    const framesInChunk = Math.min(chunkFrames, totalSamples - sampleOffset);
    let dataSlice;
    if (channelArrays) {
      dataSlice = new Float32Array(framesInChunk * ch);
      for (let c = 0; c < ch; c++) {
        const chData = channelArrays[c];
        const available = Math.max(0, Math.min(framesInChunk, chData.length - sampleOffset));
        if (available > 0) {
          dataSlice.set(chData.subarray(sampleOffset, sampleOffset + available), c * framesInChunk);
        }
      }
    } else {
      dataSlice = framesInChunk === chunkFrames ? silentData : new Float32Array(framesInChunk * ch);
    }

    const tsUs = Math.round((sampleOffset * 1_000_000) / sr);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: sr,
      numberOfFrames: framesInChunk,
      numberOfChannels: ch,
      timestamp: tsUs,
      data: dataSlice,
    });
    audioEncoder.encode(audioData);
    audioData.close();

    while (audioEncoder.encodeQueueSize > 16) {
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  await audioEncoder.flush();
  audioEncoder.close();
  if (audioError) throw audioError;

  return { chunks, decoderConfig };
}

async function buildFastExportAssets(assets, width, height, useSoftware = false) {
  if (typeof createImageBitmap !== 'function') {
    return { ...assets, fastExportMode: true, useSoftware };
  }
  const scale = width / 720;
  const resizeImg = async (src, w) => {
    const rw = Math.max(1, Math.round(w * scale));
    const rh = Math.max(1, Math.round((src.height / src.width) * rw));
    return createImageBitmap(src, { resizeWidth: rw, resizeHeight: rh, resizeQuality: 'high' });
  };
  try {
    const [refSeamFloral, bgCluster, bgCorner, userTopGarland, couple, urduCalligraphy, splitBackdrop, fullBurgundyBackdrop] =
      await Promise.all([
        resizeImg(assets.flowers.refSeamFloral, 320),
        resizeImg(assets.flowers.bgCluster, 210),
        resizeImg(assets.flowers.bgCorner, 290),
        resizeImg(assets.flowers.userTopGarland, 620),
        resizeImg(assets.couple, Math.round((assets.couple.width / assets.couple.height) * 345)),
        resizeImg(assets.urduCalligraphy, 180),
        createImageBitmap(assets.backdrops.splitBackdrop, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' }),
        createImageBitmap(assets.backdrops.fullBurgundyBackdrop, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' }),
      ]);
    return {
      ...assets,
      couple,
      urduCalligraphy,
      fastExportMode: true,
      useSoftware,
      flowers: { refSeamFloral, bgCluster, bgCorner, userTopGarland },
      backdrops: { splitBackdrop, fullBurgundyBackdrop },
    };
  } catch (_err) {
    return { ...assets, fastExportMode: true, useSoftware };
  }
}

function closeFastExportAssets(exportAssets, origAssets) {
  if (exportAssets !== origAssets && typeof ImageBitmap !== 'undefined') {
    for (const item of [
      exportAssets.couple,
      exportAssets.urduCalligraphy,
      ...Object.values(exportAssets.flowers || {}),
      ...Object.values(exportAssets.backdrops || {}),
    ]) {
      if (item instanceof ImageBitmap) item.close();
    }
  }
}

/**
 * Quietly pre-encodes static Page 2, Page 3, and AAC Audio in the background right after load
 * so subsequent and post-typing downloads only need to encode Page 1 (~3-4 seconds!).
 */
export async function prewarmStaticVideoCache(assets, tickMode = 'blank') {
  if (!hasWebCodecs() || prewarmRunning) return;
  prewarmRunning = true;
  prewarmAbortRequested = false;

  let exportAssets = null;
  try {
    const configs = await pickAllH264Configs();
    if (!configs.length) return;
    const encoderConfig = configs[0];
    const audioConfig = await pickSilentAacConfig();
    const prefix = getCachePrefix(encoderConfig);

    const keyAudio = audioConfig
      ? `${CACHE_VERSION}_audio_${audioConfig.sampleRate}_${audioConfig.numberOfChannels}_${audioConfig.bitrate}`
      : null;
    const keySegB = `${prefix}_segB`;
    const keySegC = `${prefix}_segC_${tickMode}`;

    const [hasAudio, hasB, hasC] = await Promise.all([
      keyAudio ? readCachedSegment(keyAudio) : Promise.resolve(true),
      readCachedSegment(keySegB),
      readCachedSegment(keySegC),
    ]);
    if (hasAudio && hasB && hasC) return;

    if (keyAudio && !hasAudio && !prewarmAbortRequested) {
      const audioSeg = await encodeAudioSegment(audioConfig, assets);
      if (audioSeg && !prewarmAbortRequested) await writeCachedSegment(keyAudio, audioSeg);
    }
    if (prewarmAbortRequested) return;

    const surface = createExportSurface(encoderConfig);
    exportAssets = await buildFastExportAssets(assets, encoderConfig.width, encoderConfig.height, surface.useSoftware);
    const dummyState = { guestLine1: '', guestLine2: '', tickMode, isExporting: true };

    if (!hasB && !prewarmAbortRequested) {
      const segB = await encodeVideoSegment({
        encoderConfig,
        exportAssets,
        surface,
        state: dummyState,
        startFrame: SEG1_END_FRAME,
        endFrame: SEG2_END_FRAME,
        yieldEachFrame: true,
        abortCheck: () => prewarmAbortRequested,
      });
      if (segB) await writeCachedSegment(keySegB, segB);
    }

    if (!hasC && !prewarmAbortRequested) {
      const segC = await encodeVideoSegment({
        encoderConfig,
        exportAssets,
        surface,
        state: dummyState,
        startFrame: SEG2_END_FRAME,
        endFrame: TOTAL_FRAMES,
        yieldEachFrame: true,
        abortCheck: () => prewarmAbortRequested,
      });
      if (segC) await writeCachedSegment(keySegC, segC);
    }
  } catch (_err) {
    // Non-fatal background optimization
  } finally {
    if (exportAssets) closeFastExportAssets(exportAssets, assets);
    prewarmRunning = false;
  }
}

async function runWebCodecsPass({
  Mp4Muxer,
  encoderConfig,
  assets,
  state,
  onProgress,
}) {
  // Pause background pre-warm if still active so export gets 100% CPU
  prewarmAbortRequested = true;
  while (prewarmRunning) {
    await new Promise((r) => setTimeout(r, 15));
  }

  const audioConfig = await pickSilentAacConfig();
  const { width, height } = encoderConfig;
  const prefix = getCachePrefix(encoderConfig);
  const tickMode = (state && state.tickMode) || 'blank';

  const keyAudio = audioConfig
    ? `${CACHE_VERSION}_audio_${audioConfig.sampleRate}_${audioConfig.numberOfChannels}_${audioConfig.bitrate}`
    : null;
  const keySegB = `${prefix}_segB`;
  const keySegC = `${prefix}_segC_${tickMode}`;

  const [cachedAudio, cachedB, cachedC] = await Promise.all([
    keyAudio ? readCachedSegment(keyAudio) : Promise.resolve(null),
    readCachedSegment(keySegB),
    readCachedSegment(keySegC),
  ]);

  const surface = createExportSurface(encoderConfig);
  const exportAssets = await buildFastExportAssets(assets, width, height, surface.useSoftware);

  // Count how many video frames actually need encoding (216 if Pages 2 & 3 are cached!)
  const framesA = SEG1_END_FRAME;
  const framesB = cachedB ? 0 : SEG2_END_FRAME - SEG1_END_FRAME;
  const framesC = cachedC ? 0 : TOTAL_FRAMES - SEG2_END_FRAME;
  const totalWorkFrames = framesA + framesB + framesC;
  let completedWorkFrames = 0;

  let segA;
  let segB = cachedB;
  let segC = cachedC;
  let audioSeg = cachedAudio;

  try {
    segA = await encodeVideoSegment({
      encoderConfig,
      exportAssets,
      surface,
      state,
      startFrame: 0,
      endFrame: SEG1_END_FRAME,
      onFrameProgress: (done) => {
        const pct = Math.min(95, Math.round(((completedWorkFrames + done) / totalWorkFrames) * 95));
        onProgress(pct, 'Creating Cover…');
      },
    });
    completedWorkFrames += framesA;

    if (!segB) {
      segB = await encodeVideoSegment({
        encoderConfig,
        exportAssets,
        surface,
        state: { ...state, guestLine1: '', guestLine2: '' },
        startFrame: SEG1_END_FRAME,
        endFrame: SEG2_END_FRAME,
        onFrameProgress: (done) => {
          const pct = Math.min(95, Math.round(((completedWorkFrames + done) / totalWorkFrames) * 95));
          onProgress(pct, 'Creating Invitation…');
        },
      });
      await writeCachedSegment(keySegB, segB);
      completedWorkFrames += framesB;
    }

    if (!segC) {
      segC = await encodeVideoSegment({
        encoderConfig,
        exportAssets,
        surface,
        state: { ...state, guestLine1: '', guestLine2: '' },
        startFrame: SEG2_END_FRAME,
        endFrame: TOTAL_FRAMES,
        onFrameProgress: (done) => {
          const pct = Math.min(95, Math.round(((completedWorkFrames + done) / totalWorkFrames) * 95));
          onProgress(pct, 'Creating Programme…');
        },
      });
      await writeCachedSegment(keySegC, segC);
      completedWorkFrames += framesC;
    }

    if (audioConfig && !audioSeg) {
      onProgress(96, 'Adding music…');
      audioSeg = await encodeAudioSegment(audioConfig, assets);
      if (keyAudio && audioSeg) {
        await writeCachedSegment(keyAudio, audioSeg);
      }
    }
  } finally {
    closeFastExportAssets(exportAssets, assets);
  }

  onProgress(98, 'Finalizing video…');

  const muxerOptions = {
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: EXPORT_FPS,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  };

  if (audioConfig && audioSeg) {
    muxerOptions.audio = {
      codec: 'aac',
      numberOfChannels: audioConfig.numberOfChannels,
      sampleRate: audioConfig.sampleRate,
    };
  }

  const muxer = new Mp4Muxer.Muxer(muxerOptions);

  let sentVideoMeta = false;
  for (const seg of [segA, segB, segC]) {
    for (let k = 0; k < seg.chunks.length; k++) {
      const c = seg.chunks[k];
      const chunk = new EncodedVideoChunk({
        type: c.type,
        timestamp: c.timestamp,
        duration: c.duration,
        data: c.data,
      });
      if (!sentVideoMeta && seg.decoderConfig) {
        muxer.addVideoChunk(chunk, { decoderConfig: seg.decoderConfig });
        sentVideoMeta = true;
      } else {
        muxer.addVideoChunk(chunk);
      }
    }
  }

  if (audioSeg) {
    let sentAudioMeta = false;
    for (let k = 0; k < audioSeg.chunks.length; k++) {
      const c = audioSeg.chunks[k];
      const chunk = new EncodedAudioChunk({
        type: c.type,
        timestamp: c.timestamp,
        duration: c.duration,
        data: c.data,
      });
      if (!sentAudioMeta && audioSeg.decoderConfig) {
        muxer.addAudioChunk(chunk, { decoderConfig: audioSeg.decoderConfig });
        sentAudioMeta = true;
      } else {
        muxer.addAudioChunk(chunk);
      }
    }
  }

  muxer.finalize();

  const finalBlob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
  const durLabel = `${Math.round(TOTAL_DURATION)}s`;
  const filename = buildVideoFilename(state.guestLine1, state.guestLine2, 'video/mp4');

  onProgress(100, `Video ready (${durLabel}) — Downloading…`);
  const downloadUrl = triggerDownload(finalBlob, filename);

  return { filename, mimeType: 'video/mp4', sizeBytes: finalBlob.size, downloadUrl };
}

/**
 * Fallback Engine (only if WebCodecs is unavailable, e.g. older iOS Safari / in-app WebView).
 */
async function exportWithMediaRecorderFallback({
  canvas,
  ctx,
  assets,
  state,
  onProgress,
  onTimeSync,
  fallbackReason,
}) {
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
    throw new Error('This browser does not support video export. Please open in Chrome or Safari.');
  }

  let mimeType = '';
  for (const m of RECORDER_FALLBACK_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) {
      mimeType = m;
      break;
    }
  }

  const options = { videoBitsPerSecond: VIDEO_BITRATE_720P };
  if (mimeType) options.mimeType = mimeType;

  // Use 720x1280 offscreen canvas if preview canvas is higher-res so fallback never OOMs or exceeds 16 MB
  const recCanvas = document.createElement('canvas');
  recCanvas.width = 720;
  recCanvas.height = 1280;
  const recCtx = recCanvas.getContext('2d', { alpha: false });

  const stream = recCanvas.captureStream(EXPORT_FPS);
  const videoTrack = stream.getVideoTracks()[0];

  // Route song directly into MediaStreamAudioDestinationNode (isolated from muted speaker output)
  let fallbackAudioCtx = null;
  let fallbackAudioSrc = null;
  if (assets.audio && assets.audio.buffer) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      fallbackAudioCtx = new AudioCtx({ sampleRate: 48000 });
      const dest = fallbackAudioCtx.createMediaStreamDestination();
      fallbackAudioSrc = fallbackAudioCtx.createBufferSource();
      fallbackAudioSrc.buffer = assets.audio.buffer;
      fallbackAudioSrc.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
  }

  const recorder = new MediaRecorder(stream, options);
  const actualMime = recorder.mimeType || mimeType || 'video/webm';
  const chunks = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = (e) => reject(e.error || new Error('MediaRecorder error'));
  });

  renderInvitationFrame(recCtx, assets, state, 0);
  if (videoTrack && typeof videoTrack.requestFrame === 'function') {
    videoTrack.requestFrame();
  }
  if (onTimeSync) onTimeSync(0);

  recorder.start(250);
  if (fallbackAudioCtx && fallbackAudioSrc) {
    if (fallbackAudioCtx.state === 'suspended') {
      await fallbackAudioCtx.resume().catch(() => {});
    }
    fallbackAudioSrc.start(0, 0, TOTAL_DURATION);
  }
  const durationMs = TOTAL_DURATION * 1000;
  const startWall = performance.now();

  await new Promise((resolve) => {
    function step() {
      const elapsedMs = performance.now() - startWall;
      const t = Math.min(TOTAL_DURATION, elapsedMs / 1000);

      renderInvitationFrame(recCtx, assets, state, t);
      if (videoTrack && typeof videoTrack.requestFrame === 'function') {
        videoTrack.requestFrame();
      }
      if (onTimeSync) onTimeSync(t);

      const pct = Math.min(98, Math.round((elapsedMs / durationMs) * 98));
      onProgress(pct, `Creating Video (${t.toFixed(0)}s / ${TOTAL_DURATION.toFixed(0)}s)…`);

      if (elapsedMs < durationMs) {
        requestAnimationFrame(step);
      } else {
        setTimeout(resolve, 200);
      }
    }
    requestAnimationFrame(step);
  });

  if (fallbackAudioSrc) {
    try {
      fallbackAudioSrc.stop();
    } catch (_e) {
      // Ignore already stopped
    }
  }
  if (fallbackAudioCtx) {
    await fallbackAudioCtx.close().catch(() => {});
  }
  if (recorder.state !== 'inactive') recorder.stop();
  await stoppedPromise;
  stream.getTracks().forEach((track) => track.stop());

  onProgress(99, `Fixing ${TOTAL_DURATION.toFixed(1)}s duration metadata…`);
  let finalBlob = new Blob(chunks, { type: actualMime });
  if (actualMime.includes('webm')) {
    finalBlob = await fixWebmDurationAsync(finalBlob, durationMs);
  }

  const filename = buildVideoFilename(state.guestLine1, state.guestLine2, actualMime);
  onProgress(100, `Video ready — ${filename}`);
  const downloadUrl = triggerDownload(finalBlob, filename);

  return { filename, mimeType: actualMime, sizeBytes: finalBlob.size, downloadUrl };
}

export async function exportInvitationVideo(params) {
  const result = await exportWithWebCodecs(params);
  if (result && !result.skipped) return result;
  return exportWithMediaRecorderFallback({
    ...params,
    fallbackReason: (result && result.reason) || 'WebCodecs unavailable',
  });
}
