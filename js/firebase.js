/**
 * عالم أسماء — رحلة الـ 19
 * js/firebase.js — طبقة الاتصال الحقيقية الموحدة (Firebase Modular SDK v10.14.1 عبر CDN)
 * يعمل مجاناً 100% على باقة Spark بدون Firebase Storage نهائياً:
 *   - Google OAuth فقط (signInWithPopup + signInWithRedirect fallback + getRedirectResult)
 *   - Cloud Firestore: users/{uid}, meta/asmaaOwner, rooms/{year}/items/{uid}/photos/slot_1..3,
 *                      rooms/{year}/items/{uid}/audio/voice, visitedRooms, celebration
 *   - Realtime Database: meta/asmaaOwner, presence/{uid}, chat/global, groupDance/active,
 *                        ludo/{matchId}, voiceSignaling/, .info/connected, .info/serverTimeOffset
 */

import {
  ASMAA_CODE_LIMITS,
  ASMAA_CODE_SHA256,
  FIREBASE_CONFIG,
  FIREBASE_SDK_VERSION,
  SPARK_LIMITS,
  isFirebaseConfigured,
} from './config.js';
import { setServerTimeAnchor, setState } from './state.js';

const LOCKOUT_STORAGE_KEY = 'asmaa_code_lockout_v1';

let initialized = false;
let serverOffsetBound = false;
let connectedBound = false;
let lastRedirectError = null;
const authListeners = new Set();
const connectionListeners = new Set();

// مراجع Firebase Modular SDK الحقيقية (بدون Storage نهائياً)
let fb = {
  app: null,
  auth: null,
  db: null,
  rtdb: null,
  modules: null,
};

function isInIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function formatFirebaseAuthError(err) {
  const code = err?.code || 'unknown';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        suggestRedirect: false,
        message: `الدومين الحالي (${host}) غير مضاف في Authorized domains داخل Firebase Console → Authentication → Settings. (${code})`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        suggestRedirect: false,
        message: `مزود تسجيل الدخول بحساب Google غير مفعّل في Firebase Console → Authentication → Sign-in method. (${code})`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        suggestRedirect: true,
        message: `المتصفح حجب النافذة المنبثقة لتسجيل الدخول. اضغط «متابعة الدخول عبر إعادة التوجيه». (${code})`,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        suggestRedirect: true,
        message: `تم إغلاق نافذة تسجيل الدخول قبل إتمامها. يمكنك المحاولة مجدداً أو استخدام إعادة التوجيه. (${code})`,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        suggestRedirect: true,
        message: `البيئة الحالية لا تدعم النوافذ المنبثقة. اضغط «متابعة الدخول عبر إعادة التوجيه». (${code})`,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        suggestRedirect: false,
        message: `تم إلغاء طلب نافذة الدخول بسبب فتح طلب جديد. حاول مرة أخرى. (${code})`,
      };
    case 'auth/network-request-failed':
      return {
        code,
        suggestRedirect: false,
        message: `تعذّر الاتصال بخادم المصادقة. تأكد من اتصال الإنترنت ثم حاول مجدداً. (${code})`,
      };
    default:
      return {
        code,
        suggestRedirect: false,
        message: `تعذّر تسجيل الدخول بحساب Google: ${err?.message || 'خطأ غير معروف'} (${code})`,
      };
  }
}

export function formatFirebaseError(err, fallbackText = 'حدث خطأ في الاتصال بالسيرفر') {
  const code = err?.code || '';
  if (code === 'permission-denied' || code === 'PERMISSION_DENIED') {
    return `${fallbackText} — لا توجد صلاحية للعملية (${code}). راجع قواعد Firestore/RTDB.`;
  }
  if (code === 'unavailable') {
    return `${fallbackText} — السيرفر غير متاح حالياً (${code}).`;
  }
  return code ? `${fallbackText} (${code})` : `${fallbackText}: ${err?.message || err}`;
}

export function getLastRedirectError() {
  return lastRedirectError;
}

export function onConnectionChanged(callback) {
  connectionListeners.add(callback);
  return () => connectionListeners.delete(callback);
}

function notifyConnectionListeners(info) {
  for (const cb of connectionListeners) {
    try {
      cb(info);
    } catch (err) {
      console.error('Connection listener error:', err);
    }
  }
}

function notifyAuthListeners(user) {
  for (const cb of authListeners) {
    try {
      cb(user);
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  }
}

export function onAuthChanged(callback) {
  authListeners.add(callback);
  return () => authListeners.delete(callback);
}

/* ==========================================================================
   تطبيع الرمز السري لـ «أسماء» والتحقق منه عبر SHA-256 مع مهلة انتظار 15 ثانية
   ========================================================================== */
function convertArabicDigits(str) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return String(str || '').replace(/[٠-٩۰-۹]/g, (ch) => {
    const aIdx = arabic.indexOf(ch);
    if (aIdx >= 0) return String(aIdx);
    const pIdx = persian.indexOf(ch);
    if (pIdx >= 0) return String(pIdx);
    return ch;
  });
}

