import { loadStudioAssets, CANVAS_W, CANVAS_H } from './assets.js?v=8';
import {
  renderInvitationFrame,
  getActivePageAtTime,
  TOTAL_DURATION,
  PAGE3_HITBOXES,
} from './renderer.js?v=8';
import { exportInvitationVideo } from './exporter.js?v=8';

const canvas = document.getElementById('inviteCanvas');
const ctx = canvas.getContext('2d');
const loadingOverlay = document.getElementById('assetLoadingOverlay');

const playPauseBtn = document.getElementById('playPauseBtn');
const playPauseIcon = document.getElementById('playPauseIcon');
const replayBtn = document.getElementById('replayBtn');
const scrubber = document.getElementById('timelineScrubber');
const timecodeDisplay = document.getElementById('timecodeDisplay');

const guestLine1Input = document.getElementById('guestLine1');
const guestLine2Input = document.getElementById('guestLine2');
const jumperButtons = Array.from(document.querySelectorAll('.jumper-btn'));
const tickButtons = Array.from(document.querySelectorAll('.tick-btn'));

const exportBtn = document.getElementById('exportVideoBtn');
const exportBanner = document.getElementById('exportProgressBanner');
const exportRingLoader = document.getElementById('exportRingLoader');
const exportProgressRing = document.getElementById('exportProgressRing');
const exportStatusText = document.getElementById('exportStatusText');
const exportPercentText = document.getElementById('exportPercentText');
const exportWarningBox = document.getElementById('exportWarningBox');
const exportCloseBtn = document.getElementById('exportCloseBtn');

const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

function setExportRingPercent(pct) {
  const clamped = Math.max(0, Math.min(100, pct));
  exportProgressRing.style.strokeDashoffset = (
    RING_CIRCUMFERENCE *
    (1 - clamped / 100)
  ).toFixed(2);
  exportPercentText.textContent = `${Math.round(clamped)}%`;
}

const state = {
  guestLine1: '',
  guestLine2: '',
  tickMode: 'blank', // 'blank' | 'self' | 'family'
  currentTime: 0,
  isPlaying: true,
  isExporting: false,
};

let assets = null;
let lastFrameTs = null;
let rafId = null;

