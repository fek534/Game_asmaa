/**
 * عالم أسماء — رحلة الـ 19
 * js/ui.js — واجهة المستخدم العربية RTL
 * (تسجيل دخول Google فقط، اختيار الدور وكود أسماء SHA-256، اختيار الشخصية ثلاثية الأبعاد،
 *  HUD، عجلة الحركات PUBG-style، الدردشة العالمية والصوت، قائمة المتصلين والانتقال، Toast)
 */

import {
  ASMAA_OUTFITS,
  AVATAR_COLORS,
  CHARACTER_SHORT_LABELS,
  EMOTE_CATALOG,
  EMOTE_TABS,
  ROLE_LABELS,
  UI_TEXT,
  VISITOR_CHARACTERS,
  ZONE_LABELS,
} from './config.js';
import { createCharacterPreviewStage } from './characterPreview.js';
import {
  claimAsmaaOwnership,
  compressImageFile,
  getAsmaaCodeLockoutRemainingSec,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
  verifyAsmaaAccessCode,
} from './firebase.js';
import {
  formatCairoDateTime,
  formatCairoFullDate,
  getMemoryWingDoors,
  getRemainingCandlesCount,
  getState,
  getTimeSourceLabel,
  isHallUnlocked,
  setState,
} from './state.js';

let dom = {};
let handlers = {
  onRoleSelected: async () => {},
  onSaveOnboarding: async () => {},
  onCancelCharacterEdit: () => {},
  onDoorSelected: () => {},
  onMuteChanged: () => {},
  onSfxMuteChanged: () => {},
  onInteractClick: () => {},
  onWaveClick: () => {},
  onTorchClick: () => {},
  onToggleTorchPower: () => {},
  onToggleRoomClick: () => {},
  onOpenMemoryYear: () => {},
  onOpenHallClick: () => {},
  onOpenLudoClick: () => {},
  onVolumeChanged: () => {},
  onToggleOfflineClick: () => {},
  onOpenCharacterEdit: () => {},
  onSelectEmote: () => {},
  onToggleSprint: () => {},
  onToggleCrouch: () => {},
  onToggleProne: () => {},
  onTogglePhotoMode: () => {},
  onTeleportToPlayer: () => {},
  onJoinGroupDance: () => {},
  onJoinDuoDance: () => {},
  onVoiceMicToggle: () => {},
  onVoicePttStart: () => {},
  onVoicePttEnd: () => {},
  onVoiceSpeakerToggle: () => {},
  onVoiceModeToggle: () => {},
};

// حالة مسودة تجهيز/تعديل الشخصية ثلاثية الأبعاد
let draftRole = 'visitor';
let draftCharacterType = 'male';
let draftOutfitStyle = 'classic_jacket';
let draftAvatarColor = AVATAR_COLORS[0].hex;
let draftAvatarPhoto = '';
let draftEditMode = false;
let previewStage = null;
let sharedPreviewTextures = null;

// حالة عجلة الحركات
let activeEmoteTab = 'stance';
let lockoutTimerId = 0;

// مراجع DOM للبطاقات
let doorCardRefs = new Map();
let lastMemorySignature = '';
let lastAvatarSignature = '';

function qs(id) {
  return document.getElementById(id);
}

export function setPreviewSharedTextures(textures) {
  sharedPreviewTextures = textures || null;
}

/**
 * إظهار إشعار Toast أنيق
 */
