/**
 * عالم أسماء — رحلة الـ 19
 * js/ludo.js — لعبة اللودو الكلاسيكية الواقعية داخل قاعة الاحتفال (المرحلة 7)
 * - لوحة 15×15 كاملة: 52 مربع مسار خارجي + 4 مسارات بيت آمنة + 8 نجوم أمان + 4 مثلثات فوز
 * - بطاقة شخصية حقيقية لكل لاعب + مربع نرد 3D حقيقي دوّار بجانب لونه مباشرة
 * - قواعد كاملة بدون أخطاء: خروج بـ 6 فقط، أكل الخصم، دور إضافي، 3 ستات (اختياري)، فوز بالرقم المضبوط
 * - بوتات ذكية اختيارية للمقاعد الفارغة + مزامنة لحظية عبر RTDB / BroadcastChannel
 */

import {
  playCaptureSound,
  playDiceRollSound,
  playPawnStepSound,
  playVictoryFanfare,
} from './audio.js';
import { CHARACTER_SHORT_LABELS } from './config.js';
import { formatFirebaseError, getFirebaseInternals } from './firebase.js';

const DEFAULT_MATCH_ID = 'royal_hall_2027';

// الألوان الأربعة الكلاسيكية الملكية بترتيب عقارب الساعة
export const LUDO_COLORS = Object.freeze([
  {
    id: 'red',
    name: 'الأحمر',
    hex: '#d63b47',
    light: '#ffedf0',
    dark: '#8e1f2a',
    startIndex: 0,
    homePath: [
      [7, 1], [7, 2], [7, 3], [7, 4], [7, 5],
    ],
    finishCenter: [7, 6.2],
    baseSlots: [
      [1.7, 1.7], [1.7, 3.3], [3.3, 1.7], [3.3, 3.3],
    ],
    yardBounds: [0, 0, 6, 6],
  },
  {
    id: 'green',
    name: 'الأخضر',
    hex: '#1f8f5f',
    light: '#e8faf1',
    dark: '#11583a',
    startIndex: 13,
    homePath: [
      [1, 7], [2, 7], [3, 7], [4, 7], [5, 7],
    ],
    finishCenter: [6.2, 7],
    baseSlots: [
      [1.7, 10.7], [1.7, 12.3], [3.3, 10.7], [3.3, 12.3],
    ],
    yardBounds: [0, 9, 6, 6],
  },
  {
    id: 'yellow',
    name: 'الأصفر',
    hex: '#d89a1c',
    light: '#fff8e1',
    dark: '#8c610b',
    startIndex: 26,
    homePath: [
      [7, 13], [7, 12], [7, 11], [7, 10], [7, 9],
    ],
    finishCenter: [7, 7.8],
    baseSlots: [
      [10.7, 10.7], [10.7, 12.3], [12.3, 10.7], [12.3, 12.3],
    ],
    yardBounds: [9, 9, 6, 6],
  },
  {
    id: 'blue',
    name: 'الأزرق',
    hex: '#2b6cb8',
    light: '#e8f2ff',
    dark: '#194375',
    startIndex: 39,
    homePath: [
      [13, 7], [12, 7], [11, 7], [10, 7], [9, 7],
    ],
    finishCenter: [7.8, 7],
    baseSlots: [
      [10.7, 1.7], [10.7, 3.3], [12.3, 1.7], [12.3, 3.3],
    ],
    yardBounds: [9, 0, 6, 6],
  },
]);

// المسار الخارجي القياسي المكوّن من 52 مربعاً بالضبط باتجاه عقارب الساعة
export const OUTER_TRACK = Object.freeze([
  // Red arm (0..4)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Up to Green top (5..12)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  // Green arm down (13..17)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right to Yellow (18..25)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  // Yellow arm left (26..30)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Down to Blue bottom (31..38)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  // Blue arm up (39..43)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left back to Red (44..51)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
]);

// 8 مربعات أمان بالنجوم (4 نقاط بداية + 4 نجوم وسط الأضلاع)
export const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const BOT_NAMES = ['سارة', 'مريم', 'نور', 'يوسف'];
const BOT_COLORS = ['#b85d6c', '#1f6b52', '#c29136', '#355c8a'];

// زوايا استقرار مكعب النرد 3D بحيث يواجه الرقم الناتج عين اللاعب بدقة
const DICE_FACE_ROTATIONS = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: 180 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: -90, y: 0 },
  6: { x: 90, y: 0 },
};

