import { renderInvitationFrame, TOTAL_DURATION } from './renderer.js';

const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function selectSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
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

function fixWebmDurationAsync(blob, durationMs) {
  return new Promise((resolve) => {
    if (typeof window.ysFixWebmDuration === 'function') {
      try {
        window.ysFixWebmDuration(blob, durationMs, (fixedBlob) => {
          resolve(fixedBlob || blob);
        });
        return;
      } catch (_err) {
        // Fallback to raw blob if library fails
      }
    }
    resolve(blob);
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
  }, 4000);
}

/**
 * Exports the full 27.0s 3-page HD video via canvas.captureStream(30) + MediaRecorder (4.5 Mbps).
 */
export async function exportInvitationVideo({
  canvas,
  ctx,
  assets,
  state,
  onProgress,
  onTimeSync,
}) {
  if (!canvas.captureStream) {
    throw new Error('Your browser does not support canvas.captureStream().');
  }

  const mimeType = selectSupportedMimeType();
  const options = { videoBitsPerSecond: 4_500_000 };
  if (mimeType) {
    options.mimeType = mimeType;
  }

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, options);
  const actualMime = recorder.mimeType || mimeType || 'video/webm';
  const chunks = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stoppedPromise = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = (e) => reject(e.error || new Error('MediaRecorder error'));
  });

  // Render initial frame before starting recorder
  renderInvitationFrame(ctx, assets, state, 0);
  if (onTimeSync) onTimeSync(0);

  recorder.start(250);
  const durationMs = TOTAL_DURATION * 1000;
  const startWall = performance.now();

  await new Promise((resolve) => {
    function step() {
      const elapsedMs = performance.now() - startWall;
      const t = Math.min(TOTAL_DURATION, elapsedMs / 1000);

      renderInvitationFrame(ctx, assets, state, t);
      if (onTimeSync) onTimeSync(t);

      const pct = Math.min(99, Math.round((elapsedMs / durationMs) * 100));
      const pageLabel =
        t < 7.0 ? 'Page 1: Cover' : t < 17.5 ? 'Page 2: Invitation' : 'Page 3: Programme';
      onProgress(pct, `Recording ${pageLabel} (${t.toFixed(1)}s / 27.0s)…`);

      if (elapsedMs < durationMs) {
        requestAnimationFrame(step);
      } else {
        // Hold final frame briefly so MediaRecorder flushes tail cleanly
        setTimeout(resolve, 180);
      }
    }
    requestAnimationFrame(step);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  await stoppedPromise;

  // Stop captured tracks
  stream.getTracks().forEach((track) => track.stop());

  onProgress(99, 'Finalizing 27.0s video duration metadata…');
  let finalBlob = new Blob(chunks, { type: actualMime });

  if (actualMime.includes('webm')) {
    finalBlob = await fixWebmDurationAsync(finalBlob, durationMs);
  }

  const filename = buildVideoFilename(state.guestLine1, state.guestLine2, actualMime);
  onProgress(100, `Ready! Downloading ${filename}`);
  triggerDownload(finalBlob, filename);

  return { filename, mimeType: actualMime, sizeBytes: finalBlob.size };
}