export function normalizeAsmaaCode(rawInput) {
  const ascii = convertArabicDigits(rawInput).trim();
  if (!ascii) return '';

  // إذا أُدخل بصيغة يوم/شهر/سنة مع فواصل (/ أو - أو . أو مسافة)
  const partsMatch = ascii.match(/^(\d{1,2})\s*[\/\-.\s]+\s*(\d{1,2})\s*[\/\-.\s]+\s*(\d{4})$/);
  if (partsMatch) {
    const dd = partsMatch[1].padStart(2, '0');
    const mm = partsMatch[2].padStart(2, '0');
    const yyyy = partsMatch[3];
    return `${dd}${mm}${yyyy}`;
  }

  // إزالة أي فواصل أخرى
  const digitsOnly = ascii.replace(/\D+/g, '');
  if (digitsOnly.length === 7) {
    // مثال نادر مثل 2512008 → 25012008
    return `${digitsOnly.slice(0, 2)}0${digitsOnly.slice(2)}`;
  }
  return digitsOnly;
}

async function sha256Hex(text) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('متصفحك لا يدعم التشفير الآمن SHA-256. يرجى فتح الموقع عبر HTTPS أو متصفح حديث.');
  }
  const encoded = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readLockoutState() {
  try {
    const raw = sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed?.attempts || 0),
      lockedUntilMs: Number(parsed?.lockedUntilMs || 0),
    };
  } catch {
    return { attempts: 0, lockedUntilMs: 0 };
  }
}

function writeLockoutState(next) {
  try {
    sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function getAsmaaCodeLockoutRemainingSec() {
  const st = readLockoutState();
  const remMs = st.lockedUntilMs - Date.now();
  return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
}

export async function verifyAsmaaAccessCode(rawInput) {
  const lockSec = getAsmaaCodeLockoutRemainingSec();
  if (lockSec > 0) {
    return {
      ok: false,
      locked: true,
      remainingSec: lockSec,
      message: `تم إيقاف المحاولات مؤقتاً لحماية الحساب. انتظر ${lockSec} ثانية وحاول مرة أخرى.`,
    };
  }

  const normalized = normalizeAsmaaCode(rawInput);
  if (!normalized || normalized.length < 7) {
    return {
      ok: false,
      locked: false,
      remainingSec: 0,
      message: 'اكتب رمز الدخول كاملاً بصيغة يوم/شهر/سنة (مثال: 25/1/2008).',
    };
  }

  const digest = await sha256Hex(normalized);
  if (digest === ASMAA_CODE_SHA256) {
    writeLockoutState({ attempts: 0, lockedUntilMs: 0 });
    return { ok: true, hash: digest };
  }

  const current = readLockoutState();
  const nextAttempts = current.attempts + 1;
  if (nextAttempts >= ASMAA_CODE_LIMITS.maxAttempts) {
    const lockedUntilMs = Date.now() + ASMAA_CODE_LIMITS.lockoutSeconds * 1000;
    writeLockoutState({ attempts: 0, lockedUntilMs });
    return {
      ok: false,
      locked: true,
      remainingSec: ASMAA_CODE_LIMITS.lockoutSeconds,
      message: `أدخلت الرمز بشكل خاطئ ${ASMAA_CODE_LIMITS.maxAttempts} مرات. انتظر ${ASMAA_CODE_LIMITS.lockoutSeconds} ثانية ثم أعد المحاولة.`,
    };
  }

  writeLockoutState({ attempts: nextAttempts, lockedUntilMs: 0 });
  const left = ASMAA_CODE_LIMITS.maxAttempts - nextAttempts;
  return {
    ok: false,
    locked: false,
    remainingSec: 0,
    message: `الرمز السري غير صحيح. يتبقى لك ${left} محاولات قبل الإيقاف المؤقت.`,
  };
}

/* ==========================================================================
   توثيق ملكية حساب أسماء في Firestore + RTDB (meta/asmaaOwner)
   ========================================================================== */
export async function getAsmaaOwnerUid() {
  let uid = '';
  if (fb.db && fb.modules?.fsMod) {
    try {
      const { doc, getDoc } = fb.modules.fsMod;
      const snap = await getDoc(doc(fb.db, 'meta', 'asmaaOwner'));
      if (snap.exists() && typeof snap.data()?.uid === 'string') {
        uid = snap.data().uid;
      }
    } catch (err) {
      console.warn('[Firestore] getAsmaaOwnerUid warning:', err?.code || err);
    }
  }
  if (!uid && fb.rtdb && fb.modules?.rtdbMod) {
    try {
      const { ref, get } = fb.modules.rtdbMod;
      const snap = await get(ref(fb.rtdb, 'meta/asmaaOwner'));
      const val = snap?.val?.();
      if (val && typeof val.uid === 'string') {
        uid = val.uid;
      }
    } catch (err) {
      console.warn('[RTDB] getAsmaaOwnerUid warning:', err?.code || err);
    }
  }
  if (uid) {
    setState({ asmaaOwnerUid: uid });
  }
  return uid;
}

export async function claimAsmaaOwnership(user, rawCode) {
  if (!user?.uid) throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');

  const existingOwnerUid = await getAsmaaOwnerUid();
  if (existingOwnerUid && existingOwnerUid === user.uid) {
    return { ok: true, ownerUid: user.uid, alreadyOwner: true };
  }

  const check = await verifyAsmaaAccessCode(rawCode);
  if (!check.ok) {
    return check;
  }

  if (existingOwnerUid && existingOwnerUid !== user.uid) {
    return {
      ok: false,
      alreadyClaimedByOther: true,
      message: 'تم توثيق حساب أسماء بالفعل على حساب Google آخر ولا يمكن انتحاله.',
    };
  }

  const ownerDocPayload = {
    uid: user.uid,
    displayName: String(user.displayName || 'أسماء').slice(0, 28),
    codeHash: check.hash,
    claimedAt: Date.now(),
  };

  let fsSaved = false;
  let rtdbSaved = false;
  let lastErr = null;

  if (fb.db && fb.modules?.fsMod) {
    try {
      const { doc, setDoc, serverTimestamp } = fb.modules.fsMod;
      await setDoc(doc(fb.db, 'meta', 'asmaaOwner'), {
        ...ownerDocPayload,
        claimedAt: serverTimestamp(),
      });
      fsSaved = true;
    } catch (err) {
      lastErr = err;
      console.error('[Firestore] claimAsmaaOwnership error:', err);
    }
  }

  if (fb.rtdb && fb.modules?.rtdbMod) {
    try {
      const { ref, set, serverTimestamp } = fb.modules.rtdbMod;
      await set(ref(fb.rtdb, 'meta/asmaaOwner'), {
        ...ownerDocPayload,
        claimedAt: serverTimestamp(),
      });
      rtdbSaved = true;
    } catch (err) {
      lastErr = err;
      console.error('[RTDB] claimAsmaaOwnership error:', err);
    }
  }

  if (!fsSaved && !rtdbSaved) {
    throw new Error(formatFirebaseError(lastErr || new Error('unavailable'), 'تعذّر توثيق حساب أسماء على السيرفر'));
  }

  setState({ asmaaOwnerUid: user.uid });
  return { ok: true, ownerUid: user.uid, alreadyOwner: false };
}

/* ==========================================================================
   تهيئة Firebase الحقيقية (Auth + Firestore + RTDB فقط — بدون Storage)
   ========================================================================== */
async function loadFirebaseModules() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appMod, authMod, fsMod, rtdbMod] = await Promise.all([
    import(/* @vite-ignore */ `${base}/firebase-app.js`),
    import(/* @vite-ignore */ `${base}/firebase-auth.js`),
    import(/* @vite-ignore */ `${base}/firebase-firestore.js`),
    import(/* @vite-ignore */ `${base}/firebase-database.js`),
  ]);
  return { appMod, authMod, fsMod, rtdbMod };
}

