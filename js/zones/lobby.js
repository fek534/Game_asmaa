/**
 * عالم أسماء — رحلة الـ 19
 * js/zones/lobby.js — بهو الأبواب السبعة ثلاثي الأبعاد (19 → 25) + باب منطقة الذكريات
 * قاعة قصر ملكي دافئة ومشرقة بأعمدة رخامية، ثريات كريستال، بالونات، سجاد مخملي، ومقاعد جلوس
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createDoorSignTexture, drawDoorSignCanvas } from '../textures.js';

/**
 * عمود رخامي ملكي مركّب (قاعدة + تطعيم ذهبي + جسم + تاج) متمركز على y = 0
 */
function buildColumn(marbleMat, goldMat, shared, height = 8.4) {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(shared.colPlinthGeo, marbleMat);
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  g.add(plinth);

  const ringBase = new THREE.Mesh(shared.colRingBaseGeo, goldMat);
  ringBase.position.y = 0.48;
  g.add(ringBase);

  const shaftH = height - 1.32;
  const shaft = new THREE.Mesh(shared.colShaftGeo, marbleMat);
  shaft.scale.y = shaftH;
  shaft.position.y = 0.6 + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  const neck = new THREE.Mesh(shared.colNeckGeo, goldMat);
  neck.rotation.x = Math.PI / 2;
  neck.position.y = height - 0.66;
  g.add(neck);

  const capital = new THREE.Mesh(shared.colCapitalGeo, goldMat);
  capital.position.y = height - 0.42;
  g.add(capital);

  const abacus = new THREE.Mesh(shared.colAbacusGeo, marbleMat);
  abacus.position.y = height - 0.11;
  g.add(abacus);

  return g;
}

/**
 * ثريا كريستال ذهبية متعددة الطوابق مع InstancedMesh للمصابيح/البلورات
 */
function buildCrystalChandelier(goldMat, scale = 1.0, addLight = false) {
  const g = new THREE.Group();

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 10), goldMat);
  rod.position.y = 1.6;
  g.add(rod);

  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), goldMat);
  g.add(hub);

  const tiers = [
    { r: 1.95, y: -0.35, count: 12 },
    { r: 1.3, y: 0.22, count: 8 },
    { r: 0.72, y: 0.7, count: 4 },
  ];

  for (const t of tiers) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.045, 8, 32), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = t.y;
    g.add(ring);
  }

  const bulbGeo = new THREE.OctahedronGeometry(0.115, 0);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff9e8,
    emissive: 0xffd782,
    emissiveIntensity: 1.25,
    roughness: 0.1,
    metalness: 0.15,
  });

  const totalBulbs = tiers.reduce((acc, t) => acc + t.count, 0);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (const t of tiers) {
    for (let i = 0; i < t.count; i++) {
      const a = (i / t.count) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * t.r, t.y + 0.12, Math.sin(a) * t.r);
      dummy.scale.set(0.95, 1.4, 0.95);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx++, dummy.matrix);
    }
  }
  bulbs.instanceMatrix.needsUpdate = true;
  bulbs.computeBoundingSphere();
  g.add(bulbs);

  // شرابات كريستال متدلية تحت الحلقات
  const dropGeo = new THREE.ConeGeometry(0.055, 0.22, 6);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: 0xffe4aa,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.25,
  });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 1.95, -0.56, Math.sin(a) * 1.95);
    dummy.rotation.set(Math.PI, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    drops.setMatrixAt(i, dummy.matrix);
  }
  drops.instanceMatrix.needsUpdate = true;
  drops.computeBoundingSphere();
  g.add(drops);

  if (addLight) {
    const pt = new THREE.PointLight(0xffe6b3, 12, 24, 1.25);
    pt.position.y = -0.3;
    g.add(pt);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * عقد/باقة بالونات احتفالية (ذهبي شمبانيا، عاجي لؤلؤي، عنابي ملكي)
 */
function buildBalloonCluster(seed = 0, shared) {
  const g = new THREE.Group();
  const count = 4;

  for (let i = 0; i < count; i++) {
    const mat = shared.balloonMats[(i + seed) % shared.balloonMats.length];
    const bx = Math.sin(i * 1.9 + seed) * 0.28;
    const bz = Math.cos(i * 1.9 + seed) * 0.24;
    const by = 2.05 + i * 0.34;

    const body = new THREE.Mesh(shared.balloonBodyGeo, mat);
    body.scale.set(0.92, 1.12, 0.92);
    body.position.set(bx, by, bz);
    body.castShadow = false;
    g.add(body);

    const knot = new THREE.Mesh(shared.balloonKnotGeo, mat);
    knot.position.set(bx, by - 0.33, bz);
    g.add(knot);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(bx, by - 0.36, bz),
      new THREE.Vector3(0, 0.1, 0),
    ]);
    g.add(new THREE.Line(lineGeo, shared.balloonLineMat));
  }

  g.userData.phase = seed * 1.3;
  return g;
}

