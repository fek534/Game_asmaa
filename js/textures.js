/**
 * عالم أسماء — رحلة الـ 19
 * js/textures.js — مولّد خامات Canvas PBR إجرائية (رخام، باركيه، مخمل، ذهب، ورق جدران، لوحات أبواب وأسماء)
 * جميع الخامات مولّدة برمجياً (Zero 404 / Zero CORS) مع map + roughnessMap + bumpMap
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

function configureRepeat(tex, rx, ry, maxAniso, isColor = false) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(4, maxAniso || 1);
  return tex;
}

function makeCanvas(w = 512, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

/**
 * رخام عاجي بعروق ذهبية دافئة (map + roughnessMap + bumpMap)
 */
function buildMarbleSet(maxAniso, repeatX = 8, repeatY = 8) {
  const size = 256;
  const color = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  // قاعدة عاجية دافئة مشرقة
  const bg = color.ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#fcf7ec');
  bg.addColorStop(0.45, '#f6eedb');
  bg.addColorStop(1, '#efe2c7');
  color.ctx.fillStyle = bg;
  color.ctx.fillRect(0, 0, size, size);

  // Roughness: الرخام مصقول لكن الفواصل أخشَن قليلاً
  rough.ctx.fillStyle = '#3a3a3a'; // ~0.23
  rough.ctx.fillRect(0, 0, size, size);

  // فواصل البلاط الملكي
  const tile = size / 2;
  const drawGrid = (ctx, stroke, width) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.strokeRect(width / 2, width / 2, tile - width, tile - width);
    ctx.strokeRect(tile + width / 2, width / 2, tile - width, tile - width);
    ctx.strokeRect(width / 2, tile + width / 2, tile - width, tile - width);
    ctx.strokeRect(tile + width / 2, tile + width / 2, tile - width, tile - width);
  };
  drawGrid(color.ctx, 'rgba(186, 146, 68, 0.34)', 3.5);
  drawGrid(rough.ctx, '#999999', 4);

  // مربعات تطعيم ذهبية صغيرة عند زوايا البلاط
  const corners = [
    [0, 0], [tile, 0], [0, tile], [tile, tile],
    [size, 0], [0, size], [size, size], [tile, size], [size, tile],
  ];
  for (const [cx, cy] of corners) {
    color.ctx.save();
    color.ctx.translate(cx, cy);
    color.ctx.rotate(Math.PI / 4);
    color.ctx.fillStyle = '#d3a548';
    color.ctx.fillRect(-9, -9, 18, 18);
    color.ctx.restore();
  }

  // عروق ذهبية ورمادية ناعمة
  for (let v = 0; v < 26; v++) {
    let x = (v * 91) % size;
    let y = (v * 67) % size;
    const isGold = v % 3 === 0;
    color.ctx.beginPath();
    rough.ctx.beginPath();
    color.ctx.moveTo(x, y);
    rough.ctx.moveTo(x, y);

    color.ctx.strokeStyle = isGold
      ? 'rgba(198, 152, 62, 0.22)'
      : 'rgba(148, 130, 108, 0.14)';
    color.ctx.lineWidth = v % 4 === 0 ? 2.4 : 1.1;
    rough.ctx.strokeStyle = isGold ? '#525252' : '#4a4a4a';
    rough.ctx.lineWidth = 1.6;

    for (let s = 0; s < 9; s++) {
      x = (x + (Math.sin(v * 0.7 + s * 1.4) * 0.45 + 0.55) * 44) % size;
      y = (y + Math.cos(v * 1.1 + s * 0.9) * 32 + size) % size;
      color.ctx.lineTo(x, y);
      rough.ctx.lineTo(x, y);
    }
    color.ctx.stroke();
    rough.ctx.stroke();
  }

  const map = configureRepeat(new THREE.CanvasTexture(color.canvas), repeatX, repeatY, maxAniso, true);
  const roughnessMap = configureRepeat(new THREE.CanvasTexture(rough.canvas), repeatX, repeatY, maxAniso, false);

  return { map, roughnessMap, bumpMap: null };
}

/**
 * باركيه خشبي دافئ لغرف الأصحاب والممر (جاهز للمراحل القادمة ومستخدم بالبهو كحواف/عتبات)
 */
