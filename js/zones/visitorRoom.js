/**
 * عالم أسماء — رحلة الـ 19
 * js/zones/visitorRoom.js — غرفة الزائر الشخصية ثلاثية الأبعاد القابلة للمشي 100%
 * تتضمن: أرضية باركيه دافئة، نافذة مضيئة، خيوط إضاءة ذهبية، 3 براويز صور تفاعلية،
 * طاولة وراديو قديم لتسجيل الصوت (60ث)، حامل لوحة (Easel) لكتابة الرسالة، وباب خروج للبهو.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createHumanAvatar } from '../avatar.js';

const ROOM_HALF_W = 5.4;
const ROOM_HALF_D = 5.2;
const ROOM_HEIGHT = 4.5;

/**
 * توليد لوحة Canvas خفيفة مع إيقاف mipmaps لمنع أي تقطيع
 */
function makeDynamicTexture(w, h) {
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

/**
 * رسم لافتة اسم الزائر أعلى الغرفة
 */
function drawOwnerBanner(bundle, ownerName) {
  const { ctx, canvas, tex } = bundle;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#3b2614';
  ctx.beginPath();
  ctx.roundRect(10, 10, canvas.width - 20, canvas.height - 20, 20);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e4bd67';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 42px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(`غرفة ${ownerName || 'الزائر'} الملكية`, canvas.width / 2, canvas.height / 2 + 2);
  tex.needsUpdate = true;
}

/**
 * رسم شاشة البرواز الفارغ قبل تعليق الصورة
 */
function drawEmptyFramePlaceholder(bundle, index) {
  const { ctx, canvas, tex } = bundle;
  const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  g.addColorStop(0, '#f7eed9');
  g.addColorStop(1, '#e8d7b2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(155, 114, 42, 0.45)';
  ctx.lineWidth = 6;
  ctx.setLineDash([12, 10]);
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.setLineDash([]);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7c5a27';
  ctx.font = 'bold 40px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(`صورة رقم ${index + 1}`, canvas.width / 2, canvas.height / 2 - 22);
  ctx.fillStyle = '#997338';
  ctx.font = '600 24px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('اقترب وعلّق ذكرى هنا', canvas.width / 2, canvas.height / 2 + 30);
  tex.needsUpdate = true;
}

/**
 * رسم صورة فعلية داخل البرواز بنسبة عرض متناسقة (Cover Crop)
 */
function drawImageOnFrame(bundle, dataUrlOrUrl, index) {
  if (!dataUrlOrUrl) {
    drawEmptyFramePlaceholder(bundle, index);
    return;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const { ctx, canvas, tex } = bundle;
    const cw = canvas.width;
    const ch = canvas.height;
    const imgRatio = img.width / Math.max(1, img.height);
    const boxRatio = cw / ch;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (imgRatio > boxRatio) {
      sw = img.height * boxRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / boxRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    tex.needsUpdate = true;
  };
  img.onerror = () => drawEmptyFramePlaceholder(bundle, index);
  img.src = dataUrlOrUrl;
}

/**
 * رسم رسالة الزائر على اللوح/الـ Easel بخط عربي أنيق مع التفاف الأسطر
 */
function drawLetterOnEasel(bundle, letterText, authorName) {
  const { ctx, canvas, tex } = bundle;
  const w = canvas.width;
  const h = canvas.height;

  // خلفية ورق فاخر عاجي
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(1, '#f4e7c9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#c89b44';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b5d16';
  ctx.font = 'bold 34px Amiri, "IBM Plex Sans Arabic", serif';
  ctx.fillText('رسالة إلى أسماء', w / 2, 72);

  ctx.strokeStyle = 'rgba(190, 144, 58, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, 102);
  ctx.lineTo(w - 90, 102);
  ctx.stroke();

  const text = String(letterText || '').trim();
  if (!text) {
    ctx.fillStyle = '#8f7658';
    ctx.font = '600 26px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('اقترب من اللوح', w / 2, h / 2 - 12);
    ctx.fillText('واكتب رسالتك الدافئة لأسماء', w / 2, h / 2 + 34);
    tex.needsUpdate = true;
    return;
  }

  // التفاف كلمات عربي مرتب
  ctx.fillStyle = '#2e2116';
  ctx.font = '600 26px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.textAlign = 'right';
  const maxWidth = w - 96;
  const lineHeight = 40;
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const visibleLines = lines.slice(0, 9);
  let y = 152;
  for (const ln of visibleLines) {
    ctx.fillText(ln, w - 48, y);
    y += lineHeight;
  }

  if (authorName) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8f5f1a';
    ctx.font = 'bold 24px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(`— ${authorName}`, 52, h - 54);
  }

  tex.needsUpdate = true;
}

/**
 * مجسم طاولة خشبية دائرية وراديو كلاسيكي أنيق في وسط الغرفة
 */
function buildTableAndVintageRadio(woodMat, goldMat, hasVoice) {
  const g = new THREE.Group();

  // قاعدة الطاولة
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.08, 16), goldMat);
  foot.position.y = 0.04;
  g.add(foot);

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 12), woodMat);
  leg.position.y = 0.44;
  g.add(leg);

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.74, 0.08, 20), woodMat);
  tableTop.position.y = 0.82;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  g.add(tableTop);

  const tableRim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.025, 8, 28), goldMat);
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.y = 0.82;
  g.add(tableRim);

  // الراديو الكلاسيكي القديم
  const radioGroup = new THREE.Group();
  radioGroup.position.set(0, 0.86, 0);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x6f4324,
    roughness: 0.42,
    metalness: 0.08,
  });
  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.34), bodyMat);
  radioBox.position.y = 0.21;
  radioBox.castShadow = true;
  radioGroup.add(radioBox);

  const topArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.72, 14, 1, false, 0, Math.PI),
    bodyMat
  );
  topArch.rotation.z = Math.PI / 2;
  topArch.position.set(0, 0.42, 0);
  radioGroup.add(topArch);

  // شبك سماعة ذهبي أمامي
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.26, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x422a16, roughness: 0.7 })
  );
  grille.position.set(-0.15, 0.22, 0.17);
  radioGroup.add(grille);

  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.038), goldMat);
    slat.position.set(-0.15, 0.14 + i * 0.055, 0.176);
    radioGroup.add(slat);
  }

  // شاشة تردد مضيئة تلمع بالأخضر الزمردي عند وجود تسجيل صوتي محفوظ
  const dialGlowMat = new THREE.MeshStandardMaterial({
    color: hasVoice ? 0x9ef7d0 : 0xffe8b0,
    emissive: hasVoice ? 0x249d6e : 0xd69a33,
    emissiveIntensity: hasVoice ? 1.1 : 0.45,
    roughness: 0.2,
  });
  const dial = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.03), dialGlowMat);
  dial.position.set(0.17, 0.27, 0.172);
  radioGroup.add(dial);

  // مقابض التحكم الذهبية
  for (const kx of [0.11, 0.23]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.04, 12), goldMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.13, 0.185);
    radioGroup.add(knob);
  }

  // هوائي نحاسي أنيق
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.56, 8), goldMat);
  antenna.position.set(0.28, 0.66, -0.08);
  antenna.rotation.z = -0.18;
  radioGroup.add(antenna);

  g.add(radioGroup);

  return { group: g, dialGlowMat };
}

