/**
 * عالم أسماء — رحلة الـ 19
 * js/audio.js — محرك الصوت والتسجيل الصوتي المضغوط (بحد أقصى 60 ثانية لباقة Firebase Spark)
 * يدعم: MediaRecorder (webm/opus ثم mp4 لـ Safari)، مؤشر موجات صوتية حي، التحقق من ملفات الصوت المرفوعة، وكتم الصوت العام
 */

import { CELEBRATION_MUSIC_CONFIG, SPARK_LIMITS } from './config.js';

const MAX_DURATION_SEC = SPARK_LIMITS.maxVoiceDurationSec || 40;
const MAX_UPLOAD_BYTES = SPARK_LIMITS.maxVoiceDataUrlBytes ? Math.floor((SPARK_LIMITS.maxVoiceDataUrlBytes * 3) / 4) : 640 * 1024;
const TARGET_BITRATE_BPS = SPARK_LIMITS.voiceBitrateBps || 20000;

let isMutedGlobal = false;
let sfxMuted = false;
let voiceDuckingActive = false;
let bgMusicVolume = Math.min(1, Math.max(0, Number(CELEBRATION_MUSIC_CONFIG.defaultVolume ?? 0.42)));
let bgPausedForVoice = false;
let bgMusicListeners = new Set();
let audioCtx = null;

// حالة إيقاع الرقص الجماعي/الثنائي
let danceBeatTimerId = 0;
let danceBeatStep = 0;
let currentDanceBeatId = '';

// حالة موسيقى قاعة الاحتفال (MP3 خارجي أو لحن Web Audio API Fallback تلقائي)
let hallMusicRequested = false;
let hallMusicPlaying = false;
let hallAudioEl = null;
let hallAudioFailed = false;
let synthLoopTimerId = 0;
let synthStepIndex = 0;
let synthMasterGain = null;
let autoplayUnlockBound = false;

export function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

function getEffectiveMusicGain() {
  if (isMutedGlobal || bgPausedForVoice) return 0;
  return voiceDuckingActive ? bgMusicVolume * 0.18 : bgMusicVolume;
}

function applyMusicVolume() {
  const eff = getEffectiveMusicGain();
  if (hallAudioEl) {
    hallAudioEl.volume = eff;
  }
  if (synthMasterGain && audioCtx) {
    try {
      synthMasterGain.gain.setTargetAtTime(eff * 0.22, audioCtx.currentTime, 0.08);
    } catch {
      synthMasterGain.gain.value = eff * 0.22;
    }
  }
}

export function setMuted(muted) {
  isMutedGlobal = Boolean(muted);
  applyMusicVolume();
  if (!isMutedGlobal && hallMusicRequested) {
    resumeHallMusicInternal();
  }
}

export function isMuted() {
  return isMutedGlobal;
}

export function setSfxMuted(muted) {
  sfxMuted = Boolean(muted);
}

export function isSfxMuted() {
  return sfxMuted;
}

export function setVoiceDucking(active) {
  const next = Boolean(active);
  if (voiceDuckingActive === next) return;
  voiceDuckingActive = next;
  applyMusicVolume();
}

export function isVoiceDucking() {
  return voiceDuckingActive;
}

function canPlaySfx() {
  return !isMutedGlobal && !sfxMuted;
}

export function setMusicVolume(volume) {
  const v = Number(volume);
  if (!Number.isFinite(v)) return bgMusicVolume;
  bgMusicVolume = Math.min(1, Math.max(0, v));
  if (bgMusicVolume > 0 && isMutedGlobal) {
    isMutedGlobal = false;
  }
  applyMusicVolume();
  if (hallMusicRequested && !isMutedGlobal) {
    resumeHallMusicInternal();
  }
  return bgMusicVolume;
}

export function getMusicVolume() {
  return bgMusicVolume;
}

export function onBgMusicDuckChange(cb) {
  bgMusicListeners.add(cb);
  return () => bgMusicListeners.delete(cb);
}

export function pauseBgMusicForVoice() {
  bgPausedForVoice = true;
  applyMusicVolume();
  for (const cb of bgMusicListeners) cb(true);
}

export function resumeBgMusicAfterVoice() {
  bgPausedForVoice = false;
  applyMusicVolume();
  for (const cb of bgMusicListeners) cb(false);
}

export function isBgMusicPausedForVoice() {
  return bgPausedForVoice;
}