function bindRtdbConnectionMonitors() {
  if (!fb.rtdb || !fb.modules?.rtdbMod) return;
  const { ref, onValue } = fb.modules.rtdbMod;

  if (!connectedBound) {
    connectedBound = true;
    try {
      const connRef = ref(fb.rtdb, '.info/connected');
      onValue(
        connRef,
        (snap) => {
          const isConnected = snap.val() === true;
          setState({
            connectionStatus: isConnected ? 'connected' : 'connecting',
            connectionError: '',
          });
          notifyConnectionListeners({ status: isConnected ? 'connected' : 'connecting' });
        },
        (err) => {
          const msg = formatFirebaseError(err, 'تعذّر الاتصال بـ Realtime Database');
          console.error('[Firebase RTDB] .info/connected error:', err);
          setState({ connectionStatus: 'error', connectionError: msg, timeSource: 'error' });
          notifyConnectionListeners({ status: 'error', error: msg });
        }
      );
    } catch (err) {
      console.error('[Firebase RTDB] Failed to attach .info/connected:', err);
    }
  }

  if (!serverOffsetBound) {
    serverOffsetBound = true;
    try {
      const offsetRef = ref(fb.rtdb, '.info/serverTimeOffset');
      onValue(
        offsetRef,
        (snap) => {
          const offset = Number(snap.val() || 0);
          const serverNowMs = Date.now() + offset;
          setServerTimeAnchor(serverNowMs, 'rtdb', true);
        },
        (err) => {
          console.error('[Firebase RTDB] .info/serverTimeOffset error:', err);
        }
      );
    } catch (err) {
      console.error('[Firebase RTDB] Failed to attach .info/serverTimeOffset:', err);
    }
  }
}

export async function initBackend() {
  if (initialized) return 'firebase';
  initialized = true;

  if (!isFirebaseConfigured()) {
    const msg = 'إعدادات Firebase غير مكتملة في js/config.js.';
    setState({ backendMode: 'firebase', connectionStatus: 'error', connectionError: msg, timeSource: 'error', authReady: true });
    throw new Error(msg);
  }

  try {
    setState({ backendMode: 'firebase', connectionStatus: 'connecting', connectionError: '' });

    const modules = await loadFirebaseModules();
    const { appMod, authMod, fsMod, rtdbMod } = modules;

    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(FIREBASE_CONFIG);

    const auth = authMod.getAuth(app);
    const db = fsMod.getFirestore(app);
    const rtdb = rtdbMod.getDatabase(app);

    fb = { app, auth, db, rtdb, modules };

    bindRtdbConnectionMonitors();

    // معالجة عودة signInWithRedirect للموبايلات أو عند حجب النوافذ المنبثقة
    try {
      const redirectResult = await authMod.getRedirectResult(auth);
      if (redirectResult?.user) {
        lastRedirectError = null;
        setState({ authError: '' });
      }
    } catch (err) {
      console.error('[Firebase Auth] Redirect result error:', err);
      const formatted = formatFirebaseAuthError(err);
      lastRedirectError = formatted;
      setState({ authError: formatted.message });
    }

    authMod.onAuthStateChanged(
      auth,
      (fbUser) => {
        if (!fbUser) {
          notifyAuthListeners(null);
          return;
        }
        setState({ authError: '' });
        notifyAuthListeners({
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName || '',
          photoURL: fbUser.photoURL || '',
        });
      },
      (err) => {
        console.error('[Firebase Auth] onAuthStateChanged error:', err);
        const formatted = formatFirebaseAuthError(err);
        setState({ authError: formatted.message });
        notifyAuthListeners(null);
      }
    );

    return 'firebase';
  } catch (err) {
    console.error('[Firebase] Initialization failed:', err);
    const msg = formatFirebaseError(err, 'تعذّرت تهيئة Firebase');
    setState({
      backendMode: 'firebase',
      connectionStatus: 'error',
      connectionError: msg,
      timeSource: 'error',
      authReady: true,
    });
    throw err;
  }
}

