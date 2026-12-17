// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";
import { listPublishedMenuSlugs } from "@/modules/menu/service";
import { buildSitemapEntries } from "@/modules/seo/discovery";

/**
 * sitemap.xml — home + /menu/<slug> dos cardápios publicados
 * (public_menu_tenants, anon key). Falha/sem configuração na leitura
 * = só a home (listPublishedMenuSlugs é tolerante, nunca quebra).
 * Nunca URL com token/mesa: só a URL canônica limpa do cardápio.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = await listPublishedMenuSlugs();
  return buildSitemapEntries(siteOrigin(), slugs);
}
