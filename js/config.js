/**
 * عالم أسماء — رحلة الـ 19
 * js/config.js — الثوابت، إعدادات Firebase الحقيقية، كتالوج الشخصيات والحركات، والتواريخ
 * ملاحظة: لا يوجد وضع محلي تجريبي ولا أدوات إدارة/معاينة — الدخول بحساب Google فقط.
 */

export const APP_META = Object.freeze({
  name: 'عالم أسماء — رحلة الـ 19',
  shortName: 'عالم أسماء',
  version: '2.0.0',
  timezoneOffset: '+02:00',
  timezoneLabel: 'توقيت القاهرة (UTC+2)',
});

/**
 * إعدادات Firebase الحقيقية (Spark Plan — بدون Firebase Storage نهائياً).
 * يستخدم المشروع: Auth + Cloud Firestore + Realtime Database فقط.
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCNJ8C0G1ginQg_iun-1MNbTQSFqDs9kKI',
  authDomain: 'asmaa-birthday-19.firebaseapp.com',
  databaseURL: 'https://asmaa-birthday-19-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'asmaa-birthday-19',
  storageBucket: 'asmaa-birthday-19.firebasestorage.app',
  messagingSenderId: '157230171095',
  appId: '1:157230171095:web:e1ceb2fd361f86b96b0192',
  measurementId: 'G-J23QLWDLF3',
};

export const FIREBASE_SDK_VERSION = '10.14.1';

/**
 * تجزئة SHA-256 للرمز السري الخاص بـ «أسماء» بعد التطبيع (DDMMYYYY).
 * لا يُخزّن الرمز كنص خام داخل الكود.
 */
export const ASMAA_CODE_SHA256 =
  'edef5f5ebb16b6ee2de3ed1ae76862a0b58d073c5143fdb3aa1bc9492deb0d02';

export const ASMAA_CODE_LIMITS = Object.freeze({
  maxAttempts: 5,
  lockoutSeconds: 15,
});

/**
 * التحقق من اكتمال مفاتيح Firebase الحقيقية
 */
export function isFirebaseConfigured() {
  const required = ['apiKey', 'databaseURL', 'authDomain', 'projectId', 'appId'];
  return required.every((key) => {
    const val = FIREBASE_CONFIG[key];
    return (
      typeof val === 'string' &&
      val.trim().length > 8 &&
      !val.includes('YOUR_') &&
      !val.includes('PLACEHOLDER')
    );
  });
}

/**
 * جدول الأبواب السبعة السنوية (كل 25 يناير الساعة 00:00 بتوقيت القاهرة +02:00).
 * ابتداءً من 26 يناير من كل سنة تتحول غرف السنة المنتهية تلقائياً إلى archived داخل منطقة الذكريات.
 */
export const YEAR_DOORS = Object.freeze(
  [
    { age: 19, year: 2027, title: 'باب الـ 19', subtitle: 'رحلة البداية الكبرى' },
    { age: 20, year: 2028, title: 'باب الـ 20', subtitle: 'عقد جديد من النور' },
    { age: 21, year: 2029, title: 'باب الـ 21', subtitle: 'حكايات تنضج بالحب' },
    { age: 22, year: 2030, title: 'باب الـ 22', subtitle: 'عام الأحلام الكبيرة' },
    { age: 23, year: 2031, title: 'باب الـ 23', subtitle: 'ذكريات تزداد بريقاً' },
    { age: 24, year: 2032, title: 'باب الـ 24', subtitle: 'نضج وإشراق متجدد' },
    { age: 25, year: 2033, title: 'باب الـ 25', subtitle: 'اليوبيل الملكي للرحلة' },
  ].map((entry) =>
    Object.freeze({
      ...entry,
      openDateLabel: `25 يناير ${entry.year}`,
      archiveDateLabel: `26 يناير ${entry.year}`,
      openAtIso: `${entry.year}-01-25T00:00:00+02:00`,
      archiveAtIso: `${entry.year}-01-26T00:00:00+02:00`,
      openAtMs: Date.parse(`${entry.year}-01-25T00:00:00+02:00`),
      archiveAtMs: Date.parse(`${entry.year}-01-26T00:00:00+02:00`),
    })
  )
);

/**
 * ألوان الملابس الاحتفالية المتناسقة
 */
