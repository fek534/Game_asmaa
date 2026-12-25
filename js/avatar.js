/**
 * عالم أسماء — رحلة الـ 19
 * js/avatar.js — مجسمات بشرية ثلاثية الأبعاد مفصّلة ومتحركة بمفاصل واضحة
 * الشخصيات المتاحة:
 *   - male (شاب / راجل): أكتاف أعرض، شعر مصفّف، جاكيت/قميص أنيق وبنطلون
 *   - female (بنت / ست): فستان محتشم أنيق مع خيار شعر طويل أو حجاب أنيق
 *   - elderly_female (ست كبيرة / جدة): قامة أقصر قليلاً، انحناءة دافئة، شعر فضي ملموم أو طرحة، نظارة دائرية، شال، وعصا خشبية اختيارية
 *   - asmaa (أسماء): فستان سهرة احتفالي (asmaa_gown) أو ملابس كاجوال أنيقة (asmaa_casual) — التاج الملكي الذهبي ظاهر دائماً في كلا الخيارين!
 *
 * نظام الحركات (Procedural Articulated Animation Controller):
 *   - الوضعيات: idle / walk / sprint / crouch / sit (على كرسي أو على الأرض) / prone (نوم/انبطاح)
 *   - التحيات: wave / greet / clap / cheer / heart
 *   - الرقصات المتزامنة بالطور الزمني من السيرفر: duo_dance / dance_shaabi / dance_pop / dance_hiphop
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { createNameBadgeTexture } from './textures.js';

function buildRoyalTorch(goldTex, glowDotTex) {
  const torchGroup = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xd4a442,
    map: goldTex?.map || null,
    roughness: 0.25,
    metalness: 0.85,
  });

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.02, 0.42, 12),
    handleMat
  );
  handle.position.y = 0.14;
  torchGroup.add(handle);

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.036, 0.12, 14),
    handleMat
  );
  cup.position.y = 0.36;
  torchGroup.add(cup);

  const cupRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.012, 8, 16),
    handleMat
  );
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 0.42;
  torchGroup.add(cupRim);

  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.072, 0.26, 12),
    new THREE.MeshStandardMaterial({
      color: 0xff9a2e,
      emissive: 0xff6b12,
      emissiveIntensity: 1.8,
      roughness: 0.4,
      transparent: true,
      opacity: 0.9,
    })
  );
  flameOuter.position.y = 0.54;
  torchGroup.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.04, 0.16, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff5b8,
      emissive: 0xffdd66,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    })
  );
  flameInner.position.y = 0.5;
  torchGroup.add(flameInner);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowDotTex || null,
      color: 0xffd578,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(0.75, 0.75, 1);
  halo.position.y = 0.52;
  torchGroup.add(halo);

  const light = new THREE.PointLight(0xffb854, 2.8, 9.5, 1.6);
  light.position.y = 0.58;
  light.visible = false;
  torchGroup.add(light);

  return { group: torchGroup, flameOuter, flameInner, halo, light };
}

function buildRoyalCrown(goldMat) {
  const crown = new THREE.Group();
  crown.name = 'royal_crown';
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.118, 0.015, 6, 18),
    goldMat
  );
  baseRing.rotation.x = Math.PI / 2;
  crown.add(baseRing);

  const pearlMat = new THREE.MeshStandardMaterial({
    color: 0xfff9ea,
    roughness: 0.16,
    metalness: 0.18,
  });

  const rubyMat = new THREE.MeshStandardMaterial({
    color: 0x9f2339,
    roughness: 0.2,
    metalness: 0.35,
  });

  const spikeGeo = new THREE.ConeGeometry(0.024, 1, 6);
  const pearlGeo = new THREE.SphereGeometry(0.016, 7, 6);
  const peaks = 5;
  for (let i = 0; i < peaks; i++) {
    const a = (i / peaks) * Math.PI * 2;
    const isFront = i === 0;
    const h = isFront ? 0.105 : 0.072;
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.scale.y = h;
    spike.position.set(Math.sin(a) * 0.114, h * 0.5, Math.cos(a) * 0.114);
    crown.add(spike);

    const jewel = new THREE.Mesh(pearlGeo, isFront ? rubyMat : pearlMat);
    if (!isFront) jewel.scale.setScalar(0.78);
    jewel.position.set(Math.sin(a) * 0.114, h + 0.009, Math.cos(a) * 0.114);
    crown.add(jewel);
  }
  return crown;
}

function buildWoodenCane(woodMat, goldMat) {
  const cane = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.78, 8), woodMat);
  shaft.position.y = -0.34;
  cane.add(shaft);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.016, 6, 12, Math.PI),
    woodMat
  );
  handle.position.set(0, 0.04, 0.04);
  handle.rotation.y = Math.PI / 2;
  cane.add(handle);

  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 8), goldMat);
  tip.position.y = -0.71;
  cane.add(tip);
  return cane;
}

function buildSpeakingRingTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 96, 96);
  ctx.strokeStyle = '#1f9d55';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(48, 48, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(48, 48, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎤', 48, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDuoPromptTexture() {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(26, 22, 18, 0.92)';
  ctx.strokeStyle = '#d4a442';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 8, 304, 64, 24);
  ctx.fill();
  ctx.stroke();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3d1';
  ctx.font = 'bold 26px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('انضم للرقصة 🤝', 160, 41);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * إنشاء مجسم بشري ثلاثي الأبعاد كامل متمركز عند أخمص القدمين (y = 0)
 */