function createEmptyMatchState(hostUser, hostProfile, threeSixRule = true) {
  const hostName = String(hostProfile?.displayName || hostUser?.displayName || 'أسماء').slice(0, 18);
  const hostColor = hostProfile?.avatarColor || '#c29136';
  const hostPhoto = hostProfile?.avatarPhoto || '';

  const seats = LUDO_COLORS.map((c, idx) => {
    const isHostSeat = idx === 0;
    return {
      colorIdx: idx,
      colorId: c.id,
      uid: isHostSeat ? hostUser.uid : `bot_${idx}`,
      displayName: isHostSeat ? hostName : `${BOT_NAMES[idx]}`,
      avatarColor: isHostSeat ? hostColor : BOT_COLORS[idx],
      avatarPhoto: isHostSeat ? hostPhoto : '',
      role: isHostSeat ? hostProfile?.role || hostUser.role || 'visitor' : 'bot',
      characterType: isHostSeat ? hostProfile?.characterType || (hostUser.role === 'asmaa' ? 'asmaa' : 'male') : 'bot',
      outfitStyle: isHostSeat ? hostProfile?.outfitStyle || '' : '',
      isBot: !isHostSeat,
      pawns: [0, 0, 0, 0], // 0=base, 1..51=outer track, 52..56=home column, 57=finished
      finishedCount: 0,
    };
  });

  return {
    matchId: DEFAULT_MATCH_ID,
    hostUid: hostUser.uid,
    status: 'playing', // 'playing' | 'finished'
    turnIdx: 0,
    phase: 'roll', // 'roll' | 'rolling' | 'move'
    diceValue: 1,
    lastRollSeq: 0,
    lastRollSeat: 0,
    consecutiveSixes: 0,
    threeSixRule: Boolean(threeSixRule),
    winners: [], // seat colorIdx in winning order
    lastEventText: 'بدأت الجولة — دور اللاعب الأحمر لرمي النرد',
    updatedAt: Date.now(),
    seats,
  };
}

function getPawnTrackIndex(colorIdx, step) {
  if (step < 1 || step > 51) return -1;
  return (LUDO_COLORS[colorIdx].startIndex + step - 1) % 52;
}

function getValidPawnMoves(seat, diceValue) {
  if (!seat || diceValue < 1 || diceValue > 6) return [];
  const valid = [];
  seat.pawns.forEach((step, pawnIdx) => {
    if (step === 57) return;
    if (step === 0) {
      if (diceValue === 6) valid.push(pawnIdx);
    } else if (step + diceValue <= 57) {
      valid.push(pawnIdx);
    }
  });
  return valid;
}

function getBoardGridCoords(colorIdx, pawnIdx, step) {
  const col = LUDO_COLORS[colorIdx];
  if (step === 0) {
    return col.baseSlots[pawnIdx];
  }
  if (step >= 1 && step <= 51) {
    const idx = getPawnTrackIndex(colorIdx, step);
    return OUTER_TRACK[idx];
  }
  if (step >= 52 && step <= 56) {
    return col.homePath[step - 52];
  }
  // داخل مثلث النهاية (فازت القطعة)
  const spread = [
    [-0.25, -0.25], [-0.25, 0.25], [0.25, -0.25], [0.25, 0.25],
  ][pawnIdx] || [0, 0];
  return [col.finishCenter[0] + spread[0] * 0.65, col.finishCenter[1] + spread[1] * 0.65];
}

function buildDiceCubeHtml() {
  const pipMap = {
    1: [5],
    2: [1, 9],
    3: [1, 5, 9],
    4: [1, 3, 7, 9],
    5: [1, 3, 5, 7, 9],
    6: [1, 3, 4, 6, 7, 9],
  };
  let facesHtml = '';
  for (let f = 1; f <= 6; f++) {
    let gridHtml = '';
    for (let cell = 1; cell <= 9; cell++) {
      gridHtml += pipMap[f].includes(cell)
        ? '<span class="dice-pip"></span>'
        : '<span class="dice-pip-empty"></span>';
    }
    facesHtml += `<div class="dice-face dice-face-${f}">${gridHtml}</div>`;
  }
  return `<div class="dice-cube-3d" data-dice-cube="1">${facesHtml}</div>`;
}

/**
 * إنشاء وحدة لعبة اللودو الكلاسيكية الواقعية والمزامنة مع RTDB / BroadcastChannel
 */