// ==================== موسيقى عيد الميلاد لقاعة الاحتفال (MP3 + Web Audio Fallback) ====================
// مقطوعة صندوق موسيقى دافئة واحتفالية متكررة (Happy Birthday waltz feel + soft bass/chords)
const BIRTHDAY_BOX_STEPS = [
  // [melodyHz, bassHz, durationMs]
  [392.0, 261.63, 280], [392.0, 0, 180], [440.0, 329.63, 460], [392.0, 0, 440],
  [523.25, 349.23, 460], [493.88, 392.0, 760], [0, 0, 180],
  [392.0, 261.63, 280], [392.0, 0, 180], [440.0, 329.63, 460], [392.0, 0, 440],
  [587.33, 392.0, 460], [523.25, 261.63, 760], [0, 0, 180],
  [392.0, 261.63, 280], [392.0, 0, 180], [783.99, 329.63, 460], [659.25, 0, 440],
  [523.25, 349.23, 460], [493.88, 392.0, 440], [440.0, 349.23, 620], [0, 0, 140],
  [698.46, 349.23, 280], [698.46, 0, 180], [659.25, 261.63, 460], [523.25, 0, 440],
  [587.33, 392.0, 460], [523.25, 261.63, 980], [0, 0, 620],
];

function ensureSynthMasterGain() {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (!synthMasterGain) {
    synthMasterGain = ctx.createGain();
    synthMasterGain.gain.value = getEffectiveMusicGain() * 0.22;
    synthMasterGain.connect(ctx.destination);
  }
  return synthMasterGain;
}

function playSynthBell(freq, durationSec, volumeScale = 1, type = 'triangle') {
  if (!freq || isMutedGlobal || bgPausedForVoice) return;
  const ctx = getAudioContext();
  const master = ensureSynthMasterGain();
  if (!ctx || !master || ctx.state !== 'running') return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, now);

  const overGain = ctx.createGain();
  overGain.gain.value = 0.22;

  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(0.45 * volumeScale, now + 0.02);
  env.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.22, durationSec * 1.45));

  osc.connect(env);
  overtone.connect(overGain);
  overGain.connect(env);
  env.connect(master);

  osc.start(now);
  overtone.start(now);
  const endT = now + Math.max(0.25, durationSec * 1.5);
  osc.stop(endT);
  overtone.stop(endT);
}

function stopSynthLoop() {
  if (synthLoopTimerId) {
    clearTimeout(synthLoopTimerId);
    synthLoopTimerId = 0;
  }
}

function stepSynthLoop() {
  if (!hallMusicRequested) {
    stopSynthLoop();
    hallMusicPlaying = false;
    return;
  }
  const [melody, bass, durMs] = BIRTHDAY_BOX_STEPS[synthStepIndex % BIRTHDAY_BOX_STEPS.length];
  synthStepIndex = (synthStepIndex + 1) % BIRTHDAY_BOX_STEPS.length;

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'running' && !isMutedGlobal && !bgPausedForVoice) {
    if (melody > 0) playSynthBell(melody, durMs / 1000, 1.0, 'triangle');
    if (bass > 0) playSynthBell(bass, (durMs * 1.8) / 1000, 0.42, 'sine');
  }

  synthLoopTimerId = window.setTimeout(stepSynthLoop, durMs);
}

function startSynthLoop() {
  stopSynthLoop();
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  ensureSynthMasterGain();
  applyMusicVolume();
  hallMusicPlaying = true;
  stepSynthLoop();
}

function resumeHallMusicInternal() {
  if (!hallMusicRequested) return;
  const url = String(CELEBRATION_MUSIC_CONFIG.url || '').trim();
  if (url && !hallAudioFailed) {
    if (!hallAudioEl) {
      hallAudioEl = new Audio(url);
      hallAudioEl.loop = true;
      hallAudioEl.preload = 'auto';
      hallAudioEl.setAttribute('playsinline', '');
      hallAudioEl.setAttribute('webkit-playsinline', '');
      hallAudioEl.addEventListener('error', () => {
        hallAudioFailed = true;
        hallAudioEl = null;
        if (hallMusicRequested) startSynthLoop();
      });
    }
    applyMusicVolume();
    hallAudioEl
      .play()
      .then(() => {
        hallMusicPlaying = true;
        stopSynthLoop();
      })
      .catch(() => {
        // احترام سياسة Autoplay: نحاول عبر Web Audio أو ننتظر أول لمسة للمستخدم
        startSynthLoop();
      });
    return;
  }

  startSynthLoop();
}