export function createHumanAvatar(options = {}) {
  const {
    displayName = 'ضيف',
    role = 'visitor',
    characterType: rawCharType,
    outfitStyle: rawOutfitStyle,
    avatarColor = '#c29136',
    textures,
    withTorch = role === 'asmaa',
    hideNameBadge = false,
  } = options;

  const isAsmaa = role === 'asmaa';
  const characterType = isAsmaa
    ? 'asmaa'
    : ['male', 'female', 'elderly_female'].includes(rawCharType)
      ? rawCharType
      : 'male';

  const outfitStyle = isAsmaa
    ? rawOutfitStyle === 'asmaa_casual'
      ? 'asmaa_casual'
      : 'asmaa_gown'
    : rawOutfitStyle ||
      (characterType === 'female'
        ? 'long_hair'
        : characterType === 'elderly_female'
          ? 'silver_bun_cane'
          : 'classic_jacket');

  const isMale = characterType === 'male';
  const isFemale = characterType === 'female';
  const isElderly = characterType === 'elderly_female';
  const isAsmaaGown = isAsmaa && outfitStyle === 'asmaa_gown';
  const isAsmaaCasual = isAsmaa && outfitStyle === 'asmaa_casual';
  const hasHijab =
    (isFemale && outfitStyle === 'hijab') ||
    (isElderly && (outfitStyle === 'headscarf_cane' || outfitStyle === 'headscarf'));
  const hasCane =
    isElderly && (outfitStyle === 'silver_bun_cane' || outfitStyle === 'headscarf_cane');
  const hasSkirt = isAsmaaGown || isFemale || isElderly;

  const root = new THREE.Group();
  root.name = `avatar_${characterType}_${outfitStyle}`;

  // حجم الجسم الدقيق (الجدة أقصر قليلاً)
  const heightScale = isElderly ? 0.92 : isFemale || isAsmaa ? 0.97 : 1.02;
  const bodyScaleWrap = new THREE.Group();
  bodyScaleWrap.scale.setScalar(heightScale);
  root.add(bodyScaleWrap);

  // الخامات PBR
  const skinMat = new THREE.MeshStandardMaterial({
    color: isAsmaa ? 0xf2c8a8 : isElderly ? 0xe6bfa0 : isMale ? 0xe4b590 : 0xf0c5a5,
    roughness: 0.62,
    metalness: 0.02,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: isElderly ? 0xbec2c9 : isAsmaa ? 0x2b1c14 : isMale ? 0x2a1f18 : 0x3b2419,
    roughness: 0.68,
    metalness: isElderly ? 0.08 : 0.05,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a845,
    map: textures?.gold?.map || null,
    roughness: 0.24,
    metalness: 0.88,
  });

  const baseColor = new THREE.Color(avatarColor || (isAsmaaGown ? '#e8cfa0' : '#2c7a7b'));
  const darkerColor = baseColor.clone().multiplyScalar(0.68);
  const lighterColor = baseColor.clone().lerp(new THREE.Color('#fbf4e6'), 0.35);

  const outfitMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: isAsmaaGown ? 0.42 : 0.72,
    metalness: isAsmaaGown ? 0.22 : 0.04,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: isAsmaaGown ? new THREE.Color('#8a2c3b') : darkerColor,
    roughness: 0.74,
    metalness: 0.05,
  });

  const scarfMat = new THREE.MeshStandardMaterial({
    color: isElderly ? new THREE.Color('#6f4f5c') : lighterColor,
    roughness: 0.78,
    metalness: 0.02,
  });

  const trousersMat = new THREE.MeshStandardMaterial({
    color: isMale ? 0x2a2f38 : isAsmaaCasual ? 0x2b3342 : 0x352e2a,
    roughness: 0.78,
    metalness: 0.03,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: isAsmaaGown ? 0xc89a3e : isAsmaaCasual ? 0xf2eee6 : 0x2a1f18,
    roughness: isAsmaaCasual ? 0.56 : 0.36,
    metalness: isAsmaaGown ? 0.45 : 0.12,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c22,
    roughness: 0.65,
    metalness: 0.08,
  });

  // دائرة ضوء الشعلة على الأرض
  const groundLightPool = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 22),
    new THREE.MeshBasicMaterial({
      map: textures?.glowDot || null,
      color: 0xffca63,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  groundLightPool.rotation.x = -Math.PI / 2;
  groundLightPool.position.y = 0.03;
  groundLightPool.visible = Boolean(withTorch);
  root.add(groundLightPool);

  // ظل تلامسي ناعم أسفل القدمين
  const shadowCircle = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({
      color: 0x3b2a14,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  shadowCircle.rotation.x = -Math.PI / 2;
  shadowCircle.position.y = 0.025;
  root.add(shadowCircle);

  // ==================== محور الحوض والجسم ====================
  const STAND_HIP_Y = 0.9;
  const pelvis = new THREE.Group();
  pelvis.position.y = STAND_HIP_Y;
  bodyScaleWrap.add(pelvis);

  const hipMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isMale ? 0.156 : 0.145, isMale ? 0.15 : 0.175, 0.18, 14),
    hasSkirt ? outfitMat : trousersMat
  );
  hipMesh.scale.set(isMale ? 1.14 : 1.1, 1, 0.8);
  pelvis.add(hipMesh);

  // الجذع / الصدر
  const torso = new THREE.Group();
  torso.position.y = 0.09;
  pelvis.add(torso);

  const waistMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isMale ? 0.182 : 0.16, isMale ? 0.152 : 0.135, 0.22, 14),
    isAsmaaCasual && !isMale ? accentMat : outfitMat
  );
  waistMesh.scale.set(isMale ? 1.12 : 1.08, 1, 0.78);
  waistMesh.position.y = 0.11;
  torso.add(waistMesh);

  const chestMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isMale ? 0.218 : isElderly ? 0.182 : 0.172,
      isMale ? 0.18 : 0.158,
      0.28,
      14
    ),
    outfitMat
  );
  chestMesh.scale.set(isMale ? 1.18 : 1.12, 1, 0.82);
  chestMesh.position.y = 0.34;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // تفاصيل خاصة بكل شخصية في الجذع
  if (isMale) {
    if (outfitStyle === 'classic_jacket') {
      // فتحة قميص داخلي وياقتي جاكيت
      const shirtStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.03), scarfMat);
      shirtStrip.position.set(0, 0.28, 0.145);
      torso.add(shirtStrip);
      const lapelGeo = new THREE.BoxGeometry(0.055, 0.26, 0.025);
      for (const s of [-1, 1]) {
        const lapel = new THREE.Mesh(lapelGeo, accentMat);
        lapel.position.set(s * 0.072, 0.32, 0.152);
        lapel.rotation.z = s * -0.18;
        torso.add(lapel);
      }
    } else {
      // أزرار قميص كاجوال
      const btnGeo = new THREE.SphereGeometry(0.012, 6, 5);
      for (let i = 0; i < 3; i++) {
        const btn = new THREE.Mesh(btnGeo, goldMat);
        btn.position.set(0, 0.18 + i * 0.1, 0.152);
        torso.add(btn);
      }
    }
  } else if (isAsmaaCasual) {
    // جاكيت قصير مفتوح فوق تيشيرت عاجي شيك
    const innerTee = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.4, 0.028), scarfMat);
    innerTee.position.set(0, 0.26, 0.14);
    torso.add(innerTee);
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.015, 6, 18), goldMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.04;
    torso.add(hemTrim);
  } else if (isElderly) {
    // شال دافئ حول الأكتاف والصدر
    const shawl = new THREE.Mesh(
      new THREE.TorusGeometry(0.195, 0.042, 8, 20),
      scarfMat
    );
    shawl.rotation.x = Math.PI / 2;
    shawl.scale.set(1.14, 0.9, 1);
    shawl.position.y = 0.42;
    torso.add(shawl);

    const shawlFront = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.03), scarfMat);
    shawlFront.position.set(0, 0.29, 0.15);
    torso.add(shawlFront);
  }

  // حزام / وشاح خصر
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.152, 0.022, 8, 20),
    isAsmaaGown ? accentMat : goldMat
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(isMale ? 1.09 : 1.05, 0.78, 1);
  belt.position.y = 0.04;
  torso.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.042, 0.024), goldMat);
  buckle.position.set(0, 0.04, 0.13);
  torso.add(buckle);

  // تنورة طويلة/منفوشة (لأسماء بالفستان، البنت، والجدة)
  let royalSkirt = null;
  if (hasSkirt) {
    const bottomR = isAsmaaGown ? 0.36 : isElderly ? 0.28 : 0.29;
    const skirtH = isAsmaaGown ? 0.6 : isElderly ? 0.66 : 0.56;
    royalSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, bottomR, skirtH, 20, 1, false),
      outfitMat
    );
    royalSkirt.scale.set(1.06, 1, 0.92);
    royalSkirt.position.y = -(skirtH * 0.48);
    royalSkirt.castShadow = true;
    pelvis.add(royalSkirt);

    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(bottomR - 0.005, isAsmaaGown ? 0.018 : 0.012, 6, 24),
      isAsmaaGown ? goldMat : accentMat
    );
    skirtTrim.rotation.x = Math.PI / 2;
    skirtTrim.scale.set(1.06, 0.92, 1);
    skirtTrim.position.y = -skirtH + 0.02;
    pelvis.add(skirtTrim);

    // تفاصيل لامعة خفيفة على فستان السهرة لأسماء
    if (isAsmaaGown) {
      const gemGeo = new THREE.OctahedronGeometry(0.018, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const gem = new THREE.Mesh(gemGeo, goldMat);
        gem.position.set(Math.sin(a) * 0.26, -0.28, Math.cos(a) * 0.22);
        pelvis.add(gem);
      }
    }
  }

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.088, 0.018, 8, 18),
    isAsmaa ? goldMat : accentMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.485;
  torso.add(collar);

  // ==================== الرقبة والرأس والملامح ====================
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.5;
  torso.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 8), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  head.scale.set(0.95, 1.08, 0.98);
  head.position.y = 0.19;
  head.castShadow = true;
  headPivot.add(head);

  if (!hasHijab) {
    const earGeo = new THREE.SphereGeometry(0.026, 6, 5);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.135, 0.185, -0.01);
      headPivot.add(ear);
    }
  }

  // الشعر أو الحجاب أو الطرحة
  if (hasHijab) {
    // حجاب/طرحة أنيقة تلف الرأس والرقبة والكتفين
    const wrapMat = isElderly ? scarfMat : accentMat;
    const hijabCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72),
      wrapMat
    );
    hijabCap.scale.set(1.0, 1.1, 1.06);
    hijabCap.position.set(0, 0.195, -0.018);
    headPivot.add(hijabCap);

    const hijabBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.142, 0.175, 0.34, 12),
      wrapMat
    );
    hijabBack.scale.set(1.02, 1, 0.72);
    hijabBack.position.set(0, 0.06, -0.072);
    headPivot.add(hijabBack);

    const neckDrape = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.036, 8, 16),
      wrapMat
    );
    neckDrape.rotation.x = Math.PI / 2;
    neckDrape.position.set(0, 0.06, 0.01);
    headPivot.add(neckDrape);
  } else {
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairTop.scale.set(0.98, 1.08, 1.02);
    hairTop.position.set(0, 0.2, -0.012);
    headPivot.add(hairTop);

    if (isAsmaa || isFemale) {
      const hairBack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.145, 0.34, 10),
        hairMat
      );
      hairBack.scale.set(1.06, 1, 0.55);
      hairBack.position.set(0, 0.05, -0.105);
      headPivot.add(hairBack);
    } else if (isElderly) {
      // كعكة شعر فضي ملموم للجدة
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), hairMat);
      bun.position.set(0, 0.23, -0.155);
      headPivot.add(bun);
    } else {
      // شعر شاب مصفّف بمقدمة بسيطة
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.138, 10, 8), hairMat);
      hairBack.scale.set(0.95, 0.85, 0.72);
      hairBack.position.set(0, 0.17, -0.065);
      headPivot.add(hairBack);

      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.06), hairMat);
      fringe.position.set(0, 0.295, 0.092);
      fringe.rotation.x = 0.28;
      headPivot.add(fringe);
    }
  }

  // التاج الملكي الذهبي لأسماء — يظهر دائماً فوق رأسها في الفستان والكاجوال!
  if (isAsmaa) {
    const crown = buildRoyalCrown(goldMat);
    crown.position.set(0, 0.338, 0.01);
    headPivot.add(crown);
  }

  // ملامح الوجه
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x2b1b12 });
  const scleraGeo = new THREE.SphereGeometry(0.02, 6, 5);
  const irisGeo = new THREE.SphereGeometry(0.012, 6, 5);
  const browGeo = new THREE.BoxGeometry(0.042, 0.008, 0.01);
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(side * 0.048, 0.205, 0.128);
    sclera.scale.set(1, 0.85, 0.5);
    headPivot.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(side * 0.048, 0.205, 0.138);
    headPivot.add(iris);

    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.048, 0.238, 0.134);
    brow.rotation.z = side * -0.06;
    headPivot.add(brow);
  }

  // نظارة دائرية ذهبية دافئة للست الكبيرة (الجدة)
  if (isElderly) {
    const rimGeo = new THREE.TorusGeometry(0.036, 0.0045, 6, 16);
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, goldMat);
      rim.position.set(side * 0.048, 0.205, 0.144);
      headPivot.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.005, 0.005), goldMat);
    bridge.position.set(0, 0.205, 0.144);
    headPivot.add(bridge);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), skinMat);
  nose.position.set(0, 0.178, 0.145);
  nose.scale.set(0.85, 0.9, 1.1);
  headPivot.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.006, 5, 8, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xa64e4e })
  );
  smile.position.set(0, 0.148, 0.133);
  smile.rotation.z = Math.PI;
  headPivot.add(smile);

  // ==================== الذراعان (كتف + كوع + يد) ====================
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isMale ? 0.258 : 0.218), 0.43, 0);
    torso.add(shoulder);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), outfitMat);
    shoulder.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.042, 0.27, 10),
      outfitMat
    );
    upperArm.position.y = -0.14;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    shoulder.add(elbow);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), isAsmaaGown ? skinMat : outfitMat);
    elbow.add(elbowBall);

    const foreArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.039, 0.032, 0.24, 10),
      isAsmaaGown ? skinMat : outfitMat
    );
    foreArm.position.y = -0.12;
    elbow.add(foreArm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.scale.set(0.9, 1.08, 0.72);
    hand.position.y = -0.26;
    elbow.add(hand);

    return { shoulder, elbow, hand };
  }

  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  // عصا خشبية اختيارية للجدة في اليد اليمنى
  let caneMesh = null;
  if (hasCane) {
    caneMesh = buildWoodenCane(woodMat, goldMat);
    caneMesh.position.set(0, -0.26, 0.06);
    rightArm.elbow.add(caneMesh);
  }

  // شعلة أسماء الذهبية في اليد اليمنى
  let torch = null;
  if (textures) {
    torch = buildRoyalTorch(textures.gold, textures.glowDot);
    torch.group.position.set(0, -0.26, 0.06);
    torch.group.rotation.x = 0.65;
    torch.group.visible = Boolean(withTorch);
    torch.light.visible = Boolean(withTorch);
    rightArm.elbow.add(torch.group);
  }

  // ==================== الساقان (ورك + ركبة + حذاء) ====================
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, -0.05, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.056, 0.41, 10),
      trousersMat
    );
    thigh.position.y = -0.205;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.41;
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.053, 8, 6), trousersMat);
    knee.add(kneeCap);

    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, 0.042, 0.37, 10),
      isAsmaaGown ? skinMat : trousersMat
    );
    calf.position.y = -0.185;
    knee.add(calf);

    const shoe = new THREE.Group();
    shoe.position.set(0, -0.4, 0.038);
    knee.add(shoe);

    const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.065, 0.175), shoeMat);
    shoeBody.position.y = 0.01;
    shoe.add(shoeBody);

    const shoeToe = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), shoeMat);
    shoeToe.scale.set(0.98, 0.72, 1.0);
    shoeToe.position.set(0, 0.005, 0.085);
    shoe.add(shoeToe);

    return { hip, knee, shoe };
  }

  const rightLeg = buildLeg(-1);
  const leftLeg = buildLeg(1);

  // ==================== لوحة الاسم + حلقة الكلام الحية + فقاعة الشات ====================
  const nameBadge = createNameBadgeTexture(displayName, role);
  const badgeSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: nameBadge.texture,
      transparent: true,
      depthTest: true,
    })
  );
  badgeSprite.position.y = 2.08 * heightScale;
  badgeSprite.scale.set(1.42, 0.36, 1);
  badgeSprite.visible = !hideNameBadge;
  root.add(badgeSprite);

  const speakRingTex = buildSpeakingRingTexture();
  const speakRingSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: speakRingTex,
      transparent: true,
      depthTest: false,
    })
  );
  speakRingSprite.position.set(0.84, 2.08 * heightScale, 0);
  speakRingSprite.scale.set(0.32, 0.32, 1);
  speakRingSprite.visible = false;
  root.add(speakRingSprite);

  const duoPromptTex = buildDuoPromptTexture();
  const duoPromptSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: duoPromptTex,
      transparent: true,
      depthTest: false,
    })
  );
  duoPromptSprite.position.y = 2.48 * heightScale;
  duoPromptSprite.scale.set(1.32, 0.34, 1);
  duoPromptSprite.visible = false;
  root.add(duoPromptSprite);

  const bubbleCanvas = document.createElement('canvas');
  bubbleCanvas.width = 256;
  bubbleCanvas.height = 96;
  const bubbleTex = new THREE.CanvasTexture(bubbleCanvas);
  bubbleTex.colorSpace = THREE.SRGBColorSpace;
  const bubbleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthTest: false })
  );
  bubbleSprite.position.y = 2.52 * heightScale;
  bubbleSprite.scale.set(1.22, 0.46, 1);
  bubbleSprite.visible = false;
  root.add(bubbleSprite);

  let bubbleTimer = 0;

  // ==================== محرك الحركات السلسة المتزامن ====================
  let pose = 'idle'; // idle | walk | sprint | crouch | sit | prone | wave | greet | clap | cheer | heart | duo_dance | dance_shaabi | dance_pop | dance_hiphop
  let torchEnabled = Boolean(withTorch);
  let torchPower = 'strong';
  let lookTargetWorld = null;
  let animTime = 0;
  let seatTargetHeight = 0.5;
  let sitOnFloor = false;
  let currentHipY = STAND_HIP_Y;
  let isSpeaking = false;
  let duoPromptVisible = false;
  let externalDancePhaseMs = 0;
  let useExternalDancePhase = false;

  const ELDERLY_STOOP = isElderly ? 0.14 : 0;

  function setPose(nextPose, meta = {}) {
    pose = nextPose || 'idle';
    if (typeof meta.seatY === 'number') {
      seatTargetHeight = meta.seatY;
      sitOnFloor = Boolean(meta.onFloor);
    } else if (pose === 'sit') {
      sitOnFloor = Boolean(meta.onFloor);
    }
    if (typeof meta.danceElapsedMs === 'number') {
      externalDancePhaseMs = meta.danceElapsedMs;
      useExternalDancePhase = true;
    } else if (meta.useLocalPhase) {
      useExternalDancePhase = false;
    }
  }

  function setTorchEnabled(enabled) {
    torchEnabled = Boolean(enabled);
    if (torch) {
      torch.group.visible = torchEnabled;
      torch.light.visible = torchEnabled;
    }
    groundLightPool.visible = torchEnabled;
  }

  function setTorchPower(mode = 'strong') {
    torchPower = mode === 'calm' ? 'calm' : 'strong';
    if (torch) {
      torch.light.distance = torchPower === 'strong' ? 16.0 : 9.8;
      torch.halo.scale.set(
        torchPower === 'strong' ? 0.96 : 0.65,
        torchPower === 'strong' ? 0.96 : 0.65,
        1
      );
    }
    groundLightPool.scale.setScalar(torchPower === 'strong' ? 1.45 : 0.95);
  }

  function setSpeaking(flag) {
    isSpeaking = Boolean(flag);
    speakRingSprite.visible = isSpeaking && !hideNameBadge;
  }

  function setDuoPromptVisible(flag) {
    duoPromptVisible = Boolean(flag);
    duoPromptSprite.visible = duoPromptVisible && !hideNameBadge && bubbleTimer <= 0;
  }

  function setLookTarget(worldPos) {
    lookTargetWorld = worldPos || null;
  }

  function showBubble(text, durationSec = 4.5) {
    const raw = String(text || '').trim();
    if (!raw) return;
    const ctx = bubbleCanvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = 'rgba(255, 251, 240, 0.98)';
    ctx.strokeStyle = '#9f762b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 8, 236, 70, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 251, 240, 0.98)';
    ctx.beginPath();
    ctx.moveTo(116, 76);
    ctx.lineTo(128, 92);
    ctx.lineTo(140, 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const clipped = raw.length > 24 ? `${raw.slice(0, 23)}…` : raw;
    const isShortEmoji = clipped.length <= 4;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#241a10';
    ctx.font = isShortEmoji
      ? 'bold 42px "IBM Plex Sans Arabic", sans-serif'
      : clipped.length > 14
        ? 'bold 19px "IBM Plex Sans Arabic", sans-serif'
        : 'bold 23px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(clipped, 128, 44);
    bubbleTex.needsUpdate = true;
    bubbleSprite.visible = true;
    duoPromptSprite.visible = false;
    bubbleTimer = durationSec;
  }

  function dampAngle(obj, axis, target, lambda, dt) {
    obj.rotation[axis] = THREE.MathUtils.damp(obj.rotation[axis], target, lambda, dt);
  }

  function update(dt, moveSpeed = 0, danceElapsedMsOverride = null) {
    animTime += dt;

    if (bubbleTimer > 0) {
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        bubbleSprite.visible = false;
        duoPromptSprite.visible = duoPromptVisible && !hideNameBadge;
      }
    }

    if (isSpeaking && speakRingSprite.visible) {
      const s = 0.31 + Math.sin(animTime * 14) * 0.045;
      speakRingSprite.scale.set(s, s, 1);
    }

    if (torch && torchEnabled) {
      const flick = Math.sin(animTime * 14.5) * 0.08 + Math.cos(animTime * 9.3) * 0.05;
      const isStrong = torchPower === 'strong';
      const baseInt = isStrong ? 4.35 : 2.15;
      torch.flameOuter.scale.set(
        (isStrong ? 1.15 : 0.9) + flick * 0.6,
        (isStrong ? 1.2 : 0.92) + flick * 1.4,
        (isStrong ? 1.15 : 0.9) + flick * 0.6
      );
      torch.flameInner.scale.set(
        (isStrong ? 1.12 : 0.9) + flick * 0.4,
        (isStrong ? 1.15 : 0.92) + flick * 1.1,
        (isStrong ? 1.12 : 0.9) + flick * 0.4
      );
      torch.light.intensity = baseInt + flick * (isStrong ? 2.6 : 1.2);
      torch.halo.material.opacity = (isStrong ? 0.92 : 0.62) + flick * 0.35;
      groundLightPool.material.opacity = (isStrong ? 0.46 : 0.25) + flick * 0.16;
    }

    // تحديد الوضعية الفعّالة
    const isDance =
      pose === 'duo_dance' ||
      pose === 'dance_shaabi' ||
      pose === 'dance_pop' ||
      pose === 'dance_hiphop';
    const isEmote =
      pose === 'wave' ||
      pose === 'greet' ||
      pose === 'clap' ||
      pose === 'cheer' ||
      pose === 'heart';

    const activePose =
      pose === 'sit' || pose === 'prone' || pose === 'crouch'
        ? pose
        : isDance || isEmote
          ? pose
          : moveSpeed > 5.4
            ? 'sprint'
            : moveSpeed > 0.12
              ? 'walk'
              : 'idle';

    // إخفاء العصا مؤقتاً أثناء الرقص أو الانبطاح لمنع التداخل
    if (caneMesh) {
      caneMesh.visible = activePose !== 'prone' && !isDance && !torchEnabled;
    }

    const breath = Math.sin(animTime * 2.1);

    // ==================== الانبطاح / النوم (Prone) ====================
    if (activePose === 'prone') {
      pelvis.rotation.x = THREE.MathUtils.damp(pelvis.rotation.x, -Math.PI / 2, 10, dt);
      pelvis.rotation.z = THREE.MathUtils.damp(pelvis.rotation.z, 0, 10, dt);
      currentHipY = THREE.MathUtils.damp(currentHipY, 0.16, 10, dt);
      pelvis.position.y = currentHipY;

      dampAngle(torso, 'x', 0.08 + breath * 0.02, 8, dt);
      dampAngle(torso, 'y', 0, 8, dt);
      dampAngle(headPivot, 'x', 0.65, 8, dt);
      dampAngle(headPivot, 'y', Math.sin(animTime * 0.8) * 0.12, 6, dt);

      dampAngle(rightLeg.hip, 'x', 0.05, 8, dt);
      dampAngle(leftLeg.hip, 'x', 0.05, 8, dt);
      dampAngle(rightLeg.knee, 'x', moveSpeed > 0.08 ? Math.sin(animTime * 6) * 0.25 + 0.2 : 0.1, 8, dt);
      dampAngle(leftLeg.knee, 'x', moveSpeed > 0.08 ? -Math.sin(animTime * 6) * 0.25 + 0.2 : 0.1, 8, dt);
      dampAngle(rightLeg.hip, 'z', -0.06, 8, dt);
      dampAngle(leftLeg.hip, 'z', 0.06, 8, dt);

      dampAngle(rightArm.shoulder, 'x', -1.25 + (moveSpeed > 0.08 ? Math.sin(animTime * 6) * 0.22 : 0), 8, dt);
      dampAngle(leftArm.shoulder, 'x', -1.25 - (moveSpeed > 0.08 ? Math.sin(animTime * 6) * 0.22 : 0), 8, dt);
      dampAngle(rightArm.shoulder, 'z', -0.35, 8, dt);
      dampAngle(leftArm.shoulder, 'z', 0.35, 8, dt);
      dampAngle(rightArm.elbow, 'x', -0.8, 8, dt);
      dampAngle(leftArm.elbow, 'x', -0.8, 8, dt);

      if (royalSkirt) {
        royalSkirt.scale.y = THREE.MathUtils.damp(royalSkirt.scale.y, 0.85, 8, dt);
        royalSkirt.position.y = THREE.MathUtils.damp(royalSkirt.position.y, -0.22, 8, dt);
      }
      badgeSprite.position.y = THREE.MathUtils.damp(badgeSprite.position.y, 1.05 * heightScale, 8, dt);
      bubbleSprite.position.y = badgeSprite.position.y + 0.44 * heightScale;
      return;
    }

    // إعادة دوران الحوض للوضع العمودي لبقية الوضعيات
    pelvis.rotation.x = THREE.MathUtils.damp(pelvis.rotation.x, 0, 10, dt);
    pelvis.rotation.z = THREE.MathUtils.damp(pelvis.rotation.z, 0, 10, dt);

    const targetBadgeY =
      activePose === 'crouch'
        ? 1.56 * heightScale
        : activePose === 'sit'
          ? (sitOnFloor ? 1.42 : 1.72) * heightScale
          : 2.08 * heightScale;
    badgeSprite.position.y = THREE.MathUtils.damp(badgeSprite.position.y, targetBadgeY, 8, dt);
    speakRingSprite.position.y = badgeSprite.position.y;
    bubbleSprite.position.y = badgeSprite.position.y + 0.44 * heightScale;
    duoPromptSprite.position.y = badgeSprite.position.y + 0.4 * heightScale;

    // ==================== الجلوس (Sit: كرسي أو أرض) ====================
    if (activePose === 'sit') {
      const targetHipY = sitOnFloor ? 0.17 : seatTargetHeight + 0.095;
      currentHipY = THREE.MathUtils.damp(currentHipY, targetHipY, 10, dt);
      pelvis.position.y = currentHipY;

      if (sitOnFloor) {
        dampAngle(rightLeg.hip, 'x', -1.48, 10, dt);
        dampAngle(leftLeg.hip, 'x', -1.48, 10, dt);
        dampAngle(rightLeg.hip, 'z', -0.45, 10, dt);
        dampAngle(leftLeg.hip, 'z', 0.45, 10, dt);
        dampAngle(rightLeg.knee, 'x', 1.42, 10, dt);
        dampAngle(leftLeg.knee, 'x', 1.42, 10, dt);
      } else {
        dampAngle(rightLeg.hip, 'x', -Math.PI / 2, 10, dt);
        dampAngle(leftLeg.hip, 'x', -Math.PI / 2, 10, dt);
        dampAngle(rightLeg.knee, 'x', Math.PI / 2, 10, dt);
        dampAngle(leftLeg.knee, 'x', Math.PI / 2, 10, dt);
        dampAngle(rightLeg.hip, 'z', -0.05, 8, dt);
        dampAngle(leftLeg.hip, 'z', 0.05, 8, dt);
      }

      dampAngle(torso, 'x', ELDERLY_STOOP * 0.5 + breath * 0.015, 8, dt);
      dampAngle(torso, 'y', 0, 8, dt);
      dampAngle(headPivot, 'x', 0.02 + breath * 0.02, 6, dt);

      if (torchEnabled) {
        dampAngle(rightArm.shoulder, 'x', -0.82, 8, dt);
        dampAngle(rightArm.elbow, 'x', -0.58, 8, dt);
      } else {
        dampAngle(rightArm.shoulder, 'x', -0.45, 8, dt);
        dampAngle(rightArm.elbow, 'x', -0.78, 8, dt);
      }
      dampAngle(leftArm.shoulder, 'x', -0.45, 8, dt);
      dampAngle(leftArm.elbow, 'x', -0.78, 8, dt);
      dampAngle(rightArm.shoulder, 'z', -0.08, 8, dt);
      dampAngle(leftArm.shoulder, 'z', 0.08, 8, dt);

      if (royalSkirt) {
        royalSkirt.scale.y = THREE.MathUtils.damp(royalSkirt.scale.y, sitOnFloor ? 0.3 : 0.42, 10, dt);
        royalSkirt.position.y = THREE.MathUtils.damp(royalSkirt.position.y, -0.08, 10, dt);
      }
      return;
    }

    // ==================== الانحناء / القرفصاء (PUBG Crouch) ====================
    if (activePose === 'crouch') {
      const moving = moveSpeed > 0.1;
      const phase = animTime * 6.2;
      const swing = moving ? Math.sin(phase) : 0;
      const bob = moving ? Math.abs(Math.sin(phase)) * 0.025 : breath * 0.008;

      currentHipY = THREE.MathUtils.damp(currentHipY, 0.56 + bob, 11, dt);
      pelvis.position.y = currentHipY;

      dampAngle(rightLeg.hip, 'x', -0.86 + swing * 0.36, 12, dt);
      dampAngle(leftLeg.hip, 'x', -0.86 - swing * 0.36, 12, dt);
      dampAngle(rightLeg.knee, 'x', 1.48 - Math.max(0, -swing) * 0.25, 12, dt);
      dampAngle(leftLeg.knee, 'x', 1.48 - Math.max(0, swing) * 0.25, 12, dt);
      dampAngle(rightLeg.hip, 'z', -0.1, 8, dt);
      dampAngle(leftLeg.hip, 'z', 0.1, 8, dt);

      dampAngle(torso, 'x', 0.34 + ELDERLY_STOOP * 0.5, 10, dt);
      dampAngle(torso, 'y', -swing * 0.05, 8, dt);
      dampAngle(headPivot, 'x', -0.26, 8, dt);

      dampAngle(rightArm.shoulder, 'x', torchEnabled ? -0.9 : -0.35 - swing * 0.25, 10, dt);
      dampAngle(leftArm.shoulder, 'x', -0.35 + swing * 0.25, 10, dt);
      dampAngle(rightArm.elbow, 'x', -0.58, 10, dt);
      dampAngle(leftArm.elbow, 'x', -0.58, 10, dt);
      dampAngle(rightArm.shoulder, 'z', -0.12, 8, dt);
      dampAngle(leftArm.shoulder, 'z', 0.12, 8, dt);

      if (royalSkirt) {
        royalSkirt.scale.y = THREE.MathUtils.damp(royalSkirt.scale.y, 0.62, 10, dt);
        royalSkirt.position.y = THREE.MathUtils.damp(royalSkirt.position.y, -0.16, 10, dt);
      }
      return;
    }

    if (royalSkirt) {
      royalSkirt.scale.y = THREE.MathUtils.damp(royalSkirt.scale.y, 1.0, 10, dt);
      royalSkirt.position.y = THREE.MathUtils.damp(royalSkirt.position.y, -(isAsmaaGown ? 0.29 : isElderly ? 0.32 : 0.27), 10, dt);
    }

    // ==================== الرقصات المتزامنة بالطور الزمني ====================
    if (isDance) {
      const cycleMs =
        pose === 'duo_dance'
          ? 2400
          : pose === 'dance_pop'
            ? 1400
            : pose === 'dance_hiphop'
              ? 1800
              : 1600;
      const elapsedMs =
        typeof danceElapsedMsOverride === 'number'
          ? danceElapsedMsOverride
          : useExternalDancePhase
            ? externalDancePhaseMs + animTime * 1000
            : animTime * 1000;
      const p = ((elapsedMs % cycleMs) + cycleMs) % cycleMs / cycleMs;
      const w = p * Math.PI * 2;
      const beat = Math.sin(w * 2);

      if (pose === 'dance_shaabi') {
        // رقصة شعبية احتفالية مرحة
        currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y + Math.abs(Math.sin(w * 2)) * 0.08, 14, dt);
        pelvis.position.y = currentHipY;
        pelvis.rotation.z = Math.sin(w) * 0.14;
        dampAngle(torso, 'y', Math.sin(w) * 0.32, 14, dt);
        dampAngle(torso, 'x', -0.05 + beat * 0.08, 12, dt);
        dampAngle(headPivot, 'y', -Math.sin(w) * 0.18, 12, dt);
        dampAngle(rightArm.shoulder, 'z', -2.3 + Math.sin(w * 2) * 0.45, 14, dt);
        dampAngle(leftArm.shoulder, 'z', 2.3 - Math.sin(w * 2) * 0.45, 14, dt);
        dampAngle(rightArm.shoulder, 'x', -0.35 + Math.cos(w) * 0.3, 14, dt);
        dampAngle(leftArm.shoulder, 'x', -0.35 - Math.cos(w) * 0.3, 14, dt);
        dampAngle(rightArm.elbow, 'x', -0.65, 14, dt);
        dampAngle(leftArm.elbow, 'x', -0.65, 14, dt);
        dampAngle(rightLeg.hip, 'x', Math.sin(w) * 0.28, 14, dt);
        dampAngle(leftLeg.hip, 'x', -Math.sin(w) * 0.28, 14, dt);
        dampAngle(rightLeg.knee, 'x', Math.max(0, -Math.sin(w)) * 0.45, 14, dt);
        dampAngle(leftLeg.knee, 'x', Math.max(0, Math.sin(w)) * 0.45, 14, dt);
      } else if (pose === 'dance_pop') {
        // رقصة بوب حماسية
        const hop = Math.abs(Math.sin(w * 2)) * 0.11;
        currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y + hop, 14, dt);
        pelvis.position.y = currentHipY;
        pelvis.rotation.z = Math.sin(w) * 0.09;
        dampAngle(torso, 'y', Math.sin(w) * 0.25, 14, dt);
        dampAngle(torso, 'x', 0.04, 12, dt);
        dampAngle(rightArm.shoulder, 'x', -1.8 + Math.sin(w * 2) * 0.85, 14, dt);
        dampAngle(leftArm.shoulder, 'x', -1.8 - Math.sin(w * 2) * 0.85, 14, dt);
        dampAngle(rightArm.shoulder, 'z', -0.65 - Math.cos(w) * 0.35, 14, dt);
        dampAngle(leftArm.shoulder, 'z', 0.65 + Math.cos(w) * 0.35, 14, dt);
        dampAngle(rightArm.elbow, 'x', -0.4, 14, dt);
        dampAngle(leftArm.elbow, 'x', -0.4, 14, dt);
        dampAngle(rightLeg.hip, 'z', -0.14 - Math.sin(w) * 0.14, 14, dt);
        dampAngle(leftLeg.hip, 'z', 0.14 - Math.sin(w) * 0.14, 14, dt);
        dampAngle(rightLeg.knee, 'x', 0.22 + Math.max(0, beat) * 0.2, 14, dt);
        dampAngle(leftLeg.knee, 'x', 0.22 + Math.max(0, -beat) * 0.2, 14, dt);
      } else if (pose === 'dance_hiphop') {
        // رقصة التلويح / الهيب هوب
        const groove = Math.sin(w * 2);
        currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y - 0.08 + groove * 0.075, 14, dt);
        pelvis.position.y = currentHipY;
        pelvis.rotation.z = Math.sin(w) * 0.11;
        dampAngle(torso, 'x', 0.18 + groove * 0.09, 14, dt);
        dampAngle(torso, 'y', Math.cos(w) * 0.34, 14, dt);
        dampAngle(rightArm.shoulder, 'x', -0.95 + Math.sin(w) * 0.55, 14, dt);
        dampAngle(leftArm.shoulder, 'x', -0.95 - Math.sin(w) * 0.55, 14, dt);
        dampAngle(rightArm.shoulder, 'z', -0.55 + groove * 0.5, 14, dt);
        dampAngle(leftArm.shoulder, 'z', 0.55 - groove * 0.5, 14, dt);
        dampAngle(rightArm.elbow, 'x', -1.1 + groove * 0.4, 14, dt);
        dampAngle(leftArm.elbow, 'x', -1.1 - groove * 0.4, 14, dt);
        dampAngle(rightLeg.hip, 'x', -0.25 + Math.sin(w) * 0.22, 14, dt);
        dampAngle(leftLeg.hip, 'x', -0.25 - Math.sin(w) * 0.22, 14, dt);
        dampAngle(rightLeg.knee, 'x', 0.45, 14, dt);
        dampAngle(leftLeg.knee, 'x', 0.45, 14, dt);
      } else {
        // رقصة ثنائية متناغمة (duo_dance)
        currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y + Math.abs(Math.sin(w)) * 0.055, 12, dt);
        pelvis.position.y = currentHipY;
        pelvis.rotation.z = Math.sin(w) * 0.08;
        dampAngle(torso, 'y', Math.sin(w) * 0.28, 12, dt);
        dampAngle(torso, 'x', -0.02, 10, dt);
        dampAngle(rightArm.shoulder, 'x', -1.05, 12, dt);
        dampAngle(leftArm.shoulder, 'x', -1.05, 12, dt);
        dampAngle(rightArm.shoulder, 'z', -0.35 + Math.sin(w) * 0.25, 12, dt);
        dampAngle(leftArm.shoulder, 'z', 0.35 + Math.sin(w) * 0.25, 12, dt);
        dampAngle(rightArm.elbow, 'x', -0.55, 12, dt);
        dampAngle(leftArm.elbow, 'x', -0.55, 12, dt);
        dampAngle(rightLeg.hip, 'z', -0.1 + Math.sin(w) * 0.14, 12, dt);
        dampAngle(leftLeg.hip, 'z', 0.1 + Math.sin(w) * 0.14, 12, dt);
        dampAngle(rightLeg.knee, 'x', Math.max(0, Math.sin(w)) * 0.28, 12, dt);
        dampAngle(leftLeg.knee, 'x', Math.max(0, -Math.sin(w)) * 0.28, 12, dt);
      }

      if (royalSkirt) {
        royalSkirt.rotation.z = THREE.MathUtils.damp(royalSkirt.rotation.z, Math.sin(w) * 0.12, 12, dt);
      }
      return;
    }

    if (royalSkirt) {
      royalSkirt.rotation.z = THREE.MathUtils.damp(royalSkirt.rotation.z, 0, 10, dt);
    }

    // ==================== المشي والجري (Walk / Sprint) ====================
    if (activePose === 'walk' || activePose === 'sprint') {
      const isSprint = activePose === 'sprint';
      const freq = isSprint ? 11.4 : 7.4;
      const amp = isSprint ? 0.86 : 0.56;
      const phase = animTime * freq;
      const swing = Math.sin(phase);
      const bob = Math.abs(Math.sin(phase)) * (isSprint ? 0.085 : 0.042);

      currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y + bob, 14, dt);
      pelvis.position.y = currentHipY;

      dampAngle(rightLeg.hip, 'x', swing * amp, 16, dt);
      dampAngle(leftLeg.hip, 'x', -swing * amp, 16, dt);
      dampAngle(rightLeg.knee, 'x', Math.max(0, -swing) * (isSprint ? 1.05 : 0.62), 16, dt);
      dampAngle(leftLeg.knee, 'x', Math.max(0, swing) * (isSprint ? 1.05 : 0.62), 16, dt);
      dampAngle(rightLeg.hip, 'z', 0, 10, dt);
      dampAngle(leftLeg.hip, 'z', 0, 10, dt);

      if (torchEnabled) {
        dampAngle(rightArm.shoulder, 'x', -0.95 + Math.sin(phase) * 0.08, 12, dt);
        dampAngle(rightArm.elbow, 'x', -0.52, 12, dt);
      } else {
        dampAngle(rightArm.shoulder, 'x', -swing * (isSprint ? 0.78 : 0.45), 16, dt);
        dampAngle(rightArm.elbow, 'x', -Math.max(isSprint ? 0.72 : 0.14, -swing * 0.35), 16, dt);
      }
      dampAngle(leftArm.shoulder, 'x', swing * (isSprint ? 0.78 : 0.45), 16, dt);
      dampAngle(leftArm.elbow, 'x', -Math.max(isSprint ? 0.72 : 0.14, swing * 0.35), 16, dt);
      dampAngle(rightArm.shoulder, 'z', -0.06, 10, dt);
      dampAngle(leftArm.shoulder, 'z', 0.06, 10, dt);

      dampAngle(torso, 'x', (isSprint ? 0.24 : 0.065) + ELDERLY_STOOP, 12, dt);
      dampAngle(torso, 'y', -swing * (isSprint ? 0.13 : 0.075), 12, dt);
      dampAngle(headPivot, 'x', isSprint ? -0.16 : 0, 10, dt);
      dampAngle(headPivot, 'y', swing * 0.03, 10, dt);
      return;
    }

    // ==================== الوقوف والتحيات الاجتماعية ====================
    let cheerJump = 0;
    if (activePose === 'cheer') {
      cheerJump = Math.abs(Math.sin(animTime * 8.2)) * 0.16;
    }

    currentHipY = THREE.MathUtils.damp(currentHipY, STAND_HIP_Y + breath * 0.008 + cheerJump, 10, dt);
    pelvis.position.y = currentHipY;

    dampAngle(rightLeg.hip, 'x', activePose === 'greet' ? -0.08 : 0, 10, dt);
    dampAngle(leftLeg.hip, 'x', 0, 10, dt);
    dampAngle(rightLeg.knee, 'x', activePose === 'cheer' ? cheerJump * 1.4 : 0.02, 10, dt);
    dampAngle(leftLeg.knee, 'x', activePose === 'cheer' ? cheerJump * 1.4 : 0.02, 10, dt);
    dampAngle(rightLeg.hip, 'z', 0, 10, dt);
    dampAngle(leftLeg.hip, 'z', 0, 10, dt);

    dampAngle(torso, 'x', ELDERLY_STOOP + (activePose === 'greet' ? 0.18 : breath * 0.014), 8, dt);
    dampAngle(torso, 'y', activePose === 'greet' ? 0.12 : 0, 8, dt);
    dampAngle(headPivot, 'x', breath * 0.018, 6, dt);

    if (lookTargetWorld && !isEmote) {
      const dx = lookTargetWorld.x - root.position.x;
      const dz = lookTargetWorld.z - root.position.z;
      const targetWorldYaw = Math.atan2(dx, dz);
      let bodyDiff = targetWorldYaw - root.rotation.y;
      while (bodyDiff > Math.PI) bodyDiff -= Math.PI * 2;
      while (bodyDiff < -Math.PI) bodyDiff += Math.PI * 2;
      root.rotation.y += bodyDiff * (1 - Math.exp(-3.8 * dt));
      dampAngle(headPivot, 'y', THREE.MathUtils.clamp(bodyDiff * 0.45, -0.55, 0.55), 6, dt);
    } else {
      dampAngle(headPivot, 'y', Math.sin(animTime * 0.7) * 0.05, 4, dt);
    }

    if (activePose === 'wave') {
      const waveOsc = Math.sin(animTime * 9.5) * 0.34;
      dampAngle(leftArm.shoulder, 'x', -0.18, 10, dt);
      dampAngle(leftArm.shoulder, 'z', 2.45 + waveOsc, 12, dt);
      dampAngle(leftArm.elbow, 'z', -0.45 + waveOsc * 0.35, 12, dt);
      dampAngle(leftArm.elbow, 'x', -0.22, 10, dt);
      dampAngle(rightArm.shoulder, 'x', torchEnabled ? -0.92 : -breath * 0.03, 8, dt);
      dampAngle(rightArm.shoulder, 'z', -0.08, 8, dt);
      dampAngle(rightArm.elbow, 'x', torchEnabled ? -0.5 : -0.12, 8, dt);
    } else if (activePose === 'greet') {
      // مصافحة / تحية ثنائية
      dampAngle(rightArm.shoulder, 'x', -1.12 + Math.sin(animTime * 8) * 0.14, 12, dt);
      dampAngle(rightArm.shoulder, 'z', -0.15, 10, dt);
      dampAngle(rightArm.elbow, 'x', -0.35, 10, dt);
      dampAngle(leftArm.shoulder, 'x', -0.3, 10, dt);
      dampAngle(leftArm.shoulder, 'z', 0.12, 10, dt);
      dampAngle(leftArm.elbow, 'x', -0.4, 10, dt);
    } else if (activePose === 'clap') {
      const cOsc = Math.abs(Math.sin(animTime * 11));
      dampAngle(rightArm.shoulder, 'x', -1.18, 14, dt);
      dampAngle(leftArm.shoulder, 'x', -1.18, 14, dt);
      dampAngle(rightArm.shoulder, 'z', 0.12 + cOsc * 0.28, 16, dt);
      dampAngle(leftArm.shoulder, 'z', -0.12 - cOsc * 0.28, 16, dt);
      dampAngle(rightArm.elbow, 'x', -0.78, 14, dt);
      dampAngle(leftArm.elbow, 'x', -0.78, 14, dt);
    } else if (activePose === 'cheer') {
      dampAngle(rightArm.shoulder, 'x', -0.25, 12, dt);
      dampAngle(leftArm.shoulder, 'x', -0.25, 12, dt);
      dampAngle(rightArm.shoulder, 'z', -2.5 + Math.sin(animTime * 10) * 0.18, 14, dt);
      dampAngle(leftArm.shoulder, 'z', 2.5 - Math.sin(animTime * 10) * 0.18, 14, dt);
      dampAngle(rightArm.elbow, 'x', -0.2, 12, dt);
      dampAngle(leftArm.elbow, 'x', -0.2, 12, dt);
    } else if (activePose === 'heart') {
      // ذراعان على شكل قلب فوق الرأس
      dampAngle(rightArm.shoulder, 'x', -0.15, 12, dt);
      dampAngle(leftArm.shoulder, 'x', -0.15, 12, dt);
      dampAngle(rightArm.shoulder, 'z', -2.38, 12, dt);
      dampAngle(leftArm.shoulder, 'z', 2.38, 12, dt);
      dampAngle(rightArm.elbow, 'z', -0.82, 12, dt);
      dampAngle(leftArm.elbow, 'z', 0.82, 12, dt);
      dampAngle(rightArm.elbow, 'x', -0.25, 12, dt);
      dampAngle(leftArm.elbow, 'x', -0.25, 12, dt);
    } else {
      dampAngle(leftArm.shoulder, 'x', breath * 0.03, 8, dt);
      dampAngle(leftArm.shoulder, 'z', 0.08 + breath * 0.015, 8, dt);
      dampAngle(leftArm.elbow, 'x', -0.12, 8, dt);
      dampAngle(leftArm.elbow, 'z', 0, 8, dt);
      if (torchEnabled) {
        dampAngle(rightArm.shoulder, 'x', -0.92 + breath * 0.03, 8, dt);
        dampAngle(rightArm.shoulder, 'z', -0.09, 8, dt);
        dampAngle(rightArm.elbow, 'x', -0.5 + breath * 0.02, 8, dt);
      } else {
        dampAngle(rightArm.shoulder, 'x', -breath * 0.03, 8, dt);
        dampAngle(rightArm.shoulder, 'z', -0.08 - breath * 0.015, 8, dt);
        dampAngle(rightArm.elbow, 'x', -0.12, 8, dt);
        dampAngle(rightArm.elbow, 'z', 0, 8, dt);
      }
    }
  }

  function dispose() {
    nameBadge.texture.dispose();
    speakRingTex.dispose();
    duoPromptTex.dispose();
    bubbleTex.dispose();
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
    setPose,
    getPose: () => pose,
    setTorchEnabled,
    isTorchEnabled: () => torchEnabled,
    setTorchPower,
    getTorchPower: () => torchPower,
    setSpeaking,
    setDuoPromptVisible,
    setLookTarget,
    showBubble,
    update,
    dispose,
  };
}