function formatTimecode(sec) {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION, sec));
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} / 00:27`;
}

function syncTransportUI() {
  scrubber.value = state.currentTime.toFixed(3);
  timecodeDisplay.textContent = formatTimecode(state.currentTime);
  playPauseIcon.textContent = state.isPlaying ? '❚❚' : '▶';

  const activePage = getActivePageAtTime(state.currentTime);
  jumperButtons.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.page) === activePage);
  });
}

function syncTickUI() {
  tickButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tick === state.tickMode);
  });
}

function drawCurrent() {
  if (!assets) return;
  renderInvitationFrame(ctx, assets, state, state.currentTime);
  syncTransportUI();
}

function tickPlayback(now) {
  if (state.isPlaying && !state.isExporting && assets) {
    if (lastFrameTs !== null) {
      const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
      state.currentTime += dt;
      if (state.currentTime >= TOTAL_DURATION) {
        state.currentTime = 0;
      }
    }
    lastFrameTs = now;
    drawCurrent();
  } else {
    lastFrameTs = null;
  }
  rafId = requestAnimationFrame(tickPlayback);
}

function setControlsLocked(locked) {
  playPauseBtn.disabled = locked;
  replayBtn.disabled = locked;
  scrubber.disabled = locked;
  exportBtn.disabled = locked;
  guestLine1Input.disabled = locked;
  guestLine2Input.disabled = locked;
  jumperButtons.forEach((b) => (b.disabled = locked));
  tickButtons.forEach((b) => (b.disabled = locked));
}

function canvasCoordsFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = CANVAS_W / rect.width;
  const scaleY = CANVAS_H / rect.height;
  return {
    x: (ev.clientX - rect.left) * scaleX,
    y: (ev.clientY - rect.top) * scaleY,
  };
}

function hitTestPage3(pt) {
  if (getActivePageAtTime(state.currentTime) !== 3) return null;
  for (const key of ['self', 'family']) {
    const b = PAGE3_HITBOXES[key];
    if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
      return key;
    }
  }
  return null;
}

function bindEvents() {
  playPauseBtn.addEventListener('click', () => {
    if (state.isExporting) return;
    state.isPlaying = !state.isPlaying;
    lastFrameTs = null;
    syncTransportUI();
  });

  replayBtn.addEventListener('click', () => {
    if (state.isExporting) return;
    state.currentTime = 0;
    state.isPlaying = true;
    lastFrameTs = null;
    drawCurrent();
  });

  scrubber.addEventListener('input', () => {
    if (state.isExporting) return;
    state.isPlaying = false;
    state.currentTime = parseFloat(scrubber.value) || 0;
    drawCurrent();
  });

  jumperButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.isExporting) return;
      const targetTime = parseFloat(btn.dataset.time) || 0;
      state.currentTime = targetTime;
      state.isPlaying = true;
      lastFrameTs = null;
      drawCurrent();
    });
  });

  guestLine1Input.addEventListener('input', () => {
    state.guestLine1 = guestLine1Input.value;
    if (!state.isPlaying) drawCurrent();
  });

  guestLine2Input.addEventListener('input', () => {
    state.guestLine2 = guestLine2Input.value;
    if (!state.isPlaying) drawCurrent();
  });

  tickButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.isExporting) return;
      state.tickMode = btn.dataset.tick;
      syncTickUI();
      if (!state.isPlaying) drawCurrent();
    });
  });

  canvas.addEventListener('mousemove', (ev) => {
    if (state.isExporting) {
      canvas.style.cursor = 'default';
      return;
    }
    const hit = hitTestPage3(canvasCoordsFromEvent(ev));
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (ev) => {
    if (state.isExporting) return;
    const hit = hitTestPage3(canvasCoordsFromEvent(ev));
    if (!hit) return;
    state.tickMode = state.tickMode === hit ? 'blank' : hit;
    syncTickUI();
    drawCurrent();
  });

  exportCloseBtn.addEventListener('click', () => {
    if (state.isExporting) return;
    exportBanner.classList.add('hidden');
  });

  exportBtn.addEventListener('click', async () => {
    if (state.isExporting || !assets) return;
    state.isExporting = true;
    const wasPlaying = state.isPlaying;
    state.isPlaying = false;
    setControlsLocked(true);

    exportBanner.classList.remove('hidden');
    exportRingLoader.classList.remove('is-complete', 'is-error');
    exportWarningBox.classList.remove('hidden');
    exportCloseBtn.classList.add('hidden');
    setExportRingPercent(0);
    exportStatusText.textContent = 'Preparing your video…';

    let failed = false;
    try {
      await exportInvitationVideo({
        canvas,
        ctx,
        assets,
        state,
        onProgress: (pct, msg) => {
          setExportRingPercent(pct);
          exportStatusText.textContent = msg;
        },
        onTimeSync: (t) => {
          state.currentTime = t;
          syncTransportUI();
        },
      });
      setExportRingPercent(100);
      exportRingLoader.classList.add('is-complete');
      exportPercentText.textContent = '✓';
      exportStatusText.textContent = 'Video Downloaded!';
      exportWarningBox.classList.add('hidden');
      exportCloseBtn.classList.remove('hidden');
    } catch (err) {
      failed = true;
      exportRingLoader.classList.add('is-error');
      exportPercentText.textContent = '!';
      exportStatusText.textContent = `Export failed: ${err.message}`;
      exportWarningBox.classList.add('hidden');
      exportCloseBtn.classList.remove('hidden');
    } finally {
      state.isExporting = false;
      state.isPlaying = wasPlaying;
      lastFrameTs = null;
      setControlsLocked(false);
      if (!failed) {
        setTimeout(() => {
          if (!state.isExporting) {
            exportBanner.classList.add('hidden');
          }
        }, 3500);
      }
    }
  });
}

async function init() {
  syncTickUI();
  bindEvents();

  try {
    assets = await loadStudioAssets();
    loadingOverlay.classList.add('hidden');
    drawCurrent();
    rafId = requestAnimationFrame(tickPlayback);
  } catch (err) {
    loadingOverlay.innerHTML = `<p style="color:#ff9b9b">Error loading assets: ${err.message}</p>`;
  }
}

window.addEventListener('beforeunload', () => {
  if (rafId) cancelAnimationFrame(rafId);
});

init();
