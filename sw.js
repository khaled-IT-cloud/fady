// sw.js — Service Worker لتثبيت منصة سِرب كتطبيق هاتف (PWA)
const CACHE_NAME = 'sirb-school-v1.0.4';
const STATIC_ASSETS = [
  './styles.css',
  './legal.css',
  './legal.js',
  './app-ui.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/cairo-arabic-400-normal.woff2',
  './fonts/cairo-arabic-600-normal.woff2',
  './fonts/cairo-arabic-700-normal.woff2',
  './fonts/cairo-arabic-800-normal.woff2',
  './fonts/cairo-latin-400-normal.woff2',
  './fonts/cairo-latin-600-normal.woff2',
  './fonts/cairo-latin-700-normal.woff2',
  './fonts/cairo-latin-800-normal.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // لا نخزّن طلبات Supabase أو الـ CDN الخارجي
  if (url.origin !== self.location.origin) return;

  // Network-first لصفحات HTML وملفات JS حتى تصل التحديثات فوراً
  const isDocOrJs = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('.js');
  if (isDocOrJs) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first للخطوط والأيقونات والتنسيقات
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
