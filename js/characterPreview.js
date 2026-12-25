/**
 * عالم أسماء — رحلة الـ 19
 * js/characterPreview.js — منصة معاينة 3D حية تدور بسلاسة داخل شاشة اختيار الشخصية
 * تُحرّر جميع موارد WebGL والهندسة والخامات (dispose) فوراً عند إغلاق الشاشة لحماية ذاكرة الموبايل.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { createHumanAvatar } from './avatar.js';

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

export function createCharacterPreviewStage(container, sharedTextures = null) {
  if (!container) return null;

  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(180, container.clientWidth || 260);
  const height = Math.max(220, container.clientHeight || 300);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(width, height);
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
  camera.position.set(0, 1.48, 3.85);
  camera.lookAt(0, 0.92, 0);

  const hemi = new THREE.HemisphereLight(0xfffaf0, 0xcab087, 1.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff0d4, 1.75);
  key.position.set(3, 5, 4);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xe4c78d, 0.85);
  rim.position.set(-3, 2.5, -3);
  scene.add(rim);

  // منصة ذهبية أنيقة تدور عليها الشخصية
  const pedestal = new THREE.Group();
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.04, 0.12, 32),
    new THREE.MeshStandardMaterial({ color: 0xf4ede0, roughness: 0.42, metalness: 0.08 })
  );
  baseDisc.position.y = -0.06;
  pedestal.add(baseDisc);

  const goldRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.96, 0.025, 10, 36),
    new THREE.MeshStandardMaterial({ color: 0xc29136, roughness: 0.25, metalness: 0.86 })
  );
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.0;
  pedestal.add(goldRim);
  scene.add(pedestal);

  let avatar = null;
  let avatarYaw = 0.28;
  let autoRotate = true;
  let dragActive = false;
  let dragPointerId = null;
  let lastX = 0;
  let disposed = false;
  let frameId = 0;
  let lastTs = performance.now();

  const onPointerDown = (e) => {
    dragActive = true;
    autoRotate = false;
    dragPointerId = e.pointerId;
    lastX = e.clientX;
    renderer.domElement.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragActive || e.pointerId !== dragPointerId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    avatarYaw += dx * 0.014;
  };
  const onPointerUp = (e) => {
    if (e.pointerId !== dragPointerId) return;
    dragActive = false;
    dragPointerId = null;
    autoRotate = true;
  };

  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerUp);

  const onResize = () => {
    if (disposed || !container) return;
    const w = Math.max(180, container.clientWidth || 260);
    const h = Math.max(220, container.clientHeight || 300);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  function setCharacter(opts = {}) {
    if (disposed) return;
    if (avatar) {
      scene.remove(avatar.root);
      avatar.dispose();
      avatar = null;
    }
    avatar = createHumanAvatar({
      displayName: opts.displayName || '',
      role: opts.role || 'visitor',
      characterType: opts.characterType || 'male',
      outfitStyle: opts.outfitStyle || 'classic_jacket',
      avatarColor: opts.avatarColor || '#d4b477',
      textures: sharedTextures,
      withTorch: false,
      hideNameBadge: true,
    });
    avatar.root.rotation.y = avatarYaw;
    avatar.setPose(opts.previewPose || 'idle');
    scene.add(avatar.root);
  }

  function setPreviewPose(nextPose) {
    avatar?.setPose(nextPose || 'idle');
  }

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (avatar) {
      if (autoRotate && !isSoftwareGl) {
        avatarYaw += dt * 0.58;
      }
      avatar.root.rotation.y = avatarYaw;
      avatar.update(dt, 0);
    }

    renderer.render(scene, camera);
    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  tick();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    renderer.domElement.removeEventListener('pointercancel', onPointerUp);
    if (avatar) {
      scene.remove(avatar.root);
      avatar.dispose();
      avatar = null;
    }
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    envTex.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { setCharacter, setPreviewPose, dispose };
}