function buildParquetSet(maxAniso, repeatX = 5, repeatY = 5) {
  const size = 256;
  const color = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const tones = ['#9d6f44', '#8e6138', '#ad7d4f', '#96683f', '#a67649'];
  const rows = 8;
  const plankH = size / rows;
  const plankW = size / 2;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (plankW / 2);
    for (let c = -1; c <= 2; c++) {
      const px = c * plankW + offset;
      const py = r * plankH;
      const tone = tones[(r * 3 + c + 8) % tones.length];

      color.ctx.fillStyle = tone;
      color.ctx.fillRect(px, py, plankW, plankH);

      const rv = 115 + ((r * 17 + c * 29) % 35);
      rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.ctx.fillRect(px, py, plankW, plankH);

      // ألياف خشب ناعمة
      for (let g = 0; g < 6; g++) {
        const gy = py + (g + 0.5) * (plankH / 6);
        color.ctx.beginPath();
        color.ctx.moveTo(px, gy);
        color.ctx.bezierCurveTo(
          px + plankW * 0.35, gy + Math.sin(g + r) * 2.5,
          px + plankW * 0.65, gy - Math.cos(g + c) * 2.5,
          px + plankW, gy
        );
        color.ctx.strokeStyle = 'rgba(65, 38, 16, 0.16)';
        color.ctx.lineWidth = 1.2;
        color.ctx.stroke();
      }

      // فواصل الألواح
      color.ctx.strokeStyle = 'rgba(54, 31, 13, 0.42)';
      color.ctx.lineWidth = 2;
      color.ctx.strokeRect(px, py, plankW, plankH);
      rough.ctx.strokeStyle = '#d8d8d8';
      rough.ctx.lineWidth = 2;
      rough.ctx.strokeRect(px, py, plankW, plankH);
    }
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(color.canvas), repeatX, repeatY, maxAniso, true),
    roughnessMap: configureRepeat(new THREE.CanvasTexture(rough.canvas), repeatX, repeatY, maxAniso, false),
    bumpMap: null,
  };
}

/**
 * قماش مخملي عنابي أو ذهبي للسجاد والستائر والكراسي
 */
function buildVelvetSet(maxAniso, baseHex, darkHex, repeatX = 2, repeatY = 5) {
  const size = 256;
  const color = makeCanvas(size, size);

  const grad = color.ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.5, darkHex);
  grad.addColorStop(1, baseHex);
  color.ctx.fillStyle = grad;
  color.ctx.fillRect(0, 0, size, size);

  // نسيج مخملي ناعم ومتباين
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % size;
    const y = (i * 97) % size;
    const r = 1 + (i % 3);
    color.ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    color.ctx.fillRect(x, y, r, r * 2);
  }

  // حافة تطريز ذهبية خفيفة لإطلالة السجاد الملكي
  color.ctx.strokeStyle = 'rgba(229, 194, 112, 0.55)';
  color.ctx.lineWidth = 6;
  color.ctx.strokeRect(10, 0, size - 20, size);

  return {
    map: configureRepeat(new THREE.CanvasTexture(color.canvas), repeatX, repeatY, maxAniso, true),
    roughnessMap: null,
    bumpMap: null,
  };
}

/**
 * معدن ذهبي مصقول للبوابات والإطارات والثريات
 */
function buildBrushedGoldSet(maxAniso) {
  const size = 256;
  const color = makeCanvas(size, size);

  const grad = color.ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#f2d382');
  grad.addColorStop(0.5, '#d3a243');
  grad.addColorStop(1, '#c39030');
  color.ctx.fillStyle = grad;
  color.ctx.fillRect(0, 0, size, size);

  // خدوش الفرشاة الأفقية الدقيقة
  for (let y = 0; y < size; y += 2) {
    const bright = (y * 17) % 10 > 5;
    color.ctx.fillStyle = bright ? 'rgba(255,244,200,0.08)' : 'rgba(130,90,22,0.07)';
    color.ctx.fillRect(0, y, size, 1);
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(color.canvas), 2, 2, maxAniso, true),
    roughnessMap: null,
    bumpMap: null,
  };
}

/**
 * ورق جدران ملكي بنقش هندسي/دمشقي هادئ دافئ
 */
function buildRoyalWallpaperSet(maxAniso, repeatX = 8, repeatY = 2) {
  const size = 256;
  const color = makeCanvas(size, size);

  color.ctx.fillStyle = '#f8f0dc';
  color.ctx.fillRect(0, 0, size, size);

  // خطوط طولية أنيقة بنمط القصور
  for (let x = 0; x < size; x += 64) {
    color.ctx.fillStyle = 'rgba(206, 174, 108, 0.14)';
    color.ctx.fillRect(x, 0, 18, size);
  }

  // نقوش معينية ملكية متكررة
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = col * 64 + ((row % 2) * 32);
      const cy = row * 64 + 32;
      color.ctx.save();
      color.ctx.translate(cx, cy);
      color.ctx.rotate(Math.PI / 4);
      color.ctx.strokeStyle = 'rgba(186, 145, 62, 0.28)';
      color.ctx.lineWidth = 1.6;
      color.ctx.strokeRect(-14, -14, 28, 28);
      color.ctx.fillStyle = 'rgba(186, 145, 62, 0.12)';
      color.ctx.fillRect(-5, -5, 10, 10);
      color.ctx.restore();
    }
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(color.canvas), repeatX, repeatY, maxAniso, true),
    roughnessMap: null,
    bumpMap: null,
  };
}

/**
 * ميدالية البهو المركزية الذهبية «19»
 */
