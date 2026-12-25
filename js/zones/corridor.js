/**
 * عالم أسماء — رحلة الـ 19
 * js/zones/corridor.js — ممر الأصحاب بالشعلة القابل للتوسع اللانهائي (Infinite Dynamic Corridor)
 * يبني طول الممر تلقائياً حسب عدد الغرف بدون تحميل تفاصيل داخلية ثقيلة (Room Pooling / Culling)،
 * مع إضاءة متفاعلة مع شعلة أسماء، تورتة شموع ديناميكية بآخر الممر، ونجمة إرشاد ذهبية لأقرب باب غير مُزار.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createCakeClimaxUnit } from './cakeClimax.js';

const CORRIDOR_HALF_W = 4.2;
const CORRIDOR_H = 5.0;
const START_Z = 3.2;
const FIRST_PAIR_Z = -3.4;
const PAIR_SPACING = 4.6;
const END_PAD = 6.4;

function makeSignTexture(w, h) {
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

function drawCorridorBanner(bundle, title, subtitle) {
  const { ctx, canvas, tex } = bundle;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#2d1c10';
  ctx.beginPath();
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 18);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#e5be68';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff2cb';
  ctx.font = 'bold 40px Amiri, "IBM Plex Sans Arabic", serif';
  ctx.fillText(title, canvas.width / 2, canvas.height * 0.42);
  ctx.fillStyle = '#e4be6d';
  ctx.font = '700 22px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, canvas.height * 0.74);
  tex.needsUpdate = true;
}

function drawRoomDoorSign(bundle, ownerName, visited) {
  const { ctx, canvas, tex } = bundle;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = visited ? '#1e3a2d' : '#3d2515';
  ctx.beginPath();
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 18);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = visited ? '#8ce0b3' : '#ecc56c';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8e3';
  ctx.font = 'bold 34px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  const safeName = String(ownerName || 'صديق').slice(0, 14);
  ctx.fillText(`غرفة ${safeName}`, canvas.width / 2, 48);

  ctx.fillStyle = visited ? '#9ef5c7' : '#f7d586';
  ctx.font = '700 24px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(visited ? 'تمت الزيارة وأُضيئت شمعتها' : 'جديدة — ادخلي بالشعلة', canvas.width / 2, 92);
  tex.needsUpdate = true;
}

function drawSimpleSign(bundle, text, bgColor = '#332012', borderColor = '#e4bd67') {
  const { ctx, canvas, tex } = bundle;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff5d6';
  ctx.font = 'bold 34px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  tex.needsUpdate = true;
}

/**
 * مجسم نجمة الإرشاد الذهبية الطافية
 */
function buildGuidingStar(glowDotTex) {
  const group = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffe48a });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), starMat);
  group.add(core);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.025, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xf7c95e, transparent: true, opacity: 0.78 })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowDotTex,
      color: 0xffd76e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(1.25, 1.25, 1);
  group.add(halo);

  return { group, core, ring };
}

/**
 * إنشاء ممر الأصحاب الديناميكي اللانهائي
 */