export function startHallMusic() {
  hallMusicRequested = true;
  unlockAudioOnFirstGesture();
  resumeHallMusicInternal();
}

export function stopHallMusic() {
  hallMusicRequested = false;
  hallMusicPlaying = false;
  stopSynthLoop();
  if (hallAudioEl) {
    try {
      hallAudioEl.pause();
      hallAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
}

export function isHallMusicPlaying() {
  return hallMusicPlaying && hallMusicRequested && !isMutedGlobal;
}

/**
 * فتح قفل الصوت تلقائياً بعد أول لمسة/ضغطة للمستخدم (iOS Safari / Chrome Autoplay)
 */
export function unlockAudioOnFirstGesture() {
  if (autoplayUnlockBound || typeof window === 'undefined') return;
  autoplayUnlockBound = true;
  let silentPrimed = false;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      // تهيئة صامتة لمرة واحدة لضمان فتح قناة الصوت على iOS Safari
      if (!silentPrimed) {
        try {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
          silentPrimed = true;
        } catch {
          // ignore
        }
      }
    }
    if (hallMusicRequested && !isMutedGlobal) {
      if (hallAudioEl && hallAudioEl.paused && !hallAudioFailed) {
        hallAudioEl.play().catch(() => {});
      }
      if (!synthLoopTimerId && (!hallAudioEl || hallAudioFailed)) {
        startSynthLoop();
      }
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

/**
 * نغمة لطيفة قصيرة عند حفظ صورة أو رسالة أو فتح باب (Web Audio Procedural)
 */
export function playChime(type = 'success') {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const notes =
      type === 'open'
        ? [523.25, 659.25, 783.99, 1046.5]
        : type === 'warning'
          ? [392, 349.23]
          : [523.25, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.3);
    });
  } catch {
    // ignore audio autoplay restrictions
  }
}

/**
 * نغمة دافئة ذهبية عند إضاءة شمعة صديق لأول مرة على التورتة
 */
export function playCandleLitChime() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.085, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  } catch {
    // ignore autoplay restrictions
  }
}

/**
 * صوت نفخة خفيفة ناعمة عند انطفاء كل شمعة
 */
export function playCandlePuffSound() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const sampleCount = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // ignore
  }
}

/**
 * صوت خشخشة ورمي النرد ثلاثي الأبعاد
 */
export function playDiceRollSound() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const taps = [0, 0.08, 0.16, 0.27, 0.39, 0.54, 0.68];
    taps.forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const pitch = 210 + Math.random() * 140 + idx * 14;
      osc.frequency.setValueAtTime(pitch, now + delay);
      osc.frequency.exponentialRampToValueAtTime(95, now + delay + 0.045);

      gain.gain.setValueAtTime(0.095 * (1 - idx * 0.08), now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.06);
    });
  } catch {
    // ignore
  }
}

/**
 * نقرة لطيفة عند تحرّك قطعة اللودو
 */
export function playPawnStepSound() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.06);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // ignore
  }
}

/**
 * صوت احتفالي درامي عند أكل قطعة الخصم
 */
export function playCaptureSound() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    [523.25, 659.25, 392.0, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.095, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  } catch {
    // ignore
  }
}

/**
 * نغمة تتويج الفائزين في نهاية جيم اللودو
 */
export function playVictoryFanfare() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.68];
    seq.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + times[i];
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.09, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === seq.length - 1 ? 0.65 : 0.22));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  } catch {
    // ignore
  }
}

/**
 * نغمة عيد الميلاد الاحتفالية الدافئة لحظة ذروة نفخ التورتة
 */
export function playBirthdayFanfare() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    // Happy Birthday melody (simplified warm box-music timbre)
    const melody = [
      [392.0, 0.24], [392.0, 0.16], [440.0, 0.42], [392.0, 0.42], [523.25, 0.42], [493.88, 0.72],
      [392.0, 0.24], [392.0, 0.16], [440.0, 0.42], [392.0, 0.42], [587.33, 0.42], [523.25, 0.72],
      [392.0, 0.24], [392.0, 0.16], [783.99, 0.42], [659.25, 0.42], [523.25, 0.42], [493.88, 0.42], [440.0, 0.56],
      [698.46, 0.24], [698.46, 0.16], [659.25, 0.42], [523.25, 0.42], [587.33, 0.42], [523.25, 0.92],
    ];
    let t = now + 0.08;
    for (const [freq, dur] of melody) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.075, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.04);
      t += dur * 0.92;
    }
  } catch {
    // ignore
  }
}

