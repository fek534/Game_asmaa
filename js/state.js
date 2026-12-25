/**
 * عالم أسماء — رحلة الـ 19
 * js/state.js — حالة التطبيق الموحدة ومنطق حساب التوقيت المحمي من السيرفر فقط
 * ملاحظة: تم حذف وضع المعاينة الزمنية وأوضاع الإدارة تماماً. التوقيت مصدره Firebase RTDB فقط.
 */

import { YEAR_DOORS } from './config.js';

const initialState = {
  // وضع التشغيل الحقيقي دائماً
  backendMode: 'firebase',
  authReady: false,
  connectionStatus: 'connecting', // 'connecting' | 'connected' | 'error'
  connectionError: '',
  authError: '',

  // بيانات المستخدم الحالي (لا يدخل اللعبة إلا بعد تحقق Google OAuth)
  user: null, // { uid, email, displayName, photoURL, role }
  profile: null, // { uid, displayName, role, characterType, outfitStyle, avatarStyle, avatarColor, avatarPhoto, onboardingDone }
  asmaaOwnerUid: '',

  // خطوات الإعداد بعد تسجيل الدخول
  needsRoleSelect: false,
  needsCharacterSelect: false,
  needsOnboarding: false, // للتوافق مع فحوصات العرض (true أثناء اختيار الدور أو الشخصية)

  // التنقل والصوت
  currentZone: 'lobby', // lobby | memoryWing | visitorRoom | friendRoom | corridor | hall
  activeDockTab: 'doors',
  dockCollapsed: true,
  isMuted: false, // كتم الموسيقى والمؤثرات فقط (مستقل تماماً عن أصوات اللاعبين والمايك)
  sfxMuted: false,
  musicVolume: 0.42,

  // وضع التصوير الجماعي
  photoMode: false,

  // عجلة الحركات
  emoteWheelOpen: false,
  currentStance: 'idle', // idle | crouch | sit | prone
  activeEmoteId: '',
  activeEmoteStartAt: 0,
  activeGroupDance: null, // { danceId, hostUid, hostName, zone, startedAt }

  // حالة المايك والدردشة الصوتية P2P
  micMuted: true,
  micAvailable: true,
  voiceSpeakerMuted: false,
  voiceMode: 'proximity', // 'proximity' | 'global'
  voiceStatusText: '',
  speakingUids: {}, // { [uid]: true }

  // نظام التوقيت المحمي من التلاعب (Server Time Anti-Cheat فقط)
  serverOffsetMs: 0,
  serverAnchorMs: Date.now(),
  perfAnchorMs: typeof performance !== 'undefined' ? performance.now() : 0,
  serverTimeSynced: false,
  timeSource: 'connecting', // 'rtdb' | 'firestore' | 'connecting' | 'error'

  // لقطة حالة الأبواب المحسوبة لحظياً
  doorsSnapshot: [],
  effectiveNowMs: Date.now(),

  // حالة ممر الأصحاب وقفل قاعة الاحتفال الصارم لأسماء
  corridorRoomCount: 0,
  visitedRoomCount: 0,
  candlesBlown: false,
  cakeClimaxPlaying: false,

  // حالة الأونلاين اللحظي
  onlineCount: 0,
  onlinePlayers: [], // [{ uid, displayName, role, zone, x, y, z, characterType, outfitStyle, avatarColor }]
  multiplayerMode: 'online', // 'online' | 'offline' | 'error'
};

let state = { ...initialState };
const listeners = new Set();

function nowPerf() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * إرجاع الوقت الفعلي المعتمد من مرساة سيرفر Firebase + فرق performance.now()
 * تغيير ساعة الموبايل أو الكمبيوتر لا يؤثر على فتح الأبواب أو مزامنة الرقصات نهائياً.
 */
export function getEffectiveNowMs(snapshot = state) {
  const elapsedSinceSync = Math.max(0, nowPerf() - snapshot.perfAnchorMs);
  return snapshot.serverAnchorMs + elapsedSinceSync;
}

export function splitDurationMs(ms) {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { days, hours, minutes, seconds };
}

