/**
 * site — origem pública e link de demonstração (SEO que vende).
 *
 * Contratos de ambiente:
 * - NEXT_PUBLIC_SITE_URL: origem pública do site. Só vale https
 *   válido; qualquer outro valor (http, lixo, vazio, com credenciais)
 *   cai no fallback de produção. Nunca devolve barra final.
 * - NEXT_PUBLIC_CAL_URL: link de agendamento da demonstração. Só vale
 *   https em cal.com ou subdomínio de cal.com; sem env ou fora disso,
 *   null — e a home simplesmente não mostra o botão (nunca um link
 *   quebrado ou para domínio parecido, ex.: cal.com.evil.com).
 *
 * Funções puras: aceitam o valor opcional para teste; sem argumento,
 * leem a env (referência literal, para o Next embutir NEXT_PUBLIC_*).
 */

export const DEFAULT_SITE_ORIGIN = "https://katagrowth.pages.dev";

function parseHttpsUrl(value: string | null | undefined): URL | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  // Credenciais embutidas nunca viram origem/link público.
  if (url.username || url.password) return null;
  return url;
}

/**
 * Origem pública do site, sem barra final e sem caminho
 * (ex.: "https://katagrowth.pages.dev"). Valor inválido ou ausente
 * cai no fallback — canonical/sitemap/robots nunca quebram por env.
 */
export function siteOrigin(
  value: string | null | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): string {
  const url = parseHttpsUrl(value);
  return url ? url.origin : DEFAULT_SITE_ORIGIN;
}

/**
 * URL de agendamento da demonstração (Cal.com), ou null quando a env
 * não está configurada ou não é https em cal.com/subdomínio dele.
 * O caminho e a query do link são preservados (ex.: /usuario/demo).
 */
export function calDemoUrl(
  value: string | null | undefined = process.env.NEXT_PUBLIC_CAL_URL,
): string | null {
  const url = parseHttpsUrl(value);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "cal.com" && !host.endsWith(".cal.com")) return null;
  return url.href;
}
