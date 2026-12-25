/**
 * عالم أسماء — رحلة الـ 19
 * js/main.js — نقطة التشغيل، محرك Three.js المشرق والملكي، بهو الأبواب السبعة، غرفة الزائر،
 * وممر الأصحاب بالشعلة (المراحل 1–4)
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import {
  createMicBlowDetector,
  createVoiceRecorder,
  pauseBgMusicForVoice,
  playBirthdayFanfare,
  playCandleLitChime,
  playChime,
  playDoorOpenShimmer,
  resumeBgMusicAfterVoice,
  setMusicVolume,
  setMuted,
  setSfxMuted,
  startDanceBeat,
  startHallMusic,
  stopDanceBeat,
  stopHallMusic,
  unlockAudioOnFirstGesture,
  validateAudioFile,
} from './audio.js';
import { createHumanAvatar } from './avatar.js';
import { HASHEM_BIG_MESSAGE } from './config.js';
import { createPlayerControls } from './controls.js';
import {
  getAsmaaOwnerUid,
  getCelebrationState,
  getUserProfile,
  getVisitedRooms,
  getVisitorRoom,
  initBackend,
  listRoomsByYear,
  markRoomVisited,
  onAuthChanged,
  saveCandlesBlownState,
  saveUserProfile,
  saveVisitorRoomLetter,
  saveVisitorRoomPhoto,
  saveVisitorRoomVoice,
  syncServerTime,
} from './firebase.js';
import {
  allCandlesLit,
  getEffectiveNowMs,
  getMemoryWingDoors,
  getRemainingCandlesCount,
  getState,
  isHallUnlocked,
  setState,
  subscribe,
  tickClock,
} from './state.js';
import { createPalaceTextures } from './textures.js';
import {
  initUI,
  openCharacterPicker,
  renderCandlesListModal,
  renderOnlinePlayersList,
  renderUI,
  setPreviewSharedTextures,
  setRoomButtonMode,
  setStanceButtonsState,
  setTorchButtonState,
  setTorchPowerButtonState,
  showToast,
  updateCandlesCounter,
  updateDanceJoinBanners,
  updateInteractPrompt,
  updateRoomChecklist,
  updateVoiceUI,
} from './ui.js';
import { createChatManager } from './chat.js';
import { createLudoController } from './ludo.js';
import { createMultiplayerManager } from './multiplayer.js';
import { createVoiceManager } from './voice.js';
import { createCorridorZone } from './zones/corridor.js';
import { createCelebrationHallZone } from './zones/hall.js';
import { createLobbyZone } from './zones/lobby.js';
import { createVisitorRoomZone } from './zones/visitorRoom.js';

const ACTIVE_ROOM_YEAR = 2027;

// متغيرات معادة الاستخدام لتفادي GC داخل حلقة الرسم
const _loginCamTarget = new THREE.Vector3();
const _loginLookAt = new THREE.Vector3(0, 2.5, -5.5);
const _climaxCamTarget = new THREE.Vector3();
const _climaxLookAt = new THREE.Vector3();

let appEngine = null;
let clockIntervalId = null;

function setBootProgress(pct, label) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const bar = document.getElementById('boot-loader-bar');
  const txt = document.getElementById('boot-loader-pct');
  const lbl = document.getElementById('boot-loader-label');
  if (bar) bar.style.width = `${clamped}%`;
  if (txt) txt.textContent = `${clamped}%`;
  if (lbl && label) lbl.textContent = label;
}

function hideBootLoader() {
  const el = document.getElementById('boot-loader');
  if (!el) return;
  setBootProgress(100, 'أصبح القصر جاهزاً.');
  el.classList.add('is-done');
  window.setTimeout(() => el.classList.add('hidden'), 240);
}

function showErrorBoundary(message) {
  hideBootLoader();
  const wrap = document.getElementById('webgl-error-boundary');
  const msgEl = document.getElementById('error-boundary-msg');
  if (msgEl && message) msgEl.textContent = message;
  if (wrap) wrap.classList.remove('hidden');
}

function hideErrorBoundary() {
  const wrap = document.getElementById('webgl-error-boundary');
  if (wrap) wrap.classList.add('hidden');
}

/**
 * كشف WebGL البرمجي (SwiftShader / llvmpipe) من اسم المعالج الرسومي فقط
 */
