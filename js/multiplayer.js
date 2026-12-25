/**
 * عالم أسماء — رحلة الـ 19
 * js/multiplayer.js — مزامنة أونلاين لحظية بين الأجهزة والشبكات عبر Firebase Realtime Database فقط
 * - المسارات:
 *   • `presence/{uid}` مع `lastSeen: serverTimestamp()` و`onDisconnect().remove()`
 *   • `groupDance/active` لمزامنة الرقصات الجماعية بتوقيت السيرفر الموحّد `(serverNow - startedAt)`
 * - بدون أي BroadcastChannel أو وضع محلي تجريبي
 * - يدعم الشخصيات المتعددة، الـ stances، الـ emotes، الرقص الثنائي/الجماعي، وحلقة التحدث الخضراء
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createHumanAvatar } from './avatar.js';
import { getEmoteMeta, MULTIPLAYER_CONFIG } from './config.js';
import { formatFirebaseError, getFirebaseInternals } from './firebase.js';
import { getEffectiveNowMs } from './state.js';

function wrapAngleDiff(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function buildAvatarSignature(p) {
  return [
    String(p?.role || 'visitor'),
    String(p?.characterType || (p?.role === 'asmaa' ? 'asmaa' : 'male')),
    String(p?.outfitStyle || ''),
    String(p?.avatarColor || '#2c7a7b'),
    String(p?.displayName || 'صديق'),
  ].join('|');
}

function isDanceAnim(anim) {
  return typeof anim === 'string' && (anim === 'duo_dance' || anim.startsWith('dance_'));
}

/**
 * إنشاء مدير التواجد الأونلاين والمزامنة اللحظية
 */