export const AVATAR_COLORS = Object.freeze([
  { id: 'champagne', name: 'شمبانيا ذهبي', hex: '#d4b477' },
  { id: 'burgundy', name: 'عنابي ملكي', hex: '#8a2c3b' },
  { id: 'emerald', name: 'زمردي أنيق', hex: '#1f6b52' },
  { id: 'sapphire', name: 'كحلي ياقوتي', hex: '#2f5382' },
  { id: 'rose', name: 'وردي هادئ', hex: '#b86272' },
  { id: 'teal', name: 'فيروزي دافئ', hex: '#2c7a7b' },
  { id: 'ivory', name: 'عاجي ناعم', hex: '#e5dac3' },
  { id: 'bronze', name: 'برونزي عتيق', hex: '#8f5f34' },
]);

/**
 * أنواع الشخصيات 3D المتاحة للزوار ولأسماء
 */
export const VISITOR_CHARACTERS = Object.freeze([
  {
    id: 'male',
    label: 'شاب / راجل',
    desc: 'جاكيت أنيق وبنطلون وشعر مصفّف',
    defaultOutfit: 'classic_jacket',
    outfits: [
      { id: 'classic_jacket', label: 'جاكيت أنيق' },
      { id: 'casual_shirt', label: 'قميص كاجوال' },
    ],
  },
  {
    id: 'female',
    label: 'بنت / ست',
    desc: 'فستان محتشم أنيق مع شعر طويل أو حجاب',
    defaultOutfit: 'long_hair',
    outfits: [
      { id: 'long_hair', label: 'شعر طويل' },
      { id: 'hijab', label: 'حجاب أنيق' },
    ],
  },
  {
    id: 'elderly_female',
    label: 'ست كبيرة / جدة',
    desc: 'شال دافئ ونظارة دائرية وعصا اختيارية',
    defaultOutfit: 'silver_bun_cane',
    outfits: [
      { id: 'silver_bun_cane', label: 'شعر فضي + عصا' },
      { id: 'headscarf_cane', label: 'طرحة دافئة + عصا' },
      { id: 'headscarf', label: 'طرحة بدون عصا' },
    ],
  },
]);

export const ASMAA_OUTFITS = Object.freeze([
  {
    id: 'asmaa_gown',
    label: 'فستان سهرة احتفالي',
    desc: 'فستان ملكي منفوش بتفاصيل ذهبية — مع التاج الملكي دائماً',
    defaultColor: '#e8cfa0',
  },
  {
    id: 'asmaa_casual',
    label: 'ملابس عادية / كاجوال',
    desc: 'طقم يومي شيك ومريح — مع التاج الملكي دائماً',
    defaultColor: '#8a2c3b',
  },
]);

/**
 * كتالوج عجلة الحركات (PUBG-style Emote Wheel)
 */
export const EMOTE_TABS = Object.freeze([
  { id: 'stances', label: 'وضعيات' },
  { id: 'greetings', label: 'تحيات' },
  { id: 'dances', label: 'رقصات' },
]);

export const EMOTE_CATALOG = Object.freeze([
  // وضعيات
  { id: 'idle', tab: 'stances', label: 'وقوف', icon: '🧍', kind: 'stance' },
  { id: 'crouch', tab: 'stances', label: 'انحناء', icon: '🧎', kind: 'stance' },
  { id: 'sit', tab: 'stances', label: 'جلوس', icon: '🪑', kind: 'stance' },
  { id: 'prone', tab: 'stances', label: 'نوم / انبطاح', icon: '🛌', kind: 'stance' },
  // تحيات
  { id: 'wave', tab: 'greetings', label: 'تلويح', icon: '👋', kind: 'emote', durationMs: 3200 },
  { id: 'greet', tab: 'greetings', label: 'مصافحة / تحية', icon: '🤝', kind: 'emote', durationMs: 3200 },
  { id: 'clap', tab: 'greetings', label: 'تصفيق', icon: '👏', kind: 'emote', durationMs: 3800 },
  { id: 'cheer', tab: 'greetings', label: 'تشجيع ونطة', icon: '🙌', kind: 'emote', durationMs: 2800 },
  { id: 'heart', tab: 'greetings', label: 'قلب', icon: '❤️', kind: 'emote', durationMs: 3400 },
  // رقصات
  { id: 'duo_dance', tab: 'dances', label: 'رقصة ثنائية', icon: '🤝', kind: 'duo_dance', cycleMs: 2400 },
  { id: 'dance_shaabi', tab: 'dances', label: 'شعبية مرحة', icon: '💃', kind: 'group_dance', cycleMs: 1600 },
  { id: 'dance_pop', tab: 'dances', label: 'بوب حماسية', icon: '🕺', kind: 'group_dance', cycleMs: 1400 },
  { id: 'dance_hiphop', tab: 'dances', label: 'هيب هوب', icon: '🎉', kind: 'group_dance', cycleMs: 1800 },
]);