function detectSoftwareGl() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function formatTimerMMSS(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * تهيئة مشهد القصر الملكي ثلاثي الأبعاد بالكامل (المراحل 2 و3 و4)
 */
function createPalaceEngine(container) {
  const isSoftwareGl = detectSoftwareGl();

  const isTouchMobile =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    window.innerWidth < 768;
  const deviceMem = Number(navigator.deviceMemory || 0);
  const cpuCores = Number(navigator.hardwareConcurrency || 0);
  const isLowEnd =
    isSoftwareGl ||
    (deviceMem > 0 && deviceMem <= 4) ||
    (cpuCores > 0 && cpuCores <= 4 && isTouchMobile);

  let powerMode = isLowEnd ? 'eco' : isTouchMobile ? 'balanced' : 'balanced';
  let autoDowngradedNoticeSent = false;
  const POWER_MODE_LABELS = {
    high: 'الأداء: أداء عالي',
    balanced: 'الأداء: متوازن',
    eco: 'الأداء: اقتصادي',
  };
  const getPowerMaxDpr = () => {
    if (isSoftwareGl) return 1;
    if (powerMode === 'eco') return 0.85;
    if (powerMode === 'high') return isTouchMobile ? 1.35 : 1.6;
    return isTouchMobile ? 1.15 : 1.35;
  };
  const maxDpr = getPowerMaxDpr();
  const minAdaptiveDpr = isSoftwareGl ? 1 : 0.72;
  let currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr);

  setBootProgress(18, 'جارٍ تهيئة محرك العرض ثلاثي الأبعاد...');

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl && !isTouchMobile && !isLowEnd,
    stencil: false,
    powerPreference: powerMode === 'eco' ? 'low-power' : 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(
    container.clientWidth || window.innerWidth,
    Math.max(1, container.clientHeight || window.innerHeight)
  );
  // تعطيل الظلال الديناميكية الثقيلة على الهواتف والأجهزة الضعيفة (الظلال التلامسية الناعمة مفعّلة دائماً)
  const useShadows = !isSoftwareGl && !isTouchMobile && !isLowEnd && powerMode !== 'eco';
  renderer.shadowMap.enabled = useShadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const onContextLost = (e) => {
    e.preventDefault();
    showErrorBoundary(
      'توقف محرك الرسوميات مؤقتاً بسبب ضغط الذاكرة على الجهاز. اضغط إعادة المحاولة لاستئناف المشهد.'
    );
  };
  const onContextRestored = () => {
    hideErrorBoundary();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

  const scene = new THREE.Scene();
  const warmBg = new THREE.Color(0xf6ecd8);
  const corridorBg = new THREE.Color(0x3b2618);
  scene.background = warmBg.clone();
  scene.fog = new THREE.FogExp2(0xf6ecd8, 0.015);

  // انعكاسات الاستوديو للذهب والرخام المصقول
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(
    52,
    (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight),
    0.1,
    120
  );
  camera.position.set(0, 4.4, 9.8);
  camera.lookAt(_loginLookAt);

  // إضاءة القصر الدافئة والمشرقة المتوازنة (تتعدل بنعومة بين البهو والممر)
  const hemiLight = new THREE.HemisphereLight(0xfffcf2, 0xd8bd92, 1.48);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffefd0, 1.65);
  keyLight.position.set(7.5, 13.5, 9.5);
  keyLight.castShadow = useShadows;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -14;
  keyLight.shadow.camera.right = 14;
  keyLight.shadow.camera.top = 14;
  keyLight.shadow.camera.bottom = -14;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  setBootProgress(42, 'جارٍ إعداد الرخام والخامات...');

  // الخامات الإجرائية PBR
  const maxAniso = isLowEnd
    ? 1
    : isTouchMobile
      ? Math.min(2, renderer.capabilities.getMaxAnisotropy())
      : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const textures = createPalaceTextures(maxAniso);
  setPreviewSharedTextures(textures);

  setBootProgress(66, 'جارٍ بناء بهو الأبواب السبعة...');

  // بناء بهو الأبواب السبعة ثلاثي الأبعاد
  const lobby = createLobbyZone(textures);
  scene.add(lobby.root);

  // حلقة إضاءة أرضية وجسيمات كونفيتي خفيفة تظهر تحت الراقصين فقط
  const danceGlowGeo = new THREE.RingGeometry(0.45, 1.35, 32);
  danceGlowGeo.rotateX(-Math.PI / 2);
  const danceGlowMat = new THREE.MeshBasicMaterial({
    color: 0xe6b95c,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const danceGlowMesh = new THREE.Mesh(danceGlowGeo, danceGlowMat);
  danceGlowMesh.position.y = 0.03;
  danceGlowMesh.visible = false;
  scene.add(danceGlowMesh);

  const CONFETTI_COUNT = 36;
  const confettiGeo = new THREE.PlaneGeometry(0.09, 0.06);
  const confettiColors = [0xd63b47, 0xe6b95c, 0x1f8f5f, 0x2b6cb8, 0xfbf8f2];
  const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiMesh.visible = false;
  scene.add(confettiMesh);
  const confettiDummy = new THREE.Object3D();
  const confettiSeeds = Array.from({ length: CONFETTI_COUNT }, (_, i) => {
    confettiMesh.setColorAt(i, new THREE.Color(confettiColors[i % confettiColors.length]));
    return {
      angle: Math.random() * Math.PI * 2,
      radius: 0.35 + Math.random() * 1.15,
      speed: 0.9 + Math.random() * 0.9,
      phase: Math.random() * 4,
    };
  });
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;

  const btnPowerMode = document.getElementById('btn-power-mode');
  const labelPowerMode = document.getElementById('label-power-mode');

  function applyPowerMode(nextMode, { notify = false } = {}) {
    powerMode = nextMode === 'high' || nextMode === 'eco' ? nextMode : 'balanced';
    const nextCap = getPowerMaxDpr();
    currentDpr = Math.min(window.devicePixelRatio || 1, nextCap);
    renderer.setPixelRatio(currentDpr);
    const shadowsAllowed =
      !isSoftwareGl &&
      powerMode !== 'eco' &&
      (powerMode === 'high' || !isTouchMobile);
    renderer.shadowMap.enabled = shadowsAllowed;
    keyLight.castShadow = shadowsAllowed;
    if (labelPowerMode) {
      labelPowerMode.textContent = POWER_MODE_LABELS[powerMode];
    }
    if (notify) {
      showToast(`تم ضبط وضع العرض: ${POWER_MODE_LABELS[powerMode]}.`, 'info', 2200);
    }
  }

  const onPowerModeClick = () => {
    const order = ['high', 'balanced', 'eco'];
    const idx = order.indexOf(powerMode);
    applyPowerMode(order[(idx + 1) % order.length], { notify: true });
  };
  btnPowerMode?.addEventListener('click', onPowerModeClick);
  applyPowerMode(powerMode, { notify: false });

  // حالة المناطق الديناميكية (نعرض منطقة واحدة فقط لتفادي ثقل الموبايل)
  let activeZoneName = 'lobby'; // 'lobby' | 'visitorRoom' | 'corridor' | 'friendRoom' | 'hall'
  let visitorRoom = null;
  let visitorRoomOwnerUid = '';
  let currentRoomData = null;

  // حالة قاعة الاحتفال والأونلاين اللحظي (المرحلة 6)
  let hallZone = null;
  let ludoFocusActive = false;
  const _ludoCamTarget = new THREE.Vector3(4.9, 4.9, 5.2);
  const _ludoLookAt = new THREE.Vector3(4.9, 0.9, 1.6);

  let activeGroupDance = null;
  let currentSpeakingUids = new Set();
  let activeEmoteId = '';
  let activeEmoteStartAt = 0;
  let localStance = 'idle'; // 'idle' | 'crouch' | 'prone' | 'sit_floor'
  let nearestDuoTarget = null;
  let currentDanceBeatActive = '';

  const multiplayer = createMultiplayerManager({
    scene,
    textures,
    onCountChange: (count) => {
      setState({ onlineCount: count });
    },
    onStatusChange: ({ mode }) => {
      setState({ multiplayerMode: mode === 'offline' ? 'offline' : 'online' });
      if (mode === 'error') {
        setState({ connectionStatus: 'error' });
      }
    },
    onGroupDanceChange: (gd) => {
      activeGroupDance = gd || null;
      setState({ activeGroupDance });
      updateDanceJoinBanners({
        groupDance: activeGroupDance,
        duoTarget: nearestDuoTarget,
        localAnim: activeEmoteId || playerAvatar?.getPose() || '',
      });
    },
    onPlayersChange: (players) => {
      setState({ onlinePlayers: players });
      renderOnlinePlayersList(players);
    },
    onError: (msg) => {
      showToast(msg, 'error', 4200);
    },
  });
  multiplayer.setSeatsLookup((seatId) => hallZone?.getSeatById(seatId) || null);

  function refreshChatSpeakingHighlights() {
    hallChatMessages?.querySelectorAll('.chat-msg-row')?.forEach((row) => {
      row.classList.toggle('is-speaking', currentSpeakingUids.has(row.dataset.senderUid || ''));
    });
  }

  const voiceManager = createVoiceManager({
    onStateChange: (vs) => {
      updateVoiceUI(vs);
      setState({
        micMuted: vs.micMuted,
        micAvailable: vs.micAvailable,
        voiceSpeakerMuted: vs.speakerMuted,
        voiceMode: vs.voiceMode,
        voiceStatusText: vs.statusText,
      });
    },
    onSpeakingChange: (uidSet) => {
      currentSpeakingUids = uidSet instanceof Set ? uidSet : new Set(uidSet || []);
      const st = getState();
      if (st.user && playerAvatar) {
        playerAvatar.setSpeaking(currentSpeakingUids.has(st.user.uid));
      }
      multiplayer.setSpeakingMap(currentSpeakingUids);
      ludoController?.setSpeakingMap(currentSpeakingUids);
      refreshChatSpeakingHighlights();
      setState({ speakingUids: Array.from(currentSpeakingUids) });
    },
    onError: (msg) => {
      showToast(msg, 'warning', 4200);
    },
    getLocalPosition: () => ({
      x: playerAvatar?.root.position.x || 0,
      z: playerAvatar?.root.position.z || 0,
      zone: activeZoneName,
    }),
    getRemotePosition: (uid) => multiplayer.getRemotePosition(uid),
  });

  // حالة الدردشة العالمية المستمرة والإيموجي العائمة واللودو
  const hallChatWidget = document.getElementById('hall-chat-widget');
  const hallChatPanel = document.getElementById('hall-chat-panel');
  const hallChatMessages = document.getElementById('hall-chat-messages');
  const hallChatInput = document.getElementById('hall-chat-input');
  const btnChatToggle = document.getElementById('btn-chat-toggle');
  const btnChatClose = document.getElementById('btn-chat-close');
  const btnHallChatSend = document.getElementById('btn-hall-chat-send');
  const chatUnreadBadge = document.getElementById('chat-unread-badge');
  let unreadChatCount = 0;

  function appendChatRow(msg) {
    if (!hallChatMessages) return;
    const row = document.createElement('div');
    row.className = `chat-msg-row${msg.kind === 'emoji' ? ' is-emoji' : ''}`;
    row.dataset.senderUid = msg.uid || '';
    if (currentSpeakingUids.has(msg.uid || '')) row.classList.add('is-speaking');
    const dot = document.createElement('span');
    dot.className = 'chat-msg-dot';
    dot.style.backgroundColor = msg.senderColor || '#8c6218';
    const body = document.createElement('div');
    body.className = 'chat-msg-meta';
    const nameEl = document.createElement('strong');
    nameEl.className = 'chat-msg-sender';
    nameEl.textContent = `${msg.role === 'asmaa' ? '👑 ' : ''}${msg.senderName}`;
    const textEl = document.createElement('span');
    textEl.className = 'chat-msg-text';
    textEl.textContent = msg.text;
    body.appendChild(nameEl);
    body.appendChild(textEl);
    row.appendChild(dot);
    row.appendChild(body);
    hallChatMessages.appendChild(row);
    while (hallChatMessages.children.length > 60) {
      hallChatMessages.firstElementChild?.remove();
    }
    hallChatMessages.scrollTop = hallChatMessages.scrollHeight;
  }

  let ludoController = null;
  const chatManager = createChatManager({
    onError: (msg) => {
      showToast(msg, 'error', 4000);
    },
    onMessage: (msg) => {
      appendChatRow(msg);
      const st = getState();
      if (st.user && msg.uid === st.user.uid) {
        playerAvatar?.showBubble(msg.text, 4.5);
      } else {
        multiplayer.showRemoteBubble(msg.uid, msg.text, 4.5);
      }
      ludoController?.showPlayerBubble(msg.uid, msg.text);

      if (hallChatPanel?.classList.contains('hidden')) {
        unreadChatCount += 1;
        if (chatUnreadBadge) {
          chatUnreadBadge.textContent = String(Math.min(99, unreadChatCount));
          chatUnreadBadge.classList.remove('hidden');
        }
      }
    },
  });

  function handleSendChat(text) {
    const res = chatManager.sendMessage(text, 'text');
    if (!res.ok && res.reason) {
      showToast(res.reason, 'warning', 2000);
    }
    return res;
  }

  function handleSendEmoji(emoji) {
    const res = chatManager.sendEmoji(emoji);
    if (!res.ok && res.reason) {
      showToast(res.reason, 'warning', 1800);
    }
    return res;
  }

  ludoController = createLudoController({
    onClose: () => {
      ludoFocusActive = false;
      const st = getState();
      if (st.user && !st.needsOnboarding) {
        controls.setEnabled(true);
      }
    },
    onToast: (msg, type, ms) => showToast(msg, type, ms),
    onSendChat: handleSendChat,
    onSendEmoji: handleSendEmoji,
    onRequestSeatCheck: () => isHallUnlocked(getState()),
  });

  btnChatToggle?.addEventListener('click', () => {
    const isHidden = hallChatPanel?.classList.toggle('hidden');
    if (!isHidden) {
      unreadChatCount = 0;
      chatUnreadBadge?.classList.add('hidden');
      if (hallChatMessages) hallChatMessages.scrollTop = hallChatMessages.scrollHeight;
    }
  });
  btnChatClose?.addEventListener('click', () => {
    hallChatPanel?.classList.add('hidden');
  });
  const submitHallChat = () => {
    if (!hallChatInput) return;
    const res = handleSendChat(hallChatInput.value);
    if (res?.ok) hallChatInput.value = '';
  };
  btnHallChatSend?.addEventListener('click', submitHallChat);
  hallChatInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitHallChat();
  });
  hallChatWidget?.querySelectorAll('[data-quick-emoji]')?.forEach((btn) => {
    btn.addEventListener('click', () => handleSendEmoji(btn.dataset.quickEmoji));
  });

  function openLudoGame() {
    const st = getState();
    if (!st.user || !st.profile) return;
    if (!isHallUnlocked(st)) {
      const rem = getRemainingCandlesCount(st);
      showToast(
        rem > 0
          ? `لعبة اللودو مقفولة — يتبقى ${rem} شموع في الممر أولاً.`
          : 'انفخي شموع التورتة أولاً لفتح لعبة اللودو.',
        'warning',
        3800
      );
      return;
    }
    if (activeZoneName !== 'hall') {
      enterHall();
    }
    ludoFocusActive = true;
    controls.setEnabled(false);
    updateInteractPrompt('', false);
    ludoController?.open(st.user, st.profile);
  }

  // حالة ممر الأصحاب وزيارة الغرف (المرحلة 4)
  let corridorZone = null;
  let corridorYear = ACTIVE_ROOM_YEAR;
  let corridorIsMemory = false;
  let corridorRooms = [];
  let corridorVisitedMap = {};
  let corridorCandlesBlown = false;
  let lastCorridorPos = null; // { x, z, yaw, playerFacing }
  let friendRoomZone = null;
  let activeFriendMeta = null;
  let torchPowerMode = 'strong'; // 'strong' | 'calm'

  // حالة قمة الرحلة ونفخ التورتة ورسالة هاشم (المرحلة 5)
  let micBlowDetector = null;
  let climaxActive = false;
  let climaxElapsed = 0;
  let climaxScrollOpened = false;
  let climaxStartedOnce = false;
  let typewriterTimerId = 0;
  let typewriterPaused = false;
  let typewriterDone = false;
  let typewriterLineIdx = 0;
  let typewriterCharIdx = 0;
  let typewriterLines = [];

  let activeModalId = '';
  let playbackWaveRafId = 0;

  // مراجع التفاعل مع نوافذ غرفة الزائر / الصاحب
  let activeFrameIndex = 0;
  let pendingVoicePayload = null;
  let pendingPreviewUrl = '';
  let voiceRecorder = null;

  // متغيرات اللاعب النشط
  let playerAvatar = null;
  let activePlayerKey = '';
  let seatedBench = null;
  let currentInteractable = null;

  // مراجع DOM للنوافذ التفاعلية
  const roomPhotoInput = document.getElementById('room-photo-input');
  const photoModal = document.getElementById('photo-modal');
  const photoModalTitle = document.getElementById('photo-modal-title');
  const photoModalPreview = document.getElementById('photo-modal-preview');
  const photoModalMeta = document.getElementById('photo-modal-meta');
  const btnPickFramePhoto = document.getElementById('btn-pick-frame-photo');
  const btnPickFrameLabel = document.getElementById('btn-pick-frame-label');

  const voiceModal = document.getElementById('voice-modal');
  const voiceModalTitle = document.getElementById('voice-modal-title');
  const voiceWaveformCanvas = document.getElementById('voice-waveform-canvas');
  const voiceTimerEl = document.getElementById('voice-timer');
  const voiceStatusText = document.getElementById('voice-status-text');
  const voiceAudioPreview = document.getElementById('voice-audio-preview');
  const btnVoicePlayVisit = document.getElementById('btn-voice-play-visit');
  const labelVoicePlayVisit = document.getElementById('label-voice-play-visit');
  const voiceEditControls = document.getElementById('voice-edit-controls');
  const btnVoiceRecord = document.getElementById('btn-voice-record');
  const btnVoiceStop = document.getElementById('btn-voice-stop');
  const btnVoiceSave = document.getElementById('btn-voice-save');
  const voiceFileInput = document.getElementById('voice-file-input');

  const candlesModal = document.getElementById('candles-modal');

  const blowModal = document.getElementById('blow-modal');
  const blowStatusText = document.getElementById('blow-status-text');
  const blowMeterFill = document.getElementById('blow-meter-fill');
  const btnStartMicBlow = document.getElementById('btn-start-mic-blow');
  const btnFallbackBlow = document.getElementById('btn-fallback-blow');

  const hashemMessageModal = document.getElementById('hashem-message-modal');
  const hashemMsgEyebrow = document.getElementById('hashem-msg-eyebrow');
  const hashemMsgTitle = document.getElementById('hashem-msg-title');
  const hashemMsgBody = document.getElementById('hashem-msg-body');
  const hashemMsgSignature = document.getElementById('hashem-msg-signature');
  const btnHashemSkip = document.getElementById('btn-hashem-skip');
  const btnHashemPause = document.getElementById('btn-hashem-pause');
  const btnOpenSurpriseDoor = document.getElementById('btn-open-surprise-door');

  const letterModal = document.getElementById('letter-modal');
  const letterModalTitle = document.getElementById('letter-modal-title');
  const letterTextarea = document.getElementById('letter-textarea');
  const letterCharCount = document.getElementById('letter-char-count');
  const btnLetterSave = document.getElementById('btn-letter-save');

  function applyLightingMood(mood) {
    if (mood === 'celebration') {
      // لحظة الانتصار بعد نفخ التورتة: الممر كله ينوّر بالدفء الملكي الذهبي!
      scene.background.copy(warmBg);
      scene.fog.color.copy(warmBg);
      scene.fog.density = 0.008;
      hemiLight.intensity = 1.68;
      keyLight.intensity = 1.9;
      renderer.toneMappingExposure = 1.32;
      return;
    }

    if (mood === 'corridor') {
      // شبه خفتان ملكي واضح المعالم — الجدران والسجاد والأبواب مرئية بوضوح وشعلة أسماء هي النجمة!
      scene.background.copy(corridorBg);
      scene.fog.color.copy(corridorBg);
      scene.fog.density = 0.021;
      hemiLight.intensity = 0.64;
      keyLight.intensity = 0.45;
      renderer.toneMappingExposure = 1.22;
      return;
    }

    // الإضاءة الملكية المشرقة الدافئة للبهو والغرف
    scene.background.copy(warmBg);
    scene.fog.color.copy(warmBg);
    scene.fog.density = mood === 'room' ? 0.008 : 0.015;
    hemiLight.intensity = 1.48;
    keyLight.intensity = 1.65;
    renderer.toneMappingExposure = 1.28;
  }

  function getActiveOwnerName() {
    const st = getState();
    return st.profile?.displayName || st.user?.displayName || 'الزائر';
  }

  function isFriendVisitMode() {
    return activeZoneName === 'friendRoom';
  }

  function getViewedRoomData() {
    return isFriendVisitMode() ? friendRoomZone?.getRoomData() : currentRoomData;
  }

  /**
   * التحقق من قابلية تعديل غرفة الزائر الشخصية (مقفولة في وضع visit دائماً)
   */
  function isRoomEditable() {
    if (isFriendVisitMode()) return false;
    const st = getState();
    if (!st.user) return false;
    const door19 = st.doorsSnapshot.find((d) => d.age === 19);
    return door19?.status === 'locked';
  }

  function syncCorridorStateCounts(rooms = corridorRooms, visitedMap = corridorVisitedMap, blown = corridorCandlesBlown) {
    const visitedCount = rooms.filter((r) => Boolean(visitedMap?.[r.uid])).length;
    setState({
      corridorRoomCount: rooms.length,
      visitedRoomCount: visitedCount,
      candlesBlown: Boolean(blown),
    });
  }

  function syncCorridorHud() {
    const inCorridorContext =
      activeZoneName === 'corridor' || activeZoneName === 'friendRoom';
    const visitedCount = corridorRooms.filter((r) => Boolean(corridorVisitedMap[r.uid])).length;
    updateCandlesCounter(visitedCount, corridorRooms.length, inCorridorContext);
    setTorchPowerButtonState(torchPowerMode, inCorridorContext);
  }

  function syncRoomChecklistUI() {
    const inMyRoom = activeZoneName === 'visitorRoom';
    updateRoomChecklist(currentRoomData, {
      visible: inMyRoom,
      editable: isRoomEditable(),
    });
    setRoomButtonMode(activeZoneName);
    syncCorridorHud();
  }

  function clearPendingVoiceUrl() {
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
      pendingPreviewUrl = '';
    }
  }

  function stopPlaybackWaveformLoop() {
    if (playbackWaveRafId) {
      cancelAnimationFrame(playbackWaveRafId);
      playbackWaveRafId = 0;
    }
  }

  function drawWaveformBars(levels = null) {
    if (!voiceWaveformCanvas) return;
    const ctx = voiceWaveformCanvas.getContext('2d');
    if (!ctx) return;
    const w = voiceWaveformCanvas.width;
    const h = voiceWaveformCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#fbf3df';
    ctx.fillRect(0, 0, w, h);

    const barCount = 24;
    const gap = 4;
    const barW = (w - gap * (barCount + 1)) / barCount;

    for (let i = 0; i < barCount; i++) {
      let amp = 0.08;
      if (levels && levels.length > 0) {
        const idx = Math.floor((i / barCount) * levels.length);
        amp = Math.max(0.08, levels[idx] / 255);
      }
      const barH = Math.max(6, amp * (h - 16));
      const x = gap + i * (barW + gap);
      const y = (h - barH) / 2;
      ctx.fillStyle = levels ? '#b87f24' : '#d8be89';
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 3);
      ctx.fill();
    }
  }

  function startPlaybackWaveformLoop() {
    stopPlaybackWaveformLoop();
    const bars = new Uint8Array(24);
    const loop = (ts) => {
      if (!voiceAudioPreview || voiceAudioPreview.paused || voiceAudioPreview.ended) {
        drawWaveformBars(null);
        playbackWaveRafId = 0;
        return;
      }
      const t = ts * 0.006;
      for (let i = 0; i < bars.length; i++) {
        const v = Math.abs(Math.sin(t + i * 0.45) * Math.cos(t * 0.6 - i * 0.25));
        bars[i] = Math.round(45 + v * 195);
      }
      drawWaveformBars(bars);
      if (voiceTimerEl && Number.isFinite(voiceAudioPreview.duration)) {
        voiceTimerEl.textContent = `${formatTimerMMSS(voiceAudioPreview.currentTime)} / ${formatTimerMMSS(voiceAudioPreview.duration)}`;
      }
      playbackWaveRafId = requestAnimationFrame(loop);
    };
    playbackWaveRafId = requestAnimationFrame(loop);
  }

  function stopVoiceRecorderOnly() {
    if (voiceRecorder) {
      try {
        voiceRecorder.dispose();
      } catch {
        // ignore
      }
      voiceRecorder = null;
    }
  }

  function stopMicBlowDetectorOnly() {
    if (micBlowDetector) {
      try {
        micBlowDetector.stop();
      } catch {
        // ignore
      }
      micBlowDetector = null;
    }
    if (blowMeterFill) blowMeterFill.style.width = '0%';
    if (btnStartMicBlow) btnStartMicBlow.disabled = false;
  }

  function stopHashemTypewriter() {
    if (typewriterTimerId) {
      clearTimeout(typewriterTimerId);
      typewriterTimerId = 0;
    }
  }

  function closeModal(modalId) {
    const targetId = modalId || activeModalId;
    if (!targetId) return;

    if (targetId === 'voice-modal') {
      stopVoiceRecorderOnly();
      stopPlaybackWaveformLoop();
      if (voiceAudioPreview) voiceAudioPreview.pause();
      resumeBgMusicAfterVoice();
      clearPendingVoiceUrl();
      pendingVoicePayload = null;
    }

    if (targetId === 'blow-modal') {
      stopMicBlowDetectorOnly();
    }

    if (targetId === 'hashem-message-modal') {
      stopHashemTypewriter();
      if (climaxActive) {
        climaxActive = false;
        setState({ cakeClimaxPlaying: false });
      }
    }

    const el = document.getElementById(targetId);
    el?.classList.add('hidden');
    if (activeModalId === targetId) activeModalId = '';

    const st = getState();
    if (st.user && !st.needsOnboarding && !climaxActive) {
      controls.setEnabled(true);
    }
  }

  function openModal(modalId) {
    if (activeModalId && activeModalId !== modalId) {
      closeModal(activeModalId);
    }
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('hidden');
    activeModalId = modalId;
    controls.setEnabled(false);
    updateInteractPrompt('', false);
  }

  // ==================== نافذة الصور (معاينة كبيرة + رفع للزائر) ====================
  function renderPhotoModalPreview(frameIdx) {
    if (!photoModalPreview) return;
    const viewed = getViewedRoomData();
    const url = viewed?.photos?.[frameIdx] || '';
    photoModalPreview.innerHTML = '';

    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = `صورة برواز ${frameIdx + 1}`;
      photoModalPreview.appendChild(img);
    } else {
      const empty = document.createElement('span');
      empty.className = 'photo-empty-note';
      empty.textContent = 'لم يتم تعليق صورة في هذا البرواز.';
      photoModalPreview.appendChild(empty);
    }
  }

  function openPhotoModal(frameIdx) {
    activeFrameIndex = frameIdx;
    const editable = isRoomEditable();
    const visiting = isFriendVisitMode();
    if (photoModalTitle) {
      photoModalTitle.textContent = visiting
        ? `صورة ${frameIdx + 1} من غرفة ${activeFriendMeta?.ownerName || 'الصديق'}`
        : `صورة رقم ${frameIdx + 1}`;
    }
    renderPhotoModalPreview(frameIdx);

    const hasPhoto = Boolean(getViewedRoomData()?.photos?.[frameIdx]);
    if (btnPickFrameLabel) {
      btnPickFrameLabel.textContent = hasPhoto ? 'تغيير الصورة' : 'اختيار وتعليق صورة';
    }
    if (btnPickFramePhoto) {
      btnPickFramePhoto.classList.toggle('hidden', !editable);
      btnPickFramePhoto.disabled = false;
    }
    if (photoModalMeta) {
      photoModalMeta.textContent = visiting
        ? 'معاينة بحجم كبير — كل صورة تحمل ذكرى جميلة لأسماء.'
        : editable
          ? 'تُضغط الصورة تلقائياً (حد أقصى 720px و≤ 120KB) وتُحفظ مجاناً في Firestore.'
          : 'تم قفل الغرفة للقراءة فقط بعد حلول يوم 25 يناير 2027.';
    }
    openModal('photo-modal');
  }

  btnPickFramePhoto?.addEventListener('click', () => {
    if (!isRoomEditable()) return;
    if (roomPhotoInput) {
      roomPhotoInput.value = '';
      roomPhotoInput.click();
    }
  });

  roomPhotoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const st = getState();
    if (!file || !st.user || !isRoomEditable()) return;

    const prevText = btnPickFrameLabel?.textContent || 'اختيار وتعليق صورة';
    try {
      if (btnPickFramePhoto) btnPickFramePhoto.disabled = true;
      if (btnPickFrameLabel) btnPickFrameLabel.textContent = 'جاري الضغط والرفع...';

      const ownerName = getActiveOwnerName();
      const { room, sizeKb } = await saveVisitorRoomPhoto(
        st.user,
        ACTIVE_ROOM_YEAR,
        activeFrameIndex,
        file,
        ownerName
      );
      currentRoomData = room;
      visitorRoom?.applyRoomData(room, ownerName);
      renderPhotoModalPreview(activeFrameIndex);
      syncRoomChecklistUI();
      playChime('success');
      showToast(
        `تم تعليق صورة رقم ${activeFrameIndex + 1} على الجدار بنجاح (${sizeKb} KB).`,
        'success',
        3200
      );
      if (btnPickFrameLabel) btnPickFrameLabel.textContent = 'تغيير الصورة';
    } catch (err) {
      console.error('Room photo upload error:', err);
      showToast(err.message || 'تعذّر رفع الصورة حالياً.', 'error', 3600);
      if (btnPickFrameLabel) btnPickFrameLabel.textContent = prevText;
    } finally {
      if (btnPickFramePhoto) btnPickFramePhoto.disabled = false;
    }
  });

  // ==================== نافذة التسجيل / تشغيل رسالة الصديق (الراديو القديم) ====================
  voiceAudioPreview?.addEventListener('play', () => {
    pauseBgMusicForVoice();
    startPlaybackWaveformLoop();
    if (labelVoicePlayVisit) {
      labelVoicePlayVisit.textContent = 'إيقاف مؤقت';
    }
  });
  voiceAudioPreview?.addEventListener('pause', () => {
    stopPlaybackWaveformLoop();
    resumeBgMusicAfterVoice();
    if (labelVoicePlayVisit) {
      const nm = activeFriendMeta?.ownerName || 'الصديق';
      labelVoicePlayVisit.textContent = `تشغيل رسالة ${nm}`;
    }
  });
  voiceAudioPreview?.addEventListener('ended', () => {
    stopPlaybackWaveformLoop();
    resumeBgMusicAfterVoice();
    drawWaveformBars(null);
    if (labelVoicePlayVisit) {
      const nm = activeFriendMeta?.ownerName || 'الصديق';
      labelVoicePlayVisit.textContent = `إعادة رسالة ${nm}`;
    }
  });

  btnVoicePlayVisit?.addEventListener('click', () => {
    if (!voiceAudioPreview || !voiceAudioPreview.src) return;
    if (voiceAudioPreview.paused) {
      voiceAudioPreview.play().catch(() => {
        showToast('اضغط زر التشغيل أسفل الموجات للاستماع.', 'info', 2600);
      });
    } else {
      voiceAudioPreview.pause();
    }
  });

  function openVoiceModal() {
    stopVoiceRecorderOnly();
    stopPlaybackWaveformLoop();
    clearPendingVoiceUrl();
    pendingVoicePayload = null;

    const editable = isRoomEditable();
    const visiting = isFriendVisitMode();
    const viewed = getViewedRoomData();
    const existingUrl = viewed?.voiceUrl || '';
    const existingDur = viewed?.voiceDurationSec || 0;
    const ownerLabel = visiting ? activeFriendMeta?.ownerName || 'الصديق' : 'أسماء';

    drawWaveformBars(null);

    if (voiceModalTitle) {
      voiceModalTitle.textContent = visiting
        ? `رسالة ${ownerLabel} الصوتية`
        : 'رسالة صوتية لأسماء';
    }

    if (btnVoicePlayVisit) {
      const showVisitPlay = visiting && Boolean(existingUrl);
      btnVoicePlayVisit.classList.toggle('hidden', !showVisitPlay);
      if (labelVoicePlayVisit) {
        labelVoicePlayVisit.textContent = `تشغيل رسالة ${ownerLabel}`;
      }
    }

    if (btnVoiceRecord) {
      btnVoiceRecord.classList.remove('hidden');
      btnVoiceRecord.disabled = false;
      btnVoiceRecord.textContent = existingUrl ? 'إعادة تسجيل فويس جديد' : 'بدء التسجيل';
    }
    btnVoiceStop?.classList.add('hidden');
    btnVoiceSave?.classList.add('hidden');
    if (btnVoiceSave) btnVoiceSave.disabled = false;
    voiceEditControls?.classList.toggle('hidden', !editable);

    if (voiceAudioPreview) {
      if (existingUrl) {
        voiceAudioPreview.src = existingUrl;
        voiceAudioPreview.classList.remove('hidden');
      } else {
        voiceAudioPreview.removeAttribute('src');
        voiceAudioPreview.classList.add('hidden');
      }
    }

    if (voiceTimerEl) {
      voiceTimerEl.textContent = `${formatTimerMMSS(existingDur)} / 00:40`;
    }
    if (voiceStatusText) {
      if (visiting) {
        voiceStatusText.textContent = existingUrl
          ? `اضغط «شغّل رسالة ${ownerLabel}» للاستماع (تتوقف موسيقى الخلفية مؤقتاً ثم تعود).`
          : `لم يسجّل ${ownerLabel} رسالة صوتية بعد — اقرئي رسالته على اللوح الخشبي.`;
      } else {
        voiceStatusText.textContent = existingUrl
          ? editable
            ? 'يوجد تسجيل محفوظ بالأسفل. يمكنك سماعه أو تسجيل رسالة جديدة.'
            : 'تسجيلك الصوتي محفوظ (وضع القراءة فقط).'
          : editable
            ? 'اضغط «بدء التسجيل» وتحدّث بصوت واضح (حتى 40 ثانية — جودة مضغوطة لباقة Spark).'
            : 'لا يوجد تسجيل صوتي في هذه الغرفة.';
      }
    }

    openModal('voice-modal');
  }

  btnVoiceRecord?.addEventListener('click', async () => {
    if (!isRoomEditable()) return;
    stopVoiceRecorderOnly();
    clearPendingVoiceUrl();
    pendingVoicePayload = null;

    if (voiceAudioPreview) {
      voiceAudioPreview.pause();
      voiceAudioPreview.classList.add('hidden');
    }
    btnVoiceSave?.classList.add('hidden');
    btnVoiceRecord?.classList.add('hidden');
    btnVoiceStop?.classList.remove('hidden');
    if (voiceStatusText) voiceStatusText.textContent = 'جارٍ التسجيل... تحدّث الآن.';

    voiceRecorder = createVoiceRecorder({
      onTick: (elapsed, maxSec) => {
        if (voiceTimerEl) {
          voiceTimerEl.textContent = `${formatTimerMMSS(elapsed)} / ${formatTimerMMSS(maxSec)}`;
        }
      },
      onLevelData: (arr) => {
        drawWaveformBars(arr);
      },
      onStop: ({ blob, mimeType, durationSec }) => {
        voiceRecorder = null;
        pendingVoicePayload = { blob, mimeType, durationSec };
        clearPendingVoiceUrl();
        pendingPreviewUrl = URL.createObjectURL(blob);

        if (voiceAudioPreview) {
          voiceAudioPreview.src = pendingPreviewUrl;
          voiceAudioPreview.classList.remove('hidden');
        }
        drawWaveformBars(null);
        btnVoiceStop?.classList.add('hidden');
        btnVoiceRecord?.classList.remove('hidden');
        if (btnVoiceRecord) btnVoiceRecord.textContent = 'إعادة التسجيل';
        btnVoiceSave?.classList.remove('hidden');

        const sizeKb = Math.max(1, Math.round(blob.size / 1024));
        if (voiceStatusText) {
          voiceStatusText.textContent = `تم التسجيل (${durationSec} ثانية · ${sizeKb} KB). اسمعه ثم اضغط حفظ.`;
        }
        if (voiceTimerEl) {
          voiceTimerEl.textContent = `${formatTimerMMSS(durationSec)} / 00:40`;
        }
      },
      onError: (msg) => {
        voiceRecorder = null;
        drawWaveformBars(null);
        btnVoiceStop?.classList.add('hidden');
        btnVoiceRecord?.classList.remove('hidden');
        if (voiceStatusText) voiceStatusText.textContent = msg;
        showToast(msg, 'warning', 4200);
      },
    });

    await voiceRecorder.start();
  });

  btnVoiceStop?.addEventListener('click', () => {
    voiceRecorder?.stop();
  });

  voiceFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !isRoomEditable()) return;
    try {
      stopVoiceRecorderOnly();
      const { durationSec } = await validateAudioFile(file);
      pendingVoicePayload = {
        blob: file,
        mimeType: file.type || 'audio/mpeg',
        durationSec: durationSec || 0,
      };
      clearPendingVoiceUrl();
      pendingPreviewUrl = URL.createObjectURL(file);

      if (voiceAudioPreview) {
        voiceAudioPreview.src = pendingPreviewUrl;
        voiceAudioPreview.classList.remove('hidden');
      }
      btnVoiceStop?.classList.add('hidden');
      btnVoiceRecord?.classList.remove('hidden');
      btnVoiceSave?.classList.remove('hidden');
      if (voiceTimerEl) {
        voiceTimerEl.textContent = `${formatTimerMMSS(durationSec)} / 00:40`;
      }
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      if (voiceStatusText) {
        voiceStatusText.textContent = `الملف الصوتي جاهز (${sizeKb} KB). اضغط «حفظ الفويس في الغرفة».`;
      }
    } catch (err) {
      showToast(err.message || 'تعذّر قبول الملف الصوتي.', 'warning', 3800);
    } finally {
      e.target.value = '';
    }
  });

  btnVoiceSave?.addEventListener('click', async () => {
    const st = getState();
    if (!st.user || !pendingVoicePayload || !isRoomEditable()) return;
    try {
      btnVoiceSave.disabled = true;
      btnVoiceSave.textContent = 'جاري حفظ الفويس...';
      const ownerName = getActiveOwnerName();
      const saved = await saveVisitorRoomVoice(
        st.user,
        ACTIVE_ROOM_YEAR,
        pendingVoicePayload,
        ownerName
      );
      currentRoomData = saved;
      visitorRoom?.applyRoomData(saved, ownerName);
      syncRoomChecklistUI();
      playChime('success');
      showToast('تم حفظ رسالتك الصوتية في الراديو الكلاسيكي بنجاح.', 'success', 3200);
      closeModal('voice-modal');
    } catch (err) {
      console.error('Save voice error:', err);
      showToast(err.message || 'تعذّر حفظ التسجيل الصوتي.', 'error', 3600);
    } finally {
      btnVoiceSave.disabled = false;
      btnVoiceSave.textContent = 'حفظ الفويس في الغرفة';
    }
  });

  // ==================== نافذة الرسالة (كتابة للزائر / قراءة كاملة لأسماء) ====================
  function updateLetterCounter() {
    if (!letterCharCount || !letterTextarea) return;
    letterCharCount.textContent = `${letterTextarea.value.length} / 500`;
  }

  function openLetterModal() {
    const editable = isRoomEditable();
    const visiting = isFriendVisitMode();
    const viewed = getViewedRoomData();
    if (letterModalTitle) {
      letterModalTitle.textContent = visiting
        ? `رسالة ${activeFriendMeta?.ownerName || 'الصديق'} إلى أسماء`
        : 'اكتب رسالتك لأسماء';
    }
    if (letterTextarea) {
      letterTextarea.value = viewed?.letter || (visiting ? 'لم تُكتب رسالة بعد.' : '');
      letterTextarea.readOnly = !editable;
    }
    updateLetterCounter();
    if (btnLetterSave) {
      btnLetterSave.classList.toggle('hidden', !editable);
      btnLetterSave.disabled = false;
    }
    openModal('letter-modal');
  }

  letterTextarea?.addEventListener('input', updateLetterCounter);

  btnLetterSave?.addEventListener('click', async () => {
    const st = getState();
    if (!st.user || !isRoomEditable() || !letterTextarea) return;
    try {
      btnLetterSave.disabled = true;
      btnLetterSave.textContent = 'جاري الحفظ...';
      const ownerName = getActiveOwnerName();
      const saved = await saveVisitorRoomLetter(
        st.user,
        ACTIVE_ROOM_YEAR,
        letterTextarea.value,
        ownerName
      );
      currentRoomData = saved;
      visitorRoom?.applyRoomData(saved, ownerName);
      syncRoomChecklistUI();
      playChime('success');
      showToast('تمت كتابة رسالتك على اللوح الملكي بنجاح.', 'success', 3000);
      closeModal('letter-modal');
    } catch (err) {
      console.error('Save letter error:', err);
      showToast(err.message || 'تعذّر حفظ الرسالة.', 'error', 3400);
    } finally {
      btnLetterSave.disabled = false;
      btnLetterSave.textContent = 'حفظ الرسالة على اللوح';
    }
  });

  // ==================== نافذة نفخ التورتة ورسالة هاشم الكبيرة (المرحلة 5) ====================
  function renderHashemFullMessage() {
    stopHashemTypewriter();
    if (!hashemMsgBody) return;
    hashemMsgBody.innerHTML = '';
    for (const lineText of typewriterLines) {
      const p = document.createElement('p');
      p.className = 'hashem-msg-line';
      p.textContent = lineText;
      hashemMsgBody.appendChild(p);
    }
    hashemMsgSignature?.classList.remove('hidden');
    typewriterDone = true;
    typewriterPaused = false;
    if (btnHashemPause) btnHashemPause.classList.add('hidden');
    if (btnHashemSkip) btnHashemSkip.classList.add('hidden');
  }

  function stepHashemTypewriter() {
    if (typewriterDone || typewriterPaused || !hashemMsgBody) return;
    if (typewriterLineIdx >= typewriterLines.length) {
      hashemMsgSignature?.classList.remove('hidden');
      typewriterDone = true;
      if (btnHashemPause) btnHashemPause.classList.add('hidden');
      if (btnHashemSkip) btnHashemSkip.classList.add('hidden');
      return;
    }

    const currentLine = typewriterLines[typewriterLineIdx];
    let p = hashemMsgBody.children[typewriterLineIdx];
    if (!p) {
      p = document.createElement('p');
      p.className = 'hashem-msg-line';
      hashemMsgBody.appendChild(p);
    }

    typewriterCharIdx += 1;
    p.textContent = currentLine.slice(0, typewriterCharIdx);

    if (typewriterCharIdx >= currentLine.length) {
      typewriterLineIdx += 1;
      typewriterCharIdx = 0;
      typewriterTimerId = window.setTimeout(stepHashemTypewriter, 520);
    } else {
      typewriterTimerId = window.setTimeout(stepHashemTypewriter, 28);
    }
  }

  function openHashemMessageScroll() {
    stopHashemTypewriter();
    typewriterLines = Array.isArray(HASHEM_BIG_MESSAGE.lines)
      ? [...HASHEM_BIG_MESSAGE.lines]
      : [];
    typewriterLineIdx = 0;
    typewriterCharIdx = 0;
    typewriterPaused = false;
    typewriterDone = false;

    if (hashemMsgEyebrow) hashemMsgEyebrow.textContent = HASHEM_BIG_MESSAGE.eyebrow || '';
    if (hashemMsgTitle) hashemMsgTitle.textContent = HASHEM_BIG_MESSAGE.title || '';
    if (hashemMsgBody) hashemMsgBody.innerHTML = '';
    if (hashemMsgSignature) {
      hashemMsgSignature.textContent = HASHEM_BIG_MESSAGE.signature || '';
      hashemMsgSignature.classList.add('hidden');
    }
    if (btnHashemSkip) {
      btnHashemSkip.classList.remove('hidden');
    }
    if (btnHashemPause) {
      btnHashemPause.classList.remove('hidden');
      btnHashemPause.textContent = 'إيقاف مؤقت';
    }

    openModal('hashem-message-modal');
    stepHashemTypewriter();
  }

  function runCakeClimaxSequence() {
    if (!corridorZone || climaxStartedOnce) return;
    climaxStartedOnce = true;

    stopMicBlowDetectorOnly();
    closeModal('blow-modal');
    controls.setEnabled(false);

    climaxActive = true;
    climaxElapsed = 0;
    climaxScrollOpened = false;
    setState({ cakeClimaxPlaying: true });

    corridorZone.startBlowOutSequence(async () => {
      corridorCandlesBlown = true;
      try {
        await saveCandlesBlownState(corridorYear, true);
      } catch (err) {
        console.warn('Could not persist candlesBlown:', err);
      }
      syncCorridorStateCounts(corridorRooms, corridorVisitedMap, true);
      corridorZone?.setVisitedMap(corridorVisitedMap, true);

      // إنارة القصر والممر بالكامل + الكونفيتي + موسيقى عيد الميلاد الاحتفالية!
      applyLightingMood('celebration');
      corridorZone?.launchConfetti();
      playBirthdayFanfare();
      showToast('أُطفئت جميع الشموع. تحقّقت الأمنية.', 'success', 3800);
    });
  }

  function openBlowModal() {
    stopMicBlowDetectorOnly();
    climaxStartedOnce = false;
    if (blowStatusText) {
      blowStatusText.textContent =
        'اضغطي «ابدئي النفخ بالمايك» وانفخي برفق باتجاه الميكروفون حتى يمتلئ المؤشر!';
    }
    if (blowMeterFill) blowMeterFill.style.width = '0%';
    if (btnStartMicBlow) btnStartMicBlow.disabled = false;
    openModal('blow-modal');
  }

  btnStartMicBlow?.addEventListener('click', async () => {
    stopMicBlowDetectorOnly();
    if (btnStartMicBlow) btnStartMicBlow.disabled = true;
    if (blowStatusText) {
      blowStatusText.textContent = 'المايك يعمل الآن — خدي نفساً عميقاً وانفخي باتجاه الميكروفون.';
    }
    micBlowDetector = createMicBlowDetector({
      onLevel: (levelNorm) => {
        if (blowMeterFill) {
          blowMeterFill.style.width = `${Math.min(100, Math.round(levelNorm * 140))}%`;
        }
      },
      onBlowDetected: () => {
        if (blowMeterFill) blowMeterFill.style.width = '100%';
        if (blowStatusText) blowStatusText.textContent = 'وصل نفخك للشموع.';
        window.setTimeout(() => runCakeClimaxSequence(), 220);
      },
      onError: (msg) => {
        micBlowDetector = null;
        if (btnStartMicBlow) btnStartMicBlow.disabled = false;
        if (blowMeterFill) blowMeterFill.style.width = '0%';
        if (blowStatusText) blowStatusText.textContent = msg;
        showToast(msg, 'warning', 4200);
      },
    });
    await micBlowDetector.start();
  });

  btnFallbackBlow?.addEventListener('click', () => {
    runCakeClimaxSequence();
  });

  btnHashemSkip?.addEventListener('click', () => {
    renderHashemFullMessage();
  });

  btnHashemPause?.addEventListener('click', () => {
    if (typewriterDone) return;
    typewriterPaused = !typewriterPaused;
    if (btnHashemPause) {
      btnHashemPause.textContent = typewriterPaused ? 'استئناف الكتابة' : 'إيقاف مؤقت';
    }
    if (typewriterPaused) {
      stopHashemTypewriter();
    } else {
      stepHashemTypewriter();
    }
  });

  btnOpenSurpriseDoor?.addEventListener('click', () => {
    stopHashemTypewriter();
    climaxActive = false;
    setState({ cakeClimaxPlaying: false });
    closeModal('hashem-message-modal');
    if (corridorZone) {
      corridorZone.setDoubleDoorOpen(true);
    }
    applyLightingMood('celebration');
    playDoorOpenShimmer();
    enterHall();
  });

  // إغلاق أي مودال عند الضغط على زر الإغلاق أو الخلفية
  for (const btn of document.querySelectorAll('[data-close-modal]')) {
    btn.addEventListener('click', () => {
      closeModal(btn.dataset.closeModal);
    });
  }
  for (const modalEl of [photoModal, voiceModal, letterModal, candlesModal, blowModal]) {
    modalEl?.addEventListener('click', (e) => {
      if (e.target === modalEl) closeModal(modalEl.id);
    });
  }

  // ==================== التنقل: ممر الأصحاب بالشعلة (المرحلة 4) ====================
  function hideAllZones() {
    lobby.root.visible = false;
    if (visitorRoom) visitorRoom.root.visible = false;
    if (corridorZone) corridorZone.root.visible = false;
    if (friendRoomZone) friendRoomZone.root.visible = false;
    if (hallZone) hallZone.root.visible = false;
  }

  function enterHall() {
    const st = getState();
    if (!st.user || st.needsOnboarding) return;
    if (!isHallUnlocked(st)) {
      const rem = getRemainingCandlesCount(st);
      showToast(
        rem > 0
          ? `قاعة الاحتفال مقفلة — يتبقى ${rem} شموع في الممر أولاً.`
          : 'انفخي شموع التورتة أولاً لفتح قاعة الاحتفال.',
        'warning',
        3800
      );
      return;
    }

    if (!hallZone) {
      hallZone = createCelebrationHallZone(textures);
      scene.add(hallZone.root);
    }

    if (activeModalId) closeModal(activeModalId);
    if (seatedBench) standUpFromBench();
    disposeFriendRoom();
    hideAllZones();
    hallZone.root.visible = true;
    activeZoneName = 'hall';
    applyLightingMood('celebration');

    if (playerAvatar) {
      playerAvatar.setTorchEnabled(false);
      setTorchButtonState(false);
      const sp = hallZone.getSpawnPos();
      playerAvatar.root.position.set(sp.x, 0, sp.z);
      playerAvatar.root.rotation.y = Math.PI;
      playerAvatar.setPose('idle');
    }
    controls.setYaw(0);

    setState({ currentZone: 'hall', dockCollapsed: true });
    hallChatWidget?.classList.remove('hidden');
    syncRoomChecklistUI();
    startHallMusic();
    playChime('open');
    showToast(
      st.user.role === 'asmaa'
        ? 'أهلاً بك يا أسماء في قاعة الاحتفال. عرش الملكة في صدر القاعة ينتظرك.'
        : 'أهلاً بك في قاعة الاحتفال. يمكنك الجلوس مع الأصحاب أو التجهّز للعبة اللودو.',
      'success',
      4200
    );
  }

  function exitHallToLobby() {
    if (activeModalId) closeModal(activeModalId);
    ludoController?.close();
    ludoFocusActive = false;
    if (seatedBench) standUpFromBench();
    stopHallMusic();
    hideAllZones();
    lobby.root.visible = true;
    activeZoneName = 'lobby';
    applyLightingMood('palace');

    if (playerAvatar) {
      playerAvatar.root.position.set(0, 0, 7.6);
      playerAvatar.root.rotation.y = Math.PI;
      playerAvatar.setPose('idle');
    }
    controls.setYaw(0);

    setState({ currentZone: 'lobby' });
    syncRoomChecklistUI();
    playChime('success');
    showToast('عدت إلى بهو الأبواب السبعة.', 'info', 2200);
  }

  function disposeFriendRoom() {
    if (friendRoomZone) {
      scene.remove(friendRoomZone.root);
      friendRoomZone.dispose();
      friendRoomZone = null;
    }
    activeFriendMeta = null;
  }

  async function enterCorridor(year = ACTIVE_ROOM_YEAR, options = {}) {
    const { isMemoryMode = false, returnSpot = null } = options;
    const st = getState();
    if (!st.user || st.needsOnboarding) return;

    try {
      const [rooms, visitedMap, celebration] = await Promise.all([
        listRoomsByYear(year),
        getVisitedRooms(year),
        getCelebrationState(year),
      ]);
      corridorYear = Number(year);
      corridorIsMemory = Boolean(isMemoryMode);
      corridorRooms = rooms;
      corridorVisitedMap = visitedMap || {};
      corridorCandlesBlown = Boolean(celebration?.candlesBlown);
      climaxActive = false;
      climaxScrollOpened = false;
      climaxStartedOnce = false;

      syncCorridorStateCounts(corridorRooms, corridorVisitedMap, corridorCandlesBlown);

      // إعادة بناء الممر ديناميكياً إذا تغيّرت السنة أو عدد الغرف
      if (corridorZone) {
        scene.remove(corridorZone.root);
        corridorZone.dispose();
        corridorZone = null;
      }
      corridorZone = createCorridorZone(textures, {
        year: corridorYear,
        rooms: corridorRooms,
        visitedMap: corridorVisitedMap,
        candlesBlown: corridorCandlesBlown,
        isMemoryMode: corridorIsMemory,
      });
      scene.add(corridorZone.root);

      const alreadyCompleted =
        corridorRooms.length > 0 &&
        corridorRooms.every((r) => Boolean(corridorVisitedMap[r.uid])) &&
        corridorCandlesBlown;
      if (alreadyCompleted) {
        corridorZone.setDoubleDoorOpen(true);
      }

      disposeFriendRoom();
      if (seatedBench) standUpFromBench();
      hideAllZones();
      corridorZone.root.visible = true;
      activeZoneName = 'corridor';
      applyLightingMood(alreadyCompleted ? 'celebration' : 'corridor');

      // تفعيل الشعلة تلقائياً داخل الممر لمتعة الإضاءة التفاعلية
      if (playerAvatar) {
        playerAvatar.setTorchEnabled(true);
        playerAvatar.setTorchPower(torchPowerMode);
        setTorchButtonState(true);

        const spawn = returnSpot || corridorZone.getSpawnAtStart();
        playerAvatar.root.position.set(spawn.x, 0, spawn.z);
        playerAvatar.root.rotation.y =
          typeof spawn.playerFacing === 'number' ? spawn.playerFacing : Math.PI;
        playerAvatar.setPose('idle');
        controls.setYaw(typeof spawn.yaw === 'number' ? spawn.yaw : 0);
      }

      setState({ currentZone: 'corridor', dockCollapsed: true });
      syncRoomChecklistUI();
      if (!returnSpot) {
        playChime('open');
        showToast(
          isMemoryMode
            ? `أهلاً بك في ممر ذكريات ${year} (${rooms.length} غرفة متاحة للاستكشاف).`
            : `أهلاً بك في ممر الأصحاب (${rooms.length} غرفة) — اتبعي النجمة الذهبية بالشعلة.`,
          'success',
          3800
        );
      }
    } catch (err) {
      console.error('Enter corridor error:', err);
      showToast('تعذّر تحميل ممر الأصحاب حالياً.', 'error');
    }
  }

  async function enterFriendRoom(roomMeta) {
    if (!corridorZone || !roomMeta) return;

    // حفظ نقطة العودة الدقيقة داخل الممر أمام نفس الباب!
    lastCorridorPos = corridorZone.getReturnSpotForDoor(roomMeta.uid);

    try {
      showToast(`جاري تحميل صور وصوت غرفة ${roomMeta.ownerName}...`, 'info', 2000);
      const fullRoom = await getVisitorRoom(corridorYear, roomMeta.uid, { includeMedia: true });
      const { visitedMap, isFirstVisit } = await markRoomVisited(
        corridorYear,
        roomMeta.uid,
        { ownerName: roomMeta.ownerName }
      );
      corridorVisitedMap = visitedMap;
      syncCorridorStateCounts(corridorRooms, corridorVisitedMap, corridorCandlesBlown);
      corridorZone.setVisitedMap(corridorVisitedMap, corridorCandlesBlown);

      disposeFriendRoom();
      activeFriendMeta = roomMeta;
      friendRoomZone = createVisitorRoomZone(textures, {
        ownerName: roomMeta.ownerName,
        initialData: fullRoom,
        mode: 'visit',
        exitLabel: 'رجوع للممر ↩',
        ownerAvatarColor: roomMeta.avatarColor || '#2c7a7b',
        showSparkBurst: isFirstVisit,
      });
      scene.add(friendRoomZone.root);

      hideAllZones();
      friendRoomZone.root.visible = true;
      activeZoneName = 'friendRoom';
      applyLightingMood('room');

      if (playerAvatar) {
        playerAvatar.root.position.set(0, 0, 2.7);
        playerAvatar.root.rotation.y = Math.PI;
        playerAvatar.setPose('idle');
      }
      controls.setYaw(0);

      setState({ currentZone: 'friendRoom', dockCollapsed: true });
      syncRoomChecklistUI();

      if (isFirstVisit) {
        playCandleLitChime();
        showToast(
          `أُضيئت شمعة ${roomMeta.ownerName} على التورتة. استمتعي بالصور والرسالة.`,
          'success',
          4000
        );
      } else {
        playChime('open');
        showToast(`أهلاً بك في غرفة ${roomMeta.ownerName}.`, 'info', 2400);
      }
    } catch (err) {
      console.error('Enter friend room error:', err);
      showToast('تعذّر فتح غرفة الصاحب حالياً.', 'error');
    }
  }

  function exitFriendRoomToCorridor() {
    if (activeModalId) closeModal(activeModalId);
    disposeFriendRoom();
    hideAllZones();
    if (corridorZone) corridorZone.root.visible = true;
    activeZoneName = 'corridor';
    // قاعدة الخروج الحاسمة: ترجع أسماء إلى نفس الباب في الممر بالضبط!
    const allDone =
      corridorRooms.length > 0 &&
      corridorRooms.every((r) => Boolean(corridorVisitedMap[r.uid])) &&
      corridorCandlesBlown;
    applyLightingMood(allDone ? 'celebration' : 'corridor');

    // قاعدة الخروج الحاسمة: ترجع أسماء إلى نفس الباب في الممر بالضبط!
    const spot = lastCorridorPos || corridorZone?.getSpawnAtStart() || { x: 0, z: 1.6, yaw: 0 };
    if (playerAvatar) {
      playerAvatar.root.position.set(spot.x, 0, spot.z);
      playerAvatar.root.rotation.y =
        typeof spot.playerFacing === 'number' ? spot.playerFacing : Math.PI;
      playerAvatar.setPose('idle');
      controls.setYaw(typeof spot.yaw === 'number' ? spot.yaw : 0);
    }

    setState({ currentZone: 'corridor' });
    syncRoomChecklistUI();
    playChime('success');
  }

  function exitCorridorToLobby() {
    if (activeModalId) closeModal(activeModalId);
    disposeFriendRoom();
    hideAllZones();
    lobby.root.visible = true;
    activeZoneName = 'lobby';
    applyLightingMood('palace');

    if (playerAvatar) {
      playerAvatar.root.position.set(0, 0, 7.6);
      playerAvatar.root.rotation.y = Math.PI;
      playerAvatar.setPose('idle');
    }
    controls.setYaw(0);

    setState({ currentZone: 'lobby' });
    syncRoomChecklistUI();
    playChime('success');
    showToast('عدتِ إلى بهو الأبواب السبعة.', 'info', 2200);
  }

  // ==================== التنقل: غرفة الزائر الشخصية (المرحلة 3) ====================
  async function enterVisitorRoom() {
    const st = getState();
    if (!st.user || st.needsOnboarding) return;

    const door19 = st.doorsSnapshot.find((d) => d.age === 19);
    if (st.user.role === 'asmaa' && door19?.status === 'locked') {
      showToast(
        'غرف الزوار مغلقة حتى 25 يناير 2027 بتوقيت السيرفر — مفاجآت أصحابك قيد التجهيز.',
        'info',
        3800
      );
      return;
    }

    // إذا كان يوم 25 يناير مفتوحاً لأسماء، نُدخلها ممر الأصحاب مباشرة عند ضغط الزر!
    if (st.user.role === 'asmaa' && door19?.status === 'open') {
      enterCorridor(ACTIVE_ROOM_YEAR, { isMemoryMode: false });
      return;
    }

    const ownerName = getActiveOwnerName();
    try {
      showToast('جاري تحميل غرفتك...', 'info', 1800);
      const savedRoom = await getVisitorRoom(ACTIVE_ROOM_YEAR, st.user.uid, { includeMedia: true });
      currentRoomData = savedRoom;

      if (!visitorRoom || visitorRoomOwnerUid !== st.user.uid) {
        if (visitorRoom) {
          scene.remove(visitorRoom.root);
          visitorRoom.dispose();
        }
        visitorRoom = createVisitorRoomZone(textures, {
          ownerName,
          initialData: savedRoom,
          mode: 'edit',
          exitLabel: 'العودة للبهو ↩',
        });
        visitorRoomOwnerUid = st.user.uid;
        scene.add(visitorRoom.root);
      } else {
        visitorRoom.applyRoomData(savedRoom, ownerName);
      }

      if (seatedBench) standUpFromBench();
      hideAllZones();
      visitorRoom.root.visible = true;
      activeZoneName = 'visitorRoom';
      applyLightingMood('room');

      if (playerAvatar) {
        playerAvatar.root.position.set(0, 0, 2.6);
        playerAvatar.root.rotation.y = Math.PI;
        playerAvatar.setPose('idle');
      }
      controls.setYaw(0);

      setState({ currentZone: 'visitorRoom', dockCollapsed: true });
      syncRoomChecklistUI();
      playChime('open');

      const editable = isRoomEditable();
      showToast(
        editable
          ? 'أهلاً بك في غرفتك! اقترب من البراويز أو الراديو أو اللوح للتجهيز.'
          : 'غرفتك مفتوحة الآن في وضع القراءة فقط (بعد 25 يناير 2027).',
        'success',
        3600
      );
    } catch (err) {
      console.error('Enter visitor room error:', err);
      showToast('تعذّر تحميل بيانات غرفتك حالياً.', 'error');
    }
  }

  function exitVisitorRoom({ silent = false } = {}) {
    if (activeModalId) closeModal(activeModalId);
    hideAllZones();
    lobby.root.visible = true;
    activeZoneName = 'lobby';
    applyLightingMood('palace');

    if (playerAvatar) {
      playerAvatar.root.position.set(0, 0, 7.6);
      playerAvatar.root.rotation.y = Math.PI;
      playerAvatar.setPose('idle');
    }
    controls.setYaw(0);

    setState({ currentZone: 'lobby' });
    syncRoomChecklistUI();
    if (!silent) {
      playChime('success');
      showToast('عدت إلى بهو الأبواب السبعة.', 'info', 2200);
    }
  }

  function toggleVisitorRoom() {
    if (activeZoneName === 'hall') {
      exitHallToLobby();
    } else if (activeZoneName === 'friendRoom') {
      exitFriendRoomToCorridor();
    } else if (activeZoneName === 'visitorRoom') {
      exitVisitorRoom();
    } else if (activeZoneName === 'corridor') {
      exitCorridorToLobby();
    } else {
      enterVisitorRoom();
    }
  }

  // ==================== حركات الأفاتار والوضعيات والرقصات ====================
  function syncDanceBeatWithLocalPose() {
    const pose = playerAvatar?.getPose() || '';
    const isDance = pose === 'duo_dance' || pose.startsWith('dance_');
    if (isDance) {
      if (currentDanceBeatActive !== pose) {
        currentDanceBeatActive = pose;
        startDanceBeat(pose);
      }
    } else if (currentDanceBeatActive) {
      currentDanceBeatActive = '';
      stopDanceBeat();
    }
  }

  function clearActiveEmoteIfMoving() {
    if (activeEmoteId) {
      activeEmoteId = '';
      activeEmoteStartAt = 0;
    }
    if (localStance === 'sit_floor') {
      localStance = 'idle';
      playerAvatar?.setPose('idle');
    }
    syncDanceBeatWithLocalPose();
  }

  function triggerWave() {
    if (!playerAvatar) return;
    if (seatedBench) seatedBench = null;
    localStance = 'idle';
    activeEmoteId = 'wave';
    activeEmoteStartAt = getEffectiveNowMs();
    playerAvatar.setPose('wave');
    playerAvatar.showBubble('أهلاً 👋', 2.4);
    syncDanceBeatWithLocalPose();
    setStanceButtonsState({ sprint: controls.isSprintToggled(), crouch: false, prone: false });
  }

  function triggerToggleSprint() {
    const next = !controls.isSprintToggled();
    controls.setSprintToggled(next);
    if (next && (localStance === 'crouch' || localStance === 'prone')) {
      localStance = 'idle';
    }
    setStanceButtonsState({
      sprint: next,
      crouch: localStance === 'crouch',
      prone: localStance === 'prone',
    });
  }

  function triggerToggleCrouch() {
    if (!playerAvatar) return;
    if (seatedBench) standUpFromBench();
    activeEmoteId = '';
    activeEmoteStartAt = 0;
    localStance = localStance === 'crouch' ? 'idle' : 'crouch';
    if (localStance === 'crouch') controls.setSprintToggled(false);
    playerAvatar.setPose(localStance);
    syncDanceBeatWithLocalPose();
    setStanceButtonsState({
      sprint: controls.isSprintToggled(),
      crouch: localStance === 'crouch',
      prone: false,
    });
  }

  function triggerToggleProne() {
    if (!playerAvatar) return;
    if (seatedBench) standUpFromBench();
    activeEmoteId = '';
    activeEmoteStartAt = 0;
    localStance = localStance === 'prone' ? 'idle' : 'prone';
    if (localStance === 'prone') controls.setSprintToggled(false);
    playerAvatar.setPose(localStance);
    syncDanceBeatWithLocalPose();
    setStanceButtonsState({
      sprint: controls.isSprintToggled(),
      crouch: false,
      prone: localStance === 'prone',
    });
  }

  function triggerEmote(item) {
    if (!playerAvatar || !item) return;
    if (seatedBench) standUpFromBench();
    controls.setSprintToggled(false);

    if (item.kind === 'stance') {
      activeEmoteId = '';
      activeEmoteStartAt = 0;
      if (item.id === 'sit_floor') {
        localStance = 'sit_floor';
        playerAvatar.setPose('sit', { seatY: 0, onFloor: true });
      } else {
        localStance = item.id;
        playerAvatar.setPose(item.id);
      }
      setStanceButtonsState({
        sprint: false,
        crouch: localStance === 'crouch',
        prone: localStance === 'prone',
      });
      syncDanceBeatWithLocalPose();
      return;
    }

    localStance = 'idle';
    activeEmoteId = item.id;
    activeEmoteStartAt = getEffectiveNowMs();
    playerAvatar.setPose(item.id);
    setStanceButtonsState({ sprint: false, crouch: false, prone: false });

    if (item.kind === 'group_dance') {
      multiplayer.startGroupDance(item.id, activeZoneName);
      showToast(`بدأت ${item.label}! يمكن للجميع الانضمام 🎉`, 'success', 2800);
    } else if (item.kind === 'duo_dance') {
      showToast('بدأت رقصة ثنائية! يمكن لمن يقترب الانضمام 🤝', 'info', 2600);
    } else if (item.icon) {
      playerAvatar.showBubble(item.icon, 2.2);
    }
    syncDanceBeatWithLocalPose();
  }

  function joinGroupDance() {
    if (!playerAvatar || !activeGroupDance?.danceId) return;
    if (seatedBench) standUpFromBench();
    localStance = 'idle';
    activeEmoteId = activeGroupDance.danceId;
    activeEmoteStartAt = Number(activeGroupDance.startedAt || getEffectiveNowMs());
    playerAvatar.setPose(activeGroupDance.danceId);
    syncDanceBeatWithLocalPose();
    showToast(`انضممت إلى ${activeGroupDance.label || 'الرقصة الجماعية'}!`, 'success', 2400);
  }

  function joinDuoDance() {
    if (!playerAvatar || !nearestDuoTarget) return;
    if (seatedBench) standUpFromBench();
    localStance = 'idle';
    activeEmoteId = 'duo_dance';
    activeEmoteStartAt = getEffectiveNowMs();
    const dx = nearestDuoTarget.x - playerAvatar.root.position.x;
    const dz = nearestDuoTarget.z - playerAvatar.root.position.z;
    if (Math.hypot(dx, dz) > 0.2) {
      playerAvatar.root.rotation.y = Math.atan2(dx, dz);
    }
    playerAvatar.setPose('duo_dance');
    syncDanceBeatWithLocalPose();
    showToast(`ترقص الآن مع ${nearestDuoTarget.displayName}!`, 'success', 2400);
  }

  function togglePhotoMode(enabled) {
    const next = Boolean(enabled);
    setState({ photoMode: next, emoteWheelOpen: false });
    controls.setPhotoMode(next);
    if (next) showToast('وضع اللقطة الجماعية — اسحب الكاميرا لزاوية مناسبة 📸', 'info', 2600);
  }

  function teleportToPlayer(targetPlayer) {
    if (!targetPlayer || !playerAvatar) return;
    const st = getState();
    if (targetPlayer.zone === 'hall' && !isHallUnlocked(st)) {
      showToast('قاعة الاحتفال مقفلة حالياً حتى يتم إنارة شموع الممر ونفخ التورتة.', 'warning', 3600);
      return;
    }
    if (seatedBench) standUpFromBench();
    clearActiveEmoteIfMoving();
    if (targetPlayer.zone === 'hall' && activeZoneName !== 'hall') {
      enterHall();
    } else if (targetPlayer.zone === 'lobby' && activeZoneName !== 'lobby') {
      exitHallToLobby();
    } else if (targetPlayer.zone === 'corridor' && activeZoneName !== 'corridor') {
      enterCorridor(ACTIVE_ROOM_YEAR, { isMemoryMode: false });
    }
    playerAvatar.root.position.set(
      (Number(targetPlayer.x) || 0) + 1.15,
      0,
      (Number(targetPlayer.z) || 0) + 0.4
    );
    showToast(`تم الانتقال بجانب ${targetPlayer.displayName}.`, 'success', 2200);
  }

  function triggerToggleTorch() {
    if (!playerAvatar) return;
    const next = !playerAvatar.isTorchEnabled();
    playerAvatar.setTorchEnabled(next);
    setTorchButtonState(next);
    showToast(
      next ? 'تم إشعال الشعلة.' : 'تم إطفاء الشعلة.',
      'info',
      2000
    );
  }

  function triggerToggleTorchPower() {
    torchPowerMode = torchPowerMode === 'strong' ? 'calm' : 'strong';
    playerAvatar?.setTorchPower(torchPowerMode);
    setTorchPowerButtonState(torchPowerMode, true);
    showToast(
      torchPowerMode === 'strong'
        ? 'تم ضبط الشعلة على الوضع القوي.'
        : 'تم ضبط الشعلة على الوضع الهادئ المريح للعين.',
      'info',
      2200
    );
  }

  function openCandlesProgressModal() {
    renderCandlesListModal(corridorRooms, corridorVisitedMap);
    openModal('candles-modal');
  }

  function standUpFromBench() {
    if (!playerAvatar || !seatedBench) return;
    playerAvatar.setPose('idle');
    if (seatedBench.standPos) {
      playerAvatar.root.position.copy(seatedBench.standPos);
      playerAvatar.root.rotation.y =
        typeof seatedBench.standYaw === 'number' ? seatedBench.standYaw : seatedBench.seatYaw;
    } else {
      playerAvatar.root.position.set(
        seatedBench.position.x + Math.sin(seatedBench.seatYaw) * 0.95,
        0,
        seatedBench.position.z + Math.cos(seatedBench.seatYaw) * 0.95
      );
    }
    seatedBench = null;
  }

  function handleDoorAction(door) {
    if (!door) return;
    if (door.status === 'locked') {
      const hint =
        door.age === 19 && getState().user?.role !== 'asmaa'
          ? ' يمكنك الآن الضغط على «غرفتي» لتجهيز صورك ورسالتك.'
          : '';
      showToast(
        `${door.title} مقفل حالياً — المتبقي: ${door.countdownText} (يُفتح ${door.openDateLabel} بتوقيت القاهرة من السيرفر).${hint}`,
        'info',
        4200
      );
    } else if (door.status === 'open') {
      // فتح ممر الأصحاب بالشعلة فوراً عند حلول 25 يناير (أو المعاينة)
      enterCorridor(door.year, { isMemoryMode: false });
    } else {
      // أرشيف منطقة الذكريات: فتح ممر الذكريات مباشرة لتلك السنة!
      enterCorridor(door.year, { isMemoryMode: true });
    }
  }

  function executeInteract(item) {
    if (!item || activeModalId) return;

    // تفاعلات ممر الأصحاب
    if (item.type === 'corridorExit') {
      exitCorridorToLobby();
      return;
    }
    if (item.type === 'friendDoor') {
      const roomMeta = corridorRooms.find((r) => r.uid === item.roomUid);
      if (roomMeta) enterFriendRoom(roomMeta);
      return;
    }
    if (item.type === 'cakeDoor') {
      const snap = getState();
      if (!allCandlesLit(snap)) {
        const remaining = getRemainingCandlesCount(snap);
        showToast(
          `يتبقى ${remaining} شموع لفتح التورتة وقاعة الاحتفال — اتبعي النجمة الذهبية أولاً.`,
          'warning',
          4000
        );
        openCandlesProgressModal();
        return;
      }
      if (!corridorCandlesBlown) {
        openBlowModal();
        return;
      }
      // أُطفئت الشموع بالفعل: إعادة فتح رسالة هاشم الملكية والتأكد من فتح الباب المزدوج
      corridorZone?.setDoubleDoorOpen(true);
      openHashemMessageScroll();
      return;
    }

    // تفاعلات داخل غرفة الزائر أو الصاحب
    if (item.type === 'roomExit') {
      if (isFriendVisitMode()) {
        exitFriendRoomToCorridor();
      } else {
        exitVisitorRoom();
      }
      return;
    }
    if (item.type === 'frame') {
      openPhotoModal(item.frameIndex);
      return;
    }
    if (item.type === 'radio') {
      openVoiceModal();
      return;
    }
    if (item.type === 'easel') {
      openLetterModal();
      return;
    }

    // تفاعلات بهو الأبواب السبعة
    if (item.type === 'door') {
      const door = getState().doorsSnapshot.find((d) => d.age === item.age);
      handleDoorAction(door);
      return;
    }

    if (item.type === 'memoryWing') {
      const archived = getMemoryWingDoors(getState());
      if (archived.length > 0) {
        setState({ activeDockTab: 'memories', currentZone: 'memoryWing', dockCollapsed: false });
        showToast(
          `اختر سنة من منطقة الذكريات بالأسفل لاستكشاف ممرها وغرفها بدون قفل.`,
          'success',
          3400
        );
      } else {
        setState({ activeDockTab: 'memories', currentZone: 'memoryWing', dockCollapsed: false });
        showToast(
          'باب منطقة الذكريات يُفتح تلقائياً ابتداءً من 26 يناير 2027 لتُحفظ فيه ذكريات كل سنة.',
          'info',
          3600
        );
      }
      return;
    }

    // تفاعلات قاعة الاحتفال الملكية (المرحلة 6)
    if (item.type === 'hallExit') {
      exitHallToLobby();
      return;
    }
    if (item.type === 'ludoTable') {
      openLudoGame();
      return;
    }
    if ((item.type === 'seat' || item.type === 'bench') && playerAvatar) {
      if (seatedBench?.id === item.id) {
        standUpFromBench();
        showToast('قمت بالوقوف.', 'info', 1800);
        return;
      }

      // حصرية كرسي الملكة لأسماء فقط!
      if (item.exclusiveRole && getState().user?.role !== item.exclusiveRole) {
        playChime('warning');
        showToast('هذا العرش مخصص لأسماء.', 'warning', 3200);
        return;
      }

      seatedBench = item;
      playerAvatar.root.position.copy(item.seatPos);
      playerAvatar.root.rotation.y = item.seatYaw;
      playerAvatar.setPose('sit', { seatY: item.seatY });
      showToast(
        item.exclusiveRole === 'asmaa'
          ? 'جلستِ على عرش الملكة. حرّكي الجويستيك أو اضغطي E للقيام.'
          : 'جلوس مريح! حرّك الجويستيك أو اضغط E للقيام.',
        'success',
        2600
      );
    }
  }

  // نظام التحكم بالكاميرا والشخصية
  const controls = createPlayerControls({
    camera,
    domElement: renderer.domElement,
    joystickZone: document.getElementById('joystick-zone'),
    joystickKnob: document.getElementById('joystick-knob'),
    onInteract: (item) => executeInteract(item),
    onToggleTorch: triggerToggleTorch,
    onWave: triggerWave,
    onStandUp: standUpFromBench,
    onToggleEmoteWheel: () => {
      const btn = document.getElementById('btn-emote-wheel');
      btn?.click();
    },
    onToggleCrouch: triggerToggleCrouch,
    onToggleProne: triggerToggleProne,
    onPttDown: () => voiceManager.startPtt(),
    onPttUp: () => voiceManager.stopPtt(),
    onStartMoving: clearActiveEmoteIfMoving,
  });

  function ensurePlayerAvatar(state) {
    if (!state.user || state.needsOnboarding || !state.profile) {
      if (activeModalId) closeModal(activeModalId);
      disposeFriendRoom();
      if (corridorZone) {
        scene.remove(corridorZone.root);
        corridorZone.dispose();
        corridorZone = null;
      }
      if (visitorRoom) {
        scene.remove(visitorRoom.root);
        visitorRoom.dispose();
        visitorRoom = null;
        visitorRoomOwnerUid = '';
        currentRoomData = null;
      }
      activeZoneName = 'lobby';
      lobby.root.visible = true;
      applyLightingMood('palace');
      if (playerAvatar) {
        scene.remove(playerAvatar.root);
        playerAvatar.dispose();
        playerAvatar = null;
        activePlayerKey = '';
        seatedBench = null;
      }
      stopHallMusic();
      ludoController?.close();
      hallChatWidget?.classList.add('hidden');
      chatManager.stop();
      voiceManager.stop();
      stopDanceBeat();
      currentDanceBeatActive = '';
      multiplayer.stop();
      if (hallZone) {
        scene.remove(hallZone.root);
        hallZone.dispose();
        hallZone = null;
      }
      controls.setEnabled(false);
      updateInteractPrompt('', false);
      updateRoomChecklist(null, { visible: false });
      updateCandlesCounter(0, 0, false);
      setTorchPowerButtonState(torchPowerMode, false);
      setRoomButtonMode(false);
      return;
    }

    const role = state.profile.role || state.user.role || 'visitor';
    const charType = state.profile.characterType || (role === 'asmaa' ? 'asmaa' : 'male');
    const outfitStyle = state.profile.outfitStyle || '';
    const key = `${state.user.uid}|${state.profile.displayName}|${state.profile.avatarColor}|${role}|${charType}|${outfitStyle}`;
    if (key !== activePlayerKey) {
      const prevPos = playerAvatar ? playerAvatar.root.position.clone() : null;
      const prevYaw = playerAvatar ? playerAvatar.root.rotation.y : Math.PI;
      if (playerAvatar) {
        scene.remove(playerAvatar.root);
        playerAvatar.dispose();
      }
      activePlayerKey = key;
      const defaultTorch = role === 'asmaa' && activeZoneName === 'corridor';
      playerAvatar = createHumanAvatar({
        displayName: state.profile.displayName,
        role,
        characterType: charType,
        outfitStyle,
        avatarColor: state.profile.avatarColor,
        textures,
        withTorch: defaultTorch,
      });
      playerAvatar.setTorchPower(torchPowerMode);
      playerAvatar.setSpeaking(currentSpeakingUids.has(state.user.uid));
      if (prevPos) {
        playerAvatar.root.position.copy(prevPos);
        playerAvatar.root.rotation.y = prevYaw;
      } else {
        playerAvatar.root.position.set(0, 0, 7.6);
        playerAvatar.root.rotation.y = Math.PI;
        controls.setYaw(0);
      }
      scene.add(playerAvatar.root);
      setTorchButtonState(defaultTorch);
      seatedBench = null;
      hallChatWidget?.classList.remove('hidden');
      multiplayer.start(state.user, state.profile);
      multiplayer.updateLocalProfile(state.profile);
      chatManager.start(state.user, state.profile);
      chatManager.updateLocalProfile(state.profile);
      voiceManager.start(state.user, state.profile);
    }

    controls.setEnabled(!activeModalId && !ludoFocusActive && !state.emoteWheelOpen);
  }

  function formatInteractLabel(item) {
    if (!item) return '';
    const editable = isRoomEditable();
    const visiting = isFriendVisitMode();

    if (item.type === 'corridorExit') return 'العودة إلى البهو';
    if (item.type === 'friendDoor') {
      const done = Boolean(corridorVisitedMap[item.roomUid]);
      return done ? `زيارة ${item.ownerName} مجدداً` : `دخول غرفة ${item.ownerName}`;
    }
    if (item.type === 'cakeDoor') {
      const snap = getState();
      if (!allCandlesLit(snap)) {
        const rem = getRemainingCandlesCount(snap);
        return `التورتة الملكية (يتبقى ${rem} شموع)`;
      }
      if (!corridorCandlesBlown) return 'انفخي شموع التورتة';
      return 'إعادة قراءة رسالة هاشم';
    }

    if (item.type === 'roomExit') return visiting ? 'رجوع للممر' : 'العودة إلى البهو';
    if (item.type === 'frame') {
      return editable ? 'علّق / غيّر الصورة' : 'عرض الصورة بحجم كبير';
    }
    if (item.type === 'radio') {
      if (visiting) return `شغّل رسالة ${activeFriendMeta?.ownerName || 'الصديق'}`;
      return editable ? 'سجّل رسالة صوتية' : 'استماع للرسالة الصوتية';
    }
    if (item.type === 'easel') {
      return editable ? 'اكتب رسالتك لأسماء' : 'قراءة الرسالة كاملة';
    }
    if (item.type === 'hallExit') return 'العودة إلى البهو';
    if (item.type === 'ludoTable') return 'بدء جولة لودو';
    if (item.type === 'seat') {
      if (seatedBench?.id === item.id) return 'قيام';
      if (item.exclusiveRole && getState().user?.role !== item.exclusiveRole) {
        return 'كرسي الملكة (لأسماء فقط)';
      }
      return item.exclusiveRole === 'asmaa' ? 'الجلوس على عرش الملكة' : 'اجلس';
    }
    if (item.type === 'bench') {
      return seatedBench?.id === item.id ? 'قيام' : item.label;
    }
    if (item.type === 'memoryWing') {
      const count = getMemoryWingDoors(getState()).length;
      return count > 0 ? 'دخول منطقة الذكريات' : 'باب الذكريات (26 يناير)';
    }
    if (item.type === 'door') {
      const door = getState().doorsSnapshot.find((d) => d.age === item.age);
      if (door?.status === 'open') return `دخول ممر ${door.title}`;
      if (door?.status === 'archived') return `ذكريات ${door.title}`;
      return `فحص ${door?.title || item.label}`;
    }
    return item.label || 'تفاعل';
  }

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    currentDpr = Math.min(window.devicePixelRatio || 1, getPowerMaxDpr());
    renderer.setPixelRatio(currentDpr);
  };
  window.addEventListener('resize', onResize);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let disposed = false;
  let elapsedSec = 0;
  let lastTs = performance.now();
  // متابعة سلاسة الإطارات وضبط الدقة تلقائياً على الأجهزة الضعيفة بدون تخصيص ذاكرة
  let perfFrameCount = 0;
  let perfAccumSec = 0;
  let lastBgRenderTs = 0;
  const targetMaxDpr = () => Math.min(window.devicePixelRatio || 1, getPowerMaxDpr());

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  function tick() {
    if (disposed) return;
    if (document.hidden) {
      frameId = window.setTimeout(tick, 250);
      return;
    }
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    elapsedSec += dt;

    const st = getState();
    const activeZoneObj =
      activeZoneName === 'hall' && hallZone
        ? hallZone
        : activeZoneName === 'corridor' && corridorZone
          ? corridorZone
          : activeZoneName === 'friendRoom' && friendRoomZone
            ? friendRoomZone
            : activeZoneName === 'visitorRoom' && visitorRoom
              ? visitorRoom
              : lobby;

    if (activeZoneName === 'lobby') {
      lobby.update(dt, elapsedSec, st.doorsSnapshot);
    } else if (activeZoneName === 'hall' && hallZone) {
      hallZone.update(dt, elapsedSec);
    }

    if (playerAvatar && st.user && !st.needsOnboarding) {
      const res = controls.update(dt, playerAvatar.root, playerAvatar, activeZoneObj);
      const localPoseNow = playerAvatar.getPose();
      let danceElapsedMsOverride = null;
      if (activeGroupDance && activeGroupDance.danceId === localPoseNow && activeGroupDance.startedAt) {
        danceElapsedMsOverride = Math.max(0, getEffectiveNowMs() - Number(activeGroupDance.startedAt));
      } else if (activeEmoteStartAt > 0 && (localPoseNow === 'duo_dance' || localPoseNow.startsWith('dance_'))) {
        danceElapsedMsOverride = Math.max(0, getEffectiveNowMs() - activeEmoteStartAt);
      }
      playerAvatar.update(dt, res.moveSpeed, danceElapsedMsOverride);
      currentInteractable = res.nearestInteractable;

      // تحديد أقرب لاعب يرقص رقصة ثنائية لإظهار شريط «انضم للرقصة»
      const nearDuo = multiplayer.findNearestPlayer(playerAvatar.root.position, 4.2, activeZoneName);
      nearestDuoTarget = nearDuo && nearDuo.animState === 'duo_dance' ? nearDuo : null;
      multiplayer.setDuoPromptTarget(nearestDuoTarget ? nearestDuoTarget.uid : '');
      updateDanceJoinBanners({
        groupDance: activeGroupDance,
        duoTarget: nearestDuoTarget,
        localAnim: localPoseNow,
      });

      // تحديث حلقة التوهج والكونفيتي تحت الراقصين
      const localDancing = localPoseNow === 'duo_dance' || localPoseNow.startsWith('dance_');
      const dancers = multiplayer.getActiveDancers(activeZoneName);
      const fxOrigin = localDancing
        ? playerAvatar.root.position
        : dancers.length > 0
          ? dancers[0]
          : null;
      if (fxOrigin) {
        danceGlowMesh.visible = true;
        danceGlowMesh.position.set(fxOrigin.x, 0.03, fxOrigin.z);
        const pulse = 1 + Math.sin(elapsedSec * 5.2) * 0.08;
        danceGlowMesh.scale.set(pulse, 1, pulse);
        confettiMesh.visible = true;
        for (let i = 0; i < CONFETTI_COUNT; i++) {
          const s = confettiSeeds[i];
          const cy = 2.6 - (((elapsedSec * s.speed + s.phase) % 2.6));
          const cx = fxOrigin.x + Math.cos(s.angle + elapsedSec * 0.7) * s.radius;
          const cz = fxOrigin.z + Math.sin(s.angle + elapsedSec * 0.7) * s.radius;
          confettiDummy.position.set(cx, Math.max(0.08, cy), cz);
          confettiDummy.rotation.set(elapsedSec * 2 + s.phase, elapsedSec * 3, s.phase);
          confettiDummy.updateMatrix();
          confettiMesh.setMatrixAt(i, confettiDummy.matrix);
        }
        confettiMesh.instanceMatrix.needsUpdate = true;
      } else {
        danceGlowMesh.visible = false;
        confettiMesh.visible = false;
      }

      // مزامنة موقع وحالة اللاعب المحلي مع الأونلاين كل ~170ms عند الحركة أو تغير الوضعية
      const isSprinting = res.moveSpeed > 3.9;
      const animState = seatedBench
        ? 'sit'
        : localPoseNow === 'duo_dance' || localPoseNow.startsWith('dance_')
          ? localPoseNow
          : activeEmoteId && ['wave', 'greet', 'clap', 'cheer', 'heart'].includes(localPoseNow)
            ? localPoseNow
            : localStance === 'crouch' || localStance === 'prone'
              ? localStance
              : localStance === 'sit_floor'
                ? 'sit'
                : isSprinting
                  ? 'sprint'
                  : res.moveSpeed > 0.12
                    ? 'walk'
                    : 'idle';
      multiplayer.sendSnapshot({
        x: playerAvatar.root.position.x,
        y: playerAvatar.root.position.y,
        z: playerAvatar.root.position.z,
        yaw: playerAvatar.root.rotation.y,
        stance: localStance,
        animState,
        emoteId: activeEmoteId,
        emoteStartAt: activeEmoteStartAt,
        syncDanceId: activeGroupDance?.danceId || '',
        zone: activeZoneName,
        seatId: seatedBench?.seatId || '',
      });
      multiplayer.updateRemoteAvatars(dt, activeZoneName);

      if (activeZoneName === 'corridor' && corridorZone) {
        corridorZone.update(
          dt,
          elapsedSec,
          playerAvatar.root.position,
          playerAvatar.isTorchEnabled(),
          torchPowerMode
        );
      } else if (activeZoneName === 'friendRoom' && friendRoomZone) {
        friendRoomZone.update(dt, elapsedSec, currentInteractable, playerAvatar.root.position);
      } else if (activeZoneName === 'visitorRoom' && visitorRoom) {
        visitorRoom.update(dt, elapsedSec, currentInteractable, playerAvatar.root.position);
      }

      if (ludoFocusActive && activeZoneName === 'hall' && hallZone) {
        // انزلاق سلس للكاميرا نحو طاولة اللودو مع إبقاء جو القاعة في الخلفية!
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _ludoCamTarget.x, 3.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _ludoCamTarget.y, 3.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _ludoCamTarget.z, 3.2, dt);
        camera.lookAt(_ludoLookAt);
        updateInteractPrompt('', false);
      } else if (climaxActive && activeZoneName === 'corridor' && corridorZone) {
        climaxElapsed += dt;
        const cakeZ = corridorZone.endZ + 2.45;
        const pullT = Math.min(1, climaxElapsed / 3.0);
        const eased = 1 - Math.pow(1 - pullT, 3);
        _climaxCamTarget.set(
          Math.sin(elapsedSec * 0.45) * 0.65 * eased,
          2.05 + eased * 1.45,
          cakeZ + 3.4 + eased * 2.55
        );
        _climaxLookAt.set(0, 1.85 + eased * 0.35, cakeZ - 0.3);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _climaxCamTarget.x, 3.0, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _climaxCamTarget.y, 3.0, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _climaxCamTarget.z, 3.0, dt);
        camera.lookAt(_climaxLookAt);

        if (climaxElapsed >= 3.2 && !climaxScrollOpened) {
          climaxScrollOpened = true;
          openHashemMessageScroll();
        }
        updateInteractPrompt('', false);
      } else if (currentInteractable && !activeModalId) {
        updateInteractPrompt(formatInteractLabel(currentInteractable), true);
      } else {
        updateInteractPrompt('', false);
      }
    } else {
      // كاميرا سينمائية ناعمة تستعرض بهو الأبواب السبعة على شاشة الدخول
      _loginCamTarget.set(Math.sin(elapsedSec * 0.2) * 3.2, 4.35 + Math.cos(elapsedSec * 0.16) * 0.25, 9.4);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _loginCamTarget.x, 1.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _loginCamTarget.y, 1.8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _loginCamTarget.z, 1.8, dt);
      camera.lookAt(_loginLookAt);
      updateInteractPrompt('', false);
    }

      // تقليل استهلاك البطارية عند فتح اللودو أو في الوضع الاقتصادي
      const minIntervalMs = ludoFocusActive ? 66 : powerMode === 'eco' ? 33 : 0;
      const shouldRenderNow = minIntervalMs === 0 || now - lastBgRenderTs >= minIntervalMs;
      if (shouldRenderNow) {
        renderer.render(scene, camera);
        lastBgRenderTs = now;

        // ضبط ديناميكي تلقائي للوضع والدقة عند هبوط الإطارات تحت 25fps
        if (!isSoftwareGl && !ludoFocusActive) {
          perfFrameCount += 1;
          perfAccumSec += dt;
          if (perfAccumSec >= 1.8) {
            const avgFps = perfFrameCount / perfAccumSec;
            const cap = targetMaxDpr();
            if (avgFps < 25 && powerMode !== 'eco') {
              const fallbackMode = powerMode === 'high' ? 'balanced' : 'eco';
              applyPowerMode(fallbackMode, { notify: false });
              if (!autoDowngradedNoticeSent) {
                autoDowngradedNoticeSent = true;
                showToast('تم تخفيض جودة العرض تلقائياً للحفاظ على سلاسة الجهاز.', 'info', 2800);
              }
            } else if (avgFps < 38 && currentDpr > minAdaptiveDpr) {
              currentDpr = Math.max(minAdaptiveDpr, Number((currentDpr - 0.15).toFixed(2)));
              renderer.setPixelRatio(currentDpr);
            } else if (avgFps > 55 && currentDpr < cap) {
              currentDpr = Math.min(cap, Number((currentDpr + 0.1).toFixed(2)));
              renderer.setPixelRatio(currentDpr);
            }
            perfFrameCount = 0;
            perfAccumSec = 0;
          }
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
  }

  tick();

  function dispose() {
    disposed = true;
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
    stopVoiceRecorderOnly();
    stopMicBlowDetectorOnly();
    stopHashemTypewriter();
    stopPlaybackWaveformLoop();
    clearPendingVoiceUrl();
    window.removeEventListener('resize', onResize);
    btnPowerMode?.removeEventListener('click', onPowerModeClick);
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
    controls.dispose();
    if (playerAvatar) {
      playerAvatar.dispose();
      playerAvatar = null;
    }
    stopHallMusic();
    stopDanceBeat();
    voiceManager.dispose();
    ludoController?.dispose();
    chatManager.dispose();
    multiplayer.dispose();
    danceGlowGeo.dispose();
    danceGlowMat.dispose();
    confettiGeo.dispose();
    confettiMat.dispose();
    if (hallZone) {
      hallZone.dispose();
      hallZone = null;
    }
    disposeFriendRoom();
    if (corridorZone) {
      corridorZone.dispose();
      corridorZone = null;
    }
    if (visitorRoom) {
      visitorRoom.dispose();
      visitorRoom = null;
    }
    lobby.dispose();
    textures.dispose();
    envTex.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    ensurePlayerAvatar,
    handleDoorAction,
    enterCorridor,
    enterHall,
    openLudoGame,
    toggleOfflineMode: () => {
      const next = !multiplayer.isOffline();
      multiplayer.setOfflineMode(next);
      showToast(
        next
          ? 'تم تفعيل الوضع الهادئ (أوفلاين) لتوفير حصة Firebase المجانية.'
          : 'تم تفعيل المزامنة الأونلاين مع الأصحاب.',
        'info',
        2600
      );
    },
    triggerWave,
    triggerToggleSprint,
    triggerToggleCrouch,
    triggerToggleProne,
    triggerEmote,
    joinGroupDance,
    joinDuoDance,
    togglePhotoMode,
    teleportToPlayer,
    voiceManager,
    triggerToggleTorch,
    triggerToggleTorchPower,
    openCandlesProgressModal,
    toggleVisitorRoom,
    syncRoomChecklistUI,
    triggerCurrentInteract: () => executeInteract(currentInteractable),
    preloadCorridorProgress: async (year = ACTIVE_ROOM_YEAR) => {
      try {
        const [rooms, visitedMap, celebration] = await Promise.all([
          listRoomsByYear(year),
          getVisitedRooms(year),
          getCelebrationState(year),
        ]);
        corridorRooms = rooms;
        corridorVisitedMap = visitedMap || {};
        corridorCandlesBlown = Boolean(celebration?.candlesBlown);
        syncCorridorStateCounts(corridorRooms, corridorVisitedMap, corridorCandlesBlown);
      } catch (err) {
        console.warn('preloadCorridorProgress skipped:', err);
      }
    },
    dispose,
  };
}

