import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { formatBRL } from "@/lib/format";
import {
  buildInstagramUrl,
  buildWhatsAppUrl,
  filterMenuCategories,
  getContactAddress,
  isValidHexColor,
  normalizeExternalUrl,
  normalizeSearchText,
  pickFirstImage,
  productMatchesQuery,
  templateVariant,
  todayHours,
} from "@/modules/menu/helpers";
import { findTenantByIdentifier, resolveTenantIdentifier } from "@/modules/menu/service";
import type { MenuCategoryWithProducts, MenuProduct, MenuTenant } from "@/modules/menu/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
/** Codigo sem comentarios: as afirmacoes estaticas valem para o codigo,
 * nao para o texto explicativo dos comentarios (que pode citar os termos
 * proibidos para dizer que eles NAO sao usados). */
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1")
    .replace(/(^|\s)--.*$/gm, "$1");

function product(overrides: Partial<MenuProduct> = {}): MenuProduct {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    tenant_id: "00000000-0000-0000-0000-000000000000",
    category_id: "00000000-0000-0000-0000-000000000002",
    name: "X-Burger",
    description: "Pao brioche, queijo e bacon",
    price_cents: 1250,
    is_available: true,
    is_featured: false,
    sort_order: 0,
    image_url: null,
    ...overrides,
  };
}

function categoriesFixture(): MenuCategoryWithProducts[] {
  return [
    {
      id: "00000000-0000-0000-0000-000000000002",
      tenant_id: "00000000-0000-0000-0000-000000000000",
      name: "Lanches",
      sort_order: 0,
      products: [
        product(),
        product({ id: "00000000-0000-0000-0000-000000000003", name: "X-Salada", description: "Frango grelhado", price_cents: 1099 }),
      ],
    },
    {
      id: "00000000-0000-0000-0000-000000000004",
      tenant_id: "00000000-0000-0000-0000-000000000000",
      name: "Bebidas",
      sort_order: 1,
      products: [
        product({ id: "00000000-0000-0000-0000-000000000005", category_id: "00000000-0000-0000-0000-000000000004", name: "Suco de Acai", description: "Natural", price_cents: 800 }),
      ],
    },
  ];
}

describe("FOOD MENU - preco formatado em R$ a partir de centavos", () => {
  it("formatBRL formata centavos em reais pt-BR", () => {
    expect(formatBRL(1250)).toContain("12,50");
    expect(formatBRL(1250).startsWith("R$")).toBe(true);
    expect(formatBRL(1099)).toContain("10,99");
    expect(formatBRL(0)).toContain("0,00");
    expect(formatBRL(800)).toContain("8,00");
  });
});

describe("FOOD MENU - busca filtra o cardapio carregado", () => {
  it("normaliza acento e caixa para a busca", () => {
    expect(normalizeSearchText("Açaí")).toBe("acai");
    expect(normalizeSearchText("  PÃO  ")).toBe("pao");
    expect(normalizeSearchText("X-BURGER")).toBe("x-burger");
  });
  it("produto casa por nome ou descricao, sem acento", () => {
    expect(productMatchesQuery(product(), "burger")).toBe(true);
    expect(productMatchesQuery(product(), "BACON")).toBe(true);
    expect(productMatchesQuery(product(), "brioche")).toBe(true);
    expect(productMatchesQuery(product(), "pizza")).toBe(false);
    expect(productMatchesQuery(product({ name: "Suco de Acai", description: null }), "acai")).toBe(true);
    expect(productMatchesQuery(product(), "")).toBe(true);
  });
  it("filtro devolve so as categorias com resultado; sem busca, as visiveis", () => {
    const all = categoriesFixture();
    // Categoria vazia nunca vira secao no menu do cliente (UX 2026-12-15).
    expect(filterMenuCategories(all, "")).toEqual(all.filter((c) => c.products.length > 0));
    const burger = filterMenuCategories(all, "burger");
    expect(burger).toHaveLength(1);
    expect(burger[0].name).toBe("Lanches");
    expect(burger[0].products).toHaveLength(1);
    const acai = filterMenuCategories(all, "acai");
    expect(acai).toHaveLength(1);
    expect(acai[0].name).toBe("Bebidas");
    expect(filterMenuCategories(all, "zzz-nada")).toHaveLength(0);
  });
});