export function createCorridorZone(textures, options = {}) {
  const {
    year = 2027,
    rooms = [],
    visitedMap: initialVisited = {},
    candlesBlown: initialBlown = false,
    isMemoryMode = false,
  } = options;

  let visitedMap = { ...initialVisited };
  let candlesBlown = Boolean(initialBlown);

  const root = new THREE.Group();
  root.name = `zone_corridor_${year}`;

  const pairCount = Math.max(1, Math.ceil(rooms.length / 2));
  const lastDoorZ = FIRST_PAIR_Z - (pairCount - 1) * PAIR_SPACING;
  const endZ = lastDoorZ - END_PAD;
  const totalLength = START_Z - endZ;
  const centerZ = (START_Z + endZ) / 2;

  // خامات الممر الملكي (واضحة ومشرقة بتباين دافئ مع الشعلة)
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.parquet.map,
    color: 0xe3ccb0,
    roughness: 0.72,
    metalness: 0.04,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallpaper.map,
    color: 0xdcc6a6,
    roughness: 0.88,
    metalness: 0.02,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe2b75a,
    map: textures.gold.map,
    roughness: 0.25,
    metalness: 0.85,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x673d20,
    roughness: 0.56,
    metalness: 0.08,
  });

  const runnerMat = new THREE.MeshStandardMaterial({
    map: textures.velvetBurgundy.map,
    color: 0xab3b4d,
    roughness: 0.9,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xc2ab8e,
    roughness: 0.92,
  });

  // ==================== أرضية وسجادة وجدران وسقف الممر ====================
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(CORRIDOR_HALF_W * 2, totalLength),
    floorMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, centerZ);
  floor.receiveShadow = true;
  root.add(floor);

  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.025, totalLength - 0.8),
    runnerMat
  );
  runner.position.set(0, 0.013, centerZ);
  root.add(runner);

  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.03, totalLength - 0.8),
      goldMat
    );
    trim.position.set(side * 1.25, 0.016, centerZ);
    root.add(trim);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(totalLength, CORRIDOR_H),
      wallMat
    );
    wall.position.set(side * CORRIDOR_HALF_W, CORRIDOR_H / 2, centerZ);
    wall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    root.add(wall);

    const baseboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, totalLength),
      woodMat
    );
    baseboard.position.set(side * (CORRIDOR_HALF_W - 0.06), 0.14, centerZ);
    root.add(baseboard);
  }

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(CORRIDOR_HALF_W * 2, totalLength),
    ceilingMat
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CORRIDOR_H, centerZ);
  root.add(ceiling);

  // الجدار الخلفي (البداية) والأمامي (نهاية التورتة)
  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(CORRIDOR_HALF_W * 2, CORRIDOR_H),
    wallMat
  );
  backWall.position.set(0, CORRIDOR_H / 2, START_Z);
  backWall.rotation.y = Math.PI;
  root.add(backWall);

  const frontWall = new THREE.Mesh(
    new THREE.PlaneGeometry(CORRIDOR_HALF_W * 2, CORRIDOR_H),
    wallMat
  );
  frontWall.position.set(0, CORRIDOR_H / 2, endZ);
  root.add(frontWall);

  // أقواس ذهبية وإضاءات حائطية خفيفة بطول الممر باستخدام InstancedMesh لسرعة الموبايل
  const sconceOrbGeo = new THREE.SphereGeometry(0.12, 8, 6);
  const sconceOrbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  const sconceCount = (pairCount + 1) * 2;
  const sconces = new THREE.InstancedMesh(sconceOrbGeo, sconceOrbMat, sconceCount);
  const dummy = new THREE.Object3D();
  let scIdx = 0;

  const archColGeo = new THREE.BoxGeometry(0.28, CORRIDOR_H, 0.28);
  const archBeamGeo = new THREE.BoxGeometry(CORRIDOR_HALF_W * 2 - 0.2, 0.22, 0.28);
  for (let p = 0; p <= pairCount; p++) {
    const z = FIRST_PAIR_Z + 2.1 - p * PAIR_SPACING;
    if (z < endZ + 1.2) continue;

    // عمود جانبي خفيف + قوس علوي
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(archColGeo, woodMat);
      col.position.set(side * (CORRIDOR_HALF_W - 0.14), CORRIDOR_H / 2, z);
      root.add(col);

      dummy.position.set(side * (CORRIDOR_HALF_W - 0.34), 3.15, z);
      dummy.updateMatrix();
      if (scIdx < sconceCount) sconces.setMatrixAt(scIdx++, dummy.matrix);
    }

    const beam = new THREE.Mesh(archBeamGeo, goldMat);
    beam.position.set(0, CORRIDOR_H - 0.15, z);
    root.add(beam);
  }
  sconces.count = scIdx;
  sconces.instanceMatrix.needsUpdate = true;
  sconces.computeBoundingSphere();
  root.add(sconces);

  // لافتة عنوان الممر أعلى أول الممر
  const bannerBundle = makeSignTexture(512, 128);
  drawCorridorBanner(
    bannerBundle,
    isMemoryMode ? `ذكريات عام ${year}` : `ممر الأصحاب — عام ${year}`,
    isMemoryMode
      ? 'إعادة استكشاف كل الغرف بدون قفل'
      : 'اضئي شموع كل الأصحاب بشعلتك الذهبية'
  );
  const topBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.95),
    new THREE.MeshBasicMaterial({ map: bannerBundle.tex })
  );
  topBanner.position.set(0, 4.15, FIRST_PAIR_Z + 1.9);
  root.add(topBanner);

  // ==================== باب العودة إلى بهو الأبواب السبعة (+Z) ====================
  const interactables = [];
  const colliders = [];

  const backDoorGroup = new THREE.Group();
  backDoorGroup.position.set(0, 0, START_Z - 0.08);
  backDoorGroup.rotation.y = Math.PI;
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.16), goldMat);
  backFrame.position.y = 1.6;
  backDoorGroup.add(backFrame);
  const backLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.95, 0.18), woodMat);
  backLeaf.position.y = 1.48;
  backDoorGroup.add(backLeaf);
  const backSign = makeSignTexture(340, 96);
  drawSimpleSign(backSign, 'العودة للبهو ↩');
  const backSignMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.5),
    new THREE.MeshBasicMaterial({ map: backSign.tex })
  );
  backSignMesh.position.set(0, 3.45, 0.1);
  backDoorGroup.add(backSignMesh);
  root.add(backDoorGroup);

  interactables.push({
    id: 'corridor_exit_lobby',
    type: 'corridorExit',
    label: 'العودة إلى البهو',
    position: new THREE.Vector3(0, 0, START_Z - 0.7),
    radius: 2.3,
  });

  // ==================== أبواب الأصحاب المتقابلة (يمين / يسار ديناميكياً لأي عدد) ====================
  const doorUnits = [];
  const doorSignDisposables = [];
  const doorFrameGeo = new THREE.BoxGeometry(1.98, 2.96, 0.14);
  const doorPanelGeo = new THREE.BoxGeometry(1.66, 2.74, 0.16);
  const doorKnobGeo = new THREE.SphereGeometry(0.06, 6, 5);
  const doorLanternGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const doorSignGeo = new THREE.PlaneGeometry(1.88, 0.54);

  rooms.forEach((room, idx) => {
    const pairIdx = Math.floor(idx / 2);
    const side = idx % 2 === 0 ? 1 : -1; // اليمين أولاً ثم اليسار
    const z = FIRST_PAIR_Z - pairIdx * PAIR_SPACING;
    const isVisited = Boolean(visitedMap[room.uid]);

    const dg = new THREE.Group();
    dg.position.set(side * (CORRIDOR_HALF_W - 0.08), 0, z);
    dg.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;

    const auraMat = new THREE.MeshStandardMaterial({
      color: 0xe3b857,
      emissive: isVisited ? 0x248f63 : 0xd99b2e,
      emissiveIntensity: isVisited ? 0.35 : 0.12,
      roughness: 0.28,
      metalness: 0.8,
    });

    const frame = new THREE.Mesh(doorFrameGeo, auraMat);
    frame.position.y = 1.48;
    dg.add(frame);

    const doorPanelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(room.avatarColor || '#6e4526').multiplyScalar(0.55),
      roughness: 0.52,
      metalness: 0.12,
    });
    const panel = new THREE.Mesh(doorPanelGeo, doorPanelMat);
    panel.position.y = 1.38;
    dg.add(panel);

    const knob = new THREE.Mesh(doorKnobGeo, goldMat);
    knob.position.set(0.62, 1.28, 0.13);
    dg.add(knob);

    // فانوس صغير أعلى الباب يُنار بالذهب عند الزيارة
    const lanternMat = new THREE.MeshBasicMaterial({
      color: isVisited ? 0x9ef7cb : 0xffe4a0,
    });
    const lantern = new THREE.Mesh(doorLanternGeo, lanternMat);
    lantern.position.set(0, 3.12, 0.16);
    dg.add(lantern);

    // لافتة اسم الصاحب وحالته (جديدة / تمت الزيارة)
    const signBundle = makeSignTexture(448, 128);
    drawRoomDoorSign(signBundle, room.ownerName, isVisited);
    doorSignDisposables.push(signBundle.tex);

    const signMesh = new THREE.Mesh(
      doorSignGeo,
      new THREE.MeshBasicMaterial({ map: signBundle.tex })
    );
    signMesh.position.set(0, 3.55, 0.12);
    dg.add(signMesh);

    root.add(dg);

    const interactPos = new THREE.Vector3(side * (CORRIDOR_HALF_W - 1.35), 0, z);
    const returnYaw = side === 1 ? Math.PI / 2 : -Math.PI / 2;

    doorUnits.push({
      uid: room.uid,
      ownerName: room.ownerName,
      group: dg,
      side,
      z,
      doorWorldPos: new THREE.Vector3(side * (CORRIDOR_HALF_W - 0.5), 0, z),
      interactPos,
      returnYaw,
      auraMat,
      lanternMat,
      signBundle,
    });

    interactables.push({
      id: `corridor_room_${room.uid}`,
      type: 'friendDoor',
      roomUid: room.uid,
      ownerName: room.ownerName,
      year,
      label: `غرفة ${room.ownerName}`,
      position: interactPos,
      radius: 2.35,
    });
  });

  // ==================== نهاية الممر: التورتة الملكية 3 أدوار + الباب المزدوج الذهبي ====================
  const cakeClimax = createCakeClimaxUnit(textures, {
    rooms,
    visitedMap,
    candlesBlown,
  });
  cakeClimax.group.position.set(0, 0, endZ + 2.45);
  root.add(cakeClimax.group);

  // تصادم طاولة التورتة
  colliders.push({ minX: -1.25, maxX: 1.25, minZ: endZ + 1.2, maxZ: endZ + 3.7 });

  // الثغرة 2: حاجز تصادم جسدي حقيقي يغلق الباب المزدوج خلف التورتة حتى تُضاء الشموع وتُنفخ
  const initiallyUnlocked =
    candlesBlown && rooms.length > 0 && rooms.every((r) => Boolean(visitedMap[r.uid]));
  const doorLockCollider = {
    minX: initiallyUnlocked ? 999 : -CORRIDOR_HALF_W,
    maxX: initiallyUnlocked ? 999 : CORRIDOR_HALF_W,
    minZ: endZ,
    maxZ: endZ + 0.65,
  };
  colliders.push(doorLockCollider);

  interactables.push({
    id: 'corridor_cake_climax',
    type: 'cakeDoor',
    label: 'التورتة الملكية',
    position: new THREE.Vector3(0, 0, endZ + 2.45),
    radius: 3.35,
  });

  // ==================== نجمة الإرشاد الذهبية + نقاط الخطوات على الأرض ====================
  const guidingStar = buildGuidingStar(textures.glowDot);
  root.add(guidingStar.group);

  const STEP_DOT_COUNT = 6;
  const stepDotGeo = new THREE.OctahedronGeometry(0.09, 0);
  const stepDotMat = new THREE.MeshBasicMaterial({
    color: 0xffdc7b,
    transparent: true,
    opacity: 0.68,
  });
  const stepDots = new THREE.InstancedMesh(stepDotGeo, stepDotMat, STEP_DOT_COUNT);
  root.add(stepDots);

  const _starTarget = new THREE.Vector3(0, 1.85, endZ + 2.45);

  function setVisitedMap(nextMap, nextBlown = candlesBlown) {
    visitedMap = { ...(nextMap || {}) };
    candlesBlown = Boolean(nextBlown);
    for (const unit of doorUnits) {
      const isV = Boolean(visitedMap[unit.uid]);
      drawRoomDoorSign(unit.signBundle, unit.ownerName, isV);
      unit.lanternMat.color.setHex(isV ? 0x9ef7cb : 0xffe4a0);
      unit.auraMat.emissive.setHex(isV ? 0x248f63 : 0xd99b2e);
    }
    cakeClimax.syncState(visitedMap, candlesBlown);
    if (candlesBlown && rooms.length > 0 && rooms.every((r) => Boolean(visitedMap[r.uid]))) {
      doorLockCollider.minX = 999;
      doorLockCollider.maxX = 999;
    }
  }

  function getNearestUnvisitedTarget(playerPos) {
    let best = null;
    let bestDist = Infinity;
    for (const unit of doorUnits) {
      if (visitedMap[unit.uid]) continue;
      const d = playerPos
        ? Math.hypot(playerPos.x - unit.interactPos.x, playerPos.z - unit.interactPos.z)
        : Math.abs(unit.z);
      if (d < bestDist) {
        bestDist = d;
        best = unit;
      }
    }
    return best;
  }

  function getReturnSpotForDoor(roomUid) {
    const unit = doorUnits.find((u) => u.uid === roomUid);
    if (!unit) return { x: 0, z: START_Z - 1.8, yaw: 0 };
    return {
      x: unit.side * (CORRIDOR_HALF_W - 1.9),
      z: unit.z,
      yaw: unit.side === 1 ? -Math.PI / 2 : Math.PI / 2,
      playerFacing: unit.returnYaw,
    };
  }

  function update(dt, elapsedSec, playerPos, torchEnabled = true, torchPower = 'strong') {
    const rangeBoost = torchPower === 'strong' ? 1.0 : 0.72;

    // 1. تفاعل الأبواب مع شعلة أسماء + culling للأبواب البعيدة عن اللاعب
    for (const unit of doorUnits) {
      const isVisited = Boolean(visitedMap[unit.uid]);
      const dist = playerPos
        ? Math.hypot(playerPos.x - unit.doorWorldPos.x, playerPos.z - unit.doorWorldPos.z)
        : 99;

      // إخفاء الأبواب البعيدة جداً خلف الضباب لتحسين الإطارات في الممرات الطويلة
      if (unit.group) unit.group.visible = dist < 30.0 || !playerPos;

      if (dist > 13.0) {
        // بعيد: لا نحسب نبضاً أو إضاءة إضافية
        unit.auraMat.emissiveIntensity = isVisited ? 0.28 : 0.08;
        continue;
      }

      const proximity = Math.max(0, 1 - dist / 8.5);
      const torchBoost = torchEnabled ? proximity * 0.95 * rangeBoost : proximity * 0.25;
      const targetIntensity = (isVisited ? 0.34 : 0.14) + torchBoost;
      unit.auraMat.emissiveIntensity = THREE.MathUtils.damp(
        unit.auraMat.emissiveIntensity,
        targetIntensity,
        6,
        dt
      );
    }

    // 2. تحريك نجمة الإرشاد الذهبية وآثار الخطوات على الأرض نحو أقرب غرفة لم تُزر بعد
    const nextUnvisited = getNearestUnvisitedTarget(playerPos);
    if (nextUnvisited) {
      _starTarget.set(
        nextUnvisited.interactPos.x,
        1.75 + Math.sin(elapsedSec * 2.6) * 0.18,
        nextUnvisited.interactPos.z
      );
    } else {
      // فور زيارة جميع الغرف تتجه النجمة مباشرة نحو التورتة بآخر الممر!
      _starTarget.set(0, 2.55 + Math.sin(elapsedSec * 2.6) * 0.18, endZ + 2.35);
    }

    guidingStar.group.position.x = THREE.MathUtils.damp(
      guidingStar.group.position.x,
      _starTarget.x,
      4.5,
      dt
    );
    guidingStar.group.position.y = THREE.MathUtils.damp(
      guidingStar.group.position.y,
      _starTarget.y,
      4.5,
      dt
    );
    guidingStar.group.position.z = THREE.MathUtils.damp(
      guidingStar.group.position.z,
      _starTarget.z,
      4.5,
      dt
    );
    guidingStar.core.rotation.y += dt * 1.8;
    guidingStar.ring.rotation.z -= dt * 1.2;

    if (playerPos) {
      for (let i = 0; i < STEP_DOT_COUNT; i++) {
        const t = ((i + 0.5) / STEP_DOT_COUNT + (elapsedSec * 0.22) % (1 / STEP_DOT_COUNT));
        const clampedT = Math.min(0.95, t);
        const dx = THREE.MathUtils.lerp(playerPos.x, _starTarget.x, clampedT);
        const dz = THREE.MathUtils.lerp(playerPos.z, _starTarget.z, clampedT);
        dummy.position.set(dx, 0.12 + Math.sin(elapsedSec * 4 + i) * 0.04, dz);
        const sc = 0.75 + 0.35 * Math.sin(elapsedSec * 4 - i * 0.8);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        stepDots.setMatrixAt(i, dummy.matrix);
      }
      stepDots.instanceMatrix.needsUpdate = true;
    }

    // تحديث التورتة والشموع والدخان والكونفيتي والباب المزدوج
    cakeClimax.update(dt, elapsedSec);
  }

  function getBounds() {
    return {
      rect: {
        minX: -CORRIDOR_HALF_W + 0.65,
        maxX: CORRIDOR_HALF_W - 0.65,
        minZ: endZ + 0.9,
        maxZ: START_Z - 0.65,
      },
      wallClampRect: {
        minX: -CORRIDOR_HALF_W + 0.4,
        maxX: CORRIDOR_HALF_W - 0.4,
        minZ: endZ + 0.45,
        maxZ: START_Z - 0.4,
      },
    };
  }

  function dispose() {
    bannerBundle.tex.dispose();
    backSign.tex.dispose();
    cakeClimax.dispose();
    for (const tex of doorSignDisposables) tex.dispose();
    const disposedGeos = new Set();
    const disposedMats = new Set();
    root.traverse((obj) => {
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
    root,
    colliders,
    interactables,
    getBounds,
    getReturnSpotForDoor,
    getSpawnAtStart: () => ({ x: 0, z: START_Z - 1.6, yaw: 0 }),
    setVisitedMap,
    startBlowOutSequence: (cb) => cakeClimax.startBlowOutSequence(cb),
    launchConfetti: () => cakeClimax.launchConfetti(),
    setDoubleDoorOpen: (open) => {
      cakeClimax.setDoorOpen(open);
      if (open) {
        doorLockCollider.minX = 999;
        doorLockCollider.maxX = 999;
      }
    },
    isDoubleDoorOpen: () => cakeClimax.isDoorOpen(),
    update,
    dispose,
    endZ,
    roomCount: rooms.length,
  };
}