/**
 * رنين ذهبي متصاعد عند انفتاح الباب المزدوج لقاعة الاحتفال
 */
export function playDoorOpenShimmer() {
  if (!canPlaySfx()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.94);
    });
  } catch {
    // ignore
  }
}

/**
 * كاشف نفخ حقيقي عبر الميكروفون (تحليل طاقة الترددات المنخفضة/المتوسطة المستمرة ~0.4 ثانية)
 */
export function createMicBlowDetector(callbacks = {}) {
  const {
    onLevel = () => {},
    onBlowDetected = () => {},
    onError = () => {},
  } = callbacks;

  let stream = null;
  let source = null;
  let analyser = null;
  let data = null;
  let rafId = 0;
  let active = false;
  let blowAccumMs = 0;
  let lastFrameMs = 0;
  let triggered = false;

  const BLOW_THRESHOLD = 0.34; // عتبة حساسة ومريحة للنفخ على الموبايل واللاب
  const HOLD_DURATION_MS = 400; // ~0.4 ثانية نفخ مستمر

  function cleanup() {
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (source) {
      try { source.disconnect(); } catch { /* ignore */ }
      source = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    analyser = null;
    data = null;
  }

  function tick(ts) {
    if (!active || !analyser || !data) return;
    const dtMs = Math.min(80, Math.max(8, ts - (lastFrameMs || ts)));
    lastFrameMs = ts;

    analyser.getByteFrequencyData(data);

    // تجميع طاقة الترددات المنخفضة والمتوسطة (هواء النفخ)
    let sum = 0;
    const startBin = 1;
    const endBin = Math.min(data.length, 26);
    for (let i = startBin; i < endBin; i++) {
      sum += data[i];
    }
    const avgNorm = Math.min(1, sum / ((endBin - startBin) * 195));
    onLevel(avgNorm);

    if (avgNorm >= BLOW_THRESHOLD) {
      blowAccumMs += dtMs;
      if (blowAccumMs >= HOLD_DURATION_MS && !triggered) {
        triggered = true;
        cleanup();
        onBlowDetected();
        return;
      }
    } else {
      blowAccumMs = Math.max(0, blowAccumMs - dtMs * 0.7);
    }

    rafId = requestAnimationFrame(tick);
  }

  async function start() {
    if (active) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError('متصفحك لا يدعم تحليل نفخ المايك. يمكنك استخدام زر «اطفئ الشموع بالضغط».');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        onError('تم رفض إذن الميكروفون. استخدمي زر «اطفئ الشموع بالضغط» في الأسفل.');
      } else {
        onError('تعذّر تشغيل الميكروفون على هذا الجهاز. يمكنك الإطفاء بالضغط.');
      }
      return;
    }

    try {
      const ctx = getAudioContext();
      if (!ctx) throw new Error('AudioContext unavailable');
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      data = new Uint8Array(analyser.frequencyBinCount);
      source.connect(analyser);

      active = true;
      triggered = false;
      blowAccumMs = 0;
      lastFrameMs = performance.now();
      rafId = requestAnimationFrame(tick);
    } catch {
      cleanup();
      onError('تعذّر تحليل الصوت حالياً. استخدمي زر «اطفئ الشموع بالضغط».');
    }
  }

  return {
    start,
    stop: cleanup,
    dispose: cleanup,
    isActive: () => active,
  };
}

/**
 * اختيار أفضل صيغة صوتية مضغوطة متوافقة مع المتصفح (بما فيها Safari iOS)
 */
export function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

/**
 * تحويل Blob إلى DataURL لتخزينه بسهولة في وضع Mock (IndexedDB)
 */
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذّر قراءة البيانات الصوتية.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * فحص ملف صوتي جاهز (المدة <= 60 ثانية والحجم <= 1MB)
 */