export function createLudoController(options = {}) {
  const {
    onClose = () => {},
    onToast = () => {},
    onSendChat = () => {},
    onSendEmoji = () => {},
    onRequestSeatCheck = () => true,
  } = options;

  let localUser = null;
  let localProfile = null;
  let matchState = null;
  let isOpen = false;
  let isZoomed = false;
  let rtdbRef = null;
  let rtdbHandler = null;
  let speakingUids = new Set();
  let botTimerId = 0;
  let autoMoveTimerId = 0;
  let passTimerId = 0;
  let animRollSeqSeen = -1;
  let rollSpinCounts = [0, 0, 0, 0];
  let boardCellsRendered = false;

  // مراجع DOM
  const overlayEl = document.getElementById('ludo-overlay');
  const boardWrapEl = document.getElementById('ludo-board-wrap');
  const boardGridEl = document.getElementById('ludo-board-grid');
  const pawnsLayerEl = document.getElementById('ludo-pawns-layer');
  const statusBarEl = document.getElementById('ludo-status-text');
  const btnCloseEl = document.getElementById('btn-ludo-close');
  const btnZoomEl = document.getElementById('btn-ludo-zoom');
  const btnNewGameEl = document.getElementById('btn-ludo-new-game');
  const btnJoinOpenSeatEl = document.getElementById('btn-ludo-claim-seat');
  const chkThreeSixEl = document.getElementById('ludo-three-six-toggle');
  const victoryModalEl = document.getElementById('ludo-victory-modal');
  const victoryListEl = document.getElementById('ludo-victory-list');
  const btnVictoryReplayEl = document.getElementById('btn-ludo-victory-replay');
  const cornerPods = [0, 1, 2, 3].map((i) => document.getElementById(`ludo-seat-${i}`));

  function clearTimers() {
    if (botTimerId) {
      clearTimeout(botTimerId);
      botTimerId = 0;
    }
    if (autoMoveTimerId) {
      clearTimeout(autoMoveTimerId);
      autoMoveTimerId = 0;
    }
    if (passTimerId) {
      clearTimeout(passTimerId);
      passTimerId = 0;
    }
  }

  function isHost() {
    return Boolean(localUser && matchState && matchState.hostUid === localUser.uid);
  }

  function getLocalSeatIdx() {
    if (!localUser || !matchState) return -1;
    return matchState.seats.findIndex((s) => !s.isBot && s.uid === localUser.uid);
  }

  // ==================== بناء شبكة اللوحة 15×15 الكلاسيكية مرة واحدة ====================
  function renderStaticBoardGrid() {
    if (!boardGridEl || boardCellsRendered) return;
    boardCellsRendered = true;
    boardGridEl.innerHTML = '';

    // خريطة خلايا المسار الخارجي لإبراز النجوم والألوان
    const trackMap = new Map();
    OUTER_TRACK.forEach(([r, c], idx) => {
      trackMap.set(`${r},${c}`, idx);
    });

    const homeColorMap = new Map();
    LUDO_COLORS.forEach((col) => {
      col.homePath.forEach(([r, c]) => {
        homeColorMap.set(`${r},${c}`, col);
      });
    });

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        // أركان القواعد الـ 4 تُرسم كصناديق كبيرة جميلة فوق الـ grid
        const inRedYard = r < 6 && c < 6;
        const inGreenYard = r < 6 && c > 8;
        const inBlueYard = r > 8 && c < 6;
        const inYellowYard = r > 8 && c > 8;
        const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;

        if (inRedYard || inGreenYard || inBlueYard || inYellowYard || inCenter) {
          continue;
        }

        const cell = document.createElement('div');
        cell.className = 'ludo-cell';
        cell.style.gridRow = String(r + 1);
        cell.style.gridColumn = String(c + 1);

        const key = `${r},${c}`;
        if (trackMap.has(key)) {
          const tIdx = trackMap.get(key);
          const startOwner = LUDO_COLORS.find((col) => col.startIndex === tIdx);
          if (startOwner) {
            cell.style.background = startOwner.hex;
            cell.classList.add('ludo-cell-start');
            cell.innerHTML = '<span class="ludo-star-icon">★</span>';
          } else if (SAFE_INDICES.has(tIdx)) {
            cell.classList.add('ludo-cell-safe');
            cell.innerHTML = '<span class="ludo-star-icon">★</span>';
          }
        } else if (homeColorMap.has(key)) {
          const hCol = homeColorMap.get(key);
          cell.style.background = hCol.hex;
          cell.classList.add('ludo-cell-home-path');
        }

        boardGridEl.appendChild(cell);
      }
    }

    // إضافة الـ 4 ساحات (Yards) الملكية بمواضع الـ 4 قطع
    LUDO_COLORS.forEach((col) => {
      const [sr, sc] = col.yardBounds;
      const yard = document.createElement('div');
      yard.className = `ludo-yard ludo-yard-${col.id}`;
      yard.style.gridRow = `${sr + 1} / span 6`;
      yard.style.gridColumn = `${sc + 1} / span 6`;
      yard.style.background = `linear-gradient(145deg, ${col.hex}, ${col.dark})`;

      const inner = document.createElement('div');
      inner.className = 'ludo-yard-inner';
      for (let i = 0; i < 4; i++) {
        const slot = document.createElement('span');
        slot.className = 'ludo-yard-slot';
        slot.style.borderColor = col.hex;
        slot.style.background = col.light;
        inner.appendChild(slot);
      }
      yard.appendChild(inner);
      boardGridEl.appendChild(yard);
    });

    // إضافة مثلثات النهاية الأربعة في قلب اللوحة (3×3)
    const center = document.createElement('div');
    center.className = 'ludo-center-home';
    center.style.gridRow = '7 / span 3';
    center.style.gridColumn = '7 / span 3';
    center.innerHTML = `
      <svg viewBox="0 0 100 100" class="ludo-center-svg" aria-hidden="true">
        <polygon points="0,0 50,50 0,100" fill="${LUDO_COLORS[0].hex}" stroke="#fff8e3" stroke-width="2" />
        <polygon points="0,0 100,0 50,50" fill="${LUDO_COLORS[1].hex}" stroke="#fff8e3" stroke-width="2" />
        <polygon points="100,0 100,100 50,50" fill="${LUDO_COLORS[2].hex}" stroke="#fff8e3" stroke-width="2" />
        <polygon points="0,100 100,100 50,50" fill="${LUDO_COLORS[3].hex}" stroke="#fff8e3" stroke-width="2" />
        <circle cx="50" cy="50" r="14" fill="#fff8df" stroke="#d8a32a" stroke-width="3" />
        <text x="50" y="54" text-anchor="middle" font-size="11" font-weight="700" fill="#5d3f0d">النهاية</text>
      </svg>
    `;
    boardGridEl.appendChild(center);
  }

  // ==================== إنشاء بطاقات اللاعبين + مربع النرد 3D ====================
  function ensureCornerPodsBuilt() {
    cornerPods.forEach((pod, idx) => {
      if (!pod || pod.dataset.built === '1') return;
      const col = LUDO_COLORS[idx];
      pod.dataset.built = '1';
      pod.style.setProperty('--seat-color', col.hex);
      pod.style.setProperty('--seat-light', col.light);
      pod.innerHTML = `
        <div class="ludo-corner-bubble hidden" data-bubble="${idx}"></div>
        <div class="ludo-corner-profile">
          <div class="ludo-corner-avatar" data-avatar="${idx}"></div>
          <div class="ludo-corner-meta">
            <span class="ludo-corner-color-tag">${col.name}</span>
            <strong class="ludo-corner-name" data-name="${idx}">—</strong>
            <span class="ludo-corner-sub" data-sub="${idx}">0 / 4</span>
          </div>
        </div>
        <button type="button" class="ludo-dice-box" data-dice-box="${idx}" title="رمي النرد">
          <div class="dice-scene-3d">
            ${buildDiceCubeHtml()}
          </div>
          <span class="ludo-dice-label" data-dice-label="${idx}">رمي</span>
        </button>
      `;
      const diceBtn = pod.querySelector(`[data-dice-box="${idx}"]`);
      diceBtn?.addEventListener('click', () => {
        if (!matchState || matchState.status !== 'playing') return;
        const seat = matchState.seats[idx];
        if (seat && seat.uid === localUser?.uid && matchState.turnIdx === idx && matchState.phase === 'roll') {
          performRoll(idx);
        } else if (matchState.turnIdx === idx && seat?.isBot && isHost()) {
          performRoll(idx);
        }
      });
    });
  }

  function animateDiceCube(seatIdx, targetValue, shouldSpin) {
    const pod = cornerPods[seatIdx];
    const cube = pod?.querySelector('[data-dice-cube="1"]');
    const label = pod?.querySelector(`[data-dice-label="${seatIdx}"]`);
    if (!cube) return;

    const target = DICE_FACE_ROTATIONS[targetValue] || DICE_FACE_ROTATIONS[1];
    if (shouldSpin) {
      rollSpinCounts[seatIdx] = (rollSpinCounts[seatIdx] || 0) + 1;
      const spins = rollSpinCounts[seatIdx];
      // لفّات كاملة متعددة المحاور قبل الاستقرار الدقيق على الوجه المطلوب
      const rx = target.x + spins * 720;
      const ry = target.y + spins * 720;
      cube.style.transition = 'transform 0.78s cubic-bezier(0.18, 0.85, 0.25, 1.05)';
      cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    } else {
      const spins = rollSpinCounts[seatIdx] || 0;
      cube.style.transition = 'none';
      cube.style.transform = `rotateX(${target.x + spins * 720}deg) rotateY(${target.y + spins * 720}deg)`;
    }

    if (label) {
      label.textContent = shouldSpin ? `الناتج: ${targetValue}` : `آخر: ${targetValue}`;
    }
  }

  function renderCornerPods() {
    if (!matchState) return;
    ensureCornerPodsBuilt();
    const myIdx = getLocalSeatIdx();

    matchState.seats.forEach((seat, idx) => {
      const pod = cornerPods[idx];
      if (!pod) return;
      const isTurn = matchState.status === 'playing' && matchState.turnIdx === idx;
      const isMine = !seat.isBot && seat.uid === localUser?.uid;
      const isSpeaking = !seat.isBot && speakingUids.has(seat.uid);
      pod.classList.toggle('is-active-turn', isTurn);
      pod.classList.toggle('is-local-player', isMine);
      pod.classList.toggle('is-speaking', isSpeaking);

      const avEl = pod.querySelector(`[data-avatar="${idx}"]`);
      if (avEl) {
        avEl.style.backgroundColor = seat.avatarColor || LUDO_COLORS[idx].hex;
        avEl.classList.toggle('is-speaking-ring', isSpeaking);
        if (seat.avatarPhoto) {
          avEl.innerHTML = `<img src="${seat.avatarPhoto}" alt="${seat.displayName}" />`;
        } else {
          avEl.textContent = seat.role === 'asmaa' ? '👑' : (seat.displayName || '؟').slice(0, 1);
        }
      }

      const nameEl = pod.querySelector(`[data-name="${idx}"]`);
      if (nameEl) {
        const charLabel = seat.isBot
          ? 'بوت'
          : seat.role === 'asmaa'
            ? 'أسماء 👑'
            : CHARACTER_SHORT_LABELS[seat.characterType] || '';
        nameEl.textContent = seat.isBot
          ? `${seat.displayName} (بوت)`
          : charLabel && seat.role !== 'asmaa'
            ? `${seat.displayName} · ${charLabel}`
            : seat.displayName;
      }

      const subEl = pod.querySelector(`[data-sub="${idx}"]`);
      if (subEl) {
        subEl.textContent = isTurn
          ? matchState.phase === 'roll'
            ? isMine
              ? 'دورك — ارمِ النرد!'
              : 'يرمي النرد...'
            : 'اختر قطعة للتحريك'
          : `وصلت: ${seat.finishedCount}/4`;
      }

      const diceBox = pod.querySelector(`[data-dice-box="${idx}"]`);
      if (diceBox) {
        const canClickRoll = isTurn && matchState.phase === 'roll' && isMine;
        diceBox.classList.toggle('can-roll', canClickRoll);
        diceBox.disabled = !canClickRoll;
      }
    });

    if (btnJoinOpenSeatEl) {
      const hasEmptyBotSeat = matchState.seats.some((s) => s.isBot);
      btnJoinOpenSeatEl.classList.toggle('hidden', myIdx >= 0 || !hasEmptyBotSeat);
    }
    if (chkThreeSixEl) {
      chkThreeSixEl.checked = Boolean(matchState.threeSixRule);
      chkThreeSixEl.disabled = !isHost();
    }
  }

  function renderPawns() {
    if (!pawnsLayerEl || !matchState) return;
    pawnsLayerEl.innerHTML = '';

    const activeSeat = matchState.seats[matchState.turnIdx];
    const myTurnMove =
      matchState.status === 'playing' &&
      matchState.phase === 'move' &&
      activeSeat &&
      !activeSeat.isBot &&
      activeSeat.uid === localUser?.uid;

    const validPawns = myTurnMove
      ? new Set(getValidPawnMoves(activeSeat, matchState.diceValue))
      : new Set();

    // تجميع القطع على نفس المربع لتوزيعها بوضوح حتى لا تغطي بعضها
    const stackMap = new Map();
    matchState.seats.forEach((seat, cIdx) => {
      seat.pawns.forEach((step, pIdx) => {
        const [r, c] = getBoardGridCoords(cIdx, pIdx, step);
        const key = `${r.toFixed(1)},${c.toFixed(1)}`;
        if (!stackMap.has(key)) stackMap.set(key, []);
        stackMap.get(key).push({ cIdx, pIdx, step, r, c });
      });
    });

    for (const group of stackMap.values()) {
      const count = group.length;
      group.forEach(({ cIdx, pIdx, step, r, c }, stackIdx) => {
        const col = LUDO_COLORS[cIdx];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ludo-pawn ludo-pawn-${col.id}`;
        const movable = cIdx === matchState.turnIdx && validPawns.has(pIdx);
        if (movable) btn.classList.add('is-movable');
        if (step === 57) btn.classList.add('is-finished');

        const offsetAngle = (stackIdx / Math.max(1, count)) * Math.PI * 2;
        const offsetMag = count > 1 && step !== 0 && step !== 57 ? 0.16 : 0;
        const leftPct = ((c + 0.5 + Math.cos(offsetAngle) * offsetMag) / 15) * 100;
        const topPct = ((r + 0.5 + Math.sin(offsetAngle) * offsetMag) / 15) * 100;
        const scale = count > 2 ? 0.78 : count === 2 ? 0.88 : 1;

        btn.style.left = `${leftPct}%`;
        btn.style.top = `${topPct}%`;
        btn.style.transform = `translate(-50%, -50%) scale(${scale})`;
        btn.style.background = `radial-gradient(circle at 32% 28%, #ffffff, ${col.hex} 46%, ${col.dark} 100%)`;
        btn.disabled = !movable;
        btn.setAttribute('aria-label', `قطعة ${col.name} ${pIdx + 1}`);
        btn.innerHTML = `<span class="ludo-pawn-cap">${cIdx === 0 && pIdx === 0 ? '★' : ''}</span>`;

        if (movable) {
          btn.addEventListener('click', () => performMove(cIdx, pIdx));
        }

        pawnsLayerEl.appendChild(btn);
      });
    }
  }

  function renderVictoryModalIfNeeded() {
    if (!victoryModalEl || !victoryListEl || !matchState) return;
    if (matchState.status !== 'finished') {
      victoryModalEl.classList.add('hidden');
      return;
    }

    const medalLabels = ['المركز الأول', 'المركز الثاني', 'المركز الثالث', 'المركز الرابع'];
    const ordered = [...matchState.winners];
    matchState.seats.forEach((_, idx) => {
      if (!ordered.includes(idx)) ordered.push(idx);
    });

    victoryListEl.innerHTML = '';
    ordered.forEach((seatIdx, pos) => {
      const seat = matchState.seats[seatIdx];
      const col = LUDO_COLORS[seatIdx];
      const row = document.createElement('div');
      row.className = 'ludo-victory-row';
      const medalSpan = document.createElement('span');
      medalSpan.className = 'ludo-victory-medal';
      medalSpan.textContent = medalLabels[pos] || '';
      const dotSpan = document.createElement('span');
      dotSpan.className = 'ludo-victory-dot';
      dotSpan.style.backgroundColor = col.hex;
      const nameStrong = document.createElement('strong');
      nameStrong.textContent = seat.displayName;
      row.appendChild(medalSpan);
      row.appendChild(dotSpan);
      row.appendChild(nameStrong);
      victoryListEl.appendChild(row);
    });

    victoryModalEl.classList.remove('hidden');
  }

  function renderAll(triggerSpinForLatest = false) {
    if (!matchState) return;
    renderStaticBoardGrid();
    renderCornerPods();
    renderPawns();
    renderVictoryModalIfNeeded();

    if (statusBarEl) {
      statusBarEl.textContent = matchState.lastEventText || '';
    }

    if (triggerSpinForLatest && matchState.lastRollSeq !== animRollSeqSeen) {
      animRollSeqSeen = matchState.lastRollSeq;
      playDiceRollSound();
      animateDiceCube(matchState.lastRollSeat, matchState.diceValue, true);
    } else if (matchState.lastRollSeq === 0) {
      [0, 1, 2, 3].forEach((i) => animateDiceCube(i, 1, false));
    }
  }

  // ==================== المزامنة اللحظية لغرفة اللودو (RTDB بين الأجهزة والشبكات) ====================
  function publishMatchState(nextState) {
    const fbInfo = getFirebaseInternals();
    const localCopy = { ...nextState, updatedAt: Date.now() };
    matchState = localCopy;

    if (fbInfo.rtdb && fbInfo.modules?.rtdbMod?.set) {
      const { ref, set, serverTimestamp } = fbInfo.modules.rtdbMod;
      const serverPayload = {
        ...nextState,
        updatedAt: serverTimestamp ? serverTimestamp() : Date.now(),
      };
      set(ref(fbInfo.rtdb, `ludo/${DEFAULT_MATCH_ID}`), serverPayload).catch((err) => {
        console.error('[Ludo RTDB] write error:', err);
        onToast(formatFirebaseError(err, 'تعذّرت مزامنة حركة اللودو'), 'error', 3600);
      });
    } else {
      onToast('خدمة Realtime Database غير متصلة لمزامنة اللودو.', 'error', 3200);
    }

    const isNewRoll = matchState.lastRollSeq !== animRollSeqSeen;
    renderAll(isNewRoll);
    scheduleBotOrAutoFlow();
  }

  function advanceTurn(stateCopy, extraTurn, reasonText) {
    stateCopy.phase = 'roll';
    if (!extraTurn) {
      stateCopy.consecutiveSixes = 0;
      let tries = 0;
      do {
        stateCopy.turnIdx = (stateCopy.turnIdx + 1) % 4;
        tries += 1;
      } while (stateCopy.seats[stateCopy.turnIdx].finishedCount === 4 && tries < 5);
    }
    const nextSeat = stateCopy.seats[stateCopy.turnIdx];
    stateCopy.lastEventText = `${reasonText} — دور ${nextSeat.displayName} (${LUDO_COLORS[stateCopy.turnIdx].name})`;
  }

  function performRoll(seatIdx) {
    if (!matchState || matchState.status !== 'playing') return;
    if (matchState.turnIdx !== seatIdx || matchState.phase !== 'roll') return;
    const seat = matchState.seats[seatIdx];
    if (!seat) return;
    if (!seat.isBot && seat.uid !== localUser?.uid) {
      onToast('انتظر دورك لرمي النرد!', 'warning', 2200);
      return;
    }

    clearTimers();
    const rolled = Math.floor(Math.random() * 6) + 1;
    const next = JSON.parse(JSON.stringify(matchState));
    next.diceValue = rolled;
    next.lastRollSeq = (next.lastRollSeq || 0) + 1;
    next.lastRollSeat = seatIdx;
    next.phase = 'move';

    // قاعدة 3 ستات متتالية اختيارية
    if (rolled === 6) {
      next.consecutiveSixes = (next.consecutiveSixes || 0) + 1;
      if (next.threeSixRule && next.consecutiveSixes >= 3) {
        next.consecutiveSixes = 0;
        advanceTurn(next, false, `${seat.displayName} رمى ثلاث ستّات متتالية — أُلغي الدور!`);
        publishMatchState(next);
        return;
      }
    } else {
      next.consecutiveSixes = 0;
    }

    const validMoves = getValidPawnMoves(next.seats[seatIdx], rolled);
    if (validMoves.length === 0) {
      next.lastEventText = `${seat.displayName} رمى ${rolled} — لا توجد حركة متاحة.`;
      publishMatchState(next);
      passTimerId = window.setTimeout(() => {
        if (!matchState || matchState.lastRollSeq !== next.lastRollSeq) return;
        const passState = JSON.parse(JSON.stringify(matchState));
        advanceTurn(passState, rolled === 6, `${seat.displayName} لا يملك حركة`);
        publishMatchState(passState);
      }, 950);
      return;
    }

    next.lastEventText = `${seat.displayName} رمى ${rolled}! اختر قطعة للتحريك.`;
    publishMatchState(next);

    // إذا كان الدور للاعب بشري وله حركة واحدة فقط، نسمح بتحريكها تلقائياً بسلاسة بعد وقفة قصيرة
    if (!seat.isBot && seat.uid === localUser?.uid && validMoves.length === 1) {
      autoMoveTimerId = window.setTimeout(() => {
        if (matchState && matchState.turnIdx === seatIdx && matchState.phase === 'move') {
          performMove(seatIdx, validMoves[0]);
        }
      }, 920);
    }
  }

  function pickSmartBotPawn(stateObj, seatIdx, diceValue) {
    const seat = stateObj.seats[seatIdx];
    const valid = getValidPawnMoves(seat, diceValue);
    if (valid.length === 0) return -1;
    if (valid.length === 1) return valid[0];

    let bestPawn = valid[0];
    let bestScore = -999;

    for (const pIdx of valid) {
      const curStep = seat.pawns[pIdx];
      const nextStep = curStep === 0 ? 1 : curStep + diceValue;
      let score = nextStep * 1.1;

      if (nextStep === 57) score += 200; // الأولوية الكبرى: الوصول للهدف
      if (curStep === 0 && diceValue === 6) score += 85; // إخراج قطعة جديدة

      const nextTrack = getPawnTrackIndex(seatIdx, nextStep);
      if (nextTrack >= 0) {
        if (SAFE_INDICES.has(nextTrack)) score += 32;
        // فحص هل سيأكل خصماً؟
        for (let oIdx = 0; oIdx < 4; oIdx++) {
          if (oIdx === seatIdx) continue;
          const opp = stateObj.seats[oIdx];
          for (const oStep of opp.pawns) {
            if (getPawnTrackIndex(oIdx, oStep) === nextTrack && !SAFE_INDICES.has(nextTrack)) {
              score += 140;
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestPawn = pIdx;
      }
    }
    return bestPawn;
  }

  function performMove(seatIdx, pawnIdx) {
    if (!matchState || matchState.status !== 'playing') return;
    if (matchState.turnIdx !== seatIdx || matchState.phase !== 'move') return;
    const seatCur = matchState.seats[seatIdx];
    if (!seatCur.isBot && seatCur.uid !== localUser?.uid) {
      onToast('لا يمكنك تحريك قطعة لا تخصك!', 'warning', 2200);
      return;
    }

    const valid = getValidPawnMoves(seatCur, matchState.diceValue);
    if (!valid.includes(pawnIdx)) return;

    clearTimers();
    const next = JSON.parse(JSON.stringify(matchState));
    const seat = next.seats[seatIdx];
    const dice = next.diceValue;
    const prevStep = seat.pawns[pawnIdx];
    const nextStep = prevStep === 0 ? 1 : prevStep + dice;
    seat.pawns[pawnIdx] = nextStep;

    let captured = false;
    let reachedHome = false;
    let eventNote = `${seat.displayName} حرّك القطعة`;

    if (nextStep === 57) {
      reachedHome = true;
      seat.finishedCount = seat.pawns.filter((s) => s === 57).length;
      eventNote = `${seat.displayName} أدخل قطعة إلى مثلث النهاية.`;
      playCaptureSound();
    } else if (nextStep >= 1 && nextStep <= 51) {
      const targetTrack = getPawnTrackIndex(seatIdx, nextStep);
      if (!SAFE_INDICES.has(targetTrack)) {
        for (let oIdx = 0; oIdx < 4; oIdx++) {
          if (oIdx === seatIdx) continue;
          const opp = next.seats[oIdx];
          opp.pawns.forEach((oStep, opIdx) => {
            if (getPawnTrackIndex(oIdx, oStep) === targetTrack) {
              opp.pawns[opIdx] = 0;
              captured = true;
              eventNote = `${seat.displayName} أكل قطعة ${opp.displayName}.`;
            }
          });
        }
      }
      if (captured) playCaptureSound();
      else playPawnStepSound();
    } else {
      playPawnStepSound();
    }

    // فحص الفوز الكامل (4 قطع وصلت إلى 57)
    if (seat.finishedCount >= 4 && !next.winners.includes(seatIdx)) {
      next.winners.push(seatIdx);
      playVictoryFanfare();
      eventNote = `فاز ${seat.displayName} بالمركز #${next.winners.length}.`;
      if (next.winners.length >= 3) {
        next.status = 'finished';
        next.lastEventText = eventNote;
        publishMatchState(next);
        return;
      }
    }

    const extraTurn = dice === 6 || captured || reachedHome;
    if (seat.finishedCount >= 4) {
      advanceTurn(next, false, eventNote);
    } else {
      advanceTurn(
        next,
        extraTurn,
        extraTurn ? `${eventNote} (دور إضافي!)` : eventNote
      );
    }

    publishMatchState(next);
  }

  function scheduleBotOrAutoFlow() {
    clearTimers();
    if (!isOpen || !matchState || matchState.status !== 'playing' || !isHost()) return;
    const seat = matchState.seats[matchState.turnIdx];
    if (!seat || !seat.isBot) return;

    if (matchState.phase === 'roll') {
      botTimerId = window.setTimeout(() => {
        if (isOpen && matchState?.turnIdx === seat.colorIdx && matchState?.phase === 'roll') {
          performRoll(seat.colorIdx);
        }
      }, 950);
    } else if (matchState.phase === 'move') {
      botTimerId = window.setTimeout(() => {
        if (isOpen && matchState?.turnIdx === seat.colorIdx && matchState?.phase === 'move') {
          const chosen = pickSmartBotPawn(matchState, seat.colorIdx, matchState.diceValue);
          if (chosen >= 0) performMove(seat.colorIdx, chosen);
        }
      }, 1050);
    }
  }

  function claimOpenSeatForLocalUser() {
    if (!localUser || !localProfile || !matchState) return;
    if (getLocalSeatIdx() >= 0) return;
    const openIdx = matchState.seats.findIndex((s) => s.isBot);
    if (openIdx < 0) {
      onToast('كل المقاعد الأربعة ممتلئة حالياً.', 'info', 2400);
      return;
    }
    const next = JSON.parse(JSON.stringify(matchState));
    next.seats[openIdx] = {
      ...next.seats[openIdx],
      uid: localUser.uid,
      displayName: String(localProfile.displayName || localUser.displayName || 'صديق').slice(0, 18),
      avatarColor: localProfile.avatarColor || '#2c7a7b',
      avatarPhoto: localProfile.avatarPhoto || '',
      role: localProfile.role || localUser.role || 'visitor',
      characterType: localProfile.characterType || (localProfile.role === 'asmaa' ? 'asmaa' : 'male'),
      outfitStyle: localProfile.outfitStyle || '',
      isBot: false,
    };
    next.lastEventText = `انضم ${next.seats[openIdx].displayName} إلى اللون ${LUDO_COLORS[openIdx].name}!`;
    publishMatchState(next);
  }

  function startNewGame() {
    if (!localUser || !localProfile) return;
    clearTimers();
    animRollSeqSeen = -1;
    const fresh = createEmptyMatchState(
      localUser,
      localProfile,
      chkThreeSixEl ? chkThreeSixEl.checked : true
    );
    victoryModalEl?.classList.add('hidden');
    publishMatchState(fresh);
    onToast('بدأت جولة لودو جديدة.', 'success', 2600);
  }

  function connectSync() {
    const fbInfo = getFirebaseInternals();
    if (!fbInfo.rtdb || !fbInfo.modules?.rtdbMod?.onValue) {
      onToast('خدمة Realtime Database غير متاحة للعبة اللودو حالياً.', 'error', 3600);
      return false;
    }
    if (rtdbRef && rtdbHandler) return true;
    const { ref, onValue } = fbInfo.modules.rtdbMod;
    rtdbRef = ref(fbInfo.rtdb, `ludo/${DEFAULT_MATCH_ID}`);
    rtdbHandler = (snap) => {
      const val = snap?.val?.();
      if (val && Array.isArray(val.seats)) {
        matchState = val;
        renderAll(val.lastRollSeq !== animRollSeqSeen);
        scheduleBotOrAutoFlow();
      } else if (localUser && localProfile && !matchState) {
        startNewGame();
      }
    };
    onValue(rtdbRef, rtdbHandler, (err) => {
      console.error('[Ludo RTDB] listener error:', err);
      onToast(formatFirebaseError(err, 'تعذّرت قراءة حالة اللودو من السيرفر'), 'error', 3600);
    });
    return true;
  }

  function disconnectSync() {
    clearTimers();
    if (rtdbRef && rtdbHandler) {
      try {
        getFirebaseInternals().modules?.rtdbMod?.off?.(rtdbRef, 'value', rtdbHandler);
      } catch {
        // ignore
      }
    }
    rtdbRef = null;
    rtdbHandler = null;
  }

  function setSpeakingMap(nextSetOrIterable) {
    speakingUids = new Set(nextSetOrIterable ? Array.from(nextSetOrIterable) : []);
    if (isOpen && matchState) {
      renderCornerPods();
    }
  }

  /**
   * إظهار فقاعة إيموجي/رسالة عائمة فوق بطاقة اللاعب في اللودو لمدة 4 ثوانٍ
   */
  function showPlayerBubble(uid, text) {
    if (!matchState || !uid || !text) return;
    const seatIdx = matchState.seats.findIndex((s) => !s.isBot && s.uid === uid);
    if (seatIdx < 0) return;
    const bub = cornerPods[seatIdx]?.querySelector(`[data-bubble="${seatIdx}"]`);
    if (!bub) return;
    bub.textContent = text;
    bub.classList.remove('hidden', 'leaving');
    if (bub._timer) clearTimeout(bub._timer);
    bub._timer = window.setTimeout(() => {
      bub.classList.add('leaving');
      window.setTimeout(() => bub.classList.add('hidden'), 260);
    }, 3800);
  }

  function open(user, profile) {
    if (!onRequestSeatCheck()) return;
    localUser = user;
    localProfile = profile;
    isOpen = true;
    overlayEl?.classList.remove('hidden');

    const waitingForRtdb = connectSync();
    if (matchState) {
      renderAll(false);
      scheduleBotOrAutoFlow();
    } else if (!waitingForRtdb) {
      matchState = createEmptyMatchState(user, profile, true);
      publishMatchState(matchState);
    } else if (statusBarEl) {
      statusBarEl.textContent = 'جاري مزامنة الطاولة مع السيرفر...';
    }
  }

  function close() {
    isOpen = false;
    clearTimers();
    overlayEl?.classList.add('hidden');
    victoryModalEl?.classList.add('hidden');
    isZoomed = false;
    boardWrapEl?.classList.remove('is-zoomed');
    onClose();
  }

  // ربط أزرار الواجهة
  btnCloseEl?.addEventListener('click', close);
  btnZoomEl?.addEventListener('click', () => {
    isZoomed = !isZoomed;
    boardWrapEl?.classList.toggle('is-zoomed', isZoomed);
    btnZoomEl.textContent = isZoomed ? 'تصغير' : 'تكبير اللوحة';
  });
  btnNewGameEl?.addEventListener('click', startNewGame);
  btnVictoryReplayEl?.addEventListener('click', startNewGame);
  btnJoinOpenSeatEl?.addEventListener('click', claimOpenSeatForLocalUser);
  chkThreeSixEl?.addEventListener('change', () => {
    if (!matchState || !isHost()) return;
    const next = JSON.parse(JSON.stringify(matchState));
    next.threeSixRule = Boolean(chkThreeSixEl.checked);
    publishMatchState(next);
  });

  // ربط أزرار الإيموجي والدردشة السريعة داخل اللودو
  overlayEl?.querySelectorAll('[data-ludo-emoji]')?.forEach((btn) => {
    btn.addEventListener('click', () => onSendEmoji(btn.dataset.ludoEmoji));
  });
  const ludoChatInput = document.getElementById('ludo-chat-input');
  const btnLudoChatSend = document.getElementById('btn-ludo-chat-send');
  const sendFromLudoBar = () => {
    if (!ludoChatInput) return;
    const res = onSendChat(ludoChatInput.value);
    if (res?.ok) ludoChatInput.value = '';
  };
  btnLudoChatSend?.addEventListener('click', sendFromLudoBar);
  ludoChatInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendFromLudoBar();
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
    showPlayerBubble,
    setSpeakingMap,
    dispose: () => {
      close();
      disconnectSync();
    },
  };
}