/* ==========================================================================
   مزامنة توقيت السيرفر (RTDB .info/serverTimeOffset فقط — مع Fallback Firestore)
   ========================================================================== */
export async function syncServerTime() {
  if (fb.rtdb && fb.modules?.rtdbMod) {
    try {
      const { ref, get } = fb.modules.rtdbMod;
      const snap = await Promise.race([
        get(ref(fb.rtdb, '.info/serverTimeOffset')),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('RTDB serverTimeOffset timeout')), 5000)
        ),
      ]);
      const offset = Number(snap.val() || 0);
      const serverNowMs = Date.now() + offset;
      setServerTimeAnchor(serverNowMs, 'rtdb', true);
      return { source: 'rtdb', serverNowMs, offset };
    } catch (err) {
      console.warn('[Firebase] RTDB serverTimeOffset fallback to Firestore:', err);
    }
  }

  if (fb.db && fb.modules?.fsMod && fb.auth?.currentUser) {
    try {
      const { doc, setDoc, getDoc, serverTimestamp } = fb.modules.fsMod;
      const syncRef = doc(fb.db, 'timeSync', fb.auth.currentUser.uid);
      const t0 = performance.now();
      await setDoc(syncRef, { syncedAt: serverTimestamp() }, { merge: true });
      const snap = await getDoc(syncRef);
      const t1 = performance.now();
      const ts = snap.data()?.syncedAt;
      if (ts && typeof ts.toMillis === 'function') {
        const rttHalf = Math.round((t1 - t0) / 2);
        const serverNowMs = ts.toMillis() + rttHalf;
        setServerTimeAnchor(serverNowMs, 'firestore', true);
        return { source: 'firestore', serverNowMs };
      }
    } catch (err) {
      console.error('[Firebase] Firestore serverTimestamp fallback failed:', err);
    }
  }

  return { source: 'connecting', serverNowMs: Date.now() };
}

/* ==========================================================================
   المصادقة: Google OAuth فقط (Popup + Redirect Fallback)
   ========================================================================== */
export async function signInWithGoogle() {
  if (!fb.auth || !fb.modules?.authMod) {
    throw Object.assign(new Error('خدمة المصادقة غير مهيأة بعد. تأكد من اتصال الإنترنت.'), {
      code: 'auth/not-initialized',
    });
  }

  const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = fb.modules.authMod;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const cred = await signInWithPopup(fb.auth, provider);
    const fbUser = cred.user;
    setState({ authError: '' });
    syncServerTime().catch(() => {});
    return {
      uid: fbUser.uid,
      email: fbUser.email || '',
      displayName: fbUser.displayName || '',
      photoURL: fbUser.photoURL || '',
    };
  } catch (err) {
    console.error('[Firebase Auth] signInWithPopup error:', err);
    const code = err?.code || '';
    const canAutoRedirect =
      !isInIframe() &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment');

    if (canAutoRedirect) {
      await signInWithRedirect(fb.auth, provider);
      return null;
    }

    const formatted = formatFirebaseAuthError(err);
    setState({ authError: formatted.message });
    const wrapped = new Error(formatted.message);
    wrapped.code = formatted.code;
    wrapped.suggestRedirect = formatted.suggestRedirect;
    throw wrapped;
  }
}

export async function signInWithGoogleRedirect() {
  if (!fb.auth || !fb.modules?.authMod) {
    throw Object.assign(new Error('خدمة المصادقة غير مهيأة بعد.'), {
      code: 'auth/not-initialized',
    });
  }
  const { GoogleAuthProvider, signInWithRedirect } = fb.modules.authMod;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithRedirect(fb.auth, provider);
  return null;
}

export async function signOutUser() {
  if (!fb.auth || !fb.modules?.authMod) return;
  await fb.modules.authMod.signOut(fb.auth);
}

/* ==========================================================================
   ملفات المستخدمين والشخصيات 3D (users/{uid})
   ========================================================================== */
