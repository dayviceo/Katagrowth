// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";
import { buildRobots } from "@/modules/seo/discovery";

/**
 * robots.txt — público (home e cardápios) liberado; áreas logadas/
 * operacionais (/manager /master /cliente /convite /pedido /api
 * /auth) fora do índice; sitemap apontado na origem pública.
 */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(siteOrigin());
}
