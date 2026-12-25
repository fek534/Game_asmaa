/**
 * عالم أسماء — رحلة الـ 19
 * js/voice.js — دردشة صوتية حية مجانية 100% عبر WebRTC P2P + إشارات Realtime Database فقط
 * - بدون أي خوادم صوتية مدفوعة أو Firebase Storage
 * - خوادم STUN مجانية من Google
 * - وضع القرب المكاني (proximity) مع خفوت المسافة ثلاثية الأبعاد، أو وضع عام (global)
 * - كتم افتراضي للميكروفون + زر فتح/إغلاق + Push-to-Talk (حرف V أو ضغط مطوّل على الموبايل)
 * - تحليل الصوت (AnalyserNode) لتفعيل حلقة التحدث الخضراء وخفض موسيقى القاعة تلقائياً (Audio Ducking)
 * - تنظيف فوري للمسارات والاتصالات ومفاتيح RTDB عند الخروج أو الكتم
 */

import { getAudioContext, setVoiceDucking } from './audio.js';
import { WEBRTC_ICE_SERVERS } from './config.js';
import { getFirebaseInternals } from './firebase.js';

const SPEAKING_THRESHOLD = 0.055;
const MAX_PROXIMITY_DIST = 18;
const MIN_PROXIMITY_DIST = 2.6;
const ANALYSER_TICK_MS = 120;

