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
/* v5 (push app fechado: link seguro, foco e reassinatura). v4: pagina sem conexao nos tokens claro/escuro. v3: purga no activate o cache
 * estático das versões anteriores, para CSS/JS de deploy antigo não
 * ficar preso numa aba de operação aberta há dias (cozinha/TV).
 * Subir esta versão a cada deploy que mude a cara do painel. */
const CACHE_VERSION = "katagrowth-v5";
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

/* ---- Web Push (app fechado) ---- */

/* Link seguro: SOMENTE caminho interno do painel (/manager...). Espelha
 * safePushLink em src/modules/notifications/push-shared.ts — payload de
 * push nunca leva para URL externa, protocol-relative ou javascript:. */
function safePushLink(raw) {
  const fallback = "/manager/notifications";
  if (typeof raw !== "string") return fallback;
  let value = raw.trim();
  if (!value || value.length > 500) return fallback;
  try {
    value = decodeURIComponent(value);
  } catch (_) {
    return fallback;
  }
  if (value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || /[\u0000-\u0020\u007f]/.test(value)) return fallback;
  const pathname = value.split(/[?#]/)[0];
  if (pathname !== "/manager" && !pathname.startsWith("/manager/")) return fallback;
  return value;
}

self.addEventListener("push", (event) => {
  let data = { title: "KataGrowth", body: "Você tem um novo aviso.", link: "/manager/notifications" };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") data = { ...data, ...parsed };
    }
  } catch (_) {
    /* payload não-JSON: usa o padrão */
  }
  const title = (typeof data.title === "string" && data.title.trim() ? data.title : "KataGrowth").slice(0, 120);
  const body = (typeof data.body === "string" ? data.body : "").slice(0, 500);
  const link = safePushLink(data.link);
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: [200, 100, 200, 100, 400],
      /* tag estavel por destino: aviso novo do mesmo tipo substitui o
       * anterior em vez de empilhar; renotify faz apitar de novo. */
      tag: `katagrowth:${link}`,
      renotify: true,
      timestamp: Date.now(),
      data: { link },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = safePushLink(event.notification.data && event.notification.data.link);
  const targetUrl = new URL(link, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const list = await clients.matchAll({ type: "window", includeUncontrolled: true });
      const sameOrigin = list.filter((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch (_) {
          return false;
        }
      });
      /* Prefere a janela ja focada/visivel; navega so se estiver em
       * outra tela, aguarda a navegacao e so entao foca. */
      const client =
        sameOrigin.find((c) => c.focused) ||
        sameOrigin.find((c) => c.visibilityState === "visible") ||
        sameOrigin[0];
      if (client) {
        if (client.url !== targetUrl && "navigate" in client) {
          try {
            await client.navigate(targetUrl);
          } catch (_) {
            /* navegacao recusada: foca a janela como esta */
          }
        }
        if ("focus" in client) return client.focus();
        return undefined;
      }
      return clients.openWindow(targetUrl);
    })(),
  );
});

/* O navegador pode rotacionar/expirar a assinatura sozinho. Reassina
 * com a mesma chave e registra no servidor com o cookie da sessao
 * (a rota deriva membro/tenant da sessao). Se a sessao tiver expirado,
 * a sincronizacao ao abrir Avisos corrige — nada e prometido aqui. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        let subscription = event.newSubscription || null;
        if (!subscription) {
          const oldOptions = event.oldSubscription && event.oldSubscription.options;
          if (!oldOptions || !oldOptions.applicationServerKey) return;
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: oldOptions.applicationServerKey,
          });
        }
        await fetch("/api/manager/push", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON() }),
        });
      } catch (_) {
        /* sem sessao/rede agora: proxima abertura de Avisos reassina */
      }
    })(),
  );
});
