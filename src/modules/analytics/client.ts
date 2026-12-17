/**
 * Analytics leve (PostHog) SEM SDK novo — OPCIONAL e honesto:
 * sem NEXT_PUBLIC_POSTHOG_KEY, nada é enviado, nenhum script externo
 * carrega e nenhum listener é instalado (comportamento atual).
 *
 * Com a chave: POST direto no /capture/ do PostHog via fetch.
 * - distinct_id anônimo aleatório guardado só na sessionStorage
 *   (some ao fechar a aba; não identifica a pessoa);
 * - sem autocapture, sem session replay, sem dado pessoal: só os
 *   eventos nomeados que o código dispara de propósito;
 * - path e mensagens de erro são sanitizados (sem query string, sem
 *   token de /pedido/<token> ou /convite/<token>, sem e-mail);
 * - falha de analytics NUNCA quebra a UX: tudo é try/catch e o envio
 *   é fire-and-forget com keepalive.
 */

const DEFAULT_HOST = "https://us.i.posthog.com";
const DISTINCT_ID_KEY = "kg_anon_id";

export interface PostHogConfig {
  key: string;
  host: string;
}

export function posthogConfig(): PostHogConfig | null {
  const key = (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();
  if (!key) return null;
  const rawHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "").trim() || DEFAULT_HOST;
  try {
    const url = new URL(rawHost);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { key, host: url.origin };
  } catch {
    return null;
  }
}

export function isAnalyticsEnabled(): boolean {
  return posthogConfig() !== null;
}

/**
 * Path seguro para analytics: sem query/hash e sem segmentos que
 * parecem token/id (o segmento depois de pedido/convite, UUID, hex
 * longo ou sequência longa misturando letras e números).
 * Ex.: /pedido/abc123... -> /pedido/:token ; /menu/cantina-teste fica.
 */
export function sanitizePath(rawPath: string): string {
  const pathOnly = (rawPath ?? "").split("?")[0].split("#")[0];
  const segments = pathOnly.split("/");
  const out = segments.map((segment, index) => {
    if (!segment) return segment;
    const previous = segments[index - 1];
    if (previous === "pedido" || previous === "convite") return ":token";
    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return ":id";
    }
    if (decoded.includes("@")) return ":id";
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)) return ":id";
    if (/^[0-9a-f]{16,}$/i.test(decoded)) return ":id";
    if (decoded.length >= 24 && /[a-zA-Z]/.test(decoded) && /[0-9]/.test(decoded)) return ":id";
    return decoded.slice(0, 80);
  });
  const joined = out.join("/");
  return joined.startsWith("/") ? joined : `/${joined}`;
}

/**
 * Mensagem de erro segura: sem query string, sem e-mail, sem sequência
 * longa com cara de token e truncada. Nunca carrega o token de um link
 * de pedido/convite que tenha vazado para dentro da mensagem.
 */
export function sanitizeErrorMessage(raw: string): string {
  let text = String(raw ?? "");
  text = text.replace(/\/(pedido|convite)\/[^\s/?#)'"]+/g, "/$1/:token");
  text = text.replace(/\?[^\s)'"]+/g, "");
  text = text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail removido]");
  text = text.replace(/[A-Za-z0-9_-]{24,}/g, "[removido]");
  return text.replace(/\s+/g, " ").trim().slice(0, 200);
}

let memoryDistinctId: string | null = null;

function anonymousDistinctId(): string {
  try {
    const stored = window.sessionStorage.getItem(DISTINCT_ID_KEY);
    if (stored) return stored;
    const fresh =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `anon-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    window.sessionStorage.setItem(DISTINCT_ID_KEY, fresh);
    return fresh;
  } catch {
    // sessionStorage bloqueada (modo privado etc.): id efêmero em memória.
    memoryDistinctId ??= `anon-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    return memoryDistinctId;
  }
}

const FORBIDDEN_PROPERTY = /email|nome|name|phone|telefone|whatsapp|token|password|senha|endereco|address/i;

function sanitizeProperties(
  properties: Record<string, unknown> | undefined,
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (FORBIDDEN_PROPERTY.test(key)) continue;
    if (typeof value === "string") out[key] = sanitizeErrorMessage(value).slice(0, 100);
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
    // Objetos/arrays/null não vão: só primitivo simples e conhecido.
  }
  return out;
}

/**
 * Envia um evento nomeado. Devolve false (sem lançar) quando o
 * analytics está desligado ou o envio falha.
 */
export async function captureEvent(
  event: string,
  properties?: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const config = posthogConfig();
  if (!config || typeof window === "undefined") return false;
  try {
    const response = await fetchImpl(`${config.host}/capture/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        api_key: config.key,
        event,
        properties: {
          distinct_id: anonymousDistinctId(),
          $lib: "katagrowth-web",
          path: sanitizePath(window.location.pathname),
          ...sanitizeProperties(properties),
        },
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

let homeViewedSent = false;

/** home_viewed uma única vez por carregamento (remontagem não repete). */
export function captureHomeViewedOnce(): void {
  if (homeViewedSent || !isAnalyticsEnabled()) return;
  homeViewedSent = true;
  void captureEvent("home_viewed");
}

/** lead_submitted: só o plano de interesse, nenhum dado do lead. */
export function captureLeadSubmitted(plano: string): void {
  void captureEvent("lead_submitted", { plano });
}

let errorCaptureInstalled = false;

/**
 * Erros globais sanitizados (nome + mensagem truncada + path seguro).
 * Instala uma vez por carregamento e só com analytics ligado.
 */
export function installErrorCapture(): void {
  if (errorCaptureInstalled || typeof window === "undefined" || !isAnalyticsEnabled()) return;
  errorCaptureInstalled = true;
  window.addEventListener("error", (event) => {
    void captureEvent("client_error", {
      error_name: event.error instanceof Error ? event.error.name : "Error",
      error_message: sanitizeErrorMessage(event.message ?? ""),
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    void captureEvent("client_error", {
      error_name: reason instanceof Error ? reason.name : "UnhandledRejection",
      error_message: sanitizeErrorMessage(
        reason instanceof Error ? reason.message : String(reason ?? ""),
      ),
    });
  });
}
