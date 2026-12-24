/* Service worker básico (PWA instalável + cache do shell).
   Web Push ainda NÃO está aqui: exige chaves VAPID + Edge Function/cron
   no Supabase pra disparar com o app fechado — Fase 2, ver README. */
const CACHE = 'rotina-a-dois-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['/', '/manifest.json'])).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Nunca cachear chamadas ao Supabase (dados sempre frescos).
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Network-first pra navegação, com fallback pro shell cacheado (offline).
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }

  // Cache-first pros assets estáticos (JS/CSS/ícones com hash do Vite).
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          const copia = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copia));
          return response;
        }),
    ),
  );
});