export function showToast(message, type = 'info', durationMs = 3400) {
  if (!dom.toastContainer) dom.toastContainer = qs('toast-container');
  if (!dom.toastContainer) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const dot = document.createElement('span');
  dot.style.width = '8px';
  dot.style.height = '8px';
  dot.style.borderRadius = '50%';
  dot.style.flexShrink = '0';
  dot.style.background =
    type === 'success'
      ? '#1a5c44'
      : type === 'warning'
        ? '#8a540e'
        : type === 'error'
          ? '#7f2232'
          : '#8c6218';

  const text = document.createElement('span');
  text.textContent = message;

  toast.appendChild(dot);
  toast.appendChild(text);
  dom.toastContainer.appendChild(toast);

  while (dom.toastContainer.children.length > 3) {
    dom.toastContainer.firstElementChild?.remove();
  }

  window.setTimeout(() => {
    toast.classList.add('leaving');
    window.setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

function cacheDom() {
  dom = {
    loginScreen: qs('login-screen'),
    btnGoogleSignin: qs('btn-google-signin'),
    btnGoogleRedirectSignin: qs('btn-google-redirect-signin'),
    loginErrorBox: qs('login-error-box'),
    backendModeCaption: qs('backend-mode-caption'),

    // Role Selection & Asmaa Code Modal
    roleSelectModal: qs('role-select-modal'),
    roleSelectUserLine: qs('role-select-user-line'),
    btnChooseVisitor: qs('btn-choose-visitor'),
    btnChooseAsmaa: qs('btn-choose-asmaa'),
    asmaaChoiceHint: qs('asmaa-choice-hint'),
    asmaaCodePanel: qs('asmaa-code-panel'),
    asmaaCodeInput: qs('asmaa-code-input'),
    btnVerifyAsmaaCode: qs('btn-verify-asmaa-code'),
    asmaaCodeError: qs('asmaa-code-error'),
    btnRoleLogout: qs('btn-role-logout'),

    // 3D Character Picker Modal
    characterSelectModal: qs('character-select-modal'),
    btnCloseCharacterModal: qs('btn-close-character-modal'),
    characterModalEyebrow: qs('character-modal-eyebrow'),
    characterModalTitle: qs('character-modal-title'),
    characterPreviewStage: qs('character-preview-stage'),
    characterOptionsContainer: qs('character-options-container'),
    onboardingForm: qs('onboarding-form'),
    onboardingAvatarPreview: qs('onboarding-avatar-preview'),
    onboardingPhotoInput: qs('onboarding-photo-input'),
    btnClearAvatarPhoto: qs('btn-clear-avatar-photo'),
    onboardingNameInput: qs('onboarding-name-input'),
    avatarColorPicker: qs('avatar-color-picker'),
    onboardingRoleLabel: qs('onboarding-role-label'),
    btnSaveCharacter: qs('btn-save-character'),

    // HUD
    hudRoot: qs('hud-root'),
    hudZoneName: qs('hud-zone-name'),
    hudTimeSourceLabel: qs('hud-time-source-label'),
    hudClockText: qs('hud-clock-text'),
    hudUserAvatar: qs('hud-user-avatar'),
    hudUserName: qs('hud-user-name'),
    hudUserRole: qs('hud-user-role'),
    btnEditCharacter: qs('btn-edit-character'),
    btnSfxToggle: qs('btn-sfx-toggle'),
    btnMuteToggle: qs('btn-mute-toggle'),
    iconSoundOn: qs('icon-sound-on'),
    iconSoundOff: qs('icon-sound-off'),
    btnLogout: qs('btn-logout'),

    // Online Players Popover
    btnOnlineToggle: qs('btn-online-toggle'),
    onlineStatusText: qs('online-status-text'),
    onlinePlayersPopover: qs('online-players-popover'),
    onlinePlayersList: qs('online-players-list'),
    btnOfflineModeSwitch: qs('btn-offline-mode-switch'),

    // Dock
    bottomDockWrap: qs('bottom-dock-wrap'),
    btnToggleDock: qs('btn-toggle-dock'),
    tabDoors: qs('tab-doors'),
    tabMemories: qs('tab-memories'),
    tabDoorsCount: qs('tab-doors-count'),
    tabMemoriesCount: qs('tab-memories-count'),
    dockServerNote: qs('dock-server-note'),
    doorsGrid: qs('doors-grid'),
    memoryWingPanel: qs('memory-wing-panel'),

    // Room & Corridor Controls
    btnEnterMyRoom: qs('btn-enter-my-room'),
    labelEnterMyRoom: qs('label-enter-my-room'),
    roomChecklistBar: qs('room-checklist-bar'),
    chkPhotos: qs('chk-photos'),
    chkVoice: qs('chk-voice'),
    chkLetter: qs('chk-letter'),
    chkLockBadge: qs('chk-lock-badge'),

    btnCandlesCounter: qs('btn-candles-counter'),
    candlesCounterText: qs('candles-counter-text'),
    candlesModalSummary: qs('candles-modal-summary'),
    candlesListContainer: qs('candles-list-container'),

    // Action Bar
    btnEmoteWheel: qs('btn-emote-wheel'),
    btnSprint: qs('btn-sprint'),
    btnCrouch: qs('btn-crouch'),
    btnProne: qs('btn-prone'),
    btnActionWave: qs('btn-action-wave'),
    btnActionTorch: qs('btn-action-torch'),
    btnTorchPower: qs('btn-torch-power'),
    labelTorchPower: qs('label-torch-power'),
    btnNavHall: qs('btn-nav-hall'),
    labelNavHall: qs('label-nav-hall'),
    btnNavLudo: qs('btn-nav-ludo'),
    labelNavLudo: qs('label-nav-ludo'),
    btnPhotoMode: qs('btn-photo-mode'),
    btnExitPhotoMode: qs('btn-exit-photo-mode'),
    btnInteract: qs('btn-interact'),
    interactLabel: qs('interact-label'),

    // Dance Join Banners
    joinGroupDanceBanner: qs('join-group-dance-banner'),
    joinGroupDanceText: qs('join-group-dance-text'),
    joinDuoDanceBanner: qs('join-duo-dance-banner'),
    joinDuoDanceText: qs('join-duo-dance-text'),

    // Emote Wheel
    emoteWheelOverlay: qs('emote-wheel-overlay'),
    emoteWheelTabs: qs('emote-wheel-tabs'),
    emoteWheelRing: qs('emote-wheel-ring'),
    btnCloseEmoteWheel: qs('btn-close-emote-wheel'),

    // Voice Controls in persistent comms bar
    btnVoiceMode: qs('btn-voice-mode'),
    btnVoiceSpeaker: qs('btn-voice-speaker'),
    btnVoiceMic: qs('btn-voice-mic'),
    voiceMicLabel: qs('voice-mic-label'),
    voiceStatusCaption: qs('voice-status-caption'),

    musicVolumeSlider: qs('music-volume-slider'),
    toastContainer: qs('toast-container'),
  };
}

// ==================== 3D Character Preview Stage Lifecycle ====================
function ensurePreviewStage() {
  if (!dom.characterPreviewStage) return null;
  if (!previewStage) {
    previewStage = createCharacterPreviewStage(dom.characterPreviewStage, sharedPreviewTextures);
  }
  return previewStage;
}

function destroyPreviewStage() {
  if (previewStage) {
    try {
      previewStage.dispose();
    } catch {
      // ignore
    }
    previewStage = null;
  }
}

function syncPreviewCharacter() {
  const stage = ensurePreviewStage();
  if (!stage) return;
  stage.setCharacter({
    role: draftRole,
    characterType: draftCharacterType,
    outfitStyle: draftOutfitStyle,
    avatarColor: draftAvatarColor,
  });
}

function buildAvatarColorSwatches() {
  if (!dom.avatarColorPicker) return;
  dom.avatarColorPicker.innerHTML = '';

  for (const preset of AVATAR_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'color-swatch-btn';
    btn.style.backgroundColor = preset.hex;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', preset.name);
    btn.setAttribute('title', preset.name);
    btn.dataset.colorHex = preset.hex;
    const isSel = preset.hex === draftAvatarColor;
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-checked', String(isSel));

    btn.addEventListener('click', () => {
      draftAvatarColor = preset.hex;
      for (const el of dom.avatarColorPicker.querySelectorAll('.color-swatch-btn')) {
        const active = el.dataset.colorHex === draftAvatarColor;
        el.classList.toggle('selected', active);
        el.setAttribute('aria-checked', String(active));
      }
      refreshOnboardingAvatarPreview();
      syncPreviewCharacter();
    });

    dom.avatarColorPicker.appendChild(btn);
  }
}

function renderCharacterOptionsUI() {
  if (!dom.characterOptionsContainer) return;
  dom.characterOptionsContainer.innerHTML = '';

  if (draftRole === 'asmaa') {
    draftCharacterType = 'asmaa';
    if (!ASMAA_OUTFITS.some((o) => o.id === draftOutfitStyle)) {
      draftOutfitStyle = ASMAA_OUTFITS[0].id;
    }

    const label = document.createElement('span');
    label.className = 'field-label';
    label.textContent = 'اختاري إطلالة أسماء';
    dom.characterOptionsContainer.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'char-cards-grid';
    ASMAA_OUTFITS.forEach((outfit) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `char-option-card${draftOutfitStyle === outfit.id ? ' selected' : ''}`;
      btn.innerHTML = `<strong>${outfit.label}</strong><small>${outfit.note}</small>`;
      btn.addEventListener('click', () => {
        draftOutfitStyle = outfit.id;
        renderCharacterOptionsUI();
        syncPreviewCharacter();
      });
      grid.appendChild(btn);
    });
    dom.characterOptionsContainer.appendChild(grid);

    const crownNote = document.createElement('p');
    crownNote.className = 'crown-guaranteed-note';
    crownNote.textContent = '👑 التاج الذهبي الملكي يظهر دائماً على أسماء في جميع الإطلالات.';
    dom.characterOptionsContainer.appendChild(crownNote);
    return;
  }

  // الزوار / الأصدقاء: رجل | بنت (شعر/محجبة) | جدة
  const currentCharObj =
    VISITOR_CHARACTERS.find((c) => c.id === draftCharacterType) || VISITOR_CHARACTERS[0];
  draftCharacterType = currentCharObj.id;
  if (!currentCharObj.outfits.some((o) => o.id === draftOutfitStyle)) {
    draftOutfitStyle = currentCharObj.outfits[0].id;
  }

  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = 'نوع الشخصية';
  dom.characterOptionsContainer.appendChild(label);

  const grid = document.createElement('div');
  grid.className = 'char-cards-grid';
  VISITOR_CHARACTERS.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `char-option-card${draftCharacterType === ch.id ? ' selected' : ''}`;
    btn.innerHTML = `<strong>${ch.label}</strong><small>${ch.shortDesc}</small>`;
    btn.addEventListener('click', () => {
      draftCharacterType = ch.id;
      draftOutfitStyle = ch.outfits[0].id;
      renderCharacterOptionsUI();
      syncPreviewCharacter();
    });
    grid.appendChild(btn);
  });
  dom.characterOptionsContainer.appendChild(grid);

  const outfitLabel = document.createElement('span');
  outfitLabel.className = 'field-label';
  outfitLabel.textContent = 'الستايل / المظهر';
  dom.characterOptionsContainer.appendChild(outfitLabel);

  const chipsRow = document.createElement('div');
  chipsRow.className = 'outfit-chips-row';
  currentCharObj.outfits.forEach((of) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `outfit-chip-btn${draftOutfitStyle === of.id ? ' selected' : ''}`;
    chip.textContent = of.label;
    chip.addEventListener('click', () => {
      draftOutfitStyle = of.id;
      renderCharacterOptionsUI();
      syncPreviewCharacter();
    });
    chipsRow.appendChild(chip);
  });
  dom.characterOptionsContainer.appendChild(chipsRow);
}

