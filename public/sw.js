// Service worker: بيخزّن «قشرة التطبيق» بس (ستايل وأيقونات ومانيفست وشاشة انقطاع الاتصال
// وشاشة الدخول). ممنوع تمامًا تخزين أي صفحة فيها أرقام أو أي استجابة بيانات:
// رقم قديم في داشبورد مطالبات أخطر من مفيش رقم.
//
// شاشة الدخول بتتخزن عن قصد: السيرفر المجاني بينام بعد ١٥ دقيقة، ولما ينام لازم تقدر
// تفتح شاشة الدخول من الكاش وتلاقي فيها زرار «صحّي السيرفر» اللي بيصحّيه.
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // صفحات: شبكة بس، من غير كاش للأرقام. لو الشبكة واقعة أو السيرفر نايم،
  // بنعرض شاشة الدخول من الكاش — هي اللي فيها زرار «صحّي السيرفر».
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // شاشة الدخول: بنحدّث نسختها في الكاش كل مرة تفتح من الشبكة
          if (res && res.ok && url.pathname === LOGIN_PAGE) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(LOGIN_PAGE, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(LOGIN_PAGE).then((cached) => cached || caches.match('/offline.html'))),
    );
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