function buildMedallionTexture(maxAniso) {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 12, c, c, c - 10);
  grad.addColorStop(0, '#fffaf0');
  grad.addColorStop(0.62, '#f2e2bd');
  grad.addColorStop(1, '#d2a64a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c - 12, 0, Math.PI * 2);
  ctx.fill();

  const rings = [232, 210, 152, 86];
  rings.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx % 2 === 0 ? '#936619' : '#c99738';
    ctx.lineWidth = idx === 0 ? 10 : 4;
    ctx.stroke();
  });

  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(0, -148);
    ctx.lineTo(14, -46);
    ctx.lineTo(0, 0);
    ctx.lineTo(-14, -46);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#c49334' : '#e2be6e';
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#fff9ec';
  ctx.beginPath();
  ctx.arc(c, c, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#936619';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#5e3d0b';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('19', c, c + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso || 1);
  return tex;
}

/**
 * نقطة ضوء دائرية ناعمة للشعلة والغبار الاحتفالي
 */
function buildGlowDotTexture() {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 248, 214, 1)');
  g.addColorStop(0.4, 'rgba(240, 192, 92, 0.72)');
  g.addColorStop(1, 'rgba(240, 192, 92, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * رسم لوحة 3D واضحة فوق كل باب (الرقم + العنوان + الحالة + العداد التنازلي الحي)
 */
export function drawDoorSignCanvas(canvas, info) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const status = info.status || 'locked';
  const bgColor =
    status === 'open'
      ? '#164b3a'
      : status === 'archived'
        ? '#4a3113'
        : '#352315';
  const borderColor =
    status === 'open'
      ? '#75e0b4'
      : status === 'archived'
        ? '#f3cf7a'
        : '#dfb660';

  // إطار اللوحة الذهبي
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 24);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 240, 200, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(22, 22, w - 44, h - 44, 16);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // العنوان الرئيسي (باب 19 / منطقة الذكريات)
  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 58px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(info.title || 'باب', w / 2, 76);

  // شارة الحالة
  let statusLine = 'مقفل';
  let statusFill = '#ffcfcf';
  if (status === 'open') {
    statusLine = 'متاح الآن';
    statusFill = '#9df5ce';
  } else if (status === 'archived') {
    statusLine = 'ذكريات';
    statusFill = '#ffe09b';
  }
  ctx.fillStyle = statusFill;
  ctx.font = 'bold 34px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  ctx.fillText(statusLine, w / 2, 134);

  // العداد الحي أو التاريخ
  ctx.direction = info.subTextDir || 'ltr';
  ctx.fillStyle = '#f8e9c8';
  ctx.font = 'bold 30px "IBM Plex Sans Arabic", monospace, sans-serif';
  ctx.fillText(info.subText || '', w / 2, 192);
}

export function createDoorSignTexture(info) {
  // حجم مضغوط + إيقاف توليد mipmaps لمنع تجمّد GPU عند تحديث العداد الحي كل ثانية
  const { canvas } = makeCanvas(512, 256);
  drawDoorSignCanvas(canvas, info);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { canvas, texture };
}

/**
 * توليد لوحة اسم عائمة أنيقة فوق رأس الأفاتار
 */
export function createNameBadgeTexture(displayName, role = 'visitor') {
  const { canvas, ctx } = makeCanvas(384, 96);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const isAsmaa = role === 'asmaa';

  const bg = isAsmaa ? 'rgba(68, 44, 14, 0.9)' : 'rgba(255, 250, 240, 0.92)';
  const border = isAsmaa ? '#f1ca70' : '#c29136';
  const ink = isAsmaa ? '#fff7e0' : '#2e2116';

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 14, canvas.width - 28, canvas.height - 28, 34);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.font = 'bold 34px "IBM Plex Sans Arabic", Tahoma, sans-serif';
  const label = isAsmaa ? `${displayName} · ملكة اليوم` : String(displayName || 'ضيف').slice(0, 20);
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture };
}

/**
 * توليد كل خامات القصر مرة واحدة مع دالة dispose منظمة
 */
export function createPalaceTextures(maxAniso = 4) {
  const marble = buildMarbleSet(maxAniso, 10, 10);
  // إعادة استخدام نفس خريطة الرخام للأعمدة بتكرار أخف بدون توليد Canvas إضافي
  const marbleColumn = marble;
  const parquet = buildParquetSet(maxAniso, 5, 5);
  const velvetBurgundy = buildVelvetSet(maxAniso, '#8c2839', '#671a27', 1, 5);
  const velvetGold = buildVelvetSet(maxAniso, '#c89b44', '#9c7224', 2, 2);
  const gold = buildBrushedGoldSet(maxAniso);
  const wallpaper = buildRoyalWallpaperSet(maxAniso, 12, 2);
  const medallion = buildMedallionTexture(maxAniso);
  const glowDot = buildGlowDotTexture();

  function dispose() {
    const sets = [marble, parquet, velvetBurgundy, velvetGold, gold, wallpaper];
    for (const s of sets) {
      s.map?.dispose();
      s.roughnessMap?.dispose();
      s.bumpMap?.dispose();
    }
    medallion.dispose();
    glowDot.dispose();
  }

  return {
    marble,
    marbleColumn,
    parquet,
    velvetBurgundy,
    velvetGold,
    gold,
    wallpaper,
    medallion,
    glowDot,
    dispose,
  };
}
