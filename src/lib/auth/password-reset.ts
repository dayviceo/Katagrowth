/**
 * Recuperacao de senha (correcao pos-Fase 6, 2026-12-14).
 *
 * Motivo: o e-mail de recuperacao do Supabase apontava para
 * localhost:3000 (Site URL nunca configurada) e o app não tinha tela
 * para definir a senha nova. Este modulo concentra as regras puras
 * do fluxo para serem testaveis sem rede:
 * - destino pos-reset só pode ser caminho interno conhecido
 *   (/manager/login, /master/login ou /cliente/login), nunca URL
 *   externa; no login do cliente o `next` interno é preservado para
 *   ele voltar ao cardápio (inclusive com ?mesa=&qr= do QR) depois de
 *   trocar a senha, sem abrir redirect para fora;
 * - o redirectTo do e-mail e montado a partir da origem real da
 *   requisicao (ou NEXT_PUBLIC_SITE_URL), sempre para
 *   /auth/reset-password;
 * - senha nova exige mínimo de 8 caracteres e confirmação igual.
 */

export const MIN_PASSWORD_LENGTH = 8;

export const ALLOWED_POST_RESET_PATHS = ["/manager/login", "/master/login", "/cliente/login"] as const;
/** Caminho de login conhecido; o do cliente pode carregar `?next=` interno. */
export type PostResetPath = (typeof ALLOWED_POST_RESET_PATHS)[number] | `/cliente/login?next=${string}`;

/** `next` interno seguro: caminho do próprio site, sem truque de host. */
function safeInternalNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.includes("\\") || /[\u0000-\u0020\u007f]/.test(raw)) return null;
  return raw.slice(0, 500);
}

/**
 * Aceita apenas os logins conhecidos. Manager/Master voltam sem query
 * (comportamento anterior); o cliente preserva só o `next` interno
 * validado — qualquer outro parâmetro é descartado.
 */
export function sanitizePostResetPath(raw: string | null | undefined): PostResetPath {
  if (!raw) return "/manager/login";
  const pathOnly = raw.split("?")[0].split("#")[0];
  if (!(ALLOWED_POST_RESET_PATHS as readonly string[]).includes(pathOnly)) return "/manager/login";
  if (pathOnly !== "/cliente/login") return pathOnly as PostResetPath;
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1).split("#")[0] : "";
  const next = safeInternalNext(new URLSearchParams(query).get("next"));
  return next ? `/cliente/login?next=${encodeURIComponent(next)}` : "/cliente/login";
}

/**
 * Monta o redirectTo enviado ao Supabase no e-mail de recuperacao.
 * `origin` vem de window.location.origin no navegador; se vier vazio,
 * usa NEXT_PUBLIC_SITE_URL; sem nenhum dos dois, devolve caminho
 * relativo (o Supabase exige URL absoluta na allowlist, então o
 * Site URL precisa estar configurado no painel — ver checklist).
 */
export function buildResetRedirectUrl(origin: string | null | undefined): string {
  const base = (origin ?? "").trim().replace(/\/+$/, "");
  if (base) return `${base}/auth/reset-password`;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (siteUrl) return `${siteUrl}/auth/reset-password`;
  return "/auth/reset-password";
}

export type PasswordValidation =
  | { ok: true }
  | { ok: false; message: string };

export function validateNewPassword(password: string, confirmation: string): PasswordValidation {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` };
  }
  if (password !== confirmation) {
    return { ok: false, message: "A senha e a confirmação não conferem." };
  }
  return { ok: true };
}
