/**
 * عالم أسماء — رحلة الـ 19
 * js/zones/cakeClimax.js — التورتة الملكية ثلاثية الأدوار، الشموع التدريجية المربوطة بـ roomId،
 * مؤثر الدخان 3D عند النفخ المتسلسل، انفجار الكونفيتي، وحركة انفتاح الباب المزدوج الذهبي.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { playCandlePuffSound } from '../audio.js';

function makeDynamicCanvasTex(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return { canvas, ctx, tex };
}

function drawCakePlaque(bundle) {
  const { ctx, canvas, tex } = bundle;
  ctx.fillStyle = '#3b2412';
  ctx.beginPath();
  ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 16);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ecc56a';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff5d4';
  ctx.font = 'bold 34px Amiri, "IBM Plex Sans Arabic", serif';
  ctx.fillText('عيد ميلاد سعيد يا أسماء — 19', canvas.width / 2, canvas.height / 2 + 2);
  tex.needsUpdate = true;
}

function drawDoubleDoorSign(bundle, text, bgColor, borderColor) {
  const { ctx, canvas, tex } = bundle;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 14);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8e2';
  ctx.font = 'bold 31px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  tex.needsUpdate = true;
}

/**
 * إنشاء وحدة قمة الرحلة عند نهاية الممر (التورتة 3 أدوار + الباب المزدوج + الدخان + الكونفيتي)
 */
