/* Service worker do Hoje Vai — PWA instalável + shell offline.
   Estratégia (pra nunca servir versão velha pra sempre):
   - Navegação/HTML: network-first (atualiza o cache; offline cai pro shell).
   - Assets com hash do Vite (/assets/*) e ícones: cache-first (imutáveis).
   - Demais GET same-origin: stale-while-revalidate.
   - Cross-origin (Supabase): nunca cacheia — dados sempre da rede.
   Versão nova: skipWaiting + clients.claim; o main.tsx recarrega 1x
   quando o controlador troca, então a atualização entra sozinha.
   Web Push ainda NÃO está aqui: exige chaves VAPID + Edge Function/cron
   no Supabase pra disparar com o app fechado — Fase 2, ver README. */
const CACHE = 'hoje-vai-v2';
const SHELL = [
  '/',
  '/manifest.json',
  '/logo.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function cachear(request, response) {
  if (response && response.ok) {
    const copia = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copia));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Nunca cachear chamadas ao Supabase nem qualquer cross-origin.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Network-first: HTML sempre fresco; offline, shell cacheado.
    event.respondWith(
      fetch(request)
        .then((response) => cachear('/', response))
        .catch(() => caches.match('/')),
    );
    return;
  }

  const imutavel =
    url.pathname.startsWith('/assets/') ||
    /\.(?:png|svg|ico|woff2?)$/.test(url.pathname);

  if (imutavel) {
    // Cache-first: arquivo com hash/ícone não muda de conteúdo.
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((r) => cachear(request, r))),
    );
    return;
  }

  // Stale-while-revalidate pro resto (manifest, sw, etc.).
  event.respondWith(
    caches.match(request).then((cached) => {
      const rede = fetch(request)
        .then((r) => cachear(request, r))
        .catch(() => cached);
      return cached || rede;
    }),
  );
});
