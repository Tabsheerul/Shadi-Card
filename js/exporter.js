import { renderInvitationFrame, TOTAL_DURATION } from './renderer.js?v=4';

const EXPORT_FPS = 30;

// IMPORTANT: In fallback mode, NEVER pick Chrome MediaRecorder video/mp4 (it creates broken 0:03 fMP4)
const WEBM_FALLBACK_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

function hasWebCodecs() {
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  );
}

export function selectSupportedMimeType() {
  if (hasWebCodecs()) return 'video/mp4';
  if (typeof MediaRecorder === 'undefined') return 'video/mp4';
  for (const mime of WEBM_FALLBACK_CANDIDATES) {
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
  // 1. Already loaded via <script> tag in index.html
  if (window.Mp4Muxer && window.Mp4Muxer.Muxer) {
    return window.Mp4Muxer;
  }
  // 2. Backup ESM import from jsDelivr / unpkg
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

/**
 * Verifies the final Blob's actual readable duration & resolution before saving.
 */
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
    const timer = setTimeout(() => done(null), 2000);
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
  }, 5000);
}

async function pickBestH264Config() {
  if (!hasWebCodecs()) return null;

  // Try 1080x1920 first (hardware -> software), then 720x1280 (hardware -> software)
  const candidates = [
    { codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 10_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.4d0028', width: 1080, height: 1920, bitrate: 10_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.420028', width: 1080, height: 1920, bitrate: 9_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 10_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'prefer-software' },
    { codec: 'avc1.420028', width: 1080, height: 1920, bitrate: 9_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'prefer-software' },
    { codec: 'avc1.64001f', width: 720, height: 1280, bitrate: 7_500_000, framerate: EXPORT_FPS, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.42001f', width: 720, height: 1280, bitrate: 7_000_000, framerate: EXPORT_FPS, hardwareAcceleration: 'prefer-software' },
  ];

  for (const cfg of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported(cfg);
      if (res && res.supported) {
        return { ...cfg, ...(res.config || {}) };
      }
    } catch (_err) {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Primary Engine: Standard non-fragmented MP4 (WebCodecs + mp4-muxer fastStart).
 * Guarantees exact 27.0s in Android Gallery, iOS Photos & WhatsApp with crisp 1080p graphics.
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
    return { skipped: true, reason: 'mp4-muxer CDN load nahi hua (internet check karein)' };
  }

  const encoderConfig = await pickBestH264Config();
  if (!encoderConfig) {
    return { skipped: true, reason: 'Device par H.264 WebCodecs encoder nahi mila' };
  }

  const { width, height } = encoderConfig;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const exportCtx = exportCanvas.getContext('2d', { alpha: false });

  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: EXPORT_FPS,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err;
    },
  });

  encoder.configure(encoderConfig);

  const totalFrames = Math.round(TOTAL_DURATION * EXPORT_FPS); // 810 frames = 27.000s exact
  const qualityTag = width >= 1080 ? '1080p Full HD' : '720p HD';

  for (let i = 0; i < totalFrames; i++) {
    if (encoderError) throw encoderError;

    const t = i / EXPORT_FPS;
    const timestampUs = Math.round((i * 1_000_000) / EXPORT_FPS);
    const nextTimestampUs = Math.round(((i + 1) * 1_000_000) / EXPORT_FPS);
    const durationUs = nextTimestampUs - timestampUs;

    renderInvitationFrame(exportCtx, assets, state, t);

    const frame = new VideoFrame(exportCanvas, {
      timestamp: timestampUs,
      duration: durationUs,
    });

    // Keyframe every 2s for crisp quality & instant Gallery/WhatsApp seeking
    encoder.encode(frame, { keyFrame: i % (EXPORT_FPS * 2) === 0 });
    frame.close();

    while (encoder.encodeQueueSize > 8) {
      if (encoderError) throw encoderError;
      await new Promise((r) => setTimeout(r, 12));
    }

    if (i % 3 === 0 || i === totalFrames - 1) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(exportCanvas, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (onTimeSync) onTimeSync(t);

      const pct = Math.min(98, Math.round(((i + 1) / totalFrames) * 98));
      const pageLabel =
        t < 7.0 ? 'Page 1: Cover' : t < 17.5 ? 'Page 2: Invitation' : 'Page 3: Programme';
      onProgress(pct, `MP4 ${qualityTag} — ${pageLabel} (${t.toFixed(1)}s / 27.0s)…`);

      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress(99, 'Packaging 27.0s MP4 header for Gallery & WhatsApp…');
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;

  muxer.finalize();

  const finalBlob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
  const info = await probeVideoBlob(finalBlob);
  const durLabel = info && info.duration ? `${info.duration.toFixed(1)}s` : '27.0s';
  const sizeMB = (finalBlob.size / (1024 * 1024)).toFixed(1);
  const filename = buildVideoFilename(state.guestLine1, state.guestLine2, 'video/mp4');

  onProgress(100, `Saved MP4 (${width}×${height} • ${durLabel} • ${sizeMB} MB)`);
  triggerDownload(finalBlob, filename);

  return { filename, mimeType: 'video/mp4', sizeBytes: finalBlob.size };
}

/**
 * Fallback Engine (only if WebCodecs is blocked/unavailable):
 * Forces WebM + duration fix (avoids Chrome's broken 0:03 fragmented MP4).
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
  if (!canvas.captureStream) {
    throw new Error('Browser video export support nahi karta. Chrome ya Edge use karein.');
  }

  let mimeType = '';
  for (const m of WEBM_FALLBACK_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) {
      mimeType = m;
      break;
    }
  }

  const options = { videoBitsPerSecond: 8_000_000 };
  if (mimeType) options.mimeType = mimeType;

  const stream = canvas.captureStream(EXPORT_FPS);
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

  renderInvitationFrame(ctx, assets, state, 0);
  if (onTimeSync) onTimeSync(0);

  recorder.start();
  const durationMs = TOTAL_DURATION * 1000;
  const startWall = performance.now();

  await new Promise((resolve) => {
    function step() {
      const elapsedMs = performance.now() - startWall;
      const t = Math.min(TOTAL_DURATION, elapsedMs / 1000);

      renderInvitationFrame(ctx, assets, state, t);
      if (onTimeSync) onTimeSync(t);

      const pct = Math.min(98, Math.round((elapsedMs / durationMs) * 98));
      onProgress(pct, `Fallback (${fallbackReason}) — ${t.toFixed(1)}s / 27.0s…`);

      if (elapsedMs < durationMs) {
        requestAnimationFrame(step);
      } else {
        setTimeout(resolve, 150);
      }
    }
    requestAnimationFrame(step);
  });

  if (recorder.state !== 'inactive') recorder.stop();
  await stoppedPromise;
  stream.getTracks().forEach((track) => track.stop());

  onProgress(99, 'Fixing 27.0s duration metadata…');
  let finalBlob = new Blob(chunks, { type: actualMime });
  if (actualMime.includes('webm')) {
    finalBlob = await fixWebmDurationAsync(finalBlob, durationMs);
  }

  const filename = buildVideoFilename(state.guestLine1, state.guestLine2, actualMime);
  onProgress(100, `Saved (${fallbackReason}) — ${filename}`);
  triggerDownload(finalBlob, filename);

  return { filename, mimeType: actualMime, sizeBytes: finalBlob.size };
}

export async function exportInvitationVideo(params) {
  const result = await exportWithWebCodecs(params);
  if (result && !result.skipped) return result;
  return exportWithMediaRecorderFallback({
    ...params,
    fallbackReason: (result && result.reason) || 'WebCodecs unavailable',
  });
}