describe("FOOD MENU - identificacao do restaurante e dominio desconhecido", () => {
  const rows: MenuTenant[] = [
    { tenant_id: "00000000-0000-0000-0000-000000000000", name: "Cantina", slug: "cantina", domain: "cantina.katagrowth.com.br" },
  ];
  it("slug do subdominio (header) vence o parametro da rota", () => {
    expect(resolveTenantIdentifier("cantina", "outro")).toBe("cantina");
    expect(resolveTenantIdentifier(null, "cantina")).toBe("cantina");
    expect(resolveTenantIdentifier("  ", "cantina.katagrowth.com.br")).toBe("cantina.katagrowth.com.br");
  });
  it("encontra por dominio e por slug; desconhecido retorna null", () => {
    expect(findTenantByIdentifier(rows, "cantina.katagrowth.com.br")?.slug).toBe("cantina");
    expect(findTenantByIdentifier(rows, "cantina")?.slug).toBe("cantina");
    expect(findTenantByIdentifier(rows, "CANTINA")?.slug).toBe("cantina");
    expect(findTenantByIdentifier(rows, "inexistente")).toBeNull();
    expect(findTenantByIdentifier(rows, "")).toBeNull();
    expect(findTenantByIdentifier([], "cantina")).toBeNull();
  });
  it("pagina de dominio desconhecido existe e nao e erro 500", () => {
    const page = read("src/app/menu/[domain]/page.tsx");
    expect(page).toContain("Restaurante não encontrado");
    expect(page).toContain("MenuUnavailable");
    expect(page).toContain("Cardápio indisponível no momento");
    expect(page).not.toContain("throw new Error");
  });
});

describe("FOOD MENU - contatos so aparecem quando configurados", () => {
  it("WhatsApp vira wa.me com DDD do Brasil; sem numero, null", () => {
    expect(buildWhatsAppUrl("(47) 99999-0000")).toBe("https://wa.me/5547999990000");
    expect(buildWhatsAppUrl("+55 47 99999-0000")).toBe("https://wa.me/5547999990000");
    expect(buildWhatsAppUrl("")).toBeNull();
    expect(buildWhatsAppUrl(null)).toBeNull();
    expect(buildWhatsAppUrl("sem-numero")).toBeNull();
  });
  it("Instagram aceita @ e URL; sem usuario valido, null", () => {
    expect(buildInstagramUrl("@cantina")).toBe("https://instagram.com/cantina");
    expect(buildInstagramUrl("https://instagram.com/cantina/")).toBe("https://instagram.com/cantina");
    expect(buildInstagramUrl("")).toBeNull();
    expect(buildInstagramUrl("usuario invalido!")).toBeNull();
  });
  it("link externo so aceita http(s); endereco vazio vira null", () => {
    expect(normalizeExternalUrl("https://delivery.exemplo.com")).toBe("https://delivery.exemplo.com");
    expect(normalizeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeExternalUrl("delivery.exemplo.com")).toBeNull();
    expect(normalizeExternalUrl(null)).toBeNull();
    expect(getContactAddress({ address: "Rua A, 123" })).toBe("Rua A, 123");
    expect(getContactAddress({ address: "   " })).toBeNull();
    expect(getContactAddress(null)).toBeNull();
  });
  it("horario de hoje usa as chaves seg..dom da Fase 4", () => {
    const hours = { seg: { open: "09:00", close: "18:00" }, sab: { open: "10:00", close: "15:00" } };
    // 2026-12-05 e sabado; 2026-12-07 e segunda (meio-dia em Sao Paulo).
    expect(todayHours(hours, new Date("2026-12-05T15:00:00Z"))).toEqual({ open: "10:00", close: "15:00" });
    expect(todayHours(hours, new Date("2026-12-07T15:00:00Z"))).toEqual({ open: "09:00", close: "18:00" });
    expect(todayHours(hours, new Date("2026-12-06T15:00:00Z"))).toBeNull();
    expect(todayHours(null)).toBeNull();
  });
});

describe("FOOD MENU - fotos, cores e templates", () => {
  it("primeira imagem aprovada e a de menor sort_order", () => {
    expect(
      pickFirstImage([
        { storage_path: "b.jpg", sort_order: 2 },
        { storage_path: "a.jpg", sort_order: 0 },
      ]),
    ).toBe("a.jpg");
    expect(pickFirstImage([])).toBeNull();
  });
  it("so cor hexadecimal valida vira cor da marca", () => {
    expect(isValidHexColor("#b91c1c")).toBe(true);
    expect(isValidHexColor("red")).toBe(false);
    expect(isValidHexColor("javascript:alert(1)")).toBe(false);
    expect(isValidHexColor(null)).toBe(false);
  });
  it("variante de template desconhecida cai em minimal", () => {
    expect(templateVariant("premium")).toBe("premium");
    expect(templateVariant("fast_food")).toBe("fast_food");
    expect(templateVariant("natural")).toBe("natural");
    expect(templateVariant("minimal")).toBe("minimal");
    expect(templateVariant("inexistente")).toBe("minimal");
    expect(templateVariant(null)).toBe("minimal");
  });
});