export async function getUserProfile(uid) {
  if (!uid || !fb.db || !fb.modules?.fsMod) return null;
  const { doc, getDoc } = fb.modules.fsMod;
  try {
    const snap = await getDoc(doc(fb.db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    return {
      ...data,
      uid,
      role: data.role === 'asmaa' ? 'asmaa' : 'visitor',
      characterType: data.characterType || (data.role === 'asmaa' ? 'asmaa' : 'male'),
      outfitStyle:
        data.outfitStyle ||
        (data.role === 'asmaa' ? 'asmaa_gown' : 'classic_jacket'),
      avatarStyle: data.avatarStyle || data.outfitStyle || 'classic_jacket',
      avatarColor: data.avatarColor || (data.role === 'asmaa' ? '#e8cfa0' : '#2c7a7b'),
    };
  } catch (err) {
    console.error('[Firestore] getUserProfile error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّرت قراءة ملف المستخدم'));
  }
}

export async function saveUserProfile(user, profileInput) {
  if (!user?.uid) throw new Error('يجب تسجيل الدخول بحساب Google أولاً.');
  if (!fb.db || !fb.modules?.fsMod) throw new Error('خدمة Firestore غير متاحة حالياً.');

  const cleanName = String(profileInput.displayName || '').trim().slice(0, 28);
  if (!cleanName) throw new Error('يرجى إدخال اسم العرض.');

  // التحقق من عدم انتحال دور أسماء إلا إذا كان هذا الـ uid هو الموثق في meta/asmaaOwner
  let requestedRole = profileInput.role === 'asmaa' ? 'asmaa' : 'visitor';
  if (requestedRole === 'asmaa') {
    const ownerUid = await getAsmaaOwnerUid();
    if (!ownerUid || ownerUid !== user.uid) {
      throw new Error('لا يمكن تفعيل دور أسماء إلا بعد التحقق من الرمز السري وتوثيقه.');
    }
  }

  const characterType =
    requestedRole === 'asmaa'
      ? 'asmaa'
      : ['male', 'female', 'elderly_female'].includes(profileInput.characterType)
        ? profileInput.characterType
        : 'male';

  const outfitStyle =
    requestedRole === 'asmaa'
      ? profileInput.outfitStyle === 'asmaa_casual'
        ? 'asmaa_casual'
        : 'asmaa_gown'
      : String(profileInput.outfitStyle || 'classic_jacket').slice(0, 32);

  const safeAvatarPhoto =
    typeof profileInput.avatarPhoto === 'string' && profileInput.avatarPhoto.length <= 120000
      ? profileInput.avatarPhoto
      : '';

  const payload = {
    uid: user.uid,
    email: user.email || '',
    displayName: cleanName,
    role: requestedRole,
    characterType,
    outfitStyle,
    avatarStyle: String(profileInput.avatarStyle || outfitStyle).slice(0, 32),
    avatarColor: String(profileInput.avatarColor || '#d4b477').slice(0, 16),
    avatarPhoto: safeAvatarPhoto,
    onboardingDone: true,
    updatedAt: Date.now(),
  };

  const { doc, setDoc, serverTimestamp } = fb.modules.fsMod;
  try {
    await setDoc(
      doc(fb.db, 'users', user.uid),
      {
        ...payload,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return payload;
  } catch (err) {
    console.error('[Firestore] saveUserProfile error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر حفظ بيانات الشخصية'));
  }
}

/* ==========================================================================
   ضغط الصور عبر HTML5 Canvas لتخزينها مجاناً في Cloud Firestore
   ========================================================================== */
function estimateDataUrlBytes(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.floor((base64Len * 3) / 4);
}

function encodeCanvasImage(canvas, quality) {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return { dataUrl: webp, mimeType: 'image/webp' };
    }
  } catch {
    // Fallback to JPEG below
  }
  return { dataUrl: canvas.toDataURL('image/jpeg', quality), mimeType: 'image/jpeg' };
}

export function compressImageFile(file, options = {}) {
  const maxPx = options.maxPx || SPARK_LIMITS.roomPhotoMaxPx || 720;
  const initialQuality = options.quality || SPARK_LIMITS.roomPhotoJpegQuality || 0.68;
  const targetMaxBytes = options.targetMaxBytes || SPARK_LIMITS.roomPhotoMaxBytes || 120 * 1024;

  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('الملف المختار ليس صورة صالحة.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('تعذّر معالجة الصورة.'));
      img.onload = () => {
        let curMaxPx = maxPx;
        let q = initialQuality;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        let dataUrl = '';
        for (let attempt = 0; attempt < 8; attempt++) {
          const scale = Math.min(1, curMaxPx / Math.max(img.width, img.height));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const encoded = encodeCanvasImage(canvas, q);
          dataUrl = encoded.dataUrl;
          if (!targetMaxBytes || estimateDataUrlBytes(dataUrl) <= targetMaxBytes) {
            break;
          }
          q = Math.max(0.38, q - 0.08);
          if (attempt >= 2) curMaxPx = Math.max(320, Math.round(curMaxPx * 0.82));
        }

        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذّر تحويل التسجيل الصوتي إلى Data URL.'));
    reader.readAsDataURL(blob);
  });
}

/* ==========================================================================
   غرفة الزائر الشخصية (Cloud Firestore فقط — بدون Firebase Storage نهائياً)
   - المستند الرئيسي: rooms/{year}/items/{uid}
   - الصور المضغوطة:  rooms/{year}/items/{uid}/photos/slot_1..3
   - الصوت المضغوط:   rooms/{year}/items/{uid}/audio/voice (+ أجزاء عند الحاجة)
   ========================================================================== */
function makeEmptyRoom(uid, year = 2027, ownerName = '') {
  return {
    id: `${year}_${uid}`,
    uid,
    year: Number(year),
    ownerName,
    avatarColor: '#2c7a7b',
    photos: ['', '', ''],
    photoSlots: [false, false, false],
    photoCount: 0,
    hasVoice: false,
    voiceUrl: '',
    voiceDurationSec: 0,
    voiceChunks: 0,
    letter: '',
    updatedAt: Date.now(),
  };
}

function roomDocRef(year, uid) {
  const { doc } = fb.modules.fsMod;
  return doc(fb.db, 'rooms', String(year), 'items', uid);
}

function roomPhotoDocRef(year, uid, slotOneBased) {
  const { doc } = fb.modules.fsMod;
  return doc(fb.db, 'rooms', String(year), 'items', uid, 'photos', `slot_${slotOneBased}`);
}