/**
 * نقطة التشغيل الرئيسية للتطبيق
 */
async function bootstrap() {
  document.getElementById('btn-error-retry')?.addEventListener('click', () => {
    window.location.reload();
  });

  setBootProgress(10, 'جارٍ بدء تشغيل عالم أسماء...');

  const container = document.getElementById('canvas-container');
  try {
    if (container) {
      appEngine = createPalaceEngine(container);
    }
  } catch (err) {
    console.error('WebGL init error:', err);
    showErrorBoundary(
      'تعذّر تشغيل محرك الرسوميات ثلاثي الأبعاد (WebGL) على هذا المتصفح. جرّب تحديث المتصفح أو الضغط على إعادة المحاولة.'
    );
    return;
  }

  setBootProgress(82, 'جارٍ ربط الواجهة والبيانات...');

  initUI({
    onRoleSelected: async (role) => {
      const st = getState();
      if (!st.user) return;
      const updatedUser = { ...st.user, role };
      setState({ user: updatedUser });
      openCharacterPicker({
        user: updatedUser,
        profile: st.profile,
        role,
        isEdit: false,
      });
    },

    onSaveOnboarding: async (profileDraft, isEdit) => {
      const currentUser = getState().user;
      if (!currentUser) return;
      try {
        const effectiveUser = { ...currentUser, role: profileDraft.role || currentUser.role || 'visitor' };
        const saved = await saveUserProfile(effectiveUser, profileDraft);
        setState({
          user: { ...effectiveUser, role: saved.role },
          profile: saved,
          asmaaOwnerUid: saved.role === 'asmaa' ? effectiveUser.uid : getState().asmaaOwnerUid,
          needsRoleSelect: false,
          needsCharacterSelect: false,
          needsOnboarding: false,
          currentZone: isEdit ? getState().currentZone : 'lobby',
          dockCollapsed: true,
        });
        if (!isEdit) {
          await appEngine?.preloadCorridorProgress(ACTIVE_ROOM_YEAR);
          showToast(
            `أهلاً بك في قصر أسماء يا ${saved.displayName}. يمكنك الدردشة أو الرقص أو دخول «غرفتي»!`,
            'success',
            3600
          );
        } else {
          showToast(`تم تحديث شخصيتك بنجاح يا ${saved.displayName}.`, 'success', 2400);
        }
      } catch (err) {
        console.error('Save profile error:', err);
        showToast(err.message || 'تعذّر حفظ بيانات الشخصية.', 'error');
      }
    },

    onOpenCharacterEdit: () => {
      const st = getState();
      if (!st.user || !st.profile) return;
      openCharacterPicker({
        user: st.user,
        profile: st.profile,
        role: st.profile.role || st.user.role || 'visitor',
        isEdit: true,
      });
    },

    onCancelCharacterEdit: () => {},

    onDoorSelected: (door) => {
      appEngine?.handleDoorAction(door);
    },

    onOpenMemoryYear: (year) => {
      appEngine?.enterCorridor(year, { isMemoryMode: true });
    },

    onMuteChanged: (muted) => {
      setMuted(muted);
      setState({ isMuted: Boolean(muted) });
    },

    onSfxMuteChanged: (muted) => {
      setSfxMuted(muted);
      setState({ sfxMuted: Boolean(muted) });
    },

    onVolumeChanged: (vol) => {
      const applied = setMusicVolume(vol);
      setState({ musicVolume: applied, isMuted: applied <= 0 });
    },

    onToggleOfflineClick: () => {
      appEngine?.toggleOfflineMode();
    },

    onSelectEmote: (item) => {
      appEngine?.triggerEmote(item);
    },

    onToggleSprint: () => {
      appEngine?.triggerToggleSprint();
    },

    onToggleCrouch: () => {
      appEngine?.triggerToggleCrouch();
    },

    onToggleProne: () => {
      appEngine?.triggerToggleProne();
    },

    onTogglePhotoMode: (on) => {
      appEngine?.togglePhotoMode(on);
    },

    onTeleportToPlayer: (pl) => {
      appEngine?.teleportToPlayer(pl);
    },

    onJoinGroupDance: () => {
      appEngine?.joinGroupDance();
    },

    onJoinDuoDance: () => {
      appEngine?.joinDuoDance();
    },

    onVoiceMicToggle: () => {
      appEngine?.voiceManager?.toggleMic();
    },

    onVoicePttStart: () => {
      appEngine?.voiceManager?.startPtt();
    },

    onVoicePttEnd: () => {
      appEngine?.voiceManager?.stopPtt();
    },

    onVoiceSpeakerToggle: () => {
      appEngine?.voiceManager?.toggleSpeakerMute();
    },

    onVoiceModeToggle: () => {
      appEngine?.voiceManager?.toggleVoiceMode();
    },

    onInteractClick: () => {
      appEngine?.triggerCurrentInteract();
    },

    onWaveClick: () => {
      appEngine?.triggerWave();
    },

    onTorchClick: () => {
      appEngine?.triggerToggleTorch();
    },

    onToggleTorchPower: () => {
      appEngine?.triggerToggleTorchPower();
    },

    onCandlesCounterClick: () => {
      appEngine?.openCandlesProgressModal();
    },

    onToggleRoomClick: () => {
      appEngine?.toggleVisitorRoom();
    },

    onOpenHallClick: () => {
      appEngine?.enterHall();
    },

    onOpenLudoClick: () => {
      appEngine?.openLudoGame();
    },
  });

  subscribe((snapshot) => {
    renderUI(snapshot);
    appEngine?.ensurePlayerAvatar(snapshot);
  });

  onAuthChanged(async (authUser) => {
    if (!authUser) {
      setState({
        authReady: true,
        user: null,
        profile: null,
        needsRoleSelect: false,
        needsCharacterSelect: false,
        needsOnboarding: false,
        emoteWheelOpen: false,
        photoMode: false,
      });
      return;
    }

    await syncServerTime();
    const [ownerUid, existingProfile] = await Promise.all([
      getAsmaaOwnerUid(),
      getUserProfile(authUser.uid),
    ]);

    if (existingProfile && existingProfile.onboardingDone) {
      const verifiedRole =
        existingProfile.role === 'asmaa' && ownerUid && ownerUid !== authUser.uid
          ? 'visitor'
          : existingProfile.role || 'visitor';
      const normalizedProfile = { ...existingProfile, role: verifiedRole };
      const enrichedUser = { ...authUser, role: verifiedRole };
      setState({
        authReady: true,
        user: enrichedUser,
        profile: normalizedProfile,
        asmaaOwnerUid: ownerUid || '',
        needsRoleSelect: false,
        needsCharacterSelect: false,
        needsOnboarding: false,
        currentZone: 'lobby',
        dockCollapsed: true,
      });
      await appEngine?.preloadCorridorProgress(ACTIVE_ROOM_YEAR);
      showToast(`مرحباً بعودتك يا ${normalizedProfile.displayName}`, 'success', 2600);
    } else {
      setState({
        authReady: true,
        user: authUser,
        profile: null,
        asmaaOwnerUid: ownerUid || '',
        needsRoleSelect: true,
        needsCharacterSelect: false,
        needsOnboarding: true,
      });
    }
  });

  unlockAudioOnFirstGesture();
  try {
    await initBackend();
  } catch (err) {
    console.error('Backend init error:', err);
    showToast(err?.message || 'خطأ اتصال بـ Firebase. راجع وحدة التحكم (Console).', 'error', 5500);
  }

  clockIntervalId = window.setInterval(() => {
    tickClock();
  }, 1000);

  hideBootLoader();

  window.__ASMAA_APP__ = {
    dispose() {
      if (clockIntervalId) clearInterval(clockIntervalId);
      appEngine?.dispose();
    },
  };
}
console.log("Starting App");

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
  showErrorBoundary('حدث خطأ غير متوقع أثناء تحميل التطبيق. اضغط إعادة المحاولة.');
});