export function createCakeClimaxUnit(textures, options = {}) {
  const {
    rooms = [],
    visitedMap: initialVisited = {},
    candlesBlown: initialBlown = false,
  } = options;

  let visitedMap = { ...(initialVisited || {}) };
  let candlesBlown = Boolean(initialBlown);
  let doorOpenTarget = candlesBlown ? 1 : 0; // 0 = مغلق، 1 = مفتوح بالكامل
  let doorOpenProgress = doorOpenTarget;

  const group = new THREE.Group();
  group.name = 'cake_climax_unit';

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe4ba5e,
    map: textures.gold.map,
    roughness: 0.22,
    metalness: 0.88,
  });

  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.marble.map,
    color: 0xfbf4e4,
    roughness: 0.3,
    metalness: 0.06,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x62381c,
    roughness: 0.54,
    metalness: 0.08,
  });

  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    roughness: 0.45,
    metalness: 0.02,
  });

  const roseFrostMat = new THREE.MeshStandardMaterial({
    color: 0xf7e1dc,
    roughness: 0.48,
  });

  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xb12a3e,
    roughness: 0.24,
    metalness: 0.08,
  });

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2d7b51,
    roughness: 0.65,
  });

  // ==================== الباب المزدوج الذهبي الكبير خلف التورتة ====================
  const doubleDoorGroup = new THREE.Group();
  doubleDoorGroup.position.set(0, 0, -2.25);

  // وهج النور الذهبي المتدفق من داخل قاعة الاحتفال عندما ينفتح الباب
  const spillPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.65),
    new THREE.MeshBasicMaterial({ color: 0xfff0b8 })
  );
  spillPlane.position.set(0, 1.82, -0.06);
  doubleDoorGroup.add(spillPlane);

  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(3.85, 4.05, 0.26), goldMat);
  archFrame.position.y = 2.02;
  // إطار خارجي علوي وجانبيان حتى لا يحجب وهج القاعة
  archFrame.visible = false;
  doubleDoorGroup.add(archFrame);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.9, 0.34), goldMat);
    pillar.position.set(side * 1.72, 1.95, 0.02);
    doubleDoorGroup.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.82, 0.36, 0.36), goldMat);
  lintel.position.set(0, 3.88, 0.02);
  doubleDoorGroup.add(lintel);

  // مصراعا الباب المزدوج بمفصلتي دوران واقعيتين
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-1.55, 0, 0.02);
  const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.53, 3.68, 0.14), woodMat);
  leftLeaf.position.set(0.765, 1.84, 0);
  leftDoorPivot.add(leftLeaf);
  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.1, 0.17), goldMat);
  leftTrim.position.set(0.765, 1.84, 0);
  const leftInset = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.95, 0.18), woodMat);
  leftInset.position.set(0.765, 1.84, 0);
  leftDoorPivot.add(leftTrim, leftInset);
  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), goldMat);
  leftKnob.position.set(1.36, 1.5, 0.13);
  leftDoorPivot.add(leftKnob);
  doubleDoorGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(1.55, 0, 0.02);
  const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.53, 3.68, 0.14), woodMat);
  rightLeaf.position.set(-0.765, 1.84, 0);
  rightDoorPivot.add(rightLeaf);
  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.1, 0.17), goldMat);
  rightTrim.position.set(-0.765, 1.84, 0);
  const rightInset = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.95, 0.18), woodMat);
  rightInset.position.set(-0.765, 1.84, 0);
  rightDoorPivot.add(rightTrim, rightInset);
  const rightKnob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), goldMat);
  rightKnob.position.set(-1.36, 1.5, 0.13);
  rightDoorPivot.add(rightKnob);
  doubleDoorGroup.add(rightDoorPivot);

  // لافتة الحالة الحية أعلى الباب المزدوج
  const doorSignBundle = makeDynamicCanvasTex(576, 104);
  const doorSignMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45, 0.62),
    new THREE.MeshBasicMaterial({ map: doorSignBundle.tex })
  );
  doorSignMesh.position.set(0, 4.32, 0.2);
  doubleDoorGroup.add(doorSignMesh);
  group.add(doubleDoorGroup);

  // ==================== طاولة الرخام الذهبية + التورتة ثلاثية الأدوار ====================
  const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 0.92, 18), marbleMat);
  tableBase.position.y = 0.46;
  group.add(tableBase);

  const tableGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 8, 28), goldMat);
  tableGoldRing.rotation.x = Math.PI / 2;
  tableGoldRing.position.y = 0.05;
  group.add(tableGoldRing);

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.12, 0.12, 24), marbleMat);
  tableTop.position.y = 0.94;
  group.add(tableTop);

  const topRim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.032, 8, 32), goldMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.96;
  group.add(topRim);

  // الدور الأول (القاعدة)
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.93, 0.36, 22), creamMat);
  tier1.position.y = 1.18;
  group.add(tier1);
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.915, 0.032, 8, 28), berryMat);
  band1.rotation.x = Math.PI / 2;
  band1.position.y = 1.02;
  group.add(band1);

  // الدور الثاني (الأوسط)
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.69, 0.32, 22), roseFrostMat);
  tier2.position.y = 1.52;
  group.add(tier2);
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.675, 0.028, 8, 26), goldMat);
  band2.rotation.x = Math.PI / 2;
  band2.position.y = 1.37;
  group.add(band2);

  // الدور الثالث (الأعلى)
  const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.45, 0.28, 20), creamMat);
  tier3.position.y = 1.82;
  group.add(tier3);
  const band3 = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.024, 8, 24), goldMat);
  band3.rotation.x = Math.PI / 2;
  band3.position.y = 1.69;
  group.add(band3);

  // حبات فراولة وورود تزيين حول الأدوار بهندسة مشتركة خفيفة
  const berryGeo = new THREE.SphereGeometry(0.068, 7, 6);
  const leafGeo = new THREE.ConeGeometry(0.04, 0.04, 5);
  const pearlGeo = new THREE.SphereGeometry(0.042, 6, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bx = Math.sin(a) * 0.78;
    const bz = Math.cos(a) * 0.78;
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.scale.set(0.9, 1.15, 0.9);
    berry.position.set(bx, 1.39, bz);
    group.add(berry);

    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(bx, 1.45, bz);
    group.add(leaf);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pearl = new THREE.Mesh(pearlGeo, goldMat);
    pearl.position.set(Math.sin(a) * 0.54, 1.69, Math.cos(a) * 0.54);
    group.add(pearl);
  }

  // لوحة أمامية ذهبية: «عيد ميلاد سعيد يا أسماء — 19»
  const plaqueBundle = makeDynamicCanvasTex(512, 96);
  drawCakePlaque(plaqueBundle);
  const plaqueMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.28),
    new THREE.MeshBasicMaterial({ map: plaqueBundle.tex })
  );
  plaqueMesh.position.set(0, 0.62, 0.98);
  group.add(plaqueMesh);

  // ==================== الشموع التدريجية المربوطة بـ roomId (حتى 24 مرئية في حلقات) ====================
  const visibleRooms = rooms.slice(0, 24);
  const candleUnits = [];
  const candleMap = new Map();
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xfaefd6, roughness: 0.58 });
  const wickMat = new THREE.MeshBasicMaterial({ color: 0x2a1b10 });
  const candleWaxGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.26, 6);
  const candleWickGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.04, 4);
  const candleFlameGeo = new THREE.ConeGeometry(0.036, 0.125, 6);
  const candleFlameMat = new THREE.MeshBasicMaterial({ color: 0xffe57f });
  const candleHaloMat = new THREE.SpriteMaterial({
    map: textures.glowDot,
    color: 0xffc652,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  visibleRooms.forEach((room, idx) => {
    let rad = 0.28;
    let baseY = 1.96;
    let ringIdx = idx;
    let ringTotal = visibleRooms.length;

    if (visibleRooms.length > 8 && idx >= 8) {
      rad = 0.56;
      baseY = 1.68;
      ringIdx = idx - 8;
      ringTotal = Math.min(16, visibleRooms.length - 8);
    } else if (visibleRooms.length > 8) {
      ringTotal = 8;
    }

    const angle = (ringIdx / Math.max(1, ringTotal)) * Math.PI * 2;
    const cx = Math.sin(angle) * rad;
    const cz = Math.cos(angle) * rad;

    const candleGroup = new THREE.Group();
    candleGroup.position.set(cx, baseY, cz);

    const wax = new THREE.Mesh(candleWaxGeo, waxMat);
    wax.position.y = 0.13;
    candleGroup.add(wax);

    const wick = new THREE.Mesh(candleWickGeo, wickMat);
    wick.position.y = 0.27;
    candleGroup.add(wick);

    const flame = new THREE.Mesh(candleFlameGeo, candleFlameMat);
    flame.position.y = 0.34;
    candleGroup.add(flame);

    const halo = new THREE.Sprite(candleHaloMat);
    halo.scale.set(0.32, 0.32, 1);
    halo.position.y = 0.35;
    candleGroup.add(halo);

    const isLit = !candlesBlown && Boolean(visitedMap[room.uid]);
    flame.visible = isLit;
    halo.visible = isLit;

    group.add(candleGroup);
    const unit = {
      uid: room.uid,
      worldLocalPos: new THREE.Vector3(cx, baseY + 0.32, cz),
      flame,
      halo,
      lit: isLit,
      phase: idx * 0.9,
    };
    candleUnits.push(unit);
    candleMap.set(room.uid, unit);
  });

  // ضوء التورتة الدافئ
  const cakeLight = new THREE.PointLight(0xffcb66, 1.9, 10, 1.6);
  cakeLight.position.set(0, 2.75, 0.45);
  group.add(cakeLight);

  // ==================== مؤثر الدخان 3D عند إطفاء الشموع ====================
  const SMOKE_MAX = 48;
  const smokePos = new Float32Array(SMOKE_MAX * 3);
  const smokeVel = [];
  const smokeLife = new Float32Array(SMOKE_MAX);
  for (let i = 0; i < SMOKE_MAX; i++) {
    smokePos[i * 3 + 1] = -99;
    smokeVel.push({ vx: 0, vy: 0, vz: 0 });
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    map: textures.glowDot,
    color: 0xd9d2c8,
    size: 0.28,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  group.add(smokePoints);
  let smokeCursor = 0;

  function spawnSmokeAt(localVec) {
    for (let k = 0; k < 3; k++) {
      const i = smokeCursor % SMOKE_MAX;
      smokeCursor++;
      smokePos[i * 3] = localVec.x + (Math.random() - 0.5) * 0.06;
      smokePos[i * 3 + 1] = localVec.y;
      smokePos[i * 3 + 2] = localVec.z + (Math.random() - 0.5) * 0.06;
      smokeVel[i] = {
        vx: (Math.random() - 0.5) * 0.22,
        vy: 0.55 + Math.random() * 0.35,
        vz: (Math.random() - 0.5) * 0.22,
      };
      smokeLife[i] = 1.6;
    }
    smokeGeo.attributes.position.needsUpdate = true;
  }

  // ==================== انفجار كونفيتي ثلاثي الأبعاد ملون وذهبي ====================
  const CONFETTI_COUNT = 120;
  const confettiGeo = new THREE.PlaneGeometry(0.11, 0.065);
  const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiMesh.visible = false;
  const palette = [0xf2c95c, 0xfff3d0, 0xbe344b, 0x26926c, 0x5c89c9, 0xd87c8c];
  const confettiData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < CONFETTI_COUNT; i++) {
    confettiMesh.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    confettiData.push({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      active: false,
    });
  }
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  group.add(confettiMesh);

  let confettiTimer = 0;
  function launchConfetti() {
    confettiMesh.visible = true;
    confettiTimer = 6.5;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const spread = 1.2 + Math.random() * 3.8;
      confettiData[i] = {
        x: (Math.random() - 0.5) * 0.6,
        y: 2.3 + Math.random() * 0.5,
        z: (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * spread,
        vy: 2.4 + Math.random() * 4.2,
        vz: Math.sin(a) * spread,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        vrx: 2 + Math.random() * 6,
        vry: 2 + Math.random() * 6,
        active: true,
      };
    }
  }

  // ==================== واجهة تحديث الحالة واللافتات والنفخ المتسلسل ====================
  function updateDoubleDoorSign(remainingCount, blown, allLit) {
    if (allLit && blown) {
      drawDoubleDoorSign(doorSignBundle, 'قاعة الاحتفال مفتوحة الآن', '#1b4735', '#8ae8b8');
    } else if (allLit && !blown) {
      drawDoubleDoorSign(doorSignBundle, 'انفخي الشموع أولاً', '#4a2c12', '#f7cf70');
    } else {
      drawDoubleDoorSign(
        doorSignBundle,
        `يتبقى ${remainingCount} شموع لفتح القاعة`,
        '#421c22',
        '#e8b95f'
      );
    }
  }

  function syncState(nextVisitedMap, nextBlown) {
    visitedMap = { ...(nextVisitedMap || {}) };
    candlesBlown = Boolean(nextBlown);

    let litCount = 0;
    for (const unit of candleUnits) {
      const isLit = !candlesBlown && Boolean(visitedMap[unit.uid]);
      unit.lit = isLit;
      unit.flame.visible = isLit;
      unit.halo.visible = isLit;
      if (isLit) litCount++;
    }
    const rem = Math.max(0, rooms.length - rooms.filter((r) => Boolean(visitedMap[r.uid])).length);
    const allLit = rooms.length > 0 && rem === 0;
    updateDoubleDoorSign(rem, candlesBlown, allLit);
    cakeLight.intensity = candlesBlown ? 0.9 : 1.0 + Math.min(1.6, litCount * 0.25);
  }

  let blowTimeouts = [];
  function startBlowOutSequence(onComplete) {
    blowTimeouts.forEach((id) => clearTimeout(id));
    blowTimeouts = [];

    const litUnits = candleUnits.filter((u) => u.lit);
    if (litUnits.length === 0) {
      candlesBlown = true;
      syncState(visitedMap, true);
      onComplete?.();
      return;
    }

    litUnits.forEach((unit, idx) => {
      const id = window.setTimeout(() => {
        unit.lit = false;
        unit.flame.visible = false;
        unit.halo.visible = false;
        spawnSmokeAt(unit.worldLocalPos);
        playCandlePuffSound();
        if (idx === litUnits.length - 1) {
          candlesBlown = true;
          syncState(visitedMap, true);
          onComplete?.();
        }
      }, idx * 145);
      blowTimeouts.push(id);
    });
  }

  function setDoorOpen(open) {
    doorOpenTarget = open ? 1 : 0;
  }

  syncState(visitedMap, candlesBlown);

  function update(dt, elapsedSec) {
    // وميض هادئ للشموع المضاءة
    let anyLit = 0;
    for (const unit of candleUnits) {
      if (!unit.lit) continue;
      anyLit++;
      const flick = Math.sin(elapsedSec * 12 + unit.phase) * 0.12;
      unit.flame.scale.set(1 + flick * 0.35, 1 + flick, 1 + flick * 0.35);
      const hs = 0.32 + flick * 0.16;
      unit.halo.scale.set(hs, hs, 1);
    }
    if (!candlesBlown && anyLit > 0) {
      cakeLight.intensity = 1.45 + Math.sin(elapsedSec * 6.5) * 0.18;
    }

    // حركة الدخان المتصاعد
    let smokeChanged = false;
    for (let i = 0; i < SMOKE_MAX; i++) {
      if (smokeLife[i] <= 0) continue;
      smokeLife[i] -= dt;
      const v = smokeVel[i];
      smokePos[i * 3] += (v.vx + Math.sin(elapsedSec * 2 + i) * 0.08) * dt;
      smokePos[i * 3 + 1] += v.vy * dt;
      smokePos[i * 3 + 2] += v.vz * dt;
      if (smokeLife[i] <= 0) smokePos[i * 3 + 1] = -99;
      smokeChanged = true;
    }
    if (smokeChanged) smokeGeo.attributes.position.needsUpdate = true;

    // حركة الكونفيتي المتطاير
    if (confettiTimer > 0) {
      confettiTimer -= dt;
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const c = confettiData[i];
        if (!c.active) continue;
        c.vy -= 3.6 * dt;
        c.vx *= 0.992;
        c.vz *= 0.992;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rx += c.vrx * dt;
        c.ry += c.vry * dt;
        if (c.y < 0.05) {
          c.y = 0.05;
          c.vy = 0;
          c.vx *= 0.85;
          c.vz *= 0.85;
        }
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(c.rx, c.ry, c.rz);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (confettiTimer <= 0) confettiMesh.visible = false;
    }

    // حركة دوران الباب المزدوج الذهبي بنعومة
    doorOpenProgress = THREE.MathUtils.damp(doorOpenProgress, doorOpenTarget, 2.2, dt);
    leftDoorPivot.rotation.y = doorOpenProgress * -1.78;
    rightDoorPivot.rotation.y = doorOpenProgress * 1.78;
  }

  function dispose() {
    blowTimeouts.forEach((id) => clearTimeout(id));
    plaqueBundle.tex.dispose();
    doorSignBundle.tex.dispose();
    const disposedGeos = new Set();
    const disposedMats = new Set();
    group.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  return {
    group,
    syncState,
    startBlowOutSequence,
    launchConfetti,
    setDoorOpen,
    update,
    dispose,
    isDoorOpen: () => doorOpenTarget === 1,
  };
}