function roomAudioDocRef(year, uid, docId = 'voice') {
  const { doc } = fb.modules.fsMod;
  return doc(fb.db, 'rooms', String(year), 'items', uid, 'audio', docId);
}

async function fetchRoomMediaFromFirestore(year, uid, metaData = {}) {
  const { getDoc } = fb.modules.fsMod;
  const photos = ['', '', ''];
  let voiceUrl = '';

  const photoPromises = [1, 2, 3].map(async (slot) => {
    try {
      const pSnap = await getDoc(roomPhotoDocRef(year, uid, slot));
      if (pSnap.exists()) {
        const pd = pSnap.data();
        if (typeof pd?.dataUrl === 'string') {
          photos[slot - 1] = pd.dataUrl;
        }
      }
    } catch (err) {
      console.warn(`[Firestore] Photo slot_${slot} load warning:`, err);
    }
  });

  const voicePromise = (async () => {
    if (!metaData.hasVoice) return;
    try {
      const aSnap = await getDoc(roomAudioDocRef(year, uid, 'voice'));
      if (!aSnap.exists()) return;
      const ad = aSnap.data() || {};
      const totalChunks = Number(ad.totalChunks || 1);
      if (totalChunks <= 1 && typeof ad.dataUrl === 'string') {
        voiceUrl = ad.dataUrl;
      } else if (totalChunks > 1) {
        const chunkSnaps = await Promise.all(
          Array.from({ length: totalChunks }, (_, idx) =>
            getDoc(roomAudioDocRef(year, uid, `voice_chunk_${idx}`))
          )
        );
        const joined = chunkSnaps
          .map((s) => (s.exists() ? String(s.data()?.data || '') : ''))
          .join('');
        if (joined) voiceUrl = joined;
      }
    } catch (err) {
      console.warn('[Firestore] Voice audio load warning:', err);
    }
  })();

  await Promise.all([...photoPromises, voicePromise]);
  return { photos, voiceUrl };
}

export async function getVisitorRoom(year = 2027, uid, options = {}) {
  const { includeMedia = true } = options;
  if (!uid || !fb.db || !fb.modules?.fsMod) return null;

  const { getDoc } = fb.modules.fsMod;
  try {
    const snap = await getDoc(roomDocRef(year, uid));
    if (!snap.exists()) return makeEmptyRoom(uid, year);
    const d = snap.data() || {};
    const base = {
      ...makeEmptyRoom(uid, year, d.ownerName || ''),
      ...d,
      year: Number(year),
      uid,
      photoSlots: Array.isArray(d.photoSlots)
        ? [Boolean(d.photoSlots[0]), Boolean(d.photoSlots[1]), Boolean(d.photoSlots[2])]
        : [false, false, false],
      photos: Array.isArray(d.photos)
        ? [d.photos[0] || '', d.photos[1] || '', d.photos[2] || '']
        : ['', '', ''],
      hasVoice: Boolean(d.hasVoice || d.voiceUrl),
      voiceUrl: typeof d.voiceUrl === 'string' ? d.voiceUrl : '',
      updatedAt:
        typeof d.updatedAt?.toMillis === 'function'
          ? d.updatedAt.toMillis()
          : Number(d.updatedAt || Date.now()),
    };

    if (includeMedia) {
      const media = await fetchRoomMediaFromFirestore(year, uid, base);
      base.photos = media.photos.map((p, idx) => p || base.photos[idx] || '');
      if (media.voiceUrl) base.voiceUrl = media.voiceUrl;
      base.photoSlots = base.photos.map((p) => Boolean(p));
      base.photoCount = base.photoSlots.filter(Boolean).length;
      base.hasVoice = Boolean(base.voiceUrl);
    }

    return base;
  } catch (err) {
    console.error('[Firestore] getVisitorRoom error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر تحميل بيانات الغرفة'));
  }
}

async function persistRoomMetaDoc(user, year, metaPatch) {
  const { setDoc, serverTimestamp } = fb.modules.fsMod;
  const existingSnap = await getVisitorRoom(year, user.uid, { includeMedia: false });
  const photoSlots = Array.isArray(metaPatch.photoSlots)
    ? [Boolean(metaPatch.photoSlots[0]), Boolean(metaPatch.photoSlots[1]), Boolean(metaPatch.photoSlots[2])]
    : existingSnap.photoSlots || [false, false, false];
  const photoCount = photoSlots.filter(Boolean).length;
  const hasVoice =
    typeof metaPatch.hasVoice === 'boolean' ? metaPatch.hasVoice : Boolean(existingSnap.hasVoice);
  const voiceDurationSec =
    typeof metaPatch.voiceDurationSec === 'number'
      ? Math.min(SPARK_LIMITS.maxVoiceDurationSec, Math.round(metaPatch.voiceDurationSec))
      : Number(existingSnap.voiceDurationSec || 0);
  const voiceChunks =
    typeof metaPatch.voiceChunks === 'number'
      ? metaPatch.voiceChunks
      : Number(existingSnap.voiceChunks || 0);
  const cleanLetter =
    typeof metaPatch.letter === 'string'
      ? metaPatch.letter.trim().slice(0, 500)
      : String(existingSnap.letter || '');

  const metaDoc = {
    uid: user.uid,
    year: Number(year),
    ownerName: String(metaPatch.ownerName || existingSnap.ownerName || user.displayName || 'ضيف').slice(0, 40),
    avatarColor: String(metaPatch.avatarColor || existingSnap.avatarColor || '#2c7a7b').slice(0, 16),
    photoSlots,
    photoCount,
    hasVoice,
    voiceDurationSec,
    voiceChunks,
    letter: cleanLetter,
    updatedAt: serverTimestamp(),
  };

  await setDoc(roomDocRef(year, user.uid), metaDoc, { merge: true });
  return {
    ...existingSnap,
    ...metaDoc,
    id: `${year}_${user.uid}`,
    updatedAt: Date.now(),
  };
}

