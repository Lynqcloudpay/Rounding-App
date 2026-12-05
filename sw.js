// Service worker — caches the app for offline use on iPad, iPhone, and desktop.
// Network-first ALWAYS (fetches newest version when online, falls back to cache only when offline).
const CACHE = 'rounding-v43-hipaa-dates-learning';
const ASSETS = [
  './',
  './index.html',
  './rounding-list.html',
  './200.html',
  './phi-lexicon.js',
  './phi-engine.js',
  './sync-core.js',
  './manifest.json',
  './anthropic-sdk.mjs'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(async c => {
      for (const asset of ASSETS) {
        try {
          await c.add(asset);
        } catch (_) {}
      }
    })
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // External APIs (Anthropic, NVIDIA NIM, OpenRouter, Ollama, ntfy) are never cached
  try {
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
  } catch (_) {
    return;
  }

  // Network-First: Always fetch fresh from server when online; fall back to cache when offline
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          return res;
        }
        // If Surge returns a 404 Walrus due to cellular proxy/SNI issues, throw to fall back to cache
        throw new Error('Network returned non-200 status');
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const fallback = await caches.match('./') || await caches.match('./index.html') || await caches.match('./rounding-list.html') || await caches.match('./200.html');
        if (fallback) return fallback;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});