import { isLowEndDevice } from './assets.js?v=12';
import { renderInvitationFrame, TOTAL_DURATION, PAGE1_END, PAGE2_END } from './renderer.js?v=12';

const EXPORT_FPS = 30;
const VIDEO_BITRATE_1080P = 4_000_000; // ~13.5-14 MB total (fits safely under WhatsApp's 16 MB limit)
const VIDEO_BITRATE_720P = 3_000_000;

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

async function pickAllH264Configs() {
  if (!hasWebCodecs()) return [];

  const configs1080 = [
    { codec: 'avc1.42E028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.420028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.4d0028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.42E028', width: 1080, height: 1920, bitrate: VIDEO_BITRATE_1080P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'prefer-software' },
  ];

  const configs720 = [
    { codec: 'avc1.42E01F', width: 720, height: 1280, bitrate: VIDEO_BITRATE_720P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'no-preference' },
    { codec: 'avc1.42001f', width: 720, height: 1280, bitrate: VIDEO_BITRATE_720P, framerate: EXPORT_FPS, latencyMode: 'realtime', avc: { format: 'avc' }, hardwareAcceleration: 'prefer-software' },
  ];

  // Low-RAM / budget phones encode 720x1280 cleanly without OOM or UI freezes
  const candidates = isLowEndDevice()
    ? [...configs720, ...configs1080]
    : [...configs1080, ...configs720];

  const supported = [];
  for (const cfg of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported(cfg);
      if (res && res.supported) {
        supported.push({ ...cfg, ...(res.config || {}) });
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

/**
 * Converts RGBA canvas pixels into standard BT.709 TV-range (limited) I420 (yuv420p),
 * avoiding deprecated full-range yuvj420p that triggers WhatsApp/Android decoder truncation.
 */
function rgbaToBt709I420(rgba, width, height, outBuf) {
  const yPlaneSize = width * height;
  const uvWidth = width >> 1;
  const uvHeight = height >> 1;
  const uOffset = yPlaneSize;
  const vOffset = yPlaneSize + uvWidth * uvHeight;

  // BT.709 limited range fixed-point (<< 10):
  // Y = ((188 * R + 631 * G + 64 * B) >> 10) + 16
  // U = ((-103 * R - 347 * G + 450 * B) >> 10) + 128
  // V = ((450 * R - 409 * G - 41 * B) >> 10) + 128
  for (let row = 0; row < height; row++) {
    const rowBase = row * width;
    const rgbaRow = rowBase * 4;
    const isEvenRow = (row & 1) === 0;
    const uvRowBase = (row >> 1) * uvWidth;

    for (let col = 0; col < width; col++) {
      const p = rgbaRow + (col << 2);
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];

      const yVal = ((188 * r + 631 * g + 64 * b) >> 10) + 16;
      outBuf[rowBase + col] = yVal < 16 ? 16 : yVal > 235 ? 235 : yVal;

      if (isEvenRow && (col & 1) === 0) {
        const uvIdx = uvRowBase + (col >> 1);
        const uVal = ((-103 * r - 347 * g + 450 * b) >> 10) + 128;
        const vVal = ((450 * r - 409 * g - 41 * b) >> 10) + 128;
        outBuf[uOffset + uvIdx] = uVal < 16 ? 16 : uVal > 240 ? 240 : uVal;
        outBuf[vOffset + uvIdx] = vVal < 16 ? 16 : vVal > 240 ? 240 : vVal;
      }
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
    }
  }
  return { skipped: true, reason: (lastError && lastError.message) || 'WebCodecs encoder failed' };
}

async function runWebCodecsPass({
  Mp4Muxer,
  encoderConfig,
  canvas,
  ctx,
  assets,
  state,
  onProgress,
  onTimeSync,
}) {

  const audioConfig = await pickSilentAacConfig();
  const { width, height } = encoderConfig;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const exportCtx = exportCanvas.getContext('2d', { alpha: false, willReadFrequently: true });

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

  if (audioConfig) {
    muxerOptions.audio = {
      codec: 'aac',
      numberOfChannels: audioConfig.numberOfChannels,
      sampleRate: audioConfig.sampleRate,
    };
  }

  const muxer = new Mp4Muxer.Muxer(muxerOptions);

  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err;
    },
  });
  encoder.configure(encoderConfig);

  let audioEncoder = null;
  if (audioConfig) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encoderError = err;
      },
    });
    audioEncoder.configure(audioConfig);
  }

  const totalFrames = Math.round(TOTAL_DURATION * EXPORT_FPS); // 810 frames = 27.000s exact
  const i420Size = Math.floor((width * height * 3) / 2);
  const i420Buf = new Uint8Array(i420Size);
  const lowEnd = isLowEndDevice();
  const maxQueue = lowEnd ? 3 : 6;
  const uiInterval = lowEnd ? 6 : 3;
  let lastYield = performance.now();

  for (let i = 0; i < totalFrames; i++) {
    if (encoderError) throw encoderError;

    const t = i / EXPORT_FPS;
    const timestampUs = Math.round((i * 1_000_000) / EXPORT_FPS);
    const nextTimestampUs = Math.round(((i + 1) * 1_000_000) / EXPORT_FPS);
    const durationUs = nextTimestampUs - timestampUs;

    renderInvitationFrame(exportCtx, assets, state, t);

    const imgData = exportCtx.getImageData(0, 0, width, height);
    rgbaToBt709I420(imgData.data, width, height, i420Buf);

    const frame = new VideoFrame(i420Buf, {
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

    // 1-second IDR keyframes for instant WhatsApp & mobile gallery scrubbing/trimming
    encoder.encode(frame, { keyFrame: i % EXPORT_FPS === 0 });
    frame.close();

    while (encoder.encodeQueueSize > maxQueue) {
      if (encoderError) throw encoderError;
      await new Promise((r) => setTimeout(r, 12));
    }

    if (i % uiInterval === 0 || i === totalFrames - 1) {
      if (!lowEnd || i % (uiInterval * 2) === 0 || i === totalFrames - 1) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(exportCanvas, 0, 0, canvas.width, canvas.height);
        ctx.restore();
        if (onTimeSync) onTimeSync(t);
      }

      const pct = Math.min(96, Math.round(((i + 1) / totalFrames) * 96));
      const pageLabel =
        t < PAGE1_END
          ? 'Cover'
          : t < PAGE2_END
            ? 'Invitation'
            : 'Programme';
      onProgress(pct, `Creating ${pageLabel}…`);

      await new Promise((r) => setTimeout(r, 0));
      lastYield = performance.now();
    } else if (performance.now() - lastYield > 24) {
      await new Promise((r) => setTimeout(r, 0));
      lastYield = performance.now();
    }
  }

  // Encode exact 27.0s song audio (or silence fallback) directly from raw PCM — independent of device speaker volume
  if (audioEncoder && audioConfig) {
    onProgress(97, 'Adding music & finalizing video…');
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
      if (encoderError) throw encoderError;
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
        await new Promise((r) => setTimeout(r, 8));
      }
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress(99, 'Finalizing video…');
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;

  muxer.finalize();

  const finalBlob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
  const info = await probeVideoBlob(finalBlob);
  const durLabel = info && info.duration ? `${Math.round(info.duration)}s` : `${Math.round(TOTAL_DURATION)}s`;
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