export function validateAudioFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('لم يتم اختيار أي ملف صوتي.'));
      return;
    }
    if (!file.type.startsWith('audio/')) {
      reject(new Error('يرجى اختيار ملف صوتي صالح (MP3 / M4A / WebM / WAV).'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(new Error(`حجم الملف الصوتي كبير (الحد الموصى به ~${Math.round(MAX_UPLOAD_BYTES / 1024)}KB ليُحفظ مجاناً في Firestore). يرجى اختيار تسجيل أقصر أو مضغوط.`));
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.setAttribute('playsinline', '');
    probe.setAttribute('webkit-playsinline', '');

    const cleanup = () => {
      probe.removeEventListener('loadedmetadata', onMeta);
      probe.removeEventListener('error', onErr);
      URL.revokeObjectURL(url);
    };

    const onMeta = () => {
      const dur = probe.duration;
      cleanup();
      if (!Number.isFinite(dur) || dur <= 0) {
        resolve({ durationSec: 0 });
        return;
      }
      if (dur > MAX_DURATION_SEC + 0.5) {
        reject(new Error(`مدة الملف (${Math.ceil(dur)} ثانية) تتجاوز الحد الأقصى ${MAX_DURATION_SEC} ثانية.`));
        return;
      }
      resolve({ durationSec: Math.min(MAX_DURATION_SEC, Math.round(dur)) });
    };

    const onErr = () => {
      cleanup();
      reject(new Error('تعذّر التحقق من مدة الملف الصوتي.'));
    };

    probe.addEventListener('loadedmetadata', onMeta);
    probe.addEventListener('error', onErr);
    probe.src = url;
  });
}

/**
 * مُسجّل صوتي متكامل مع عدّاد 60 ثانية ومؤشر موجات صوتية حي
 */
export function createVoiceRecorder(callbacks = {}) {
  const {
    onTick = () => {},
    onLevelData = () => {},
    onStop = () => {},
    onError = () => {},
  } = callbacks;

  let mediaStream = null;
  let mediaRecorder = null;
  let chunks = [];
  let timerId = null;
  let rafId = null;
  let analyser = null;
  let dataArray = null;
  let sourceNode = null;
  let startedAtMs = 0;
  let recording = false;

  function stopTracksAndGraph() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (sourceNode) {
      try { sourceNode.disconnect(); } catch { /* ignore */ }
      sourceNode = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    analyser = null;
    dataArray = null;
  }

  function pumpWaveform() {
    if (!recording || !analyser || !dataArray) return;
    analyser.getByteFrequencyData(dataArray);
    onLevelData(dataArray);
    rafId = requestAnimationFrame(pumpWaveform);
  }

  async function start() {
    if (recording) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError('متصفحك الحالي لا يدعم التسجيل المباشر من المايك. يمكنك رفع ملف صوتي جاهز بدلاً من ذلك.');
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        onError('تم رفض إذن الميكروفون. اسمح للمتصفح بالوصول إلى المايك من إعدادات الموقع أو ارفع ملفاً صوتياً جاهزاً.');
      } else if (err?.name === 'NotFoundError') {
        onError('لم يُعثر على ميكروفون متصل بجهازك. يمكنك رفع ملف صوتي جاهز (≤ 60 ثانية).');
      } else {
        onError('تعذّر تشغيل الميكروفون حالياً. حاول مرة أخرى أو ارفع ملفاً صوتياً.');
      }
      return;
    }

    const mimeType = pickSupportedAudioMime();
    const recOpts = mimeType
      ? { mimeType, audioBitsPerSecond: TARGET_BITRATE_BPS }
      : { audioBitsPerSecond: TARGET_BITRATE_BPS };

    try {
      mediaRecorder = new MediaRecorder(mediaStream, recOpts);
    } catch {
      try {
        mediaRecorder = mimeType
          ? new MediaRecorder(mediaStream, { mimeType })
          : new MediaRecorder(mediaStream);
      } catch {
        mediaRecorder = new MediaRecorder(mediaStream);
      }
    }

    chunks = [];
    recording = true;
    startedAtMs = performance.now();

    // ربط محلّل الموجات الصوتية الحي
    try {
      const ctx = getAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        sourceNode = ctx.createMediaStreamSource(mediaStream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        sourceNode.connect(analyser);
        pumpWaveform();
      }
    } catch {
      // يكفي التسجيل حتى لو تعذّر رسم الموجات
    }

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const elapsedSec = Math.min(
        MAX_DURATION_SEC,
        Math.max(1, Math.round((performance.now() - startedAtMs) / 1000))
      );
      const finalMime = mediaRecorder?.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunks, { type: finalMime });
      recording = false;
      stopTracksAndGraph();
      onStop({ blob, mimeType: finalMime, durationSec: elapsedSec });
    };

    mediaRecorder.start(250);
    onTick(0, MAX_DURATION_SEC);

    timerId = window.setInterval(() => {
      const elapsedSec = (performance.now() - startedAtMs) / 1000;
      onTick(Math.min(MAX_DURATION_SEC, Math.floor(elapsedSec)), MAX_DURATION_SEC);
      if (elapsedSec >= MAX_DURATION_SEC) {
        stop();
      }
    }, 250);
  }

  function stop() {
    if (!recording || !mediaRecorder) return;
    if (mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    } else {
      recording = false;
      stopTracksAndGraph();
    }
  }

  function dispose() {
    if (recording) stop();
    else stopTracksAndGraph();
  }

  return {
    start,
    stop,
    isRecording: () => recording,
    dispose,
    maxDurationSec: MAX_DURATION_SEC,
  };
}