export function getEmoteMeta(emoteId) {
  return EMOTE_CATALOG.find((item) => item.id === emoteId) || null;
}

/**
 * قيود الأداء وباقة Firebase Spark المجانية (بدون Firebase Storage نهائياً)
 */
export const SPARK_LIMITS = Object.freeze({
  avatarMaxPx: 160,
  avatarJpegQuality: 0.72,
  roomPhotoMaxPx: 720,
  roomPhotoJpegQuality: 0.68,
  roomPhotoMaxBytes: 120 * 1024,
  maxVoiceDurationSec: 40,
  voiceBitrateBps: 20000,
  maxVoiceDataUrlBytes: 850 * 1024,
  voiceChunkChars: 650000,
});

/**
 * تسميات الأدوار والمناطق باللغة العربية
 */
export const ROLE_LABELS = Object.freeze({
  asmaa: 'أسماء — صاحبة العيد',
  visitor: 'زائر — صديق',
});

export const CHARACTER_SHORT_LABELS = Object.freeze({
  male: 'شاب',
  female: 'بنت',
  elderly_female: 'جدة',
  asmaa: 'الملكة',
});

export const ZONE_LABELS = Object.freeze({
  lobby: 'بهو الأبواب السبعة',
  memoryWing: 'منطقة الذكريات',
  visitorRoom: 'غرفة الزائر',
  friendRoom: 'غرفة الصديق',
  corridor: 'ممر الأصحاب',
  cakeClimax: 'منصة التورتة الملكية',
  hall: 'قاعة الاحتفال الملكية',
  ludo: 'طاولة اللودو',
});

/**
 * نصوص الواجهة الموحدة
 */
export const UI_TEXT = Object.freeze({
  backendFirebaseConnected: 'متصل بالسيرفر الحقيقي (Firebase Auth + Firestore + RTDB).',
  backendFirebaseConnecting: 'جاري الاتصال بسيرفر Firebase...',
  backendFirebaseError: 'تعذّر الاتصال بسيرفر Firebase — تأكد من الإنترنت وقواعد المشروع.',
  doorLocked: 'مقفل',
  doorOpen: 'مفتوح اليوم',
  doorArchived: 'منطقة الذكريات',
});

/**
 * رسالة هاشم الكبيرة في لحظة الذروة بعد نفخ الشموع
 */
export const HASHEM_BIG_MESSAGE = Object.freeze({
  eyebrow: '٢٥ يناير ٢٠٢٧ • رسالة خاصة',
  title: 'إلى أسماء الغالية — عيد ميلاد سعيد الـ 19',
  lines: [
    'يا أسماء، النهارده مش مجرد يوم عادي في السنة… ده يوم بداية فصل جديد مليان نور وفرح وأحلام كبيرة تستاهليها.',
    'كل شمعة ضوّيتيها في الممر كانت رسالة حب حقيقية من حد بيحب وجودك وبيقدّر قلبك الطيب وضحكتك.',
    'أتمنّى لك سنة 19 فيها راحة بال ما تنتهيش، ونجاح يفرحك ويفخر بيكي كل اللي حواليكي، وذكريات تفضل دايماً تلمع.',
    'والقصر ده هيفضل مفتوح لك كل سنة — من 19 لحد 25 — عشان تفتكري دايماً إنك تستاهلي كل حاجة حلوة في الدنيا.',
  ],
  signature: 'كل سنة وإنتِ بخير وسعادة دايماً — هاشم',
});

/**
 * إعدادات موسيقى عيد الميلاد في قاعة الاحتفال
 */
export const CELEBRATION_MUSIC_CONFIG = Object.freeze({
  url: '',
  defaultVolume: 0.42,
  label: 'موسيقى عيد الميلاد',
});

/**
 * إعدادات الأونلاين اللحظي المقتصد لباقة Firebase Spark المجانية
 */
export const MULTIPLAYER_CONFIG = Object.freeze({
  syncIntervalMs: 170,
  heartbeatIntervalMs: 6000,
  staleTimeoutMs: 20000,
  maxRemotePlayers: 20,
});

/**
 * خوادم STUN المجانية لنظام المايك والدردشة الصوتية WebRTC P2P
 */
export const WEBRTC_ICE_SERVERS = Object.freeze([
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]);

/**
 * رموز الإيموجي السريعة للشات واللودو
 */
export const QUICK_EMOJIS = Object.freeze(['😂', '❤️', '🔥', '👑', '🎉', '👏', '😍', '🎲']);