function refreshOnboardingAvatarPreview() {
  if (!dom.onboardingAvatarPreview) return;
  dom.onboardingAvatarPreview.innerHTML = '';
  dom.onboardingAvatarPreview.style.backgroundColor = draftAvatarColor;

  if (draftAvatarPhoto) {
    const img = document.createElement('img');
    img.src = draftAvatarPhoto;
    img.alt = 'معاينة صورة الشارة';
    dom.onboardingAvatarPreview.appendChild(img);
    dom.btnClearAvatarPhoto?.classList.remove('hidden');
  } else {
    const nameVal = (dom.onboardingNameInput?.value || 'أ').trim();
    dom.onboardingAvatarPreview.textContent = draftRole === 'asmaa' ? '👑' : nameVal ? nameVal.charAt(0) : 'أ';
    dom.btnClearAvatarPhoto?.classList.add('hidden');
  }
}

export function openCharacterPicker({ user, profile = null, role = 'visitor', isEdit = false } = {}) {
  draftEditMode = Boolean(isEdit);
  draftRole = role === 'asmaa' ? 'asmaa' : 'visitor';

  if (draftRole === 'asmaa') {
    draftCharacterType = 'asmaa';
    draftOutfitStyle = profile?.outfitStyle || 'asmaa_gown';
    draftAvatarColor = profile?.avatarColor || '#c29136';
  } else {
    draftCharacterType = profile?.characterType || 'male';
    if (draftCharacterType === 'asmaa') draftCharacterType = 'male';
    const charMeta =
      VISITOR_CHARACTERS.find((c) => c.id === draftCharacterType) || VISITOR_CHARACTERS[0];
    draftOutfitStyle = profile?.outfitStyle || charMeta.outfits[0].id;
    draftAvatarColor = profile?.avatarColor || '#2c7a7b';
  }

  draftAvatarPhoto = profile?.avatarPhoto || user?.photoURL || '';
  if (dom.onboardingNameInput) {
    dom.onboardingNameInput.value = profile?.displayName || user?.displayName || (draftRole === 'asmaa' ? 'أسماء' : '');
  }
  if (dom.onboardingRoleLabel) {
    dom.onboardingRoleLabel.textContent = ROLE_LABELS[draftRole] || ROLE_LABELS.visitor;
  }
  if (dom.characterModalEyebrow) {
    dom.characterModalEyebrow.textContent = isEdit ? 'تعديل المظهر' : 'تجهيز الشخصية الملكية';
  }
  if (dom.characterModalTitle) {
    dom.characterModalTitle.textContent =
      draftRole === 'asmaa' ? 'اختاري إطلالتكِ يا أسماء' : 'اختر شخصيتك داخل القصر';
  }
  dom.btnCloseCharacterModal?.classList.toggle('hidden', !isEdit);

  setState({ needsCharacterSelect: true, needsRoleSelect: false });
  renderCharacterOptionsUI();
  buildAvatarColorSwatches();
  refreshOnboardingAvatarPreview();

  requestAnimationFrame(() => {
    syncPreviewCharacter();
  });
}

export function closeCharacterPicker() {
  destroyPreviewStage();
  setState({ needsCharacterSelect: false });
}