// ==================== إيقاع خفيف للرقص الجماعي والثنائي (Web Audio API) ====================
const DANCE_BEAT_PATTERNS = {
  dance_shaabi: {
    stepMs: 140,
    kick:  [1, 0, 0, 0, 1, 0, 0, 0],
    clap:  [0, 0, 1, 0, 0, 1, 1, 0],
    hat:   [1, 0, 1, 1, 1, 0, 1, 1],
    bass:  [146.8, 0, 0, 164.8, 146.8, 0, 196.0, 0],
  },
  dance_pop: {
    stepMs: 132,
    kick:  [1, 0, 0, 0, 1, 0, 0, 0],
    clap:  [0, 0, 1, 0, 0, 0, 1, 0],
    hat:   [1, 1, 1, 1, 1, 1, 1, 1],
    bass:  [130.8, 0, 164.8, 0, 146.8, 0, 196.0, 0],
  },
  dance_hiphop: {
    stepMs: 165,
    kick:  [1, 0, 0, 1, 0, 0, 1, 0],
    clap:  [0, 0, 1, 0, 0, 0, 1, 0],
    hat:   [1, 0, 1, 0, 1, 1, 1, 0],
    bass:  [110.0, 0, 0, 110.0, 0, 130.8, 98.0, 0],
  },
  duo_dance: {
    stepMs: 175,
    kick:  [1, 0, 0, 0, 1, 0, 0, 0],
    clap:  [0, 0, 1, 0, 0, 0, 1, 0],
    hat:   [1, 0, 1, 0, 1, 0, 1, 0],
    bass:  [196.0, 0, 246.9, 0, 220.0, 0, 261.6, 0],
  },
};

function playBeatPerc(type, gainScale = 1) {
  if (!canPlaySfx() || bgPausedForVoice) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  const duck = voiceDuckingActive ? 0.2 : 1;
  const now = ctx.currentTime;

  if (type === 'kick') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    g.gain.setValueAtTime(0.08 * gainScale * duck, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } else if (type === 'clap') {
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.045 * gainScale * duck, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  } else if (type === 'hat') {
    const len = Math.floor(ctx.sampleRate * 0.025);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 5200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.018 * gainScale * duck, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  }
}

export function stopDanceBeat() {
  if (danceBeatTimerId) {
    clearTimeout(danceBeatTimerId);
    danceBeatTimerId = 0;
  }
  currentDanceBeatId = '';
}

export function startDanceBeat(danceId = 'dance_shaabi') {
  const pat = DANCE_BEAT_PATTERNS[danceId] || DANCE_BEAT_PATTERNS.dance_shaabi;
  if (currentDanceBeatId === danceId && danceBeatTimerId) return;
  stopDanceBeat();
  currentDanceBeatId = danceId;
  danceBeatStep = 0;
  unlockAudioOnFirstGesture();

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const tick = () => {
    if (!currentDanceBeatId) return;
    const idx = danceBeatStep % 8;
    danceBeatStep += 1;

    if (canPlaySfx() && !bgPausedForVoice && ctx && ctx.state === 'running') {
      if (pat.kick[idx]) playBeatPerc('kick', 0.9);
      if (pat.clap[idx]) playBeatPerc('clap', 0.85);
      if (pat.hat[idx]) playBeatPerc('hat', 0.8);
      const bFreq = pat.bass[idx];
      if (bFreq > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const duck = voiceDuckingActive ? 0.2 : 1;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, ctx.currentTime);
        g.gain.setValueAtTime(0.045 * duck, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      }
    }
    danceBeatTimerId = window.setTimeout(tick, pat.stepMs);
  };
  tick();
}