export function createMultiplayerManager(options = {}) {
  const {
    scene,
    textures,
    onCountChange = () => {},
    onStatusChange = () => {},
    onGroupDanceChange = () => {},
    onPlayersChange = () => {},
    onError = () => {},
  } = options;

  const SYNC_INTERVAL_MS = MULTIPLAYER_CONFIG.syncIntervalMs || 170;
  const HEARTBEAT_MS = MULTIPLAYER_CONFIG.heartbeatIntervalMs || 6000;
  const STALE_TIMEOUT_MS = MULTIPLAYER_CONFIG.staleTimeoutMs || 20000;
  const MAX_REMOTE_PLAYERS = MULTIPLAYER_CONFIG.maxRemotePlayers || 20;

  let started = false;
  let offlineMode = false;
  let localUser = null;
  let localProfile = null;
  let rtdbConnected = false;
  let localKey = '';

  // مراجع Firebase RTDB
  let rtdbPresenceRef = null;
  let rtdbSelfRef = null;
  let rtdbConnectedRef = null;
  let rtdbGroupDanceRef = null;
  let rtdbUnsub = null;
  let rtdbConnectedUnsub = null;
  let rtdbGroupDanceUnsub = null;
  let staleTimerId = 0;

  // حالة الرقص الجماعي النشط
  let activeGroupDance = null;

  // تتبع آخر حالة أُرسلت
  let lastSendTs = 0;
  let lastHeartbeatTs = 0;
  let lastSentSignature = '';
  let lastLocalSnap = null;
  let selfPresencePresent = false;

  // خرائط التواجد واللاعبين
  const presenceMap = new Map(); // key -> payload
  const remotePlayers = new Map(); // key -> entry
  let speakingUids = new Set();
  let duoPromptTargetUid = '';

  let lastReportedCount = -1;
  let lastZoneRef = 'lobby';
  let seatsLookupFn = () => null;

  function setSeatsLookup(fn) {
    seatsLookupFn = typeof fn === 'function' ? fn : () => null;
  }

  function getServerNowMs() {
    return getEffectiveNowMs();
  }

  function getActivePresenceCount() {
    if (offlineMode || !started || !localUser) return 0;
    const now = getServerNowMs();
    let count = 0;
    const countedKeys = new Set();

    for (const [key, data] of presenceMap.entries()) {
      const seenMs = Number(data?.lastSeen || 0);
      if (seenMs > 0 && now - seenMs <= STALE_TIMEOUT_MS) {
        countedKeys.add(key);
        count += 1;
      }
    }

    if (rtdbConnected && !countedKeys.has(localKey) && selfPresencePresent) {
      count += 1;
    }

    return count;
  }

  function buildOnlinePlayersList() {
    const now = getServerNowMs();
    const list = [];
    const seenUids = new Set();

    if (localUser && localProfile) {
      seenUids.add(localUser.uid);
      list.push({
        uid: localUser.uid,
        displayName: String(localProfile.displayName || localUser.displayName || 'صديق').slice(0, 24),
        role: localProfile.role || localUser.role || 'visitor',
        characterType: localProfile.characterType || (localProfile.role === 'asmaa' ? 'asmaa' : 'male'),
        outfitStyle: localProfile.outfitStyle || '',
        avatarColor: localProfile.avatarColor || '#2c7a7b',
        zone: lastLocalSnap?.zone || lastZoneRef || 'lobby',
        x: Number(lastLocalSnap?.x || 0),
        y: Number(lastLocalSnap?.y || 0),
        z: Number(lastLocalSnap?.z || 0),
        animState: lastLocalSnap?.animState || 'idle',
        isLocal: true,
        isSpeaking: speakingUids.has(localUser.uid),
      });
    }

    for (const [key, data] of presenceMap.entries()) {
      if (key === localKey || !data) continue;
      const seenMs = Number(data.lastSeen || 0);
      if (seenMs <= 0 || now - seenMs > STALE_TIMEOUT_MS) continue;
      const uid = String(data.uid || key);
      if (seenUids.has(uid)) continue;
      seenUids.add(uid);
      list.push({
        uid,
        displayName: String(data.displayName || 'صديق').slice(0, 24),
        role: String(data.role || 'visitor'),
        characterType: String(data.characterType || (data.role === 'asmaa' ? 'asmaa' : 'male')),
        outfitStyle: String(data.outfitStyle || ''),
        avatarColor: String(data.avatarColor || '#2c7a7b'),
        zone: String(data.zone || 'lobby'),
        x: Number(data.x || 0),
        y: Number(data.y || 0),
        z: Number(data.z || 0),
        animState: String(data.animState || 'idle'),
        isLocal: false,
        isSpeaking: speakingUids.has(uid),
      });
    }

    return list;
  }

  function emitCountAndPlayers() {
    const c = getActivePresenceCount();
    if (c !== lastReportedCount) {
      lastReportedCount = c;
      onCountChange(c);
    }
    onPlayersChange(buildOnlinePlayersList());
  }

  function disposeRemoteEntry(entry) {
    if (!entry) return;
    if (entry.avatar) {
      scene?.remove(entry.avatar.root);
      try {
        entry.avatar.dispose();
      } catch {
        // ignore
      }
      entry.avatar = null;
    }
  }

  function clearAllRemotes() {
    for (const entry of remotePlayers.values()) {
      disposeRemoteEntry(entry);
    }
    remotePlayers.clear();
    presenceMap.clear();
    selfPresencePresent = false;
    emitCountAndPlayers();
  }

  function createAvatarForPayload(payload) {
    const nextRole = String(payload.role || 'visitor');
    const nextZone = String(payload.zone || 'lobby');
    const av = createHumanAvatar({
      displayName: String(payload.displayName || 'صديق').slice(0, 24),
      role: nextRole,
      characterType: String(payload.characterType || (nextRole === 'asmaa' ? 'asmaa' : 'male')),
      outfitStyle: String(payload.outfitStyle || ''),
      avatarColor: String(payload.avatarColor || '#2c7a7b'),
      textures,
      withTorch: nextRole === 'asmaa' && nextZone === 'corridor',
    });
    av.setSpeaking(speakingUids.has(String(payload.uid || '')));
    av.setDuoPromptVisible(Boolean(duoPromptTargetUid) && String(payload.uid || '') === duoPromptTargetUid);
    return av;
  }

  function upsertRemoteData(key, payload) {
    if (!key || !payload || offlineMode) return;
    const lastSeen = Number(payload.lastSeen || 0);
    const now = getServerNowMs();
    const isFresh = lastSeen > 0 && now - lastSeen <= STALE_TIMEOUT_MS;

    if (!isFresh) {
      presenceMap.delete(key);
      if (key !== localKey) removeRemote(key);
      else {
        selfPresencePresent = false;
        emitCountAndPlayers();
      }
      return;
    }

    presenceMap.set(key, payload);

    if (key === localKey) {
      selfPresencePresent = true;
      emitCountAndPlayers();
      return;
    }

    let entry = remotePlayers.get(key);
    const nextX = Number(payload.x ?? 0);
    const nextY = Number(payload.y ?? 0);
    const nextZ = Number(payload.z ?? 0);
    const nextYaw = Number(payload.yaw ?? Math.PI);
    const nextZone = String(payload.zone || 'lobby');
    const nextAnim = String(payload.animState || 'idle');
    const nextStance = String(payload.stance || 'idle');
    const nextEmoteId = String(payload.emoteId || '');
    const nextEmoteStartAt = Number(payload.emoteStartAt || 0);
    const nextSyncDanceId = String(payload.syncDanceId || '');
    const nextSeatId = payload.seatId ? String(payload.seatId) : '';
    const nextRole = String(payload.role || 'visitor');
    const avatarSig = buildAvatarSignature(payload);

    if (!entry) {
      if (remotePlayers.size >= MAX_REMOTE_PLAYERS) return;
      const avatar = createAvatarForPayload(payload);
      avatar.root.position.set(nextX, nextY, nextZ);
      avatar.root.rotation.y = nextYaw;
      avatar.root.visible = nextZone === lastZoneRef;
      scene?.add(avatar.root);

      entry = {
        key,
        avatar,
        avatarSig,
        data: payload,
        curX: nextX,
        curY: nextY,
        curZ: nextZ,
        curYaw: nextYaw,
        targetX: nextX,
        targetY: nextY,
        targetZ: nextZ,
        targetYaw: nextYaw,
        animState: nextAnim,
        stance: nextStance,
        emoteId: nextEmoteId,
        emoteStartAt: nextEmoteStartAt,
        syncDanceId: nextSyncDanceId,
        seatId: nextSeatId,
        zone: nextZone,
        lastSeen,
      };
      remotePlayers.set(key, entry);
    } else {
      // إعادة بناء الأفاتار إذا غيّر اللاعب شخصيته أو ملابسه أو لونه أو اسمه
      if (entry.avatarSig !== avatarSig) {
        disposeRemoteEntry(entry);
        const avatar = createAvatarForPayload(payload);
        avatar.root.position.set(entry.curX, entry.curY, entry.curZ);
        avatar.root.rotation.y = entry.curYaw;
        avatar.root.visible = nextZone === lastZoneRef;
        scene?.add(avatar.root);
        entry.avatar = avatar;
        entry.avatarSig = avatarSig;
      }

      entry.data = payload;
      entry.targetX = nextX;
      entry.targetY = nextY;
      entry.targetZ = nextZ;
      entry.targetYaw = nextYaw;
      entry.animState = nextAnim;
      entry.stance = nextStance;
      entry.emoteId = nextEmoteId;
      entry.emoteStartAt = nextEmoteStartAt;
      entry.syncDanceId = nextSyncDanceId;
      entry.seatId = nextSeatId;
      entry.zone = nextZone;
      entry.lastSeen = lastSeen;

      if (entry.avatar) {
        entry.avatar.setTorchEnabled(nextRole === 'asmaa' && nextZone === 'corridor');
        entry.avatar.setSpeaking(speakingUids.has(String(payload.uid || key)));
      }
    }

    emitCountAndPlayers();
  }

  function removeRemote(key) {
    presenceMap.delete(key);
    const entry = remotePlayers.get(key);
    if (!entry) {
      emitCountAndPlayers();
      return;
    }
    disposeRemoteEntry(entry);
    remotePlayers.delete(key);
    emitCountAndPlayers();
  }

  function pruneStaleRemotes() {
    const now = getServerNowMs();
    for (const [key, data] of Array.from(presenceMap.entries())) {
      const seenMs = Number(data?.lastSeen || 0);
      if (seenMs <= 0 || now - seenMs > STALE_TIMEOUT_MS) {
        presenceMap.delete(key);
        if (key === localKey) selfPresencePresent = false;
      }
    }
    for (const [key, entry] of Array.from(remotePlayers.entries())) {
      if (now - entry.lastSeen > STALE_TIMEOUT_MS) {
        disposeRemoteEntry(entry);
        remotePlayers.delete(key);
      }
    }
    emitCountAndPlayers();
  }

  function buildPayload(snap, useServerTs = false) {
    const fbInfo = getFirebaseInternals();
    const serverTs =
      useServerTs && fbInfo.modules?.rtdbMod?.serverTimestamp
        ? fbInfo.modules.rtdbMod.serverTimestamp()
        : Date.now();

    const role = localProfile?.role || localUser?.role || 'visitor';
    return {
      uid: localUser.uid,
      displayName: String(localProfile.displayName || localUser.displayName || 'صديق').slice(0, 24),
      role,
      characterType: String(localProfile.characterType || (role === 'asmaa' ? 'asmaa' : 'male')),
      outfitStyle: String(localProfile.outfitStyle || ''),
      avatarStyle: String(localProfile.avatarStyle || localProfile.outfitStyle || ''),
      avatarColor: localProfile.avatarColor || '#2c7a7b',
      zone: snap?.zone || lastZoneRef || 'lobby',
      x: Number(((snap?.x) || 0).toFixed(2)),
      y: Number(((snap?.y) || 0).toFixed(2)),
      z: Number(((snap?.z) || 0).toFixed(2)),
      yaw: Number(((snap?.yaw) || Math.PI).toFixed(2)),
      stance: snap?.stance || 'idle',
      animState: snap?.animState || 'idle',
      emoteId: snap?.emoteId || '',
      emoteStartAt: Number(snap?.emoteStartAt || 0),
      syncDanceId: snap?.syncDanceId || '',
      seatId: snap?.seatId || '',
      lastSeen: serverTs,
    };
  }

  function writeRtdbSelf(snap, force = false) {
    if (!started || offlineMode || !rtdbSelfRef || !localUser || !localProfile) {
      return;
    }
    const fbInfo = getFirebaseInternals();
    const setFn = fbInfo.modules?.rtdbMod?.set;
    if (!setFn) return;

    const payload = buildPayload(snap || lastLocalSnap, true);
    setFn(rtdbSelfRef, payload)
      .then(() => {
        selfPresencePresent = true;
        presenceMap.set(localKey, { ...payload, lastSeen: getServerNowMs() });
        emitCountAndPlayers();
      })
      .catch((err) => {
        console.error('[MP RTDB] Failed to write presence:', err);
        if (force) {
          onError(formatFirebaseError(err, 'تعذّر تسجيل التواجد الأونلاين في RTDB'));
        }
      });
  }

  function registerDisconnectAndPublish() {
    if (!rtdbSelfRef || offlineMode || !started) return;
    const fbInfo = getFirebaseInternals();
    const { onDisconnect } = fbInfo.modules?.rtdbMod || {};
    if (onDisconnect) {
      onDisconnect(rtdbSelfRef)
        .remove()
        .catch((err) => {
          console.warn('[MP RTDB] onDisconnect warning:', err?.code || err);
        });
    }
    lastSentSignature = '';
    lastHeartbeatTs = 0;
    writeRtdbSelf(lastLocalSnap, true);
  }

  function sendLeaveSignal() {
    if (!localKey || !rtdbSelfRef) return;
    try {
      const fbInfo = getFirebaseInternals();
      fbInfo.modules?.rtdbMod?.remove?.(rtdbSelfRef).catch?.(() => {});
    } catch {
      // ignore
    }
  }

  function disconnectTransport() {
    if (staleTimerId) {
      clearInterval(staleTimerId);
      staleTimerId = 0;
    }

    sendLeaveSignal();

    const fbInfo = getFirebaseInternals();
    const offFn = fbInfo.modules?.rtdbMod?.off;

    if (rtdbUnsub && rtdbPresenceRef && offFn) {
      try { offFn(rtdbPresenceRef, 'value', rtdbUnsub); } catch { /* ignore */ }
    }
    if (rtdbConnectedUnsub && rtdbConnectedRef && offFn) {
      try { offFn(rtdbConnectedRef, 'value', rtdbConnectedUnsub); } catch { /* ignore */ }
    }
    if (rtdbGroupDanceUnsub && rtdbGroupDanceRef && offFn) {
      try { offFn(rtdbGroupDanceRef, 'value', rtdbGroupDanceUnsub); } catch { /* ignore */ }
    }
    rtdbUnsub = null;
    rtdbConnectedUnsub = null;
    rtdbGroupDanceUnsub = null;
    rtdbPresenceRef = null;
    rtdbSelfRef = null;
    rtdbConnectedRef = null;
    rtdbGroupDanceRef = null;
    rtdbConnected = false;
  }

  function connectTransport() {
    if (!started || offlineMode || !localUser || !localProfile) return;

    const fbInfo = getFirebaseInternals();
    const canUseRtdb =
      fbInfo.rtdb &&
      fbInfo.modules?.rtdbMod?.ref &&
      fbInfo.modules?.rtdbMod?.set &&
      fbInfo.modules?.rtdbMod?.onValue;

    if (!canUseRtdb) {
      const msg = 'Realtime Database غير مهيأة لمزامنة التواجد الأونلاين.';
      console.error('[MP RTDB]', msg);
      onError(msg);
      onStatusChange({ mode: 'error', transport: 'rtdb' });
      return;
    }

    const { ref, onValue } = fbInfo.modules.rtdbMod;

    rtdbPresenceRef = ref(fbInfo.rtdb, 'presence');
    rtdbSelfRef = ref(fbInfo.rtdb, `presence/${localKey}`);
    rtdbConnectedRef = ref(fbInfo.rtdb, '.info/connected');
    rtdbGroupDanceRef = ref(fbInfo.rtdb, 'groupDance/active');

    rtdbConnectedUnsub = (snap) => {
      const isConn = snap.val() === true;
      rtdbConnected = isConn;
      if (isConn && started && !offlineMode) {
        registerDisconnectAndPublish();
        onStatusChange({ mode: 'online', transport: 'rtdb' });
      } else if (!offlineMode) {
        onStatusChange({ mode: 'connecting', transport: 'rtdb' });
      }
      emitCountAndPlayers();
    };
    onValue(rtdbConnectedRef, rtdbConnectedUnsub, (err) => {
      console.error('[MP RTDB] .info/connected listener error:', err);
      onError(formatFirebaseError(err, 'خطأ اتصال بمراقبة التواجد'));
    });

    rtdbUnsub = (snap) => {
      if (offlineMode) return;
      const val = snap?.val?.() || {};
      const incomingKeys = new Set(Object.keys(val));

      for (const key of Array.from(presenceMap.keys())) {
        if (!incomingKeys.has(key)) {
          presenceMap.delete(key);
          if (key === localKey) selfPresencePresent = false;
        }
      }
      for (const key of Array.from(remotePlayers.keys())) {
        if (!incomingKeys.has(key)) removeRemote(key);
      }
      for (const [key, data] of Object.entries(val)) {
        upsertRemoteData(key, data);
      }
      emitCountAndPlayers();
    };
    onValue(rtdbPresenceRef, rtdbUnsub, (err) => {
      console.error('[MP RTDB] presence listener error:', err);
      onError(formatFirebaseError(err, 'تعذّرت قراءة قائمة المتصلين (presence)'));
      onStatusChange({ mode: 'error', transport: 'rtdb' });
    });

    // مراقبة الرقصة الجماعية المتزامنة عبر RTDB
    rtdbGroupDanceUnsub = (snap) => {
      const val = snap?.val?.() || null;
      if (val && val.danceId && val.startedAt) {
        const ageMs = getServerNowMs() - Number(val.startedAt || 0);
        // إن كانت الرقصة أقدم من 3 دقائق نعتبرها منتهية تلقائياً
        if (ageMs < 180000) {
          activeGroupDance = val;
        } else {
          activeGroupDance = null;
        }
      } else {
        activeGroupDance = null;
      }
      onGroupDanceChange(activeGroupDance);
    };
    onValue(rtdbGroupDanceRef, rtdbGroupDanceUnsub, () => {});

    staleTimerId = window.setInterval(pruneStaleRemotes, 4000);
  }

  function handleBeforeUnload() {
    sendLeaveSignal();
  }

  function start(user, profile) {
    if (!user || !profile) return;
    localUser = user;
    localProfile = profile;
    localKey = user.uid;
    started = true;
    lastSentSignature = '';
    lastHeartbeatTs = 0;
    lastLocalSnap = {
      x: 0,
      y: 0,
      z: 7.6,
      yaw: Math.PI,
      stance: 'idle',
      animState: 'idle',
      emoteId: '',
      emoteStartAt: 0,
      syncDanceId: '',
      zone: lastZoneRef,
      seatId: '',
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    if (!offlineMode) {
      connectTransport();
    } else {
      onStatusChange({ mode: 'offline', transport: 'none' });
    }
  }

  function updateLocalProfile(profile) {
    if (!profile) return;
    localProfile = profile;
    lastSentSignature = '';
    if (started && !offlineMode && rtdbConnected) {
      writeRtdbSelf(lastLocalSnap, false);
    }
    emitCountAndPlayers();
  }

  function stop() {
    started = false;
    window.removeEventListener('beforeunload', handleBeforeUnload);
    window.removeEventListener('pagehide', handleBeforeUnload);
    disconnectTransport();
    clearAllRemotes();
    localUser = null;
    localProfile = null;
    activeGroupDance = null;
    onGroupDanceChange(null);
  }

  function setOfflineMode(nextOffline) {
    const target = Boolean(nextOffline);
    if (offlineMode === target) return;
    offlineMode = target;

    if (offlineMode) {
      disconnectTransport();
      clearAllRemotes();
      onStatusChange({ mode: 'offline', transport: 'none' });
    } else if (started && localUser && localProfile) {
      lastSentSignature = '';
      lastHeartbeatTs = 0;
      connectTransport();
    }
  }

  function startGroupDance(danceId, zone = 'hall') {
    if (!started || offlineMode || !localUser || !localProfile) return false;
    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.set) return false;
    const { ref, set, serverTimestamp } = fbInfo.modules.rtdbMod;
    const meta = getEmoteMeta(danceId);
    const payload = {
      danceId,
      label: meta?.label || 'رقصة جماعية',
      zone,
      hostUid: localUser.uid,
      hostName: String(localProfile.displayName || localUser.displayName || 'صديق').slice(0, 22),
      startedAt: serverTimestamp ? serverTimestamp() : getServerNowMs(),
      cycleMs: meta?.cycleMs || 1800,
    };
    set(ref(fbInfo.rtdb, 'groupDance/active'), payload).catch((err) => {
      console.error('[MP RTDB] startGroupDance error:', err);
      onError(formatFirebaseError(err, 'تعذّر بدء الرقصة الجماعية'));
    });
    return true;
  }

  function stopGroupDance() {
    if (!started || offlineMode) return;
    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.remove) return;
    const { ref, remove } = fbInfo.modules.rtdbMod;
    remove(ref(fbInfo.rtdb, 'groupDance/active')).catch(() => {});
  }

  function sendSnapshot(snap) {
    if (!started || offlineMode || !localUser || !localProfile || !snap) return;

    lastLocalSnap = snap;
    const now = performance.now();
    const x = Number((snap.x || 0).toFixed(2));
    const y = Number((snap.y || 0).toFixed(2));
    const z = Number((snap.z || 0).toFixed(2));
    const yaw = Number((snap.yaw || 0).toFixed(2));
    const stance = snap.stance || 'idle';
    const animState = snap.animState || 'idle';
    const emoteId = snap.emoteId || '';
    const emoteStartAt = Number(snap.emoteStartAt || 0);
    const syncDanceId = snap.syncDanceId || '';
    const zone = snap.zone || 'lobby';
    const seatId = snap.seatId || '';
    lastZoneRef = zone;

    const sig = `${x}|${y}|${z}|${yaw}|${stance}|${animState}|${emoteId}|${syncDanceId}|${zone}|${seatId}`;
    const movedOrChanged = sig !== lastSentSignature;
    const dueForHeartbeat = now - lastHeartbeatTs >= HEARTBEAT_MS;

    if (!movedOrChanged && !dueForHeartbeat) return;
    if (movedOrChanged && now - lastSendTs < SYNC_INTERVAL_MS) return;

    lastSendTs = now;
    lastHeartbeatTs = now;
    lastSentSignature = sig;

    if (rtdbConnected) {
      writeRtdbSelf({ x, y, z, yaw, stance, animState, emoteId, emoteStartAt, syncDanceId, zone, seatId }, false);
    }
  }

  function setSpeakingMap(nextSetOrIterable) {
    const next = new Set(nextSetOrIterable ? Array.from(nextSetOrIterable) : []);
    speakingUids = next;
    for (const entry of remotePlayers.values()) {
      const uid = String(entry.data?.uid || entry.key);
      entry.avatar?.setSpeaking(speakingUids.has(uid));
    }
    onPlayersChange(buildOnlinePlayersList());
  }

  function setDuoPromptTarget(targetUid) {
    const next = String(targetUid || '');
    if (duoPromptTargetUid === next) return;
    duoPromptTargetUid = next;
    for (const entry of remotePlayers.values()) {
      const uid = String(entry.data?.uid || entry.key);
      entry.avatar?.setDuoPromptVisible(Boolean(next) && uid === next);
    }
  }

  function updateRemoteAvatars(dt, localZone) {
    lastZoneRef = localZone;
    if (offlineMode) return;
    const serverNow = getServerNowMs();

    for (const entry of remotePlayers.values()) {
      const av = entry.avatar;
      if (!av) continue;

      const visibleInZone = entry.zone === localZone;
      av.root.visible = visibleInZone;
      if (!visibleInZone) continue;

      const dist = Math.hypot(entry.targetX - entry.curX, entry.targetZ - entry.curZ);
      if (dist > 4.5) {
        entry.curX = entry.targetX;
        entry.curY = entry.targetY;
        entry.curZ = entry.targetZ;
        entry.curYaw = entry.targetYaw;
      } else {
        entry.curX = THREE.MathUtils.damp(entry.curX, entry.targetX, 9.5, dt);
        entry.curY = THREE.MathUtils.damp(entry.curY, entry.targetY, 10, dt);
        entry.curZ = THREE.MathUtils.damp(entry.curZ, entry.targetZ, 9.5, dt);
        const diff = wrapAngleDiff(entry.targetYaw, entry.curYaw);
        entry.curYaw += diff * (1 - Math.exp(-10 * dt));
      }

      if (entry.animState === 'sit' && entry.seatId) {
        const seatMeta = seatsLookupFn(entry.seatId);
        if (seatMeta) {
          av.root.position.copy(seatMeta.seatPos);
          av.root.rotation.y = seatMeta.seatYaw;
          av.setPose('sit', { seatY: seatMeta.seatY, onFloor: false });
          av.update(dt, 0);
          continue;
        }
      }

      av.root.position.set(entry.curX, entry.curY, entry.curZ);
      av.root.rotation.y = entry.curYaw;

      const desiredPose = entry.animState || entry.stance || 'idle';
      const approxSpeed =
        desiredPose === 'sprint' ? 5.2 : desiredPose === 'walk' || dist > 0.14 ? 2.4 : 0;

      if (desiredPose === 'sit') {
        av.setPose('sit', { seatY: 0, onFloor: !entry.seatId });
      } else if (av.getPose() !== desiredPose) {
        av.setPose(desiredPose);
      }

      // مزامنة طور الرقص الجماعي بتوقيت السيرفر الموحد
      let danceElapsedMsOverride = null;
      if (isDanceAnim(desiredPose)) {
        if (activeGroupDance && activeGroupDance.danceId === desiredPose && activeGroupDance.startedAt) {
          danceElapsedMsOverride = Math.max(0, serverNow - Number(activeGroupDance.startedAt));
        } else if (entry.emoteStartAt > 0) {
          danceElapsedMsOverride = Math.max(0, serverNow - entry.emoteStartAt);
        }
      }

      av.update(dt, approxSpeed, danceElapsedMsOverride);
    }
  }

  function showRemoteBubble(uid, text, durationSec = 4.5) {
    if (!uid || !text) return;
    for (const entry of remotePlayers.values()) {
      if (entry.data?.uid === uid && entry.avatar) {
        entry.avatar.showBubble(text, durationSec);
      }
    }
  }

  function getRemotePosition(uid) {
    if (!uid) return null;
    for (const entry of remotePlayers.values()) {
      if (entry.data?.uid === uid) {
        return { x: entry.curX, y: entry.curY, z: entry.curZ, zone: entry.zone };
      }
    }
    return null;
  }

  function findNearestPlayer(pos, maxDist = 4.0, zone = lastZoneRef) {
    if (!pos) return null;
    let best = null;
    let bestDist = maxDist;
    for (const entry of remotePlayers.values()) {
      if (entry.zone !== zone) continue;
      const d = Math.hypot(entry.curX - pos.x, entry.curZ - pos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = {
          uid: String(entry.data?.uid || entry.key),
          displayName: String(entry.data?.displayName || 'صديق'),
          animState: entry.animState,
          x: entry.curX,
          y: entry.curY,
          z: entry.curZ,
          yaw: entry.curYaw,
          distance: d,
        };
      }
    }
    return best;
  }

  function getActiveDancers(zone = lastZoneRef) {
    const out = [];
    for (const entry of remotePlayers.values()) {
      if (entry.zone !== zone) continue;
      if (isDanceAnim(entry.animState)) {
        out.push({ x: entry.curX, y: entry.curY, z: entry.curZ, danceId: entry.animState });
      }
    }
    return out;
  }

  function dispose() {
    stop();
  }

  return {
    start,
    stop,
    updateLocalProfile,
    setOfflineMode,
    isOffline: () => offlineMode,
    getTransportMode: () => 'rtdb',
    getOnlineCount: getActivePresenceCount,
    getOnlinePlayers: buildOnlinePlayersList,
    getActiveGroupDance: () => activeGroupDance,
    startGroupDance,
    stopGroupDance,
    setSpeakingMap,
    setDuoPromptTarget,
    getRemotePosition,
    findNearestPlayer,
    getActiveDancers,
    setSeatsLookup,
    sendSnapshot,
    updateRemoteAvatars,
    showRemoteBubble,
    dispose,
  };
}