/**
 * مقعد ملكي مخملي ارتفاع سطحه exactamente 0.50m لاختبار وضعية الجلوس (90°)
 */
function buildRoyalBench(goldMat, velvetMat, marbleMat) {
  const g = new THREE.Group();

  // أرجل ذهبية منحوتة
  const legCoords = [
    [-0.86, -0.26], [0.86, -0.26],
    [-0.86, 0.26], [0.86, 0.26],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.38, 8), goldMat);
    leg.position.set(lx, 0.19, lz);
    g.add(leg);
  }

  // إطار خشبي/رخامي سفلي
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.09, 0.72), marbleMat);
  frame.position.y = 0.36;
  frame.receiveShadow = true;
  g.add(frame);

  // وسادة المقعد المخملية (السطح العلوي عند y = 0.50 بدقة)
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 0.64), velvetMat);
  cushion.position.y = 0.43; // 0.43 + 0.07 = 0.50
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  g.add(cushion);

  // مسند ظهر ملكي منخفض ومنسّق
  const backBar = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.34, 0.12), velvetMat);
  backBar.position.set(0, 0.72, -0.29);
  g.add(backBar);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.05, 0.15), goldMat);
  backTrim.position.set(0, 0.9, -0.29);
  g.add(backTrim);

  // مسندتا ذراع جانبيتان
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.6), goldMat);
    arm.position.set(side * 0.96, 0.64, 0);
    g.add(arm);
  }

  return g;
}

/**
 * بناء باب ملكي ضخم قابل للفتح مع لوحة 3D حية بالرقم والحالة والعداد التنازلي
 */
