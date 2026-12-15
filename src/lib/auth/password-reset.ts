/**
 * Recuperacao de senha (correcao pos-Fase 6, 2026-12-14).
 *
 * Motivo: o e-mail de recuperacao do Supabase apontava para
 * localhost:3000 (Site URL nunca configurada) e o app nao tinha tela
 * para definir a senha nova. Este modulo concentra as regras puras
 * do fluxo para serem testaveis sem rede:
 * - destino pos-reset so pode ser caminho interno conhecido
 *   (/manager/login ou /master/login), nunca URL externa;
 * - o redirectTo do e-mail e montado a partir da origem real da
 *   requisicao (ou NEXT_PUBLIC_SITE_URL), sempre para
 *   /auth/reset-password;
 * - senha nova exige minimo de 8 caracteres e confirmacao igual.
 */

export const ALLOWED_POST_RESET_PATHS = ["/manager/login", "/master/login"] as const;
export type PostResetPath = (typeof ALLOWED_POST_RESET_PATHS)[number];

export const MIN_PASSWORD_LENGTH = 8;

/** Aceita apenas /manager/login ou /master/login (com query simples). */
export function sanitizePostResetPath(raw: string | null | undefined): PostResetPath {
  if (!raw) return "/manager/login";
  const pathOnly = raw.split("?")[0].split("#")[0];
  return (ALLOWED_POST_RESET_PATHS as readonly string[]).includes(pathOnly)
    ? (pathOnly as PostResetPath)
    : "/manager/login";
}

/**
 * Monta o redirectTo enviado ao Supabase no e-mail de recuperacao.
 * `origin` vem de window.location.origin no navegador; se vier vazio,
 * usa NEXT_PUBLIC_SITE_URL; sem nenhum dos dois, devolve caminho
 * relativo (o Supabase exige URL absoluta na allowlist, entao o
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
    return { ok: false, message: "A senha e a confirmacao nao conferem." };
  }
  return { ok: true };
}