/**
 * مجسم حامل اللوحة الخشبي (Easel) لكتابة الرسالة
 */
function buildEaselUnit(woodMat, goldMat, ownerName, initialLetter) {
  const g = new THREE.Group();

  // أرجل الحامل الثلاثية
  for (const side of [-1, 1]) {
    const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.06), woodMat);
    frontLeg.position.set(side * 0.48, 0.96, 0.08);
    frontLeg.rotation.x = -0.14;
    frontLeg.rotation.z = side * 0.09;
    g.add(frontLeg);
  }
  const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.95, 0.06), woodMat);
  backLeg.position.set(0, 0.92, -0.45);
  backLeg.rotation.x = 0.34;
  g.add(backLeg);

  // عارضة تثبيت اللوحة
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.14), woodMat);
  ledge.position.set(0, 0.98, 0.16);
  ledge.rotation.x = -0.14;
  g.add(ledge);

  // إطار اللوحة الذهبي ولوح الرسالة
  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.62, 0.05), goldMat);
  frameBack.position.set(0, 1.76, 0.02);
  frameBack.rotation.x = -0.14;
  g.add(frameBack);

  const letterBundle = makeDynamicTexture(512, 576);
  drawLetterOnEasel(letterBundle, initialLetter, ownerName);

  const paperMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 1.5),
    new THREE.MeshBasicMaterial({ map: letterBundle.tex })
  );
  paperMesh.position.set(0, 1.76, 0.052);
  paperMesh.rotation.x = -0.14;
  g.add(paperMesh);

  return { group: g, letterBundle };
}