export async function saveVisitorRoomPhoto(user, year, frameIndex, file, ownerName) {
  if (!user?.uid) throw new Error('يجب تسجيل الدخول أولاً.');
  if (frameIndex < 0 || frameIndex > 2) throw new Error('رقم البرواز غير صحيح.');
  if (!fb.db || !fb.modules?.fsMod) throw new Error('خدمة Firestore غير متاحة حالياً.');

  const compressedDataUrl = await compressImageFile(file, {
    maxPx: SPARK_LIMITS.roomPhotoMaxPx,
    quality: SPARK_LIMITS.roomPhotoJpegQuality,
    targetMaxBytes: SPARK_LIMITS.roomPhotoMaxBytes,
  });

  const sizeBytes = estimateDataUrlBytes(compressedDataUrl);
  const slotOneBased = frameIndex + 1;
  const mimeMatch = compressedDataUrl.match(/^data:([^;]+);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  const { setDoc, serverTimestamp } = fb.modules.fsMod;
  try {
    await setDoc(roomPhotoDocRef(year, user.uid, slotOneBased), {
      slot: slotOneBased,
      uid: user.uid,
      year: Number(year),
      mimeType,
      sizeBytes,
      dataUrl: compressedDataUrl,
      updatedAt: serverTimestamp(),
    });

    const currentMeta = await getVisitorRoom(year, user.uid, { includeMedia: true });
    const nextSlots = [...(currentMeta.photoSlots || [false, false, false])];
    nextSlots[frameIndex] = true;
    const nextPhotos = [...(currentMeta.photos || ['', '', ''])];
    nextPhotos[frameIndex] = compressedDataUrl;

    const savedMeta = await persistRoomMetaDoc(user, year, {
      ownerName,
      photoSlots: nextSlots,
    });

    return {
      room: { ...savedMeta, photos: nextPhotos, voiceUrl: currentMeta.voiceUrl || '' },
      sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
    };
  } catch (err) {
    console.error('[Firestore] saveVisitorRoomPhoto error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر حفظ الصورة في Firestore'));
  }
}

export async function saveVisitorRoomVoice(user, year, voicePayload, ownerName) {
  if (!user?.uid) throw new Error('يجب تسجيل الدخول أولاً.');
  if (!fb.db || !fb.modules?.fsMod) throw new Error('خدمة Firestore غير متاحة حالياً.');
  const { blob, mimeType = 'audio/webm', durationSec = 0 } = voicePayload || {};
  if (!blob) throw new Error('لا يوجد تسجيل صوتي للحفظ.');

  const dataUrl = await blobToDataUrl(blob);
  const safeDuration = Math.min(SPARK_LIMITS.maxVoiceDurationSec, Math.round(durationSec));
  const maxSingleChars = SPARK_LIMITS.maxVoiceDataUrlBytes || 850 * 1024;
  const chunkChars = SPARK_LIMITS.voiceChunkChars || 650000;
  const sizeBytes = estimateDataUrlBytes(dataUrl);

  if (dataUrl.length > chunkChars * 4) {
    throw new Error('التسجيل الصوتي أكبر من الحد المسموح. يرجى تسجيل رسالة أقصر (حتى 40 ثانية).');
  }

  const { setDoc, serverTimestamp } = fb.modules.fsMod;
  try {
    let totalChunks = 1;
    if (dataUrl.length <= maxSingleChars) {
      await setDoc(roomAudioDocRef(year, user.uid, 'voice'), {
        uid: user.uid,
        year: Number(year),
        mimeType,
        durationSec: safeDuration,
        sizeBytes,
        totalChunks: 1,
        dataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      const parts = [];
      for (let i = 0; i < dataUrl.length; i += chunkChars) {
        parts.push(dataUrl.slice(i, i + chunkChars));
      }
      totalChunks = parts.length;
      await Promise.all(
        parts.map((part, idx) =>
          setDoc(roomAudioDocRef(year, user.uid, `voice_chunk_${idx}`), {
            uid: user.uid,
            year: Number(year),
            index: idx,
            data: part,
            updatedAt: serverTimestamp(),
          })
        )
      );
      await setDoc(roomAudioDocRef(year, user.uid, 'voice'), {
        uid: user.uid,
        year: Number(year),
        mimeType,
        durationSec: safeDuration,
        sizeBytes,
        totalChunks,
        dataUrl: '',
        updatedAt: serverTimestamp(),
      });
    }

    const currentFull = await getVisitorRoom(year, user.uid, { includeMedia: true });
    const savedMeta = await persistRoomMetaDoc(user, year, {
      ownerName,
      hasVoice: true,
      voiceDurationSec: safeDuration,
      voiceChunks: totalChunks,
    });

    return {
      ...savedMeta,
      photos: currentFull.photos,
      voiceUrl: dataUrl,
      voiceDurationSec: safeDuration,
    };
  } catch (err) {
    console.error('[Firestore] saveVisitorRoomVoice error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر حفظ التسجيل الصوتي في Firestore'));
  }
}

export async function saveVisitorRoomLetter(user, year, letterText, ownerName) {
  if (!user?.uid) throw new Error('يجب تسجيل الدخول أولاً.');
  if (!fb.db || !fb.modules?.fsMod) throw new Error('خدمة Firestore غير متاحة حالياً.');
  const clean = String(letterText || '').trim().slice(0, 500);

  try {
    const currentFull = await getVisitorRoom(year, user.uid, { includeMedia: true });
    const savedMeta = await persistRoomMetaDoc(user, year, {
      ownerName,
      letter: clean,
    });
    return {
      ...savedMeta,
      photos: currentFull.photos,
      voiceUrl: currentFull.voiceUrl,
    };
  } catch (err) {
    console.error('[Firestore] saveVisitorRoomLetter error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر حفظ الرسالة في Firestore'));
  }
}