describe("FOOD MENU - indisponivel esmaecido, sem botao de pedido", () => {
  it("cada template marca indisponivel e nao tem acao de pedido/carrinho (Fase 6)", () => {
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain("Indisponível");
    expect(shared).toContain("Destaque");
    expect(shared).toContain('data-empty-photo="compact"'); // placeholder elegante (etapa 1), sem texto cru no card
    expect(shared).not.toMatch(/>\s*Sem foto\s*</);
    expect(shared).toContain("Este restaurante ainda não publicou itens no cardápio");
    expect(shared).toContain("Nenhum item encontrado para");
    expect(shared).not.toMatch(/Adicionar ao pedido|carrinho|Pedir agora/i);
    expect(shared).not.toContain("login");
    expect(shared).toContain("WhatsApp");
    expect(shared).toContain("Instagram");
    expect(shared).toContain("Delivery");
    for (const file of [
      "src/modules/menu/components/templates/minimal.tsx",
      "src/modules/menu/components/templates/premium.tsx",
      "src/modules/menu/components/templates/fastFood.tsx",
      "src/modules/menu/components/templates/natural.tsx",
    ]) {
      const template = stripComments(read(file));
      expect(template).toContain("grayscale"); // indisponivel: foto cinza + selo, texto legivel (minimalista 2026-12-16)
      expect(template).toContain("ProductBadges");
      expect(template).toContain("ProductPhoto");
      expect(template).not.toMatch(/Adicionar ao pedido|carrinho|Pedir agora/i);
      expect(template).not.toContain("login");
    }
  });
  it("servico le SOMENTE visoes public_menu_* com anon key, sem service_role", () => {
    const service = read("src/modules/menu/service.ts");
    for (const view of [
      "public_menu_tenants",
      "public_menu_categories",
      "public_menu_products",
      "public_menu_product_images",
      "public_menu_branding",
      "public_menu_settings",
    ]) {
      expect(service).toContain(view);
    }
    expect(service).not.toContain('from("products")');
    expect(service).not.toContain('from("categories")');
    expect(service).not.toContain('from("tenant_branding")');
    expect(service).not.toContain('from("tenant_settings")');
    expect(service).not.toContain("createServiceRoleClient");
    expect(service).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(service).toContain("createMenuClient");
    expect(service).not.toContain("requireManager");
    expect(service).not.toContain("requireMaster");
  });
  it("pagina usa revalidate de 5 minutos e nao tem login", () => {
    const page = stripComments(read("src/app/menu/[domain]/page.tsx"));
    expect(page).toContain("revalidate = 300");
    expect(page).toContain("MenuBrowser");
    expect(page).not.toContain("login");
    expect(existsSync(path.join(root, "src/modules/menu/components/MenuBrowser.tsx"))).toBe(true);
  });
});

describe("FOOD MENU - migration 0013 (acesso anonimo restrito)", () => {
  const sql = stripComments(read("supabase/migrations/0013_menu_anon_access.sql"));
  it("existe e cobre as 8 tabelas lidas pelo Menu com politica anonima SELECT", () => {
    expect(existsSync(path.join(root, "supabase/migrations/0013_menu_anon_access.sql"))).toBe(true);
    for (const table of [
      "tenants",
      "tenant_domains",
      "categories",
      "products",
      "product_images",
      "tenant_branding",
      "tenant_settings",
      "templates",
    ]) {
      expect(sql).toContain(`"${table}_menu_anon_read"`);
      expect(sql).toContain(`on public.${table} for select to anon`);
    }
  });
  it("cada politica e restrita: tenant ativo, nao removido, imagem aprovada", () => {
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain("deleted_at is null");
    expect(sql).toContain("approved");
    expect(sql).toContain("is_active");
    expect(sql).toContain("drop policy if exists");
    // Somente SELECT: nenhuma politica anonima de escrita.
    expect(sql).not.toMatch(/for (insert|update|delete|all) to anon/i);
    expect(sql).not.toContain("service_role");
  });
  it("cria as 3 visoes publicas novas com security_invoker e grant anon", () => {
    for (const view of ["public_menu_branding", "public_menu_settings", "public_menu_product_images"]) {
      expect(sql).toContain(`create or replace view public.${view}`);
      expect(sql).toContain(`grant select on public.${view} to anon, authenticated;`);
    }
    expect(sql).toContain("security_invoker = true");
    expect(sql).toContain("template_slug");
    expect(sql).toContain("template_base_config");
    expect(sql).toContain("opening_hours");
    expect(sql).toContain("external_links");
    expect(sql).toContain("storage_path");
  });
  it("so referencia colunas que existem nas migrations do repo", () => {
    expect(sql).not.toContain("cost_price");
    expect(sql).not.toContain("position");
    expect(sql).not.toContain("image_path");
    expect(sql).not.toMatch(/products\.is_active|p\.is_active/);
    // Produto indisponivel continua visivel (esmaecido): a politica de
    // products nao filtra por is_available.
    const productsPolicy = sql.split("products_menu_anon_read")[1].split("product_images_menu_anon_read")[0];
    expect(productsPolicy).not.toContain("is_available");
  });
});
