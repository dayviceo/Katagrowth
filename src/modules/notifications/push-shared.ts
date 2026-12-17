/**
 * notifications/push-shared - regras puras do Web Push, compartilhadas
 * entre cliente (PushSubscribe), servidor (rota /api/manager/push) e
 * testes. O service worker (public/sw.js) nao importa TS: ele repete a
 * regra de link seguro em JS puro — manter as duas em sincronia.
 *
 * Nada aqui promete entrega: "aceito pelo serviço de push" (HTTP 2xx)
 * nao prova que a notificacao apareceu no aparelho.
 */

export const PUSH_FALLBACK_LINK = "/manager/notifications";

/**
 * Link de notificacao seguro: SOMENTE caminho interno do painel
 * (/manager ou /manager/...), sem protocol-relative (//), sem barra
 * invertida, sem caracteres de controle e sem URL externa. Qualquer
 * outra coisa cai no fallback — push nunca leva para fora do app.
 */
export function safePushLink(raw: unknown): string {
  if (typeof raw !== "string") return PUSH_FALLBACK_LINK;
  let value = raw.trim();
  if (!value || value.length > 500) return PUSH_FALLBACK_LINK;
  try {
    value = decodeURIComponent(value);
  } catch {
    return PUSH_FALLBACK_LINK;
  }
  if (value.length > 500) return PUSH_FALLBACK_LINK;
  if (!value.startsWith("/") || value.startsWith("//")) return PUSH_FALLBACK_LINK;
  if (value.includes("\\") || /[\u0000-\u0020\u007f]/.test(value)) return PUSH_FALLBACK_LINK;
  const pathname = value.split(/[?#]/)[0];
  if (pathname !== "/manager" && !pathname.startsWith("/manager/")) return PUSH_FALLBACK_LINK;
  return value;
}

export interface BrowserPushSubscription {
  endpoint: string;
  p256dh: string;
  authKey: string;
}

function base64UrlByteLength(value: string): number | null {
  const normalized = value.trim().replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]+$/.test(normalized) || normalized.length % 4 === 1) return null;
  const padding = (4 - (normalized.length % 4)) % 4;
  return ((normalized.length + padding) / 4) * 3 - padding;
}

/**
 * Valida a assinatura que o navegador entregou (PushSubscription.toJSON)
 * antes de gravar: endpoint https (localhost so para dev), p256dh de
 * 65 bytes e auth de 16 bytes em base64url. Retorna null se invalida —
 * o servidor nunca grava endpoint/chave fora do formato do protocolo.
 */
export function parseBrowserPushSubscription(raw: unknown): BrowserPushSubscription | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
    p256dh?: unknown;
    authKey?: unknown;
  };
  const endpoint = typeof candidate.endpoint === "string" ? candidate.endpoint.trim() : "";
  const p256dh =
    typeof candidate.keys?.p256dh === "string"
      ? candidate.keys.p256dh.trim()
      : typeof candidate.p256dh === "string"
        ? candidate.p256dh.trim()
        : "";
  const authKey =
    typeof candidate.keys?.auth === "string"
      ? candidate.keys.auth.trim()
      : typeof candidate.authKey === "string"
        ? candidate.authKey.trim()
        : "";
  if (!endpoint || endpoint.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.hostname !== "localhost") return null;
  if (base64UrlByteLength(p256dh) !== 65) return null;
  if (base64UrlByteLength(authKey) !== 16) return null;
  return { endpoint, p256dh, authKey };
}

export type PushDeviceState =
  | "unsupported"
  | "ios-install-required"
  | "denied"
  | "needs-permission"
  | "ready-to-subscribe"
  | "subscribed"
  | "stale-key";

export interface PushDeviceFacts {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  isIos: boolean;
  /** PWA instalada/aberta pela tela inicial (display-mode standalone). */
  isStandalone: boolean;
  permission: "default" | "granted" | "denied" | null;
  hasSubscription: boolean;
  subscriptionUsesCurrentKey: boolean;
}

/**
 * Estado honesto do aparelho, puro/testavel. No iPhone/iPad o Web Push
 * so existe com o PWA instalado na tela inicial (iOS 16.4+); no Safari
 * comum PushManager nem aparece — por isso o estado proprio, com
 * instrucao de instalacao, em vez de um generico "não suportado".
 */
export function classifyPushDevice(facts: PushDeviceFacts): PushDeviceState {
  if (facts.isIos && !facts.isStandalone) return "ios-install-required";
  if (!facts.hasServiceWorker || !facts.hasPushManager || !facts.hasNotification) {
    return "unsupported";
  }
  if (facts.permission === "denied") return "denied";
  if (facts.hasSubscription && !facts.subscriptionUsesCurrentKey) return "stale-key";
  if (facts.hasSubscription && facts.permission === "granted") return "subscribed";
  if (facts.permission !== "granted") return "needs-permission";
  return "ready-to-subscribe";
}

/** iPhone/iPad/iPod, incluindo iPad que se apresenta como Mac com toque. */
export function isIosUserAgent(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

export interface PushTestOutcome {
  sent: boolean;
  subscriptions: number;
  delivered: number;
  removed: number;
  reason: string;
}

/**
 * Mensagem do teste sem inventar entrega: o maximo que o servidor sabe
 * e se o servico de push aceitou (2xx). Aparecer na tela, com o app
 * fechado, so quem confirma e a pessoa olhando o aparelho.
 */
export function describePushTestOutcome(outcome: PushTestOutcome): string {
  if (outcome.delivered > 0) {
    return "O serviço de push aceitou o teste para este aparelho. Isso ainda não prova que ele apareceu: feche o app, bloqueie a tela e confira se a notificação chega.";
  }
  if (outcome.subscriptions === 0) {
    return "Este aparelho não tem assinatura registrada no servidor. Ative os avisos de novo neste aparelho e repita o teste.";
  }
  if (outcome.removed > 0 && outcome.removed >= outcome.subscriptions) {
    return "A assinatura deste aparelho estava expirada e foi removida. Ative os avisos de novo neste aparelho e repita o teste.";
  }
  return `O teste não foi aceito pelo serviço de push. ${outcome.reason}`;
}