export function createVoiceManager(options = {}) {
  const {
    onStateChange = () => {},
    onSpeakingChange = () => {},
    onError = () => {},
    getLocalPosition = () => ({ x: 0, z: 0, zone: 'lobby' }),
    getRemotePosition = () => null,
  } = options;

  let started = false;
  let localUser = null;
  let localProfile = null;
  let micMuted = true;
  let pttActive = false;
  let speakerMuted = false;
  let voiceMode = 'proximity'; // 'proximity' | 'global'
  let micAvailable = true;
  let statusText = 'الصوت مكتوم';

  let localStream = null;
  let localSource = null;
  let localAnalyser = null;
  let localFreqData = null;

  // RTDB refs & handlers
  let rtdbPeersRef = null;
  let rtdbSelfPeerRef = null;
  let rtdbSignalsRef = null;
  let rtdbPeersHandler = null;
  let rtdbSignalsHandler = null;

  // خرائط الأقران: peerUid -> { pc, remoteStream, audioEl, source, analyser, freqData, makingOffer, iceFailedNotified }
  const peers = new Map();
  const activePeerUids = new Set();
  const speakingUids = new Set();
  let analyserTimerId = 0;

  // حاوية مخفية لعناصر <audio> للتوافق مع iOS Safari
  let audioSinkContainer = null;
  function ensureAudioContainer() {
    if (audioSinkContainer) return audioSinkContainer;
    audioSinkContainer = document.createElement('div');
    audioSinkContainer.id = 'webrtc-audio-sinks';
    audioSinkContainer.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
    document.body.appendChild(audioSinkContainer);
    return audioSinkContainer;
  }

  function emitState() {
    onStateChange({
      micMuted: micMuted && !pttActive,
      pttActive,
      speakerMuted,
      voiceMode,
      micAvailable,
      peerCount: peers.size,
      statusText,
      speakingUids: Array.from(speakingUids),
    });
  }

  function emitSpeaking() {
    const list = Array.from(speakingUids);
    setVoiceDucking(list.length > 0 && !speakerMuted);
    onSpeakingChange(new Set(speakingUids));
    emitState();
  }

  function isMicTransmitting() {
    return !micMuted || pttActive;
  }

  function sendSignal(targetUid, payload) {
    if (!started || !localUser || !targetUid || targetUid === localUser.uid) return;
    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.push) return;
    const { ref, push, set, serverTimestamp } = fbInfo.modules.rtdbMod;
    const sigRef = push(ref(fbInfo.rtdb, `voiceSignaling/signals/${targetUid}`));
    set(sigRef, {
      from: localUser.uid,
      ...payload,
      createdAt: serverTimestamp ? serverTimestamp() : Date.now(),
    }).catch(() => {
      // ignore transient signaling error
    });
  }

  function publishSelfPeerPresence() {
    if (!started || !localUser || !rtdbSelfPeerRef) return;
    const fbInfo = getFirebaseInternals();
    if (!fbInfo.modules?.rtdbMod?.set) return;
    const { set, serverTimestamp, onDisconnect } = fbInfo.modules.rtdbMod;
    if (onDisconnect) {
      onDisconnect(rtdbSelfPeerRef).remove().catch(() => {});
    }
    set(rtdbSelfPeerRef, {
      uid: localUser.uid,
      displayName: String(localProfile?.displayName || localUser.displayName || 'صديق').slice(0, 22),
      micOpen: isMicTransmitting(),
      mode: voiceMode,
      updatedAt: serverTimestamp ? serverTimestamp() : Date.now(),
    }).catch(() => {});
  }

  function updatePeerAudioElement(peerUid, entry) {
    const el = entry.audioEl;
    if (!el) return;
    el.muted = speakerMuted;
    if (speakerMuted) {
      el.volume = 0;
      return;
    }
    if (voiceMode === 'global') {
      el.volume = 1;
      return;
    }
    const localPos = getLocalPosition();
    const remotePos = getRemotePosition(peerUid);
    if (!remotePos || remotePos.zone !== localPos.zone) {
      el.volume = 0.08;
      return;
    }
    const dist = Math.hypot((remotePos.x || 0) - (localPos.x || 0), (remotePos.z || 0) - (localPos.z || 0));
    if (dist <= MIN_PROXIMITY_DIST) {
      el.volume = 1;
    } else if (dist >= MAX_PROXIMITY_DIST) {
      el.volume = 0;
    } else {
      const t = 1 - (dist - MIN_PROXIMITY_DIST) / (MAX_PROXIMITY_DIST - MIN_PROXIMITY_DIST);
      el.volume = Math.max(0, Math.min(1, t * t));
    }
  }

  function cleanupPeer(peerUid) {
    const entry = peers.get(peerUid);
    if (!entry) return;
    peers.delete(peerUid);
    speakingUids.delete(peerUid);
    if (entry.source) {
      try { entry.source.disconnect(); } catch { /* ignore */ }
    }
    if (entry.audioEl) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch { /* ignore */ }
    }
    if (entry.pc) {
      try {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.close();
      } catch { /* ignore */ }
    }
  }

  function attachLocalTrackToPeer(entry) {
    if (!entry?.pc) return;
    const tx = entry.pc.getSenders().find((s) => s.track && s.track.kind === 'audio');
    if (localStream && isMicTransmitting()) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (!audioTrack) return;
      audioTrack.enabled = true;
      if (tx) {
        tx.replaceTrack(audioTrack).catch(() => {});
      } else {
        try {
          entry.pc.addTrack(audioTrack, localStream);
        } catch { /* ignore */ }
      }
    } else if (tx && tx.track) {
      tx.track.enabled = false;
    }
  }

  function shouldInitiateOffer(remoteUid) {
    return String(localUser?.uid || '') < String(remoteUid || '');
  }

  function ensurePeerConnection(peerUid, forceOffer = false) {
    if (!started || !localUser || !peerUid || peerUid === localUser.uid) return null;
    if (typeof RTCPeerConnection === 'undefined') {
      statusText = 'متصفحك لا يدعم الصوت المباشر WebRTC';
      emitState();
      return null;
    }

    let entry = peers.get(peerUid);
    if (entry) return entry;

    const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS });
    entry = {
      uid: peerUid,
      pc,
      remoteStream: null,
      audioEl: null,
      source: null,
      analyser: null,
      freqData: null,
      iceFailedNotified: false,
    };
    peers.set(peerUid, entry);

    attachLocalTrackToPeer(entry);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal(peerUid, { type: 'ice', candidate: ev.candidate.toJSON() });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] || new MediaStream([ev.track]);
      entry.remoteStream = stream;

      if (!entry.audioEl) {
        const el = document.createElement('audio');
        el.autoplay = true;
        el.playsInline = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        ensureAudioContainer().appendChild(el);
        entry.audioEl = el;
      }
      entry.audioEl.srcObject = stream;
      updatePeerAudioElement(peerUid, entry);
      entry.audioEl.play().catch(() => {});

      try {
        const ctx = getAudioContext();
        if (ctx && !entry.analyser) {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          entry.source = ctx.createMediaStreamSource(stream);
          entry.analyser = ctx.createAnalyser();
          entry.analyser.fftSize = 128;
          entry.freqData = new Uint8Array(entry.analyser.frequencyBinCount);
          entry.source.connect(entry.analyser);
        }
      } catch {
        // ignore analyser error
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'failed' || st === 'disconnected') {
        if (st === 'failed' && !entry.iceFailedNotified) {
          entry.iceFailedNotified = true;
          onError('تعذّر ربط الصوت المباشر مع أحد اللاعبين بسبب الشبكة/الجدار الناري.');
        }
      } else if (st === 'connected') {
        entry.iceFailedNotified = false;
        statusText = isMicTransmitting() ? 'المايك مفتوح — متصل' : 'متصل صوتياً (المايك مكتوم)';
        emitState();
      }
    };

    if (forceOffer || (isMicTransmitting() && shouldInitiateOffer(peerUid))) {
      negotiateOffer(peerUid, entry);
    }

    return entry;
  }

  async function negotiateOffer(peerUid, entry) {
    if (!entry?.pc) return;
    try {
      const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
      await entry.pc.setLocalDescription(offer);
      sendSignal(peerUid, { type: 'offer', sdp: { type: offer.type, sdp: offer.sdp } });
    } catch {
      // ignore negotiation race
    }
  }

  async function handleIncomingSignal(sigKey, msg) {
    if (!msg || !msg.from || msg.from === localUser?.uid) return;
    const fromUid = msg.from;
    const fbInfo = getFirebaseInternals();

    // حذف الإشارة فوراً بعد استلامها لتبقى قاعدة البيانات نظيفة وخفيفة
    if (sigKey && fbInfo.rtdb && fbInfo.modules?.rtdbMod?.remove) {
      const { ref, remove } = fbInfo.modules.rtdbMod;
      remove(ref(fbInfo.rtdb, `voiceSignaling/signals/${localUser.uid}/${sigKey}`)).catch(() => {});
    }

    const entry = ensurePeerConnection(fromUid, false);
    if (!entry?.pc) return;

    try {
      if (msg.type === 'offer' && msg.sdp) {
        if (entry.pc.signalingState !== 'stable') {
          try { await entry.pc.setLocalDescription({ type: 'rollback' }); } catch { /* ignore */ }
        }
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        attachLocalTrackToPeer(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        sendSignal(fromUid, { type: 'answer', sdp: { type: answer.type, sdp: answer.sdp } });
      } else if (msg.type === 'answer' && msg.sdp) {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
      } else if (msg.type === 'ice' && msg.candidate) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // ignore transient SDP/ICE mismatch
    }
  }

  async function ensureMicrophoneStream() {
    if (localStream) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      micAvailable = false;
      statusText = 'المتصفح لا يدعم الميكروفون المباشر';
      onError('متصفحك لا يدعم الوصول إلى الميكروفون للدردشة الصوتية.');
      emitState();
      return false;
    }

    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      });
      micAvailable = true;

      try {
        const ctx = getAudioContext();
        if (ctx) {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          localSource = ctx.createMediaStreamSource(localStream);
          localAnalyser = ctx.createAnalyser();
          localAnalyser.fftSize = 128;
          localFreqData = new Uint8Array(localAnalyser.frequencyBinCount);
          localSource.connect(localAnalyser);
        }
      } catch {
        // analyser optional
      }

      return true;
    } catch (err) {
      micAvailable = false;
      const code = err?.name || '';
      if (code === 'NotAllowedError' || code === 'PermissionDeniedError') {
        statusText = 'تم رفض إذن الميكروفون';
        onError('تم رفض إذن الميكروفون. اسمح للمتصفح بالوصول إلى المايك من الإعدادات للتحدث.');
      } else if (code === 'NotFoundError') {
        statusText = 'لا يوجد ميكروفون متصل';
        onError('لم يتم العثور على ميكروفون متصل بجهازك.');
      } else {
        statusText = 'تعذّر تشغيل الميكروفون';
        onError('تعذّر تشغيل الميكروفون حالياً. حاول مرة أخرى.');
      }
      emitState();
      return false;
    }
  }

  function releaseMicrophoneStream() {
    if (localSource) {
      try { localSource.disconnect(); } catch { /* ignore */ }
      localSource = null;
    }
    localAnalyser = null;
    localFreqData = null;
    if (localStream) {
      localStream.getTracks().forEach((t) => {
        try { t.stop(); } catch { /* ignore */ }
      });
      localStream = null;
    }
    if (localUser) speakingUids.delete(localUser.uid);
  }

  function computeLevel(analyser, freqData) {
    if (!analyser || !freqData) return 0;
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    const count = Math.min(freqData.length, 28);
    for (let i = 1; i < count; i++) sum += freqData[i];
    return sum / (Math.max(1, count - 1) * 255);
  }

  function startAnalyserLoop() {
    if (analyserTimerId) return;
    analyserTimerId = window.setInterval(() => {
      if (!started) return;
      let changed = false;

      // فحص مستوى صوت اللاعب المحلي
      if (localUser) {
        const localSpeaking = isMicTransmitting() && localAnalyser && computeLevel(localAnalyser, localFreqData) > SPEAKING_THRESHOLD;
        if (localSpeaking && !speakingUids.has(localUser.uid)) {
          speakingUids.add(localUser.uid);
          changed = true;
        } else if (!localSpeaking && speakingUids.has(localUser.uid)) {
          speakingUids.delete(localUser.uid);
          changed = true;
        }
      }

      // فحص مستوى الصوت لكل زميل وتحديث خفوت المسافة 3D
      for (const [peerUid, entry] of peers.entries()) {
        updatePeerAudioElement(peerUid, entry);
        const peerSpeaking = !speakerMuted && entry.analyser && computeLevel(entry.analyser, entry.freqData) > SPEAKING_THRESHOLD;
        if (peerSpeaking && !speakingUids.has(peerUid)) {
          speakingUids.add(peerUid);
          changed = true;
        } else if (!peerSpeaking && speakingUids.has(peerUid)) {
          speakingUids.delete(peerUid);
          changed = true;
        }
      }

      if (changed) emitSpeaking();
    }, ANALYSER_TICK_MS);
  }

  function stopAnalyserLoop() {
    if (analyserTimerId) {
      clearInterval(analyserTimerId);
      analyserTimerId = 0;
    }
  }

  async function syncMicTransmissionState() {
    const transmitting = isMicTransmitting();
    if (transmitting) {
      const ok = await ensureMicrophoneStream();
      if (!ok) {
        micMuted = true;
        pttActive = false;
        emitState();
        return false;
      }
      if (localStream) {
        localStream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      statusText = pttActive ? 'تتحدث الآن (اضغط للتحدث)' : 'المايك مفتوح';
      // ربط المسار وإعادة التفاوض مع جميع الأقران النشطين
      for (const peerUid of activePeerUids) {
        const entry = ensurePeerConnection(peerUid, false);
        if (entry) {
          attachLocalTrackToPeer(entry);
          negotiateOffer(peerUid, entry);
        }
      }
    } else {
      releaseMicrophoneStream();
      for (const entry of peers.values()) {
        attachLocalTrackToPeer(entry);
      }
      statusText = 'الصوت مكتوم';
      emitSpeaking();
    }

    publishSelfPeerPresence();
    emitState();
    return true;
  }

  async function toggleMic() {
    if (!started) return false;
    micMuted = !micMuted;
    if (!micMuted) pttActive = false;
    return syncMicTransmissionState();
  }

  async function setMicMuted(nextMuted) {
    if (!started) return false;
    micMuted = Boolean(nextMuted);
    if (micMuted) pttActive = false;
    return syncMicTransmissionState();
  }

  async function startPtt() {
    if (!started || pttActive) return;
    pttActive = true;
    await syncMicTransmissionState();
  }

  async function stopPtt() {
    if (!started || !pttActive) return;
    pttActive = false;
    await syncMicTransmissionState();
  }

  function setSpeakerMuted(muted) {
    speakerMuted = Boolean(muted);
    for (const [peerUid, entry] of peers.entries()) {
      updatePeerAudioElement(peerUid, entry);
    }
    setVoiceDucking(speakingUids.size > 0 && !speakerMuted);
    emitState();
  }

  function toggleSpeakerMute() {
    setSpeakerMuted(!speakerMuted);
    return speakerMuted;
  }

  function setVoiceMode(mode) {
    voiceMode = mode === 'global' ? 'global' : 'proximity';
    for (const [peerUid, entry] of peers.entries()) {
      updatePeerAudioElement(peerUid, entry);
    }
    publishSelfPeerPresence();
    emitState();
  }

  function toggleVoiceMode() {
    setVoiceMode(voiceMode === 'proximity' ? 'global' : 'proximity');
    return voiceMode;
  }

  function start(user, profile) {
    if (!user || !profile) return;
    if (started && localUser?.uid === user.uid) return;
    stop();

    localUser = user;
    localProfile = profile;
    started = true;
    micMuted = true;
    pttActive = false;
    statusText = 'الصوت مكتوم';

    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.onValue) {
      statusText = 'خدمة الصوت غير متصلة';
      emitState();
      return;
    }

    const { ref, onValue, onChildAdded, onDisconnect } = fbInfo.modules.rtdbMod;
    rtdbPeersRef = ref(fbInfo.rtdb, 'voiceSignaling/peers');
    rtdbSelfPeerRef = ref(fbInfo.rtdb, `voiceSignaling/peers/${user.uid}`);
    rtdbSignalsRef = ref(fbInfo.rtdb, `voiceSignaling/signals/${user.uid}`);

    if (onDisconnect) {
      onDisconnect(rtdbSelfPeerRef).remove().catch(() => {});
      onDisconnect(rtdbSignalsRef).remove().catch(() => {});
    }

    publishSelfPeerPresence();

    rtdbPeersHandler = (snap) => {
      if (!started) return;
      const val = snap?.val?.() || {};
      const nextSet = new Set(Object.keys(val).filter((uid) => uid !== user.uid));

      // حذف الأقران الذين غادروا
      for (const existingUid of Array.from(activePeerUids)) {
        if (!nextSet.has(existingUid)) {
          activePeerUids.delete(existingUid);
          cleanupPeer(existingUid);
        }
      }

      // إضافة أقران جدد
      for (const peerUid of nextSet) {
        activePeerUids.add(peerUid);
        const remote = val[peerUid];
        if (!peers.has(peerUid) && (remote?.micOpen || isMicTransmitting())) {
          ensurePeerConnection(peerUid, shouldInitiateOffer(peerUid));
        }
      }
      emitSpeaking();
    };
    onValue(rtdbPeersRef, rtdbPeersHandler, () => {});

    rtdbSignalsHandler = (snap) => {
      if (!started) return;
      const val = snap?.val?.();
      if (val) handleIncomingSignal(snap.key, val);
    };
    onChildAdded(rtdbSignalsRef, rtdbSignalsHandler, () => {});

    startAnalyserLoop();
    emitState();
  }

  function stop() {
    started = false;
    micMuted = true;
    pttActive = false;
    stopAnalyserLoop();
    setVoiceDucking(false);

    const fbInfo = getFirebaseInternals();
    const offFn = fbInfo.modules?.rtdbMod?.off;
    const removeFn = fbInfo.modules?.rtdbMod?.remove;

    if (rtdbPeersHandler && rtdbPeersRef && offFn) {
      try { offFn(rtdbPeersRef, 'value', rtdbPeersHandler); } catch { /* ignore */ }
    }
    if (rtdbSignalsHandler && rtdbSignalsRef && offFn) {
      try { offFn(rtdbSignalsRef, 'child_added', rtdbSignalsHandler); } catch { /* ignore */ }
    }
    if (rtdbSelfPeerRef && removeFn) {
      try { removeFn(rtdbSelfPeerRef).catch(() => {}); } catch { /* ignore */ }
    }
    if (rtdbSignalsRef && removeFn) {
      try { removeFn(rtdbSignalsRef).catch(() => {}); } catch { /* ignore */ }
    }

    rtdbPeersRef = null;
    rtdbSelfPeerRef = null;
    rtdbSignalsRef = null;
    rtdbPeersHandler = null;
    rtdbSignalsHandler = null;

    releaseMicrophoneStream();
    for (const uid of Array.from(peers.keys())) {
      cleanupPeer(uid);
    }
    activePeerUids.clear();
    speakingUids.clear();
    if (audioSinkContainer) {
      audioSinkContainer.remove();
      audioSinkContainer = null;
    }
    onSpeakingChange(new Set());
    emitState();
  }

  return {
    start,
    stop,
    toggleMic,
    setMicMuted,
    startPtt,
    stopPtt,
    setSpeakerMuted,
    toggleSpeakerMute,
    setVoiceMode,
    toggleVoiceMode,
    isMicMuted: () => micMuted && !pttActive,
    isSpeakerMuted: () => speakerMuted,
    getVoiceMode: () => voiceMode,
    getSpeakingUids: () => new Set(speakingUids),
    dispose: stop,
  };
}