/**
 * بالونات ديكور دافئة داخل الغرفة
 */
function buildMiniBalloonCluster(seed = 0) {
  const g = new THREE.Group();
  const colors = [0xe4bb62, 0xfff4da, 0xa83b4d];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: colors[(i + seed) % colors.length],
      roughness: 0.25,
      metalness: i === 0 ? 0.5 : 0.08,
    });
    const bx = (i - 1) * 0.24;
    const by = 1.85 + (i % 2) * 0.34;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat);
    b.scale.set(0.92, 1.12, 0.92);
    b.position.set(bx, by, 0);
    g.add(b);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(bx, by - 0.24, 0),
      new THREE.Vector3(0, 0.1, 0),
    ]);
    g.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xae8132 })));
  }
  g.userData.phase = seed;
  return g;
}

/**
 * إنشاء غرفة الزائر الشخصية القابلة للمشي بالكامل
 */
export function createVisitorRoomZone(textures, options = {}) {
  const {
    ownerName = 'الزائر',
    initialData = null,
    mode = 'edit',
    exitLabel = mode === 'visit' ? 'رجوع للممر ↩' : 'العودة للبهو ↩',
    ownerAvatarColor = '#2c7a7b',
    showSparkBurst = false,
  } = options;

  const root = new THREE.Group();
  root.name = mode === 'visit' ? 'zone_friend_room' : 'zone_visitor_room';

  const data = {
    photos: Array.isArray(initialData?.photos)
      ? [initialData.photos[0] || '', initialData.photos[1] || '', initialData.photos[2] || '']
      : ['', '', ''],
    voiceUrl: initialData?.voiceUrl || '',
    letter: initialData?.letter || '',
  };

  // خامات دافئة ومشرقة وخفيفة (بدون bumpMap ثقيل)
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.parquet.map,
    roughnessMap: textures.parquet.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xfbf2de,
    map: textures.wallpaper.map,
    roughness: 0.9,
    metalness: 0.02,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7d4f28,
    roughness: 0.56,
    metalness: 0.06,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b857,
    map: textures.gold.map,
    roughness: 0.24,
    metalness: 0.86,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.velvetBurgundy.map,
    roughness: 0.92,
    metalness: 0.02,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    roughness: 0.92,
  });

  // ==================== أرضية وجدران وسقف الغرفة ====================
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2),
    floorMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.024, 4.4), rugMat);
  rug.position.set(0, 0.012, -0.35);
  rug.receiveShadow = true;
  root.add(rug);

  // الجدران الأربعة
  const wallN = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HEIGHT), wallMat);
  wallN.position.set(0, ROOM_HEIGHT / 2, -ROOM_HALF_D);
  root.add(wallN);

  const wallS = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HEIGHT), wallMat);
  wallS.position.set(0, ROOM_HEIGHT / 2, ROOM_HALF_D);
  wallS.rotation.y = Math.PI;
  root.add(wallS);

  const wallW = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_D * 2, ROOM_HEIGHT), wallMat);
  wallW.position.set(-ROOM_HALF_W, ROOM_HEIGHT / 2, 0);
  wallW.rotation.y = Math.PI / 2;
  root.add(wallW);

  const wallE = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_D * 2, ROOM_HEIGHT), wallMat);
  wallE.position.set(ROOM_HALF_W, ROOM_HEIGHT / 2, 0);
  wallE.rotation.y = -Math.PI / 2;
  root.add(wallE);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_HALF_W * 2, ROOM_HALF_D * 2),
    ceilingMat
  );
  ceiling.position.y = ROOM_HEIGHT;
  ceiling.rotation.x = Math.PI / 2;
  root.add(ceiling);

  // وزرات خشبية/ذهبية بسيطة أسفل الجدران
  const trimN = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.24, 0.08), woodMat);
  trimN.position.set(0, 0.12, -ROOM_HALF_D + 0.04);
  root.add(trimN);

  // نافذة شمسية مضيئة في منتصف الجدار الشمالي
  const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.15, 0.12), goldMat);
  windowFrame.position.set(0, 2.55, -ROOM_HALF_D + 0.06);
  root.add(windowFrame);

  const windowSky = new THREE.Mesh(
    new THREE.PlaneGeometry(2.36, 1.92),
    new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
  );
  windowSky.position.set(0, 2.55, -ROOM_HALF_D + 0.13);
  root.add(windowSky);

  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.96, 0.06), goldMat);
  mullionV.position.set(0, 2.55, -ROOM_HALF_D + 0.14);
  root.add(mullionV);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 0.06), goldMat);
  mullionH.position.set(0, 2.55, -ROOM_HALF_D + 0.14);
  root.add(mullionH);

  // لافتة اسم الزائر أعلى النافذة
  const bannerBundle = makeDynamicTexture(512, 112);
  drawOwnerBanner(bannerBundle, ownerName);
  const bannerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.78),
    new THREE.MeshBasicMaterial({ map: bannerBundle.tex })
  );
  bannerMesh.position.set(0, 3.98, -ROOM_HALF_D + 0.08);
  root.add(bannerMesh);

  // إضاءات خيطية ذهبية (Fairy Lights) معلقة بالسقف باستخدام InstancedMesh لسرعة عالية
  const bulbGeo = new THREE.SphereGeometry(0.058, 6, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
  const bulbCount = 32;
  const fairyBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bulbCount; i++) {
    const row = i < 16 ? -2.2 : 1.6;
    const t = (i % 16) / 15;
    const bx = -ROOM_HALF_W + 0.5 + t * (ROOM_HALF_W * 2 - 1.0);
    const sag = Math.sin(t * Math.PI) * 0.42;
    dummy.position.set(bx, ROOM_HEIGHT - 0.35 - sag, row);
    dummy.updateMatrix();
    fairyBulbs.setMatrixAt(i, dummy.matrix);
  }
  fairyBulbs.instanceMatrix.needsUpdate = true;
  fairyBulbs.computeBoundingSphere();
  root.add(fairyBulbs);

  // بالونات احتفالية بالزوايا
  const balloons = [];
  for (const [bx, bz, seed] of [
    [-4.5, -4.2, 0],
    [4.5, -4.2, 2],
  ]) {
    const bc = buildMiniBalloonCluster(seed);
    bc.position.set(bx, 0, bz);
    root.add(bc);
    balloons.push(bc);
  }

  // ==================== 3 براويز صور تفاعلية معلقة على الجدران ====================
  const frameSpecs = [
    {
      idx: 0,
      pos: new THREE.Vector3(-ROOM_HALF_W + 0.08, 2.08, -1.2),
      rotY: Math.PI / 2,
      interactPos: new THREE.Vector3(-ROOM_HALF_W + 1.1, 0, -1.2),
      label: 'صورة رقم 1',
    },
    {
      idx: 1,
      pos: new THREE.Vector3(-3.3, 2.08, -ROOM_HALF_D + 0.08),
      rotY: 0,
      interactPos: new THREE.Vector3(-3.3, 0, -ROOM_HALF_D + 1.1),
      label: 'صورة رقم 2',
    },
    {
      idx: 2,
      pos: new THREE.Vector3(ROOM_HALF_W - 0.08, 2.08, -1.2),
      rotY: -Math.PI / 2,
      interactPos: new THREE.Vector3(ROOM_HALF_W - 1.1, 0, -1.2),
      label: 'صورة رقم 3',
    },
  ];

  const frameUnits = [];
  const interactables = [];

  for (const spec of frameSpecs) {
    const fg = new THREE.Group();
    fg.position.copy(spec.pos);
    fg.rotation.y = spec.rotY;

    const borderMat = new THREE.MeshStandardMaterial({
      color: 0xe2b655,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.85,
    });
    const border = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.55, 0.09), borderMat);
    fg.add(border);

    const canvasBundle = makeDynamicTexture(512, 384);
    drawImageOnFrame(canvasBundle, data.photos[spec.idx], spec.idx);

    const artPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 1.32),
      new THREE.MeshBasicMaterial({ map: canvasBundle.tex })
    );
    artPlane.position.z = 0.052;
    fg.add(artPlane);

    root.add(fg);
    frameUnits.push({ idx: spec.idx, borderMat, canvasBundle });

    interactables.push({
      id: `room_frame_${spec.idx}`,
      type: 'frame',
      frameIndex: spec.idx,
      label: spec.label,
      position: spec.interactPos,
      radius: 2.35,
    });
  }

  // ==================== طاولة وراديو قديم في المنتصف لتسجيل الفويس ====================
  const radioUnit = buildTableAndVintageRadio(woodMat, goldMat, Boolean(data.voiceUrl));
  radioUnit.group.position.set(0, 0, -0.45);
  root.add(radioUnit.group);

  interactables.push({
    id: 'room_radio',
    type: 'radio',
    label: mode === 'visit' ? `رسالة ${ownerName} الصوتية` : 'الراديو (رسالة صوتية)',
    position: new THREE.Vector3(0, 0, -0.45),
    radius: 2.25,
  });

  // مجسم صاحب الغرفة يرحب بأسماء بجانب الراديو عند الزيارة (وضع visit فقط)
  let hostAvatar = null;
  let hostWaveCooldown = 1.6;
  if (mode === 'visit') {
    hostAvatar = createHumanAvatar({
      displayName: ownerName,
      role: 'visitor',
      avatarColor: ownerAvatarColor,
      textures,
      withTorch: false,
    });
    hostAvatar.root.position.set(-1.32, 0, -0.78);
    hostAvatar.root.rotation.y = 0.4;
    hostAvatar.setPose('wave');
    hostAvatar.showBubble('أهلاً يا أسماء', 3.6);
    root.add(hostAvatar.root);
  }

  // مؤثر شرارة ذهبية لطيفة عند إضاءة شمعة الصاحب لأول مرة
  const SPARK_COUNT = 28;
  const sparkPositions = new Float32Array(SPARK_COUNT * 3);
  const sparkVelocities = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparkPositions[i * 3] = 0;
    sparkPositions[i * 3 + 1] = 1.5;
    sparkPositions[i * 3 + 2] = -0.45;
    sparkVelocities.push({ vx: 0, vy: 0, vz: 0 });
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: textures.glowDot,
    color: 0xffd978,
    size: 0.34,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.visible = false;
  root.add(sparkPoints);
  let sparkLife = 0;

  function triggerCandleSpark() {
    sparkLife = 1.8;
    sparkPoints.visible = true;
    sparkMat.opacity = 1;
    const posArr = sparkGeo.attributes.position.array;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.4;
      posArr[i * 3] = (Math.random() - 0.5) * 0.4;
      posArr[i * 3 + 1] = 1.35 + Math.random() * 0.3;
      posArr[i * 3 + 2] = -0.45 + (Math.random() - 0.5) * 0.4;
      sparkVelocities[i] = {
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 1.6,
        vz: Math.sin(a) * spd,
      };
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }

  if (showSparkBurst) triggerCandleSpark();

  // ==================== حامل اللوحة الخشبي (Easel) لرسالة الزائر ====================
  const easelUnit = buildEaselUnit(woodMat, goldMat, ownerName, data.letter);
  easelUnit.group.position.set(3.2, 0, -3.5);
  easelUnit.group.rotation.y = -0.52;
  root.add(easelUnit.group);

  interactables.push({
    id: 'room_easel',
    type: 'easel',
    label: 'لوح الرسالة لأسماء',
    position: new THREE.Vector3(3.2, 0, -3.5),
    radius: 2.25,
  });

  // ==================== باب الخروج للعودة إلى البهو ====================
  const exitGroup = new THREE.Group();
  exitGroup.position.set(0, 0, ROOM_HALF_D - 0.08);
  exitGroup.rotation.y = Math.PI;

  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.0, 0.14), goldMat);
  exitFrame.position.y = 1.5;
  exitGroup.add(exitFrame);

  const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.8, 0.16), woodMat);
  exitDoor.position.y = 1.42;
  exitGroup.add(exitDoor);

  const exitKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), goldMat);
  exitKnob.position.set(0.62, 1.32, 0.12);
  exitGroup.add(exitKnob);

  const exitSign = makeDynamicTexture(320, 96);
  exitSign.ctx.fillStyle = '#362313';
  exitSign.ctx.fillRect(0, 0, 320, 96);
  exitSign.ctx.strokeStyle = '#e4bd67';
  exitSign.ctx.lineWidth = 6;
  exitSign.ctx.strokeRect(4, 4, 312, 88);
  exitSign.ctx.direction = 'rtl';
  exitSign.ctx.textAlign = 'center';
  exitSign.ctx.textBaseline = 'middle';
  exitSign.ctx.fillStyle = '#fff3cf';
  exitSign.ctx.font = 'bold 34px "IBM Plex Sans Arabic", sans-serif';
  exitSign.ctx.fillText(exitLabel, 160, 50);
  exitSign.tex.needsUpdate = true;

  const exitSignMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.68, 0.5),
    new THREE.MeshBasicMaterial({ map: exitSign.tex })
  );
  exitSignMesh.position.set(0, 3.3, 0.1);
  exitGroup.add(exitSignMesh);
  root.add(exitGroup);

  interactables.push({
    id: 'room_exit',
    type: 'roomExit',
    label: exitLabel,
    position: new THREE.Vector3(0, 0, ROOM_HALF_D - 0.6),
    radius: 2.3,
  });

  // مصادمات AABB للطاولة وحامل اللوحة
  const colliders = [
    { minX: -0.9, maxX: 0.9, minZ: -1.35, maxZ: 0.45 }, // الطاولة
    { minX: 2.55, maxX: 3.85, minZ: -4.15, maxZ: -2.85 }, // حامل اللوحة
  ];

  // ==================== واجهة التحديث اللحظي للغرفة ====================
  function applyRoomData(nextData, nextOwnerName) {
    if (nextOwnerName) drawOwnerBanner(bannerBundle, nextOwnerName);

    if (Array.isArray(nextData?.photos)) {
      for (let i = 0; i < 3; i++) {
        data.photos[i] = nextData.photos[i] || '';
        drawImageOnFrame(frameUnits[i].canvasBundle, data.photos[i], i);
      }
    }

    if (typeof nextData?.voiceUrl === 'string') {
      data.voiceUrl = nextData.voiceUrl;
      const hasV = Boolean(data.voiceUrl);
      radioUnit.dialGlowMat.color.setHex(hasV ? 0x9ef7d0 : 0xffe8b0);
      radioUnit.dialGlowMat.emissive.setHex(hasV ? 0x249d6e : 0xd69a33);
      radioUnit.dialGlowMat.emissiveIntensity = hasV ? 1.1 : 0.45;
    }

    if (typeof nextData?.letter === 'string') {
      data.letter = nextData.letter;
      drawLetterOnEasel(easelUnit.letterBundle, data.letter, nextOwnerName || ownerName);
    }
  }

  function update(dt, elapsedSec, nearestInteractable, playerPos) {
    for (const bc of balloons) {
      bc.position.y = Math.sin(elapsedSec * 1.1 + bc.userData.phase) * 0.08;
    }

    // تحديث مجسم صاحب الغرفة للالتفات بلطف نحو أسماء والتلويح
    if (hostAvatar) {
      hostAvatar.setLookTarget(playerPos || null);
      hostWaveCooldown -= dt;
      if (hostWaveCooldown <= 0) {
        hostAvatar.setPose(hostAvatar.getPose() === 'wave' ? 'idle' : 'wave');
        hostWaveCooldown = hostAvatar.getPose() === 'wave' ? 2.6 : 4.2;
      }
      hostAvatar.update(dt, 0);
    }

    // تحديث مؤثر الشرارة الذهبية عند إضاءة الشمعة
    if (sparkLife > 0) {
      sparkLife -= dt;
      const posArr = sparkGeo.attributes.position.array;
      for (let i = 0; i < SPARK_COUNT; i++) {
        const v = sparkVelocities[i];
        posArr[i * 3] += v.vx * dt;
        posArr[i * 3 + 1] += v.vy * dt;
        posArr[i * 3 + 2] += v.vz * dt;
        v.vy -= 1.8 * dt;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkMat.opacity = Math.max(0, sparkLife / 1.8);
      if (sparkLife <= 0) sparkPoints.visible = false;
    }

    // إضاءة إطار البرواز الذي يقترب منه اللاعب
    for (const unit of frameUnits) {
      const isNear =
        nearestInteractable?.type === 'frame' &&
        nearestInteractable?.frameIndex === unit.idx;
      unit.borderMat.emissive.setHex(isNear ? 0xe5b142 : 0x000000);
      unit.borderMat.emissiveIntensity = THREE.MathUtils.damp(
        unit.borderMat.emissiveIntensity,
        isNear ? 0.65 : 0,
        8,
        dt
      );
    }
  }

  function getBounds() {
    return {
      rect: {
        minX: -ROOM_HALF_W + 0.55,
        maxX: ROOM_HALF_W - 0.55,
        minZ: -ROOM_HALF_D + 0.55,
        maxZ: ROOM_HALF_D - 0.55,
      },
      wallClampRect: {
        minX: -ROOM_HALF_W + 0.35,
        maxX: ROOM_HALF_W - 0.35,
        minZ: -ROOM_HALF_D + 0.35,
        maxZ: ROOM_HALF_D - 0.35,
      },
    };
  }

  function dispose() {
    bannerBundle.tex.dispose();
    exitSign.tex.dispose();
    easelUnit.letterBundle.tex.dispose();
    for (const unit of frameUnits) unit.canvasBundle.tex.dispose();
    if (hostAvatar) hostAvatar.dispose();
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  return {
    root,
    mode,
    colliders,
    interactables,
    getBounds,
    applyRoomData,
    triggerCandleSpark,
    getRoomData: () => ({ ...data, photos: [...data.photos] }),
    update,
    dispose,
  };
}
