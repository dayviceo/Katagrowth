/**
 * seo/discovery — lógica pura de sitemap.xml e robots.txt.
 *
 * Só entram URLs públicas e limpas: a home e /menu/<slug> de
 * cardápios publicados. Nunca URL com token, mesa ou query
 * (?mesa=/ ?qr= são do QR da mesa, não do índice de busca) e nunca
 * área logada/operacional (manager, master, cliente, convite,
 * pedido, api, auth ficam fora do índice).
 */
import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";

/** Slug válido de restaurante (mesmo formato do slugSchema, Fase 4). */
const MENU_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;

export function isValidMenuSlug(value: unknown): value is string {
  return typeof value === "string" && MENU_SLUG_PATTERN.test(value);
}

/**
 * Limpa uma lista qualquer de slugs: só strings no formato válido,
 * sem duplicar, ordem preservada. Qualquer outra coisa é descartada
 * (nunca vira URL no sitemap).
 */
export function sanitizeMenuSlugs(values: readonly unknown[] | null | undefined): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const slugs: string[] = [];
  for (const value of values) {
    if (!isValidMenuSlug(value) || seen.has(value)) continue;
    seen.add(value);
    slugs.push(value);
  }
  return slugs;
}

/** URL canônica pública do cardápio de um restaurante. */
export function menuCanonicalUrl(origin: string, slug: string): string {
  return `${siteOrigin(origin)}/menu/${encodeURIComponent(slug)}`;
}

/**
 * Entradas do sitemap: home + cardápios publicados.
 * Sem lastModified inventado — não temos a data real de mudança de
 * cada cardápio aqui, então o campo é omitido.
 */
export function buildSitemapEntries(
  origin: string,
  slugs: readonly unknown[] | null | undefined,
): MetadataRoute.Sitemap {
  const base = siteOrigin(origin);
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    ...sanitizeMenuSlugs(slugs).map((slug) => ({
      url: menuCanonicalUrl(base, slug),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}

/** Áreas que nunca entram no índice de busca. */
export const ROBOTS_DISALLOW = [
  "/manager",
  "/master",
  "/cliente",
  "/convite",
  "/pedido",
  "/api",
  "/auth",
] as const;

/** robots.txt: público liberado, operacional bloqueado, sitemap apontado. */
export function buildRobots(origin: string): MetadataRoute.Robots {
  const base = siteOrigin(origin);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...ROBOTS_DISALLOW],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
