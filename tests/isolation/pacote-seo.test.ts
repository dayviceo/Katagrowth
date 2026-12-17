import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { calDemoUrl, DEFAULT_SITE_ORIGIN, siteOrigin } from "@/lib/site";
import {
  buildRobots,
  buildSitemapEntries,
  menuCanonicalUrl,
  sanitizeMenuSlugs,
} from "@/modules/seo/discovery";
import { buildRestaurantJsonLd, serializeJsonLd } from "@/modules/seo/restaurant";
import type { MenuData } from "@/modules/menu/types";

/**
 * Pacote SEO que vende + botão demo Cal.com (Frente A).
 * Origem/Cal validados, sitemap só com URL limpa de cardápio
 * publicado, robots bloqueando o operacional, JSON-LD só com dados
 * reais (sem rating/telefone inventados) e home mostrando o botão
 * de demonstração somente com NEXT_PUBLIC_CAL_URL válida.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function menuData(overrides: Partial<MenuData> = {}): MenuData {
  return {
    tenant: {
      tenant_id: "11111111-1111-1111-1111-111111111111",
      name: "Cantina Teste",
      slug: "cantina-teste",
      domain: "cantina-teste.katagrowth.com.br",
    },
    branding: {
      tenant_id: "11111111-1111-1111-1111-111111111111",
      logo_path: "logo.png",
      banner_path: "banner.jpg",
      logo_url: "https://exemplo.supabase.co/logo.png",
      banner_url: "https://exemplo.supabase.co/banner.jpg",
      primary_color: "#166534",
      secondary_color: null,
      typography: "system",
      template_slug: "minimal",
      template_name: "Minimal",
      template_base_config: {},
    },
    settings: {
      tenant_id: "11111111-1111-1111-1111-111111111111",
      opening_hours: {
        seg: { open: "8:00", close: "22:00" },
        sex: { open: "18:00", close: "02:00" },
        dom: { open: "11:00", close: "15:00" },
        // inválidos de propósito: iguais e hora fora do relógio
        ter: { open: "09:00", close: "09:00" },
        qua: { open: "25:00", close: "26:00" },
      } as MenuData["settings"] extends { opening_hours: infer H } | null ? H : never,
      external_links: {},
      contacts: { address: "Rua das Flores, 123, Centro, Blumenau - SC", whatsapp: "(47) 99999-0000" },
      menu_options: {},
    },
    categories: [
      {
        id: "cat-1",
        tenant_id: "11111111-1111-1111-1111-111111111111",
        name: "Lanches",
        sort_order: 1,
        products: [
          {
            id: "prod-1",
            tenant_id: "11111111-1111-1111-1111-111111111111",
            category_id: "cat-1",
            name: "X-Burger",
            description: "Pão, carne e queijo",
            price_cents: 2590,
            is_available: true,
            is_featured: false,
            sort_order: 1,
            image_url: "https://exemplo.supabase.co/x-burger.jpg",
          },
          {
            id: "prod-2",
            tenant_id: "11111111-1111-1111-1111-111111111111",
            category_id: "cat-1",
            name: "X-Salada",
            description: null,
            price_cents: 2200,
            is_available: false,
            is_featured: false,
            sort_order: 2,
            image_url: null,
          },
        ],
      },
      {
        id: "cat-2",
        tenant_id: "11111111-1111-1111-1111-111111111111",
        name: "Vazia",
        sort_order: 2,
        products: [],
      },
    ],
    addonsByProduct: {},
    tables: [],
    deliveryZones: [],
    ...overrides,
  };
}

describe("siteOrigin — NEXT_PUBLIC_SITE_URL", () => {
  it("https válido vira origem sem barra final nem caminho", () => {
    expect(siteOrigin("https://katagrowth.com.br")).toBe("https://katagrowth.com.br");
    expect(siteOrigin("https://katagrowth.com.br/")).toBe("https://katagrowth.com.br");
    expect(siteOrigin("  https://www.exemplo.com.br/alguma-coisa?x=1  ")).toBe(
      "https://www.exemplo.com.br",
    );
  });

  it("ausente/inválido/http cai no fallback de produção", () => {
    expect(siteOrigin(null)).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("")).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("   ")).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("http://katagrowth.com.br")).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("katagrowth.com.br")).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("não é url")).toBe(DEFAULT_SITE_ORIGIN);
    expect(siteOrigin("https://usuario:senha@exemplo.com.br")).toBe(DEFAULT_SITE_ORIGIN);
    expect(DEFAULT_SITE_ORIGIN).toBe("https://katagrowth.pages.dev");
  });
});

describe("calDemoUrl — NEXT_PUBLIC_CAL_URL", () => {
  it("aceita https em cal.com e subdomínio, preservando caminho/query", () => {
    expect(calDemoUrl("https://cal.com/dayvidson/demo")).toBe("https://cal.com/dayvidson/demo");
    expect(calDemoUrl("https://app.cal.com/dayvidson/demo?duration=15")).toBe(
      "https://app.cal.com/dayvidson/demo?duration=15",
    );
  });

  it("sem env ou fora de cal.com é null (botão não aparece)", () => {
    expect(calDemoUrl(null)).toBeNull();
    expect(calDemoUrl("")).toBeNull();
    expect(calDemoUrl("http://cal.com/dayvidson/demo")).toBeNull();
    expect(calDemoUrl("https://cal.com.evil.com/demo")).toBeNull();
    expect(calDemoUrl("https://notcal.com/demo")).toBeNull();
    expect(calDemoUrl("https://cal-com.com/demo")).toBeNull();
    expect(calDemoUrl("https://exemplo.com/cal.com")).toBeNull();
    expect(calDemoUrl("javascript:alert(1)")).toBeNull();
    expect(calDemoUrl("https://usuario@cal.com/demo")).toBeNull();
    expect(calDemoUrl("lixo")).toBeNull();
  });
});

describe("sitemap/robots — lógica pura", () => {
  it("sitemap: home + slugs válidos únicos, nunca token/mesa/query", () => {
    const entries = buildSitemapEntries("https://katagrowth.pages.dev/", [
      "cantina-teste",
      "cantina-teste",
      "outro-restaurante",
      "Slug Inválido!",
      "../manager",
      "a",
      "",
      null,
      42,
    ]);
    expect(entries.map((e) => e.url)).toEqual([
      "https://katagrowth.pages.dev/",
      "https://katagrowth.pages.dev/menu/cantina-teste",
      "https://katagrowth.pages.dev/menu/outro-restaurante",
    ]);
    for (const entry of entries) {
      expect(entry.url).not.toContain("?");
      expect(entry.url).not.toContain("mesa");
      expect(entry.url).not.toContain("qr=");
      expect(entry.url).not.toContain("token");
    }
    expect(sanitizeMenuSlugs(null)).toEqual([]);
    expect(buildSitemapEntries("lixo", null).map((e) => e.url)).toEqual([
      "https://katagrowth.pages.dev/",
    ]);
    expect(menuCanonicalUrl("https://exemplo.com.br/", "cantina-teste")).toBe(
      "https://exemplo.com.br/menu/cantina-teste",
    );
  });

  it("robots: público liberado, operacional bloqueado, sitemap apontado", () => {
    const robots = buildRobots("https://katagrowth.pages.dev");
    expect(robots.sitemap).toBe("https://katagrowth.pages.dev/sitemap.xml");
    const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rules.userAgent).toBe("*");
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual([
      "/manager",
      "/master",
      "/cliente",
      "/convite",
      "/pedido",
      "/api",
      "/auth",
    ]);
  });
});

describe("JSON-LD Restaurant/Menu — só dados reais", () => {
  it("nome, canônica, logo/banner, endereço e horários válidos seg..dom", () => {
    const jsonLd = buildRestaurantJsonLd(menuData(), "https://katagrowth.pages.dev/");
    expect(jsonLd).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Restaurant",
      name: "Cantina Teste",
      url: "https://katagrowth.pages.dev/menu/cantina-teste",
      image: "https://exemplo.supabase.co/banner.jpg",
      logo: "https://exemplo.supabase.co/logo.png",
      address: "Rua das Flores, 123, Centro, Blumenau - SC",
    });
    expect(jsonLd?.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "08:00", closes: "22:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Friday", opens: "18:00", closes: "02:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Sunday", opens: "11:00", closes: "15:00" },
    ]);
  });

  it("hasMenu com seções/itens, preço BRL de price_cents e disponibilidade", () => {
    const jsonLd = buildRestaurantJsonLd(menuData(), "https://katagrowth.pages.dev");
    const hasMenu = jsonLd?.hasMenu as Record<string, unknown>;
    expect(hasMenu["@type"]).toBe("Menu");
    const sections = hasMenu.hasMenuSection as Record<string, unknown>[];
    // Categoria vazia não vira seção.
    expect(sections).toHaveLength(1);
    expect(sections[0].name).toBe("Lanches");
    const items = sections[0].hasMenuItem as Record<string, unknown>[];
    expect(items[0]).toMatchObject({
      "@type": "MenuItem",
      name: "X-Burger",
      description: "Pão, carne e queijo",
      image: "https://exemplo.supabase.co/x-burger.jpg",
      offers: {
        "@type": "Offer",
        price: "25.90",
        priceCurrency: "BRL",
        availability: "https://schema.org/InStock",
      },
    });
    expect(items[1]).toMatchObject({
      name: "X-Salada",
      offers: { price: "22.00", availability: "https://schema.org/OutOfStock" },
    });
    expect(items[1]).not.toHaveProperty("description");
    expect(items[1]).not.toHaveProperty("image");
  });

  it("nunca inventa rating, telefone ou endereço", () => {
    const semDados = menuData({ branding: null, settings: null, categories: [] });
    const jsonLd = buildRestaurantJsonLd(semDados, "https://katagrowth.pages.dev");
    expect(jsonLd).toEqual({
      "@context": "https://schema.org",
      "@type": "Restaurant",
      name: "Cantina Teste",
      url: "https://katagrowth.pages.dev/menu/cantina-teste",
    });
    const completo = JSON.stringify(buildRestaurantJsonLd(menuData(), "https://katagrowth.pages.dev"));
    expect(completo).not.toContain("aggregateRating");
    expect(completo).not.toContain("telephone");
    expect(completo).not.toContain("99999-0000");
    expect(completo).not.toContain("servesCuisine");
  });

  it("sem nome/slug válido não gera JSON-LD", () => {
    const semNome = menuData();
    semNome.tenant = { ...semNome.tenant, name: "  " };
    expect(buildRestaurantJsonLd(semNome, "https://katagrowth.pages.dev")).toBeNull();
    const slugRuim = menuData();
    slugRuim.tenant = { ...slugRuim.tenant, slug: "../manager" };
    expect(buildRestaurantJsonLd(slugRuim, "https://katagrowth.pages.dev")).toBeNull();
  });

  it("escape seguro: </script> no nome não quebra o script e faz roundtrip", () => {
    const malicioso = menuData();
    malicioso.tenant = {
      ...malicioso.tenant,
      name: "Cantina </script><script>alert(1)</script>",
    };
    const serialized = serializeJsonLd(
      buildRestaurantJsonLd(malicioso, "https://katagrowth.pages.dev"),
    );
    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("<script>");
    expect(JSON.parse(serialized).name).toBe("Cantina </script><script>alert(1)</script>");
  });
});

describe("integração nas páginas (leitura de código)", () => {
  const home = read("src/app/page.tsx");
  const layout = read("src/app/layout.tsx");
  const menuPage = read("src/app/menu/[domain]/page.tsx");
  const sitemap = read("src/app/sitemap.ts");
  const robots = read("src/app/robots.ts");
  const service = read("src/modules/menu/service.ts");

  it("home: botão demo só com calDemoUrl(), link externo seguro, lead intacto", () => {
    expect(home).toContain("const calUrl = calDemoUrl();");
    expect(home).toContain("{calUrl && (");
    expect(home).toContain("Agendar demonstração de 15 min");
    expect(home).toContain('href={calUrl} target="_blank" rel="noopener noreferrer"');
    // Nenhum link Cal fixo no código: sem env, sem botão.
    expect(home).not.toContain('href="https://cal.com');
    expect(home).toContain("<HomeLeadForm />");
  });

  it("home: metadata própria com canonical/OG; layout com metadataBase", () => {
    expect(home).toContain("export const metadata: Metadata");
    expect(home).toContain("alternates: { canonical:");
    expect(home).toContain("openGraph:");
    expect(home).toContain("twitter:");
    expect(layout).toContain("metadataBase: new URL(siteOrigin())");
  });

  it("cardápio: canonical/OG/Twitter por restaurante + script JSON-LD", () => {
    expect(menuPage).toContain("alternates: { canonical }");
    expect(menuPage).toContain("openGraph:");
    expect(menuPage).toContain("twitter:");
    expect(menuPage).toContain("info.bannerUrl ?? info.logoUrl");
    expect(menuPage).toContain('type="application/ld+json"');
    expect(menuPage).toContain("serializeJsonLd(jsonLd)");
    // Estados e faixa de mesa intactos.
    expect(menuPage).toContain("MenuNotFound");
    expect(menuPage).toContain("MenuUnavailable");
    expect(menuPage).toContain("tableNumber={tableNumber}");
    // Manifest info estendido com banner para a imagem social.
    expect(service).toContain("bannerUrl");
    expect(service).toContain("banner_path");
  });

  it("sitemap edge via public_menu_tenants tolerante; robots aponta sitemap", () => {
    expect(sitemap).toContain('export const runtime = "edge"');
    expect(sitemap).toContain("listPublishedMenuSlugs()");
    expect(service).toContain("export async function listPublishedMenuSlugs");
    expect(service).toContain('.from("public_menu_tenants")');
    expect(service).toMatch(/listPublishedMenuSlugs[\s\S]*?catch \{\s*return \[\];/);
    expect(robots).toContain("buildRobots(siteOrigin())");
  });
});
