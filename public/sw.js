/* Service worker do Hoje Vai — PWA instalável + shell offline.
   Estratégia (pra nunca servir versão velha pra sempre):
   - Navegação/HTML: network-first (atualiza o cache; offline cai pro shell).
   - Assets com hash do Vite (/assets/*) e ícones: cache-first (imutáveis).
   - Demais GET same-origin: stale-while-revalidate.
   - Cross-origin (Supabase): nunca cacheia — dados sempre da rede.
   Versão nova: skipWaiting + clients.claim; o main.tsx recarrega 1x
   quando o controlador troca, então a atualização entra sozinha.
   Web Push: recebe da Edge Function `enviar-push` (VAPID) e o clique
   abre/foca o app na tela da tarefa. */
const CACHE = 'hoje-vai-v5';
const SHELL = [
  '/',
  '/manifest.json',
  '/logo.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/badge-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Shell + todos os chunks do build (precache.json gerado no
      // vite.config): o app inteiro abre offline, mesmo tela nunca
      // visitada. Falha num arquivo não derruba a instalação.
      let arquivos = [...SHELL];
      try {
        const resposta = await fetch('/precache.json', { cache: 'no-store' });
        if (resposta.ok) arquivos = [...new Set([...arquivos, ...(await resposta.json())])];
      } catch { /* sem manifesto, fica só o shell */ }
      await Promise.allSettled(arquivos.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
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

// ---- Web Push ----
self.addEventListener('push', (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch { dados = { corpo: event.data && event.data.text() }; }
  const titulo = dados.titulo || 'Hoje Vai 💛';
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: dados.corpo || 'Um passo de cada vez.',
      icon: '/icon-192.png',
      badge: '/badge-192.png',
      tag: dados.tag || 'hoje-vai',
      data: { url: dados.url || '/hoje' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/hoje';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if ('focus' in janela) {
          if ('navigate' in janela) janela.navigate(url).catch(() => {});
          return janela.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// Subscription trocou (navegador renovou): tenta reassinar com a
// mesma chave; o app regrava no banco na próxima abertura/ativação.
self.addEventListener('pushsubscriptionchange', (event) => {
  const chave = event.oldSubscription && event.oldSubscription.options
    ? event.oldSubscription.options.applicationServerKey
    : null;
  if (!chave) return;
  event.waitUntil(
    self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave })
      .catch(() => {}),
  );
});
