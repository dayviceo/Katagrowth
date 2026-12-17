/**
 * Menu ativo do painel (Sprint 2 Confiança P1, Parte B).
 *
 * Lógica pura e testável: quem decide a tela atual é o pathname do
 * cliente (usePathname no ManagerNav), nunca o header da primeira
 * carga — o layout do Next persiste entre navegações de cliente e
 * um isActive calculado no servidor ficaria congelado na tela inicial.
 *
 * Regras:
 * - "/manager" (Dashboard) só marca na rota exata: ele é prefixo de
 *   todas as outras telas e não pode acender junto com elas.
 * - As demais telas marcam também nas sub-rotas, respeitando o
 *   limite de segmento: /manager/catalog/products/123 marca
 *   Catálogo, mas /manager/catálogo não marca nada.
 * - Barra final, query e hash são ignorados.
 */
export function normalizeManagerPath(pathname: string | null | undefined): string {
  if (!pathname) return "";
  const withoutQuery = pathname.split(/[?#]/)[0] ?? "";
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  const withLeadingSlash = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
  return withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, "") : withLeadingSlash;
}

export function isManagerNavActive(pathname: string | null | undefined, href: string): boolean {
  const path = normalizeManagerPath(pathname);
  const target = normalizeManagerPath(href);
  if (!path || !target) return false;
  if (target === "/manager" || target === "/") return path === target;
  return path === target || path.startsWith(`${target}/`);
}

/** Href ativo entre os itens visíveis (o mais específico vence). */
export function activeManagerNavHref(
  pathname: string | null | undefined,
  hrefs: readonly string[],
): string | null {
  const actives = hrefs.filter((href) => isManagerNavActive(pathname, href));
  if (actives.length === 0) return null;
  return actives.reduce((best, href) => (href.length > best.length ? href : best));
}
