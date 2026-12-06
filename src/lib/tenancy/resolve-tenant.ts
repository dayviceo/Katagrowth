/** Parsing puro do Host - sem acesso a banco, testavel sem Supabase. */
export type ParsedHost =
  | { kind: "platform" }
  | { kind: "tenant-subdomain"; slug: string }
  | { kind: "unknown" };

export const PLATFORM_DOMAIN = "katagrowth.com.br"; // D4

export function parsePlatformHost(host: string): ParsedHost {
  const clean = host.split(":")[0].toLowerCase().trim();
  if (!clean) return { kind: "unknown" };
  if (clean === PLATFORM_DOMAIN || clean === `www.${PLATFORM_DOMAIN}`) return { kind: "platform" };
  const suffix = `.${PLATFORM_DOMAIN}`;
  if (clean.endsWith(suffix)) {
    const slug = clean.slice(0, -suffix.length);
    if (slug && !slug.includes(".") && /^[a-z0-9][a-z0-9-]*$/.test(slug)) {
      return { kind: "tenant-subdomain", slug };
    }
  }
  return { kind: "unknown" };
}

/** Subdominio publico do tenant no MVP (D4). */
export function tenantSubdomain(slug: string): string {
  return `${slug}.${PLATFORM_DOMAIN}`;
}
