/**
 * Cloudflare Turnstile (anti-robô) — verificação no servidor, OPCIONAL.
 *
 * Sem TURNSTILE_SECRET_KEY configurada, nada muda: verifyTurnstileToken
 * devolve { configured: false, ok: true } e nenhum formulário é barrado
 * (o widget também nem renderiza sem NEXT_PUBLIC_TURNSTILE_SITE_KEY).
 * Com a secret, o token do formulário é conferido no siteverify da
 * Cloudflare; falha de rede/timeout = ok:false (fechado, não aberto),
 * porque liberar em erro anularia a proteção justamente sob ataque.
 *
 * Token de uso único: quem verifica é ESTA app, uma vez, aqui. O token
 * NÃO é repassado ao Supabase (ex.: captchaToken do signIn/signUp) —
 * ele já foi consumido nesta verificação e o Supabase o recusaria como
 * reutilizado. Se um dia o captcha do Supabase for ligado no painel,
 * é outro fluxo (outro token), não este.
 *
 * Nunca logar token nem secret: os motivos devolvidos são códigos
 * curtos internos, sem nenhum dos dois.
 */

export const TURNSTILE_MESSAGE = "Confirme que você não é um robô e tente de novo.";
export const TURNSTILE_FIELD = "cf-turnstile-response";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const DEFAULT_TIMEOUT_MS = 5_000;

export interface TurnstileResult {
  /** false = TURNSTILE_SECRET_KEY ausente (proteção desligada). */
  configured: boolean;
  ok: boolean;
  /** Código interno curto (ex.: "missing-token", "timeout"). Sem segredos. */
  reason?: string;
}

type FetchImpl = typeof fetch;

export interface VerifyTurnstileOptions {
  /** Só para testes; em produção vem de TURNSTILE_SECRET_KEY. */
  secret?: string;
  timeoutMs?: number;
}

export async function verifyTurnstileToken(
  token: string | null | undefined,
  ip?: string | null,
  fetchImpl: FetchImpl = fetch,
  options: VerifyTurnstileOptions = {},
): Promise<TurnstileResult> {
  const secret = (options.secret ?? process.env.TURNSTILE_SECRET_KEY ?? "").trim();
  if (!secret) return { configured: false, ok: true };

  const response = (token ?? "").trim();
  if (!response) return { configured: true, ok: false, reason: "missing-token" };

  const body = new URLSearchParams({ secret, response });
  if (ip && ip !== "sem-ip") body.set("remoteip", ip);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchImpl(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!res.ok) return { configured: true, ok: false, reason: `http-${res.status}` };
    const data = (await res.json().catch(() => null)) as
      | { success?: unknown; "error-codes"?: unknown }
      | null;
    if (data?.success === true) return { configured: true, ok: true };
    const codes = Array.isArray(data?.["error-codes"])
      ? data["error-codes"].filter((c): c is string => typeof c === "string").join(",")
      : "";
    return { configured: true, ok: false, reason: codes || "rejected" };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return { configured: true, ok: false, reason: timedOut ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

/** Lê o token do campo padrão do widget e verifica (uso nas actions). */
export async function verifyTurnstileFromFormData(
  formData: FormData,
  ip?: string | null,
): Promise<TurnstileResult> {
  const raw = formData.get(TURNSTILE_FIELD);
  return verifyTurnstileToken(typeof raw === "string" ? raw : null, ip);
}
