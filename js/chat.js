/**
 * عالم أسماء — رحلة الـ 19
 * js/chat.js — نظام الدردشة العالمية اللحظية عبر Firebase Realtime Database (`chat/global`)
 * - يعمل في كل مناطق القصر والغرف والممر وقاعة الاحتفال ولعبة اللودو
 * - بدون أي BroadcastChannel أو وضع محلي تجريبي
 * - حد أقصى 160 حرفاً للرسالة ومهلة 1.5 ثانية بين الإرسالات
 */

import { QUICK_EMOJIS } from './config.js';
import { formatFirebaseError, getFirebaseInternals } from './firebase.js';

export { QUICK_EMOJIS };

const COOLDOWN_MS = 1500;
const MAX_MESSAGE_LEN = 160;
const MAX_MESSAGES = 60;

export function createChatManager(options = {}) {
  const {
    onMessage = () => {},
    onError = () => {},
  } = options;

  let localUser = null;
  let localProfile = null;
  let lastSendMs = 0;
  let started = false;

  let rtdbChatRef = null;
  let rtdbHandler = null;

  const messages = [];
  const seenIds = new Set();

  function ingestMessage(msg) {
    if (!msg || !msg.id || seenIds.has(msg.id)) return;
    seenIds.add(msg.id);
    if (seenIds.size > 200) {
      const oldest = seenIds.values().next().value;
      if (oldest) seenIds.delete(oldest);
    }

    messages.push(msg);
    while (messages.length > MAX_MESSAGES) messages.shift();
    onMessage(msg, messages);
  }

  function updateLocalProfile(profile) {
    if (profile) localProfile = profile;
  }

  function start(user, profile) {
    if (!user || !profile) return;
    localUser = user;
    localProfile = profile;
    if (started) return;
    started = true;

    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.onChildAdded) {
      const msg = 'خدمة Realtime Database غير متاحة للدردشة العالمية حالياً.';
      console.error('[Chat RTDB]', msg);
      onError(msg);
      return;
    }

    const { ref, onChildAdded, query, limitToLast } = fbInfo.modules.rtdbMod;
    rtdbChatRef = query
      ? query(ref(fbInfo.rtdb, 'chat/global'), limitToLast(MAX_MESSAGES))
      : ref(fbInfo.rtdb, 'chat/global');

    rtdbHandler = (snap) => {
      const val = snap?.val?.();
      if (val) ingestMessage({ id: snap.key || val.id, ...val });
    };
    onChildAdded(rtdbChatRef, rtdbHandler, (err) => {
      console.error('[Chat RTDB] listener error:', err);
      onError(formatFirebaseError(err, 'تعذّرت قراءة رسائل الدردشة العالمية'));
    });
  }

  function stop() {
    started = false;
    if (rtdbChatRef && rtdbHandler) {
      try {
        const fbInfo = getFirebaseInternals();
        fbInfo.modules?.rtdbMod?.off?.(rtdbChatRef, 'child_added', rtdbHandler);
      } catch {
        // ignore
      }
    }
    rtdbChatRef = null;
    rtdbHandler = null;
  }

  function sendMessage(rawText, kind = 'text') {
    if (!localUser || !localProfile) {
      return { ok: false, reason: 'سجّل الدخول بحساب Google أولاً.' };
    }
    const text = String(rawText || '').trim().slice(0, MAX_MESSAGE_LEN);
    if (!text) return { ok: false, reason: 'اكتب رسالة قصيرة أولاً.' };

    const now = Date.now();
    if (now - lastSendMs < COOLDOWN_MS) {
      return { ok: false, reason: 'انتظر لحظة قبل إرسال رسالة أخرى.' };
    }
    lastSendMs = now;

    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.push) {
      return { ok: false, reason: 'خدمة الدردشة غير متصلة بالسيرفر.' };
    }

    const { ref, push, set, serverTimestamp } = fbInfo.modules.rtdbMod;
    const msgRef = push(ref(fbInfo.rtdb, 'chat/global'));
    const id = msgRef.key || `${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      uid: localUser.uid,
      senderName: String(localProfile.displayName || localUser.displayName || 'صديق').slice(0, 24),
      senderColor: localProfile.avatarColor || '#2c7a7b',
      role: localProfile.role || localUser.role || 'visitor',
      characterType: localProfile.characterType || 'male',
      outfitStyle: localProfile.outfitStyle || '',
      text,
      kind, // 'emoji' | 'text'
      createdAt: serverTimestamp ? serverTimestamp() : now,
    };

    ingestMessage({ id, ...payload, createdAt: now });
    set(msgRef, payload).catch((err) => {
      console.error('[Chat RTDB] send error:', err);
      onError(formatFirebaseError(err, 'تعذّر إرسال الرسالة'));
    });

    return { ok: true, payload: { id, ...payload } };
  }

  function sendEmoji(emoji) {
    return sendMessage(emoji, 'emoji');
  }

  return {
    start,
    stop,
    updateLocalProfile,
    sendMessage,
    sendEmoji,
    getMessages: () => messages.slice(),
    dispose: stop,
  };
}