export function formatCountdown(ms) {
  const { days, hours, minutes, seconds } = splitDurationMs(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${days} : ${pad(hours)} : ${pad(minutes)} : ${pad(seconds)}`;
}

export function formatCairoDateTime(ms) {
  try {
    const dtf = new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return dtf.format(new Date(ms));
  } catch {
    const cairoDate = new Date(ms + 2 * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(cairoDate.getUTCHours())}:${pad(cairoDate.getUTCMinutes())}:${pad(cairoDate.getUTCSeconds())}`;
  }
}

export function formatCairoFullDate(ms) {
  try {
    const dtf = new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return dtf.format(new Date(ms));
  } catch {
    const cairoDate = new Date(ms + 2 * 3600 * 1000);
    return `${cairoDate.getUTCDate()}/${cairoDate.getUTCMonth() + 1}/${cairoDate.getUTCFullYear()}`;
  }
}

export function computeDoorsSnapshot(nowMs) {
  return YEAR_DOORS.map((door) => {
    if (nowMs < door.openAtMs) {
      const remainingMs = door.openAtMs - nowMs;
      return {
        ...door,
        status: 'locked',
        isMemoryWing: false,
        remainingMs,
        closesInMs: 0,
        countdownParts: splitDurationMs(remainingMs),
        countdownText: formatCountdown(remainingMs),
      };
    }

    if (nowMs < door.archiveAtMs) {
      const closesInMs = door.archiveAtMs - nowMs;
      return {
        ...door,
        status: 'open',
        isMemoryWing: false,
        remainingMs: 0,
        closesInMs,
        countdownParts: splitDurationMs(closesInMs),
        countdownText: formatCountdown(closesInMs),
      };
    }

    return {
      ...door,
      status: 'archived',
      isMemoryWing: true,
      remainingMs: 0,
      closesInMs: 0,
      countdownParts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
      countdownText: '0 : 00 : 00 : 00',
    };
  });
}

function emit() {
  for (const listener of listeners) {
    try {
      listener(state);
    } catch (err) {
      console.error('State listener error:', err);
    }
  }
}

export function getState() {
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setState(patch, { silent = false } = {}) {
  const next = { ...state, ...patch };
  next.needsOnboarding = Boolean(next.needsRoleSelect || next.needsCharacterSelect);
  state = next;
  const effectiveNow = getEffectiveNowMs(state);
  state.effectiveNowMs = effectiveNow;
  state.doorsSnapshot = computeDoorsSnapshot(effectiveNow);
  if (!silent) emit();
  return state;
}

export function setServerTimeAnchor(serverNowMs, source = 'rtdb', synced = true) {
  const perfNow = nowPerf();
  const offset = Math.round(serverNowMs - Date.now());
  setState({
    serverAnchorMs: serverNowMs,
    perfAnchorMs: perfNow,
    serverOffsetMs: offset,
    serverTimeSynced: synced,
    timeSource: source,
  });
}

export function tickClock() {
  const effectiveNow = getEffectiveNowMs(state);
  state = {
    ...state,
    effectiveNowMs: effectiveNow,
    doorsSnapshot: computeDoorsSnapshot(effectiveNow),
  };
  emit();
}

export function getMemoryWingDoors(snapshot = state) {
  return snapshot.doorsSnapshot.filter((d) => d.status === 'archived');
}

export function getRemainingCandlesCount(snapshot = state) {
  const total = Math.max(0, Number(snapshot.corridorRoomCount || 0));
  const visited = Math.max(0, Number(snapshot.visitedRoomCount || 0));
  return Math.max(0, total - visited);
}

export function allCandlesLit(snapshot = state) {
  const total = Number(snapshot.corridorRoomCount || 0);
  const visited = Number(snapshot.visitedRoomCount || 0);
  return total > 0 && visited >= total;
}

export function isHallUnlocked(snapshot = state) {
  if (!snapshot.user) return false;
  if (snapshot.user.role === 'asmaa') {
    return allCandlesLit(snapshot) && Boolean(snapshot.candlesBlown);
  }
  return true;
}

export function getTimeSourceLabel(snapshot = state) {
  if (snapshot.connectionStatus === 'error' || snapshot.timeSource === 'error') {
    return 'خطأ اتصال';
  }
  if (snapshot.connectionStatus === 'connected') {
    return 'متصل بالسيرفر';
  }
  return 'جاري الاتصال...';
}

state.effectiveNowMs = getEffectiveNowMs(state);
state.doorsSnapshot = computeDoorsSnapshot(state.effectiveNowMs);