function buildGrandDoorUnit(initialInfo, mats, isHero19 = false, isMemoryWing = false) {
  const g = new THREE.Group();

  // عتبة رخامية متدرجة
  const step = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.14, 1.35), mats.marble);
  step.position.set(0, 0.07, 0.25);
  step.receiveShadow = true;
  g.add(step);

  // ركائز الباب الرخامية والذهبية
  for (const side of [-1, 1]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.65, 0.55), mats.marble);
    pilaster.position.set(side * 1.24, 1.96, 0);
    pilaster.receiveShadow = true;
    g.add(pilaster);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.62), mats.gold);
    trim.position.set(side * 1.24, 3.82, 0);
    g.add(trim);
  }

  // قوس علوي مذهّب
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(1.24, isHero19 || isMemoryWing ? 0.2 : 0.16, 8, 22, Math.PI),
    mats.gold
  );
  arch.position.set(0, 3.8, 0.04);
  g.add(arch);

  // إكليل تاج صغير أعلى باب 19 وباب الذكريات
  if (isHero19 || isMemoryWing) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      isMemoryWing ? mats.antiqueGold : mats.emeraldGlow
    );
    gem.position.set(0, 5.28, 0.14);
    gem.scale.set(1, 1.3, 0.65);
    g.add(gem);
  }

  // خلفية الضوء الداخلي خلف ضلفتي الباب
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffeec4,
    emissive: isMemoryWing ? 0xb88128 : 0xd49d3a,
    emissiveIntensity: 0.32,
    roughness: 0.3,
  });
  const portalBack = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 3.68), glowMat);
  portalBack.position.set(0, 1.98, -0.18);
  g.add(portalBack);

  // ضلفتا الباب المزدوجتان القابلتان للانفتاح بنعومة
  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: isMemoryWing ? 0x6b4728 : 0xfff4de,
    map: isMemoryWing ? mats.parquetMap : mats.marbleMap,
    roughness: isMemoryWing ? 0.48 : 0.34,
    metalness: 0.08,
  });

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-1.02, 0.14, 0.02);
  g.add(leftPivot);

  const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.99, 3.55, 0.1), doorWoodMat);
  leftLeaf.position.set(0.495, 1.775, 0);
  leftLeaf.receiveShadow = true;
  leftPivot.add(leftLeaf);

  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mats.gold);
  leftKnob.position.set(0.84, 1.55, 0.09);
  leftPivot.add(leftKnob);

  const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.75, 0.03), mats.gold);
  leftFrame.position.set(0.495, 1.78, 0.055);
  leftPivot.add(leftFrame);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(1.02, 0.14, 0.02);
  g.add(rightPivot);

  const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.99, 3.55, 0.1), doorWoodMat);
  rightLeaf.position.set(-0.495, 1.775, 0);
  rightLeaf.receiveShadow = true;
  rightPivot.add(rightLeaf);

  const rightKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mats.gold);
  rightKnob.position.set(-0.84, 1.55, 0.09);
  rightPivot.add(rightKnob);

  const rightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.75, 0.03), mats.gold);
  rightFrame.position.set(-0.495, 1.78, 0.055);
  rightPivot.add(rightFrame);

  // لوحة 3D واضحة فوق الباب بالرقم والحالة والعداد الحي
  const sign = createDoorSignTexture(initialInfo);
  const signMat = new THREE.MeshBasicMaterial({ map: sign.texture });
  const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.42), signMat);
  signBoard.position.set(0, 5.15, 0.25);
  g.add(signBoard);

  const signBack = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.52, 0.08), mats.gold);
  signBack.position.set(0, 5.15, 0.2);
  g.add(signBack);

  return {
    group: g,
    leftPivot,
    rightPivot,
    glowMat,
    signCanvas: sign.canvas,
    signTexture: sign.texture,
    lastSignKey: '',
    targetOpenAngle: 0,
  };
}

/**
 * إنشاء بهو الأبواب السبعة الملكي الكامل (3D)
 */