// ==================== Emote Wheel Rendering ====================
function renderEmoteWheel() {
  if (!dom.emoteWheelTabs || !dom.emoteWheelRing) return;

  dom.emoteWheelTabs.innerHTML = '';
  EMOTE_TABS.forEach((tab) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `emote-tab-btn${activeEmoteTab === tab.id ? ' active' : ''}`;
    btn.textContent = tab.label;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(activeEmoteTab === tab.id));
    btn.addEventListener('click', () => {
      activeEmoteTab = tab.id;
      renderEmoteWheel();
    });
    dom.emoteWheelTabs.appendChild(btn);
  });

  // إزالة العناصر القديمة مع إبقاء زر الإغلاق بالوسط
  dom.emoteWheelRing.querySelectorAll('.emote-wheel-item').forEach((el) => el.remove());

  const items = EMOTE_CATALOG.filter((e) => e.tab === activeEmoteTab);
  const count = Math.max(1, items.length);
  const radius = window.innerHeight < 520 ? 80 : 98;

  items.forEach((item, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    const tx = Math.cos(angle) * radius;
    const ty = Math.sin(angle) * radius;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'emote-wheel-item';
    btn.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
    btn.innerHTML = `<span class="ew-icon">${item.icon || '✨'}</span><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      setState({ emoteWheelOpen: false });
      handlers.onSelectEmote(item);
    });
    dom.emoteWheelRing.appendChild(btn);
  });
}

// ==================== Online Players Popover Rendering ====================
export function renderOnlinePlayersList(players = []) {
  if (!dom.onlinePlayersList) return;
  dom.onlinePlayersList.innerHTML = '';

  const st = getState();
  const isOffline = st.multiplayerMode === 'offline';
  if (dom.btnOfflineModeSwitch) {
    dom.btnOfflineModeSwitch.textContent = isOffline ? 'تفعيل الأونلاين' : 'وضع أوفلاين';
  }

  if (isOffline) {
    const p = document.createElement('p');
    p.className = 'memory-empty';
    p.textContent = 'أنت في وضع أوفلاين حالياً.';
    dom.onlinePlayersList.appendChild(p);
    return;
  }

  if (!players.length) {
    const p = document.createElement('p');
    p.className = 'memory-empty';
    p.textContent = 'جارٍ جلب قائمة المتصلين...';
    dom.onlinePlayersList.appendChild(p);
    return;
  }

  players.forEach((pl) => {
    const row = document.createElement('div');
    row.className = `online-player-row${pl.isSpeaking ? ' is-speaking' : ''}`;

    const meta = document.createElement('div');
    meta.className = 'online-player-meta';

    const dot = document.createElement('span');
    dot.className = 'online-player-dot';
    dot.style.backgroundColor = pl.avatarColor || '#8c6218';

    const info = document.createElement('div');
    info.className = 'online-player-info';
    const nm = document.createElement('strong');
    const crown = pl.role === 'asmaa' ? ' 👑' : '';
    const me = pl.isLocal ? ' (أنت)' : '';
    nm.textContent = `${pl.displayName}${crown}${me}`;
    const sub = document.createElement('small');
    const charLabel = CHARACTER_SHORT_LABELS[pl.characterType] || '';
    const zoneLabel = ZONE_LABELS[pl.zone] || pl.zone;
    sub.textContent = `${zoneLabel}${charLabel ? ` · ${charLabel}` : ''}${pl.isSpeaking ? ' · يتحدث 🎙️' : ''}`;

    info.appendChild(nm);
    info.appendChild(sub);
    meta.appendChild(dot);
    meta.appendChild(info);
    row.appendChild(meta);

    if (!pl.isLocal) {
      const tp = document.createElement('button');
      tp.type = 'button';
      tp.className = 'btn-teleport';
      tp.textContent = '📍 اذهب إليه';
      tp.addEventListener('click', () => {
        dom.onlinePlayersPopover?.classList.add('hidden');
        handlers.onTeleportToPlayer(pl);
      });
      row.appendChild(tp);
    }

    dom.onlinePlayersList.appendChild(row);
  });
}

// ==================== Doors & Memory Wing Cards ====================
function buildDoorCardsOnce() {
  if (!dom.doorsGrid) return;
  dom.doorsGrid.innerHTML = '';
  doorCardRefs.clear();

  const snapshot = getState().doorsSnapshot;
  for (const door of snapshot) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `door-card status-${door.status}`;
    card.dataset.doorAge = String(door.age);

    const topRow = document.createElement('div');
    topRow.className = 'door-card-top';

    const ageEl = document.createElement('span');
    ageEl.className = 'door-age';
    ageEl.textContent = `باب ${door.age}`;

    const statusEl = document.createElement('span');
    statusEl.className = 'door-status-tag';

    topRow.appendChild(ageEl);
    topRow.appendChild(statusEl);

    const dateEl = document.createElement('span');
    dateEl.className = 'door-date';
    dateEl.textContent = door.openDateLabel;

    const countdownEl = document.createElement('div');
    countdownEl.className = 'door-countdown tabular-nums';

    const subLabelEl = document.createElement('span');
    subLabelEl.className = 'door-countdown-labels';

    card.appendChild(topRow);
    card.appendChild(dateEl);
    card.appendChild(countdownEl);
    card.appendChild(subLabelEl);

    card.addEventListener('click', () => {
      const currentDoor = getState().doorsSnapshot.find((d) => d.age === door.age);
      if (currentDoor) handlers.onDoorSelected(currentDoor);
    });

    dom.doorsGrid.appendChild(card);
    doorCardRefs.set(door.age, { card, statusEl, countdownEl, subLabelEl });
  }
}

function updateDoorCards(state) {
  if (doorCardRefs.size !== state.doorsSnapshot.length) {
    buildDoorCardsOnce();
  }

  for (const door of state.doorsSnapshot) {
    const refs = doorCardRefs.get(door.age);
    if (!refs) continue;
    refs.card.className = `door-card status-${door.status}`;

    if (door.status === 'locked') {
      refs.statusEl.textContent = UI_TEXT.doorLocked;
      refs.countdownEl.textContent = door.countdownText;
      refs.subLabelEl.textContent = 'أيام : ساعات : دقائق : ثوانٍ';
    } else if (door.status === 'open') {
      refs.statusEl.textContent = UI_TEXT.doorOpen;
      refs.countdownEl.textContent = 'مفتوح للاحتفال الآن';
      refs.subLabelEl.textContent = `يتحول للذكريات بعد ${door.countdownText}`;
    } else {
      refs.statusEl.textContent = UI_TEXT.doorArchived;
      refs.countdownEl.textContent = 'مؤرشف بالذكريات';
      refs.subLabelEl.textContent = `أُرشف في ${door.archiveDateLabel}`;
    }
  }
}

function updateMemoryWingPanel(state) {
  if (!dom.memoryWingPanel) return;
  const archived = getMemoryWingDoors(state);
  const sig = archived.map((d) => `${d.age}:${d.year}`).join('|') || 'empty';
  if (sig === lastMemorySignature) return;
  lastMemorySignature = sig;

  dom.memoryWingPanel.innerHTML = '';

  if (archived.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'memory-empty';
    empty.textContent =
      'لا توجد سنوات مؤرشفة بعد. ابتداءً من 26 يناير 2027 تتحول غرف باب الـ 19 تلقائياً إلى منطقة الذكريات هنا.';
    dom.memoryWingPanel.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'memory-list';
  for (const door of archived) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'memory-card';
    const title = document.createElement('strong');
    title.textContent = `ذكريات عام ${door.year} — ${door.title}`;
    const desc = document.createElement('span');
    desc.textContent = `الحالة: مؤرشف تلقائياً (archived) منذ ${door.archiveDateLabel}`;
    item.appendChild(title);
    item.appendChild(desc);
    item.addEventListener('click', () => handlers.onOpenMemoryYear(door.year));
    list.appendChild(item);
  }
  dom.memoryWingPanel.appendChild(list);
}

function renderAvatarCircle(el, profile, fallbackUser) {
  if (!el) return;
  const color = profile?.avatarColor || '#8c6218';
  const photo = profile?.avatarPhoto || fallbackUser?.photoURL || '';
  const label = (profile?.displayName || fallbackUser?.displayName || 'ز').trim();
  const sig = `${color}|${photo.length}:${photo.slice(0, 24)}|${label}|${profile?.role || ''}`;
  if (sig === lastAvatarSignature) return;
  lastAvatarSignature = sig;

  el.innerHTML = '';
  el.style.backgroundColor = color;
  if (photo) {
    const img = document.createElement('img');
    img.src = photo;
    img.alt = profile?.displayName || 'أفاتار المستخدم';
    el.appendChild(img);
    return;
  }
  el.textContent = profile?.role === 'asmaa' ? '👑' : label ? label.charAt(0) : 'ز';
}

function startLockoutCountdown() {
  if (lockoutTimerId) clearInterval(lockoutTimerId);
  const update = () => {
    const rem = getAsmaaCodeLockoutRemainingSec();
    if (rem <= 0) {
      clearInterval(lockoutTimerId);
      lockoutTimerId = 0;
      if (dom.btnVerifyAsmaaCode) dom.btnVerifyAsmaaCode.disabled = false;
      if (dom.asmaaCodeError) dom.asmaaCodeError.classList.add('hidden');
      return;
    }
    if (dom.btnVerifyAsmaaCode) dom.btnVerifyAsmaaCode.disabled = true;
    if (dom.asmaaCodeError) {
      dom.asmaaCodeError.textContent = `تم إيقاف المحاولات مؤقتاً — انتظر ${rem} ثانية.`;
      dom.asmaaCodeError.classList.remove('hidden');
    }
  };
  update();
  lockoutTimerId = window.setInterval(update, 1000);
}

function bindEvents() {
  // Google OAuth فقط (بدون أي Mock أو إيميل مباشر)
  dom.btnGoogleSignin?.addEventListener('click', async () => {
    if (dom.loginErrorBox) {
      dom.loginErrorBox.textContent = '';
      dom.loginErrorBox.classList.add('hidden');
    }
    dom.btnGoogleRedirectSignin?.classList.add('hidden');

    try {
      dom.btnGoogleSignin.disabled = true;
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in error:', err);
      const errMsg = err?.message || `تعذّر إتمام تسجيل الدخول بحساب Google (${err?.code || 'unknown'}).`;
      if (dom.loginErrorBox) {
        dom.loginErrorBox.textContent = errMsg;
        dom.loginErrorBox.classList.remove('hidden');
      }
      if (err?.suggestRedirect) {
        dom.btnGoogleRedirectSignin?.classList.remove('hidden');
      }
      showToast(errMsg, 'error', 5500);
    } finally {
      dom.btnGoogleSignin.disabled = false;
    }
  });

  dom.btnGoogleRedirectSignin?.addEventListener('click', async () => {
    try {
      dom.btnGoogleRedirectSignin.disabled = true;
      await signInWithGoogleRedirect();
    } catch (err) {
      const errMsg = err?.message || `تعذّر بدء إعادة التوجيه (${err?.code || 'unknown'}).`;
      if (dom.loginErrorBox) {
        dom.loginErrorBox.textContent = errMsg;
        dom.loginErrorBox.classList.remove('hidden');
      }
      showToast(errMsg, 'error', 5500);
      dom.btnGoogleRedirectSignin.disabled = false;
    }
  });

  // اختيار الدور بعد تسجيل الدخول بجوجل
  dom.btnChooseVisitor?.addEventListener('click', async () => {
    dom.asmaaCodePanel?.classList.add('hidden');
    await handlers.onRoleSelected('visitor');
  });

  dom.btnChooseAsmaa?.addEventListener('click', async () => {
    const st = getState();
    if (st.user && st.asmaaOwnerUid && st.asmaaOwnerUid === st.user.uid) {
      await handlers.onRoleSelected('asmaa');
      return;
    }
    if (st.asmaaOwnerUid && st.user && st.asmaaOwnerUid !== st.user.uid) {
      showToast('حساب أسماء مفعّل ومرتبط بالفعل بحساب Google آخر.', 'error', 4200);
      return;
    }
    dom.asmaaCodePanel?.classList.remove('hidden');
    dom.asmaaCodeInput?.focus();
    if (getAsmaaCodeLockoutRemainingSec() > 0) {
      startLockoutCountdown();
    }
  });

  dom.asmaaCodePanel?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const st = getState();
    if (!st.user) return;
    const rawCode = dom.asmaaCodeInput?.value || '';
    if (dom.asmaaCodeError) dom.asmaaCodeError.classList.add('hidden');

    const result = await verifyAsmaaAccessCode(rawCode);
    if (!result.ok) {
      if (dom.asmaaCodeError) {
        dom.asmaaCodeError.textContent = result.error || 'كود الدخول غير صحيح.';
        dom.asmaaCodeError.classList.remove('hidden');
      }
      if (result.lockoutSec > 0) startLockoutCountdown();
      return;
    }

    try {
      if (dom.btnVerifyAsmaaCode) dom.btnVerifyAsmaaCode.disabled = true;
      await claimAsmaaOwnership(st.user.uid, result.hashHex);
      if (dom.asmaaCodeInput) dom.asmaaCodeInput.value = '';
      showToast('أهلاً بكِ يا أسماء — كل سنة وأنتِ طيبة! 👑', 'success', 3800);
      await handlers.onRoleSelected('asmaa');
    } catch (err) {
      const msg = err?.message || 'تعذّر حفظ توثيق حساب أسماء.';
      if (dom.asmaaCodeError) {
        dom.asmaaCodeError.textContent = msg;
        dom.asmaaCodeError.classList.remove('hidden');
      }
      showToast(msg, 'error', 4500);
    } finally {
      if (dom.btnVerifyAsmaaCode) dom.btnVerifyAsmaaCode.disabled = false;
    }
  });

  dom.btnRoleLogout?.addEventListener('click', async () => {
    await signOutUser().catch(() => {});
  });

  // نموذج الشخصية ثلاثية الأبعاد
  dom.btnCloseCharacterModal?.addEventListener('click', () => {
    closeCharacterPicker();
    handlers.onCancelCharacterEdit();
  });

  document.querySelectorAll('[data-preview-pose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-preview-pose]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      previewStage?.setPreviewPose(btn.dataset.previewPose);
    });
  });

  dom.onboardingNameInput?.addEventListener('input', refreshOnboardingAvatarPreview);

  dom.onboardingPhotoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      draftAvatarPhoto = await compressImageFile(file, { maxPx: 160, quality: 0.78 });
      refreshOnboardingAvatarPreview();
      showToast('تم تجهيز الصورة المصغرة بنجاح.', 'success', 2000);
    } catch (err) {
      showToast(err.message || 'تعذّر معالجة الصورة.', 'error');
    }
  });

  dom.btnClearAvatarPhoto?.addEventListener('click', () => {
    draftAvatarPhoto = '';
    if (dom.onboardingPhotoInput) dom.onboardingPhotoInput.value = '';
    refreshOnboardingAvatarPreview();
  });

  dom.onboardingForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = (dom.onboardingNameInput?.value || '').trim();
    if (!displayName) {
      showToast('يرجى إدخال اسم العرض داخل القصر.', 'warning');
      return;
    }
    const payload = {
      displayName,
      role: draftRole,
      characterType: draftRole === 'asmaa' ? 'asmaa' : draftCharacterType,
      outfitStyle: draftOutfitStyle,
      avatarStyle: draftOutfitStyle,
      avatarColor: draftAvatarColor,
      avatarPhoto: draftAvatarPhoto,
    };
    if (dom.btnSaveCharacter) dom.btnSaveCharacter.disabled = true;
    try {
      await handlers.onSaveOnboarding(payload, draftEditMode);
      closeCharacterPicker();
    } finally {
      if (dom.btnSaveCharacter) dom.btnSaveCharacter.disabled = false;
    }
  });

  // أزرار الشريط العلوي
  dom.btnEditCharacter?.addEventListener('click', () => {
    handlers.onOpenCharacterEdit();
  });

  dom.btnSfxToggle?.addEventListener('click', () => {
    const next = !getState().sfxMuted;
    setState({ sfxMuted: next });
    handlers.onSfxMuteChanged(next);
    showToast(next ? 'تم كتم المؤثرات والإيقاع.' : 'تم تشغيل المؤثرات والإيقاع.', 'info', 1800);
  });

  dom.btnMuteToggle?.addEventListener('click', () => {
    const nextMuted = !getState().isMuted;
    setState({ isMuted: nextMuted });
    handlers.onMuteChanged(nextMuted);
    showToast(nextMuted ? 'تم كتم موسيقى القاعة.' : 'تم تشغيل موسيقى القاعة.', 'info', 1800);
  });

  dom.btnLogout?.addEventListener('click', async () => {
    try {
      await signOutUser();
      showToast('تم تسجيل الخروج من القصر بنجاح.', 'info', 2500);
    } catch {
      showToast('تعذّر تسجيل الخروج.', 'error');
    }
  });

  // قائمة المتصلين والانتقال
  dom.btnOnlineToggle?.addEventListener('click', () => {
    dom.onlinePlayersPopover?.classList.toggle('hidden');
  });

  dom.btnOfflineModeSwitch?.addEventListener('click', () => {
    handlers.onToggleOfflineClick();
  });

  // إغلاق قائمة المتصلين عند النقر خارجها
  document.addEventListener('pointerdown', (e) => {
    if (!dom.onlinePlayersPopover || dom.onlinePlayersPopover.classList.contains('hidden')) return;
    if (dom.onlinePlayersPopover.contains(e.target) || dom.btnOnlineToggle?.contains(e.target)) return;
    dom.onlinePlayersPopover.classList.add('hidden');
  });

  // طي / فتح اللوحة السفلية
  dom.btnToggleDock?.addEventListener('click', () => {
    setState({ dockCollapsed: !getState().dockCollapsed });
  });

  dom.tabDoors?.addEventListener('click', () => {
    setState({ activeDockTab: 'doors', currentZone: 'lobby' });
  });

  dom.tabMemories?.addEventListener('click', () => {
    setState({ activeDockTab: 'memories', currentZone: 'memoryWing' });
  });

  // عجلة الحركات PUBG-style
  dom.btnEmoteWheel?.addEventListener('click', () => {
    const open = !getState().emoteWheelOpen;
    setState({ emoteWheelOpen: open });
    if (open) renderEmoteWheel();
  });

  dom.btnCloseEmoteWheel?.addEventListener('click', () => {
    setState({ emoteWheelOpen: false });
  });

  dom.emoteWheelOverlay?.querySelector('[data-close-wheel]')?.addEventListener('click', () => {
    setState({ emoteWheelOpen: false });
  });

  // أزرار الحركة والوضعيات
  dom.btnSprint?.addEventListener('click', () => handlers.onToggleSprint());
  dom.btnCrouch?.addEventListener('click', () => handlers.onToggleCrouch());
  dom.btnProne?.addEventListener('click', () => handlers.onToggleProne());
  dom.btnPhotoMode?.addEventListener('click', () => handlers.onTogglePhotoMode(true));
  dom.btnExitPhotoMode?.addEventListener('click', () => handlers.onTogglePhotoMode(false));

  dom.btnInteract?.addEventListener('click', () => handlers.onInteractClick());
  dom.btnActionWave?.addEventListener('click', () => handlers.onWaveClick());
  dom.btnActionTorch?.addEventListener('click', () => handlers.onTorchClick());
  dom.btnTorchPower?.addEventListener('click', () => handlers.onToggleTorchPower());
  dom.btnCandlesCounter?.addEventListener('click', () => handlers.onCandlesCounterClick?.());
  dom.btnEnterMyRoom?.addEventListener('click', () => handlers.onToggleRoomClick());

  dom.joinGroupDanceBanner?.addEventListener('click', () => handlers.onJoinGroupDance());
  dom.joinDuoDanceBanner?.addEventListener('click', () => handlers.onJoinDuoDance());

  dom.btnNavHall?.addEventListener('click', () => {
    const st = getState();
    if (!isHallUnlocked(st)) {
      const rem = getRemainingCandlesCount(st);
      const msg =
        rem > 0
          ? `قاعة الاحتفال مقفلة — زوري باقي غرف الأصحاب (${rem} شموع متبقية) ثم انفخي التورتة أولاً.`
          : 'قاعة الاحتفال مقفلة — توجّهي لنهاية الممر وانفخي شموع التورتة أولاً.';
      showToast(msg, 'warning', 4000);
      return;
    }
    handlers.onOpenHallClick();
  });

  dom.btnNavLudo?.addEventListener('click', () => {
    const st = getState();
    if (!isHallUnlocked(st)) {
      showToast('لعبة اللودو مقفلة — تُفتح تلقائياً بعد إنارة كل شموع الممر ونفخ التورتة.', 'warning', 3800);
      return;
    }
    handlers.onOpenLudoClick();
  });

  dom.musicVolumeSlider?.addEventListener('input', (e) => {
    const v = Math.max(0, Math.min(100, Number(e.target.value || 0))) / 100;
    handlers.onVolumeChanged(v);
  });

  // أزرار الصوت المباشر WebRTC P2P (دعم النقر + الضغط المطوّل للتحدث Push-to-Talk على الموبايل)
  dom.btnVoiceSpeaker?.addEventListener('click', () => handlers.onVoiceSpeakerToggle());
  dom.btnVoiceMode?.addEventListener('click', () => handlers.onVoiceModeToggle());

  if (dom.btnVoiceMic) {
    let pttTimer = 0;
    let didLongPress = false;

    dom.btnVoiceMic.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      didLongPress = false;
      pttTimer = window.setTimeout(() => {
        didLongPress = true;
        handlers.onVoicePttStart();
      }, 280);
    });

    const releaseMic = () => {
      if (pttTimer) {
        clearTimeout(pttTimer);
        pttTimer = 0;
      }
      if (didLongPress) {
        handlers.onVoicePttEnd();
        didLongPress = false;
      } else {
        handlers.onVoiceMicToggle();
      }
    };

    dom.btnVoiceMic.addEventListener('pointerup', releaseMic);
    dom.btnVoiceMic.addEventListener('pointercancel', () => {
      if (pttTimer) {
        clearTimeout(pttTimer);
        pttTimer = 0;
      }
      if (didLongPress) {
        handlers.onVoicePttEnd();
        didLongPress = false;
      }
    });
  }
}

export function updateRoomChecklist(roomData, { visible = false, editable = true } = {}) {
  if (!dom.roomChecklistBar) return;
  dom.roomChecklistBar.classList.toggle('hidden', !visible);
  if (!visible || !roomData) return;

  const photoCount = Array.isArray(roomData.photos) ? roomData.photos.filter(Boolean).length : 0;
  const hasVoice = Boolean(roomData.voiceUrl);
  const hasLetter = Boolean(String(roomData.letter || '').trim());

  if (dom.chkPhotos) {
    dom.chkPhotos.textContent = `الصور ${photoCount}/3`;
    dom.chkPhotos.classList.toggle('done', photoCount === 3);
  }
  if (dom.chkVoice) {
    dom.chkVoice.textContent = hasVoice ? 'الفويس: جاهز' : 'الفويس: غير جاهز';
    dom.chkVoice.classList.toggle('done', hasVoice);
  }
  if (dom.chkLetter) {
    dom.chkLetter.textContent = hasLetter ? 'الرسالة: جاهزة' : 'الرسالة: غير جاهزة';
    dom.chkLetter.classList.toggle('done', hasLetter);
  }
  if (dom.chkLockBadge) {
    dom.chkLockBadge.classList.toggle('hidden', editable);
  }
}

export function setRoomButtonMode(mode) {
  if (!dom.labelEnterMyRoom) return;
  if (mode === 'friendRoom') dom.labelEnterMyRoom.textContent = 'رجوع للممر';
  else if (mode === 'visitorRoom' || mode === 'corridor' || mode === 'hall' || mode === true) {
    dom.labelEnterMyRoom.textContent = 'العودة للبهو';
  } else dom.labelEnterMyRoom.textContent = 'غرفتي';
}

let _lastPromptVisible = null;
let _lastPromptLabel = '';
export function updateInteractPrompt(label = '', visible = false) {
  if (!dom.btnInteract || !dom.interactLabel) return;
  const vis = Boolean(visible);
  if (_lastPromptVisible !== vis) {
    _lastPromptVisible = vis;
    dom.btnInteract.classList.toggle('hidden', !vis);
  }
  if (vis && _lastPromptLabel !== label) {
    _lastPromptLabel = label;
    dom.interactLabel.textContent = label;
  }
}

export function setTorchButtonState(enabled) {
  dom.btnActionTorch?.setAttribute('aria-pressed', String(Boolean(enabled)));
}

export function setTorchPowerButtonState(mode, visible = false) {
  if (!dom.btnTorchPower) return;
  dom.btnTorchPower.classList.toggle('hidden', !visible);
  if (dom.labelTorchPower) {
    dom.labelTorchPower.textContent = mode === 'calm' ? 'الشعلة: هادئة' : 'الشعلة: قوية';
  }
}

export function setStanceButtonsState({ sprint = false, crouch = false, prone = false } = {}) {
  dom.btnSprint?.setAttribute('aria-pressed', String(Boolean(sprint)));
  dom.btnCrouch?.setAttribute('aria-pressed', String(Boolean(crouch)));
  dom.btnProne?.setAttribute('aria-pressed', String(Boolean(prone)));
}

export function updateDanceJoinBanners({ groupDance = null, duoTarget = null, localAnim = '' } = {}) {
  if (dom.joinGroupDanceBanner && dom.joinGroupDanceText) {
    const showGroup = Boolean(groupDance && groupDance.danceId && localAnim !== groupDance.danceId);
    dom.joinGroupDanceBanner.classList.toggle('hidden', !showGroup);
    if (showGroup) {
      dom.joinGroupDanceText.textContent = `انضم للرقصة الجماعية: ${groupDance.label || 'رقصة'} 🎉`;
    }
  }
  if (dom.joinDuoDanceBanner && dom.joinDuoDanceText) {
    const showDuo = Boolean(duoTarget && localAnim !== 'duo_dance');
    dom.joinDuoDanceBanner.classList.toggle('hidden', !showDuo);
    if (showDuo) {
      dom.joinDuoDanceText.textContent = `انضم للرقصة مع ${duoTarget.displayName} 🤝`;
    }
  }
}

export function updateVoiceUI(voiceState = {}) {
  const { micMuted = true, pttActive = false, speakerMuted = false, voiceMode = 'proximity', statusText = 'الصوت مكتوم' } = voiceState;
  const isLive = !micMuted || pttActive;

  if (dom.btnVoiceMic) {
    dom.btnVoiceMic.setAttribute('aria-pressed', String(!isLive));
    dom.btnVoiceMic.classList.toggle('is-live', isLive);
  }
  if (dom.voiceMicLabel) {
    dom.voiceMicLabel.textContent = pttActive ? 'تتحدث' : isLive ? 'مفتوح' : 'مكتوم';
  }
  if (dom.btnVoiceSpeaker) {
    dom.btnVoiceSpeaker.setAttribute('aria-pressed', String(speakerMuted));
    dom.btnVoiceSpeaker.textContent = speakerMuted ? '🔇' : '🔊';
  }
  if (dom.btnVoiceMode) {
    dom.btnVoiceMode.textContent = voiceMode === 'global' ? 'عام' : 'قريب';
  }
  if (dom.voiceStatusCaption) {
    dom.voiceStatusCaption.textContent = statusText;
  }
}

export function updateCandlesCounter(visitedCount = 0, totalCount = 0, visible = false) {
  if (!dom.btnCandlesCounter || !dom.candlesCounterText) return;
  dom.btnCandlesCounter.classList.toggle('hidden', !visible);
  dom.candlesCounterText.textContent = `${visitedCount} / ${totalCount}`;
}

export function renderCandlesListModal(rooms = [], visitedMap = {}) {
  if (!dom.candlesListContainer || !dom.candlesModalSummary) return;
  const visitedCount = rooms.filter((r) => Boolean(visitedMap[r.uid])).length;
  dom.candlesModalSummary.textContent = `أضأتِ ${visitedCount} من أصل ${rooms.length} شمعة`;
  dom.candlesListContainer.innerHTML = '';

  if (rooms.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'memory-empty';
    empty.textContent = 'لا توجد غرف مضافة لهذه السنة بعد.';
    dom.candlesListContainer.appendChild(empty);
    return;
  }

  for (const room of rooms) {
    const isVisited = Boolean(visitedMap[room.uid]);
    const row = document.createElement('div');
    row.className = `candle-row${isVisited ? ' visited' : ''}`;
    const left = document.createElement('div');
    left.className = 'candle-row-name';
    const dot = document.createElement('span');
    dot.className = 'candle-row-dot';
    dot.style.backgroundColor = room.avatarColor || '#8c6218';
    const nm = document.createElement('span');
    nm.textContent = `غرفة ${room.ownerName}`;
    left.appendChild(dot);
    left.appendChild(nm);
    const status = document.createElement('span');
    status.className = 'candle-row-status';
    status.textContent = isVisited ? 'تمت الزيارة' : 'جديدة';
    row.appendChild(left);
    row.appendChild(status);
    dom.candlesListContainer.appendChild(row);
  }
}

export function initUI(customHandlers = {}) {
  handlers = { ...handlers, ...customHandlers };
  cacheDom();
  buildAvatarColorSwatches();
  buildDoorCardsOnce();
  bindEvents();
  renderUI(getState());
}

/**
 * مزامنة الواجهة كاملة مع حالة التطبيق
 */
export function renderUI(state) {
  if (!dom.loginScreen) return;

  if (dom.backendModeCaption) {
    if (state.connectionStatus === 'error') {
      dom.backendModeCaption.textContent = state.connectionError || UI_TEXT.backendFirebaseError;
    } else if (state.connectionStatus === 'connected') {
      dom.backendModeCaption.textContent = UI_TEXT.backendFirebaseConnected;
    } else {
      dom.backendModeCaption.textContent = UI_TEXT.backendFirebaseConnecting;
    }
  }

  if (dom.loginErrorBox) {
    if (state.authError && !state.user) {
      dom.loginErrorBox.textContent = state.authError;
      dom.loginErrorBox.classList.remove('hidden');
    } else if (!state.authError) {
      dom.loginErrorBox.classList.add('hidden');
    }
  }

  const loggedIn = Boolean(state.user);
  const showRoleSelect = loggedIn && state.needsRoleSelect && !state.needsCharacterSelect;
  const showCharSelect = loggedIn && state.needsCharacterSelect;
  const showHud = loggedIn && !showRoleSelect && !showCharSelect;

  dom.loginScreen.classList.toggle('hidden', loggedIn);
  dom.roleSelectModal?.classList.toggle('hidden', !showRoleSelect);
  dom.characterSelectModal?.classList.toggle('hidden', !showCharSelect);

  if (showRoleSelect) {
    if (dom.roleSelectUserLine) {
      dom.roleSelectUserLine.textContent = `مسجّل الدخول بحساب: ${state.user?.email || state.user?.displayName || ''}`;
    }
    if (dom.asmaaChoiceHint) {
      if (state.asmaaOwnerUid && state.asmaaOwnerUid === state.user?.uid) {
        dom.asmaaChoiceHint.textContent = 'حسابكِ موثّق كـ أسماء — اضغطي للدخول مباشرةً.';
      } else if (state.asmaaOwnerUid && state.asmaaOwnerUid !== state.user?.uid) {
        dom.asmaaChoiceHint.textContent = 'مرتبط بحساب Google آخر لأسماء.';
      } else {
        dom.asmaaChoiceHint.textContent = 'يتطلب إدخال كود الدخول الخاص بأسماء لمرة واحدة.';
      }
    }
  }

  // إظهار أو إخفاء وضع اللقطة الجماعية
  const isPhotoMode = Boolean(state.photoMode);
  dom.hudRoot?.classList.toggle('hidden', !showHud || isPhotoMode);
  dom.btnExitPhotoMode?.classList.toggle('hidden', !showHud || !isPhotoMode);
  dom.emoteWheelOverlay?.classList.toggle('hidden', !showHud || !state.emoteWheelOpen || isPhotoMode);

  if (!showHud) return;

  if (dom.hudZoneName) {
    dom.hudZoneName.textContent = ZONE_LABELS[state.currentZone] || ZONE_LABELS.lobby;
  }
  if (dom.hudTimeSourceLabel) {
    dom.hudTimeSourceLabel.textContent = getTimeSourceLabel(state);
    const badgeEl = qs('hud-time-badge');
    if (badgeEl) {
      badgeEl.classList.toggle('is-conn-connected', state.connectionStatus === 'connected');
      badgeEl.classList.toggle('is-conn-error', state.connectionStatus === 'error');
      badgeEl.title = state.connectionError || 'حالة الاتصال وتوقيت السيرفر';
    }
  }
  if (dom.hudClockText) {
    dom.hudClockText.textContent = formatCairoDateTime(state.effectiveNowMs);
  }
  if (dom.hudUserName) {
    dom.hudUserName.textContent = state.profile?.displayName || state.user?.displayName || 'ضيف';
  }
  if (dom.hudUserRole) {
    dom.hudUserRole.textContent = ROLE_LABELS[state.profile?.role || state.user?.role] || ROLE_LABELS.visitor;
  }
  renderAvatarCircle(dom.hudUserAvatar, state.profile, state.user);

  dom.btnSfxToggle?.setAttribute('aria-pressed', String(state.sfxMuted));
  dom.btnMuteToggle?.setAttribute('aria-pressed', String(state.isMuted));
  dom.iconSoundOn?.classList.toggle('hidden', state.isMuted);
  dom.iconSoundOff?.classList.toggle('hidden', !state.isMuted);
  if (dom.musicVolumeSlider && document.activeElement !== dom.musicVolumeSlider) {
    dom.musicVolumeSlider.value = String(state.isMuted ? 0 : Math.round((state.musicVolume ?? 0.42) * 100));
  }

  if (dom.btnOnlineToggle && dom.onlineStatusText) {
    const isOffline = state.multiplayerMode === 'offline';
    dom.btnOnlineToggle.classList.toggle('is-offline', isOffline);
    dom.btnOnlineToggle.classList.toggle('is-online', !isOffline);
    dom.onlineStatusText.textContent = isOffline ? 'أوفلاين' : `متصل (${state.onlineCount || 0})`;
  }

  dom.bottomDockWrap?.classList.toggle('collapsed', state.dockCollapsed);
  dom.btnToggleDock?.setAttribute('aria-expanded', String(!state.dockCollapsed));

  const isDoorsTab = state.activeDockTab === 'doors';
  dom.tabDoors?.classList.toggle('active', isDoorsTab);
  dom.tabDoors?.setAttribute('aria-selected', String(isDoorsTab));
  dom.tabMemories?.classList.toggle('active', !isDoorsTab);
  dom.tabMemories?.setAttribute('aria-selected', String(!isDoorsTab));

  dom.doorsGrid?.classList.toggle('hidden', !isDoorsTab);
  dom.memoryWingPanel?.classList.toggle('hidden', isDoorsTab);

  const archivedCount = getMemoryWingDoors(state).length;
  if (dom.tabDoorsCount) dom.tabDoorsCount.textContent = String(state.doorsSnapshot.length);
  if (dom.tabMemoriesCount) dom.tabMemoriesCount.textContent = String(archivedCount);

  if (dom.dockServerNote) {
    dom.dockServerNote.textContent = `توقيت القاهرة المعتمد: ${formatCairoFullDate(state.effectiveNowMs)}`;
  }

  const unlocked = isHallUnlocked(state);
  if (dom.btnNavHall && dom.labelNavHall) {
    dom.btnNavHall.classList.toggle('is-locked', !unlocked);
    dom.btnNavHall.classList.toggle('is-unlocked', unlocked);
    dom.labelNavHall.textContent = unlocked ? 'قاعة الاحتفال' : 'قاعة الاحتفال (مقفل)';
  }
  if (dom.btnNavLudo && dom.labelNavLudo) {
    dom.btnNavLudo.classList.toggle('is-locked', !unlocked);
    dom.btnNavLudo.classList.toggle('is-unlocked', unlocked);
    dom.labelNavLudo.textContent = unlocked ? 'اللودو' : 'اللودو (مقفل)';
  }

  if (!state.dockCollapsed) {
    updateDoorCards(state);
    updateMemoryWingPanel(state);
  }
}
