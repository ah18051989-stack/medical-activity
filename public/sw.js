// Service worker: بيخزّن «قشرة التطبيق» بس (ستايل وأيقونات ومانيفست وشاشة انقطاع الاتصال
// وشاشة الدخول). ممنوع تمامًا تخزين أي صفحة فيها أرقام أو أي استجابة بيانات:
// رقم قديم في داشبورد مطالبات أخطر من مفيش رقم.
//
// شاشة الدخول بتتخزن عن قصد: السيرفر المجاني بينام بعد ١٥ دقيقة، ولما ينام لازم تقدر
// تفتح شاشة الدخول من الكاش بسرعة وتلاقي فيها زرار «صحّي السيرفر» اللي بيصحّيه.
const SHELL_CACHE = 'mat-shell-v5';
const LOGIN_PAGE = '/login';
const SHELL = [
  LOGIN_PAGE,
  '/style.css',
  '/manifest.webmanifest',
  '/offline.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms, fallback) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

// صفحات: من الشبكة زي ما هي. الاستثناء الوحيد إن السيرفر نايم أو بطيء جدًا:
// بنعرض شاشة الدخول من الكاش (اللي فيها زرار صحّي السيرفر) بدل ما المتصفح يقف على الفاضي.
async function handleNavigate(request, url) {
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok && url.pathname === LOGIN_PAGE) {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then((cache) => cache.put(LOGIN_PAGE, copy)).catch(() => {});
      }
      return res;
    })
    .catch(() => null);

  const cachedLogin = await caches.match(LOGIN_PAGE);

  // شاشة الدخول نفسها: استنى الشبكة ثانيتين ونص، وبعدها اعرض نسخة الكاش فورًا
  if (url.pathname === LOGIN_PAGE && cachedLogin) {
    const raced = await withTimeout(network, 1800, null);
    return raced || cachedLogin;
  }

  // أي شاشة تانية: الشبكة الأول (الأرقام من غير كاش)، بس لو عدّت ١٠ ثواني من غير رد
  // (السيرفر نايم) بنعرض شاشة الدخول من الكاش بدل شاشة بيضاء، ولو فشلت خالص كمان.
  if (cachedLogin) {
    const raced = await withTimeout(network, 10000, null);
    return raced || cachedLogin;
  }
  return (await network) || (await caches.match('/offline.html'));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request, url));
    return;
  }

  // ملفات ثابتة: من الكاش، وبنحدّثها من الشبكة في الخلفية
  const isShell = SHELL.includes(url.pathname);
  if (isShell) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      }),
    );
  }
  // أي حاجة تانية (بيانات/تقارير) بتعدي للشبكة زي ما هي، من غير كاش
});