export function createLobbyZone(textures) {
  const root = new THREE.Group();
  root.name = 'zone_lobby';

  const colliders = []; // AABB collisions
  const interactables = [];
  const doorUnits = new Map(); // age -> unit
  const balloons = [];
  const chandeliers = [];

  // الخامات المشتركة (PBR خفيفة بدون bumpMap ثقيل للحفاظ على سلاسة الإطارات)
  const mats = {
    floor: new THREE.MeshStandardMaterial({
      map: textures.marble.map,
      roughnessMap: textures.marble.roughnessMap,
      roughness: 0.65,
      metalness: 0.05,
    }),
    marble: new THREE.MeshStandardMaterial({
      color: 0xfbf4e6,
      map: textures.marbleColumn.map,
      roughness: 0.34,
      metalness: 0.04,
    }),
    parquetBorder: new THREE.MeshStandardMaterial({
      map: textures.parquet.map,
      roughnessMap: textures.parquet.roughnessMap,
      roughness: 0.78,
      metalness: 0.04,
    }),
    wallpaper: new THREE.MeshStandardMaterial({
      map: textures.wallpaper.map,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.BackSide,
    }),
    velvet: new THREE.MeshStandardMaterial({
      map: textures.velvetBurgundy.map,
      roughness: 0.92,
      metalness: 0.02,
    }),
    velvetGold: new THREE.MeshStandardMaterial({
      map: textures.velvetGold.map,
      roughness: 0.82,
      metalness: 0.12,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xe3b857,
      map: textures.gold.map,
      roughness: 0.24,
      metalness: 0.86,
    }),
    antiqueGold: new THREE.MeshStandardMaterial({
      color: 0xd09b3a,
      emissive: 0x8f6218,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.78,
    }),
    emeraldGlow: new THREE.MeshStandardMaterial({
      color: 0x52cc9b,
      emissive: 0x1e8a61,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.35,
    }),
    marbleMap: textures.marbleColumn.map,
    parquetMap: textures.parquet.map,
  };

  // أشكال وخامات مشتركة لتقليل استهلاك الذاكرة والـ draw calls
  const balloonPalette = [0xdfb254, 0xfff5de, 0x9b2e42, 0xe8c77b];
  const shared = {
    colPlinthGeo: new THREE.BoxGeometry(1.12, 0.36, 1.12),
    colRingBaseGeo: new THREE.CylinderGeometry(0.46, 0.54, 0.24, 10),
    colShaftGeo: new THREE.CylinderGeometry(0.35, 0.41, 1, 10),
    colNeckGeo: new THREE.TorusGeometry(0.37, 0.048, 6, 12),
    colCapitalGeo: new THREE.CylinderGeometry(0.6, 0.37, 0.44, 10),
    colAbacusGeo: new THREE.BoxGeometry(1.22, 0.22, 1.22),
    balloonBodyGeo: new THREE.SphereGeometry(0.28, 12, 10),
    balloonKnotGeo: new THREE.ConeGeometry(0.05, 0.09, 6),
    balloonLineMat: new THREE.LineBasicMaterial({ color: 0xae8132 }),
    balloonMats: balloonPalette.map(
      (color, idx) =>
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.24,
          metalness: idx === 0 ? 0.58 : 0.12,
        })
    ),
  };

  // ==================== أرضية البهو الرخامية والباركيه المحيط ====================
  const floor = new THREE.Mesh(new THREE.CircleGeometry(16.6, 48), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // إطار باركيه خشبي دافئ محيط بحافة القاعة لإبراز تباين الخامات
  const woodRing = new THREE.Mesh(new THREE.RingGeometry(13.6, 15.8, 48), mats.parquetBorder);
  woodRing.rotation.x = -Math.PI / 2;
  woodRing.position.y = 0.012;
  woodRing.receiveShadow = true;
  root.add(woodRing);

  // الميدالية الملكية الذهبية في منتصف البهو
  const medallion = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 48),
    new THREE.MeshStandardMaterial({
      map: textures.medallion,
      roughness: 0.32,
      metalness: 0.26,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.set(0, 0.022, 1.0);
  medallion.receiveShadow = true;
  root.add(medallion);

  // السجاد الأحمر/الذهبي الرئيسي من مدخل البهو إلى قلب القاعة
  const mainCarpet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.025, 10.6), mats.velvet);
  mainCarpet.position.set(0, 0.012, 5.2);
  mainCarpet.receiveShadow = true;
  root.add(mainCarpet);

  // ==================== جدران القاعة الملكية والسقف المضيء ====================
  const wallRadius = 15.6;
  const wallHeight = 9.4;
  const rotundaWall = new THREE.Mesh(
    new THREE.CylinderGeometry(wallRadius, wallRadius, wallHeight, 48, 1, true),
    mats.wallpaper
  );
  rotundaWall.position.y = wallHeight / 2;
  rotundaWall.receiveShadow = true;
  root.add(rotundaWall);

  // وزرة رخامية سفلية حول القاعة بالكامل
  const wainscotMat = mats.marble.clone();
  wainscotMat.side = THREE.BackSide;
  const wainscot = new THREE.Mesh(
    new THREE.CylinderGeometry(wallRadius - 0.04, wallRadius - 0.04, 1.85, 48, 1, true),
    wainscotMat
  );
  wainscot.position.y = 0.925;
  root.add(wainscot);

  // حافة ذهبية بين الوزرة وورق الجدران
  const midTrim = new THREE.Mesh(new THREE.TorusGeometry(wallRadius - 0.12, 0.11, 8, 64), mats.gold);
  midTrim.rotation.x = Math.PI / 2;
  midTrim.position.y = 1.9;
  root.add(midTrim);

  // كورنيش علوي ذهبي
  const topCornice = new THREE.Mesh(new THREE.TorusGeometry(wallRadius - 0.25, 0.28, 10, 64), mats.gold);
  topCornice.rotation.x = Math.PI / 2;
  topCornice.position.y = wallHeight - 0.15;
  root.add(topCornice);

  // سقف القبة العاجي الدافئ (مشرق جداً لإحساس القصر المضيء)
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xfbf4e3,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(wallRadius + 0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    ceilingMat
  );
  dome.scale.set(1, 0.28, 1);
  dome.position.y = wallHeight - 0.2;
  root.add(dome);

  // إطارات قبة ذهبية
  const domeRing = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.22, 10, 48), mats.gold);
  domeRing.rotation.x = Math.PI / 2;
  domeRing.position.y = wallHeight + 2.85;
  root.add(domeRing);

  // ==================== ترتيب الأبواب السبعة (19 → 25) في نصف قوس ملكي ====================
  const arcCenterZ = 1.0;
  const arcRadius = 12.2;
  const doorAges = [19, 20, 21, 22, 23, 24, 25];

  doorAges.forEach((age, i) => {
    // 19 في أقصى اليمين (+66°)، 22 في المنتصف (0°)، 25 في أقصى اليسار (-66°)
    const angleDeg = 66 - i * 22;
    const rad = THREE.MathUtils.degToRad(angleDeg);
    const dx = Math.sin(rad) * arcRadius;
    const dz = arcCenterZ - Math.cos(rad) * arcRadius;

    const initialInfo = {
      title: `باب الـ ${age}`,
      status: 'locked',
      subText: '-- : -- : -- : --',
      subTextDir: 'ltr',
    };

    const unit = buildGrandDoorUnit(initialInfo, mats, age === 19, false);
    unit.group.position.set(dx, 0, dz);
    unit.group.lookAt(0, 0, arcCenterZ + 1.2);
    root.add(unit.group);
    doorUnits.set(age, unit);

    // سجادة مخملية ممدودة من الميدالية المركزية نحو كل باب
    const runnerLen = arcRadius - 3.6;
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(age === 19 ? 1.7 : 1.15, 0.022, runnerLen),
      age === 19 ? mats.velvetGold : mats.velvet
    );
    const midR = 3.2 + runnerLen / 2;
    runner.position.set(
      Math.sin(rad) * midR,
      0.011,
      arcCenterZ - Math.cos(rad) * midR
    );
    runner.rotation.y = -rad;
    runner.receiveShadow = true;
    root.add(runner);

    // بالونات احتفالية جانبية حول باب 19 و22 و25
    if (age === 19 || age === 22 || age === 25) {
      const bLeft = buildBalloonCluster(age, shared);
      bLeft.position.set(dx - Math.cos(rad) * 2.05, 0, dz - Math.sin(rad) * 2.05);
      root.add(bLeft);
      balloons.push(bLeft);
    }

    // تسجيل عنصر التفاعل للباب
    interactables.push({
      id: `door_${age}`,
      type: 'door',
      age,
      label: age === 19 ? 'باب الـ 19 (الاحتفال)' : `باب الـ ${age}`,
      position: new THREE.Vector3(dx, 0, dz),
      radius: 3.1,
    });

    // أعمدة رخامية بين الأبواب
    if (i < doorAges.length - 1) {
      const colDeg = angleDeg - 11;
      const cRad = THREE.MathUtils.degToRad(colDeg);
      const cx = Math.sin(cRad) * (arcRadius + 0.3);
      const cz = arcCenterZ - Math.cos(cRad) * (arcRadius + 0.3);
      const col = buildColumn(mats.marble, mats.gold, shared, 9.2);
      col.position.set(cx, 0, cz);
      root.add(col);
      colliders.push({
        minX: cx - 0.65,
        maxX: cx + 0.65,
        minZ: cz - 0.65,
        maxZ: cz + 0.65,
      });
    }
  });

  // عمودان ملكيان عند المدخل الجنوبي
  for (const side of [-1, 1]) {
    const col = buildColumn(mats.marble, mats.gold, shared, 9.2);
    col.position.set(side * 4.4, 0, 8.9);
    root.add(col);
    colliders.push({
      minX: side * 4.4 - 0.65,
      maxX: side * 4.4 + 0.65,
      minZ: 8.9 - 0.65,
      maxZ: 8.9 + 0.65,
    });

    // ستائر مخملية عنابية فخمة بجانب المدخل
    const curtain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.72, 7.6, 12),
      mats.velvet
    );
    curtain.position.set(side * 5.65, 3.8, 9.6);
    curtain.scale.set(0.85, 1, 0.55);
    root.add(curtain);
  }

  // ==================== باب منطقة الذكريات المميز (يُفتح من 26 يناير) ====================
  const memPos = new THREE.Vector3(11.6, 0, 4.4);
  const memUnit = buildGrandDoorUnit(
    {
      title: 'منطقة الذكريات',
      status: 'locked',
      subText: 'تفتح تلقائياً 26 يناير',
      subTextDir: 'rtl',
    },
    mats,
    false,
    true
  );
  memUnit.group.position.copy(memPos);
  memUnit.group.lookAt(0, 0, 3.2);
  root.add(memUnit.group);

  const memBalloons = buildBalloonCluster(77, shared);
  memBalloons.position.set(10.8, 0, 6.2);
  root.add(memBalloons);
  balloons.push(memBalloons);

  interactables.push({
    id: 'memory_wing',
    type: 'memoryWing',
    label: 'منطقة الذكريات',
    position: memPos.clone(),
    radius: 3.1,
  });

  // ==================== مقعدان ملكيان للجلوس (اختبار وضعية sit 90°) ====================
  const benchConfigs = [
    { x: -4.8, z: 3.8, yaw: Math.PI * 0.28, id: 'bench_left', label: 'الجلوس على المقعد الأيسر' },
    { x: 4.8, z: 3.8, yaw: -Math.PI * 0.28, id: 'bench_right', label: 'الجلوس على المقعد الأيمن' },
  ];
  for (const bc of benchConfigs) {
    const bench = buildRoyalBench(mats.gold, mats.velvet, mats.marble);
    bench.position.set(bc.x, 0, bc.z);
    bench.rotation.y = bc.yaw;
    root.add(bench);

    colliders.push({
      minX: bc.x - 0.95,
      maxX: bc.x + 0.95,
      minZ: bc.z - 0.55,
      maxZ: bc.z + 0.55,
    });

    const seatPos = new THREE.Vector3(
      bc.x + Math.sin(bc.yaw) * 0.08,
      0,
      bc.z + Math.cos(bc.yaw) * 0.08
    );

    interactables.push({
      id: bc.id,
      type: 'bench',
      label: bc.label,
      position: new THREE.Vector3(bc.x, 0, bc.z),
      seatPos,
      seatYaw: bc.yaw,
      seatY: 0.5,
      radius: 2.05,
    });
  }

  // ==================== الثريات الكريستال المعلقة ====================
  const chandelierDefs = [
    { x: 0, y: 7.45, z: 0.8, scale: 1.08, light: true },
    { x: -6.4, y: 7.55, z: -3.4, scale: 0.72, light: false },
    { x: 6.4, y: 7.55, z: -3.4, scale: 0.72, light: false },
  ];
  for (const cd of chandelierDefs) {
    const ch = buildCrystalChandelier(mats.gold, cd.scale, cd.light);
    ch.position.set(cd.x, cd.y, cd.z);
    root.add(ch);
    chandeliers.push(ch);
  }

  // ==================== غبار ذهبي احتفالي خفيف يملأ القصر ====================
  const moteCount = 110;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const r = Math.random() * 12.5;
    const a = Math.random() * Math.PI * 2;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.8 + Math.random() * 7.2;
    motePos[i * 3 + 2] = Math.sin(a) * r - 1.0;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: textures.glowDot,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  root.add(motes);

  /**
   * تحديث اللوحات ثلاثية الأبعاد وحالة انفتاح الأبواب لحظياً
   */
  function updateDoorVisuals(unit, info) {
    const key = `${info.status}|${info.subText}`;
    if (unit.lastSignKey !== key) {
      unit.lastSignKey = key;
      drawDoorSignCanvas(unit.signCanvas, info);
      unit.signTexture.needsUpdate = true;
    }

    if (info.status === 'open') {
      unit.targetOpenAngle = 0.62;
      unit.glowMat.emissive.setHex(0x289970);
      unit.glowMat.emissiveIntensity = 0.95;
    } else if (info.status === 'archived') {
      unit.targetOpenAngle = 0.42;
      unit.glowMat.emissive.setHex(0xb88128);
      unit.glowMat.emissiveIntensity = 0.68;
    } else {
      unit.targetOpenAngle = 0;
      unit.glowMat.emissive.setHex(0xd49d3a);
      unit.glowMat.emissiveIntensity = 0.28;
    }
  }

  function update(dt, elapsedSec, doorsSnapshot = []) {
    // دوران لطيف جداً للثريات
    for (let i = 0; i < chandeliers.length; i++) {
      chandeliers[i].rotation.y += dt * (i === 0 ? 0.09 : -0.07);
    }

    // تمايل ناعم للبالونات
    for (const bg of balloons) {
      bg.position.y = Math.sin(elapsedSec * 1.15 + bg.userData.phase) * 0.09;
      bg.rotation.z = Math.sin(elapsedSec * 0.8 + bg.userData.phase) * 0.03;
    }

    motes.rotation.y += dt * 0.02;

    // تحديث أبواب السنوات 19–25
    let archivedCount = 0;
    for (const door of doorsSnapshot) {
      if (door.status === 'archived') archivedCount++;
      const unit = doorUnits.get(door.age);
      if (!unit) continue;

      const subText =
        door.status === 'locked'
          ? door.countdownText
          : door.status === 'open'
            ? 'ادخل للاحتفال اليوم'
            : `أُرشف ${door.archiveDateLabel}`;

      updateDoorVisuals(unit, {
        title: door.title,
        status: door.status,
        subText,
        subTextDir: door.status === 'locked' ? 'ltr' : 'rtl',
      });

      unit.leftPivot.rotation.y = THREE.MathUtils.damp(
        unit.leftPivot.rotation.y,
        -unit.targetOpenAngle,
        4.5,
        dt
      );
      unit.rightPivot.rotation.y = THREE.MathUtils.damp(
        unit.rightPivot.rotation.y,
        unit.targetOpenAngle,
        4.5,
        dt
      );
    }

    // تحديث باب منطقة الذكريات
    updateDoorVisuals(memUnit, {
      title: 'منطقة الذكريات',
      status: archivedCount > 0 ? 'archived' : 'locked',
      subText:
        archivedCount > 0
          ? `${archivedCount} سنة مؤرشفة`
          : 'تُفتح تلقائياً 26 يناير',
      subTextDir: 'rtl',
    });
    memUnit.leftPivot.rotation.y = THREE.MathUtils.damp(
      memUnit.leftPivot.rotation.y,
      archivedCount > 0 ? -0.58 : 0,
      4.5,
      dt
    );
    memUnit.rightPivot.rotation.y = THREE.MathUtils.damp(
      memUnit.rightPivot.rotation.y,
      archivedCount > 0 ? 0.58 : 0,
      4.5,
      dt
    );
  }

  function getBounds() {
    return { centerZ: 0.4, maxRadius: 13.7, maxZ: 9.8, wallClampRadius: 14.5 };
  }

  function dispose() {
    for (const unit of doorUnits.values()) {
      unit.signTexture.dispose();
    }
    memUnit.signTexture.dispose();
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
    update,
    dispose,
  };
}