/* ==========================================================================
   قائمة غرف السنة (تقرأ البيانات الخفيفة فقط — Lazy Load للوسائط)
   ========================================================================== */
export async function listRoomsByYear(year = 2027) {
  if (!fb.db || !fb.modules?.fsMod) return [];
  const { collection, getDocs } = fb.modules.fsMod;
  try {
    const snap = await getDocs(collection(fb.db, 'rooms', String(year), 'items'));
    const list = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const photoCount =
        typeof d.photoCount === 'number'
          ? d.photoCount
          : Array.isArray(d.photoSlots)
            ? d.photoSlots.filter(Boolean).length
            : Array.isArray(d.photos)
              ? d.photos.filter(Boolean).length
              : 0;
      list.push({
        uid: docSnap.id,
        year: Number(year),
        ownerName: d.ownerName || 'صديق',
        avatarColor: d.avatarColor || '#2c7a7b',
        photoCount,
        hasVoice: Boolean(d.hasVoice || d.voiceUrl),
        hasLetter: Boolean(String(d.letter || '').trim()),
        updatedAt:
          typeof d.updatedAt?.toMillis === 'function'
            ? d.updatedAt.toMillis()
            : Number(d.updatedAt || 0),
      });
    });
    return list.sort((a, b) => a.ownerName.localeCompare(b.ownerName, 'ar'));
  } catch (err) {
    console.error('[Firestore] listRoomsByYear error:', err);
    throw new Error(formatFirebaseError(err, 'تعذّر جلب قائمة غرف السنة'));
  }
}

export async function getVisitedRooms(year = 2027) {
  if (!fb.db || !fb.modules?.fsMod || !fb.auth?.currentUser) return {};
  try {
    const { doc, getDoc } = fb.modules.fsMod;
    const snap = await getDoc(doc(fb.db, 'visitedRooms', `${year}_${fb.auth.currentUser.uid}`));
    if (!snap.exists()) return {};
    return snap.data()?.rooms || {};
  } catch (err) {
    console.warn('[Firestore] getVisitedRooms note:', err?.code || err);
    return {};
  }
}

export async function markRoomVisited(year = 2027, roomUid, meta = {}) {
  if (!roomUid || !fb.db || !fb.modules?.fsMod || !fb.auth?.currentUser) {
    return { visitedMap: {}, isFirstVisit: false };
  }
  const current = await getVisitedRooms(year);
  const isFirstVisit = !current[roomUid];
  const next = {
    ...current,
    [roomUid]: {
      ownerName: meta.ownerName || current[roomUid]?.ownerName || 'صديق',
      visitedAt: current[roomUid]?.visitedAt || Date.now(),
    },
  };

  const { doc, setDoc, serverTimestamp } = fb.modules.fsMod;
  await setDoc(
    doc(fb.db, 'visitedRooms', `${year}_${fb.auth.currentUser.uid}`),
    {
      year: Number(year),
      visitorUid: fb.auth.currentUser.uid,
      rooms: next,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { visitedMap: next, isFirstVisit };
}

export async function getCelebrationState(year = 2027) {
  if (!fb.db || !fb.modules?.fsMod || !fb.auth?.currentUser) {
    return { candlesBlown: false, blownAt: 0 };
  }
  try {
    const { doc, getDoc } = fb.modules.fsMod;
    const snap = await getDoc(doc(fb.db, 'celebration', `${year}_${fb.auth.currentUser.uid}`));
    if (!snap.exists()) return { candlesBlown: false, blownAt: 0 };
    const d = snap.data() || {};
    return {
      candlesBlown: Boolean(d.candlesBlown),
      blownAt:
        typeof d.blownAt?.toMillis === 'function' ? d.blownAt.toMillis() : Number(d.blownAt || 0),
    };
  } catch (err) {
    console.warn('[Firestore] getCelebrationState note:', err?.code || err);
    return { candlesBlown: false, blownAt: 0 };
  }
}

export async function saveCandlesBlownState(year = 2027, blown = true) {
  const payload = {
    year: Number(year),
    candlesBlown: Boolean(blown),
    blownAt: Date.now(),
  };

  if (fb.db && fb.modules?.fsMod && fb.auth?.currentUser) {
    const { doc, setDoc, serverTimestamp } = fb.modules.fsMod;
    await setDoc(
      doc(fb.db, 'celebration', `${year}_${fb.auth.currentUser.uid}`),
      {
        ...payload,
        visitorUid: fb.auth.currentUser.uid,
        blownAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  return payload;
}

/**
 * مرجع داخلي لوحدات الأونلاين والشات والصوت واللودو
 */
export function getFirebaseInternals() {
  return { ...fb, mode: 'firebase' };
}
