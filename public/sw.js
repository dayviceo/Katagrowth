/* KataGrowth service worker — PWA instalável + Web Push.
 *
 * Regra de segurança (operação sempre com dado fresco):
 * - Cache SOMENTE de assets estáticos imutáveis: /_next/static/ (hash
 *   no nome), /icons/, /icon.svg e a página /offline.html.
 * - Navegação: network-first; sem rede, cai na página offline honesta.
 *   A resposta da navegação NUNCA é gravada em cache.
 * - NUNCA cachear: /api/, /manager, /master, /menu, /pedido, /auth,
 *   /convite, /cliente nem qualquer resposta autenticada ou HTML de
 *   rota dinâmica — essas requisições nem passam por respondWith.
 */
/* v4 (etapa 3: pagina sem conexao nos tokens claro/escuro). v3: purga no activate o cache
 * estático das versões anteriores, para CSS/JS de deploy antigo não
 * ficar preso numa aba de operação aberta há dias (cozinha/TV).
 * Subir esta versão a cada deploy que mude a cara do painel. */
const CACHE_VERSION = "katagrowth-v4";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icon.svg",
];

/* Prefixos que jamais entram em cache (dado autenticado/dinâmico). */
const NEVER_CACHE_PREFIXES = [
  "/api/",
  "/manager",
  "/master",
  "/menu",
  "/pedido",
  "/auth",
  "/convite",
  "/cliente",
];

function isNeverCache(pathname) {
  return NEVER_CACHE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );
}

function isImmutableStatic(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/icon.svg" ||
    pathname === OFFLINE_URL
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* Navegação: rede primeiro, fallback offline. Nunca grava a página. */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return offline || Response.error();
      }),
    );
    return;
  }

  /* Rota dinâmica/autenticada: fora do service worker, rede direta. */
  if (isNeverCache(url.pathname)) return;

  /* Asset estático imutável: cache-first. */
  if (isImmutableStatic(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
  /* Qualquer outra requisição: rede direta, sem cache. */
});

/* ---- Web Push (comportamento existente preservado) ---- */
self.addEventListener("push", (event) => {
  let data = { title: "KataGrowth", body: "Você tem um novo aviso.", link: "/manager/notifications" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (_) {
    /* payload não-JSON: usa o padrão */
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: [200, 100, 200, 100, 400],
      data: { link: data.link },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "/manager";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(link);
          return client.focus();
        }
      }
      return clients.openWindow(link);
    }),
  );
});
