import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { PROPOSED_LIMITS, templateAllowedByPlan } from "@/lib/plans/limits";
import { tenantBrandingSchema } from "@/modules/branding/schemas";
import { templateVariant, typographyFontStack } from "@/modules/menu/helpers";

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

const TEMPLATE_FILES = [
  "src/modules/menu/components/templates/minimal.tsx",
  "src/modules/menu/components/templates/premium.tsx",
  "src/modules/menu/components/templates/fastFood.tsx",
  "src/modules/menu/components/templates/natural.tsx",
];

function validBranding(overrides: Record<string, unknown> = {}) {
  return {
    tenant_id: "00000000-0000-0000-0000-000000000000",
    template_id: "00000000-0000-0000-0000-000000000001",
    primary_color: "#C2410C",
    secondary_color: "#1F2937",
    typography: "system",
    ...overrides,
  };
}

describe("Fase 6 - portao de template por plano (D2, limites propostos)", () => {
  it("Minimal vale em qualquer plano; os demais exigem all_templates", () => {
    expect(templateAllowedByPlan(PROPOSED_LIMITS.start, "minimal")).toBe(true);
    expect(templateAllowedByPlan(PROPOSED_LIMITS.start, "premium")).toBe(false);
    expect(templateAllowedByPlan(PROPOSED_LIMITS.start, "fast_food")).toBe(false);
    expect(templateAllowedByPlan(PROPOSED_LIMITS.start, "natural")).toBe(false);
    for (const plan of [PROPOSED_LIMITS.grow, PROPOSED_LIMITS.pro] as const) {
      for (const slug of ["minimal", "premium", "fast_food", "natural"]) {
        expect(templateAllowedByPlan(plan, slug)).toBe(true);
      }
    }
  });
});

describe("Fase 6 - validacao da identidade no backend (Zod)", () => {
  it("identidade valida passa; cores e tipografia invalidas nao", () => {
    expect(tenantBrandingSchema.safeParse(validBranding()).success).toBe(true);
    expect(tenantBrandingSchema.safeParse(validBranding({ template_id: null })).success).toBe(true);
    expect(tenantBrandingSchema.safeParse(validBranding({ primary_color: null, secondary_color: null })).success).toBe(true);
    expect(tenantBrandingSchema.safeParse(validBranding({ primary_color: "red" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ primary_color: "#12345" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ primary_color: "#gggggg" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ primary_color: "javascript:alert(1)" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ secondary_color: "#1234567" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ typography: "comic-sans" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ typography: "" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ template_id: "nao-uuid" })).success).toBe(false);
    expect(tenantBrandingSchema.safeParse(validBranding({ tenant_id: "nao-uuid" })).success).toBe(false);
  });
  it("tipografia so aceita os 3 valores fechados", () => {
    for (const t of ["system", "serif", "rounded"]) {
      expect(tenantBrandingSchema.safeParse(validBranding({ typography: t })).success).toBe(true);
    }
  });
});

describe("Fase 6 - tipografia vira pilha de fontes, nunca CSS arbitrario", () => {
  it("cada opcao tem sua pilha; desconhecido cai no sistema", () => {
    expect(typographyFontStack("system")).toContain("system-ui");
    expect(typographyFontStack("serif")).toContain("Georgia");
    expect(typographyFontStack("rounded")).toContain("ui-rounded");
    expect(typographyFontStack("inexistente")).toContain("system-ui");
    expect(typographyFontStack(null)).toContain("system-ui");
    expect(typographyFontStack("system")).not.toContain("Georgia");
  });
  it("variante desconhecida continua caindo em minimal", () => {
    expect(templateVariant("premium")).toBe("premium");
    expect(templateVariant("inexistente")).toBe("minimal");
    expect(templateVariant(null)).toBe("minimal");
  });
});

describe("Fase 6 - 4 templates realmente distintos no menu publico", () => {
  it("os 4 arquivos existem e exportam seu componente", () => {
    const expected: Record<string, string> = {
      "src/modules/menu/components/templates/minimal.tsx": "MinimalMenu",
      "src/modules/menu/components/templates/premium.tsx": "PremiumMenu",
      "src/modules/menu/components/templates/fastFood.tsx": "FastFoodMenu",
      "src/modules/menu/components/templates/natural.tsx": "NaturalMenu",
    };
    for (const [file, component] of Object.entries(expected)) {
      expect(existsSync(path.join(root, file))).toBe(true);
      expect(read(file)).toContain(`export function ${component}`);
    }
    expect(existsSync(path.join(root, "src/modules/menu/components/templates/shared.tsx"))).toBe(true);
  });
  it("cada template marca indisponivel esmaecido e usa as pecas comuns", () => {
    for (const file of TEMPLATE_FILES) {
      const src = stripComments(read(file));
      expect(src).toContain("grayscale"); // indisponivel legivel, sem opacity que apaga texto
      expect(src).toContain("ProductBadges");
      expect(src).toContain("ProductPhoto");
      expect(src).toContain("ContactBar");
      expect(src).toContain("MenuFooterNote");
      expect(src).toContain("MenuToolbar");
      expect(src).toContain("EmptyMenuNotice");
      expect(src).toContain("NoResultsNotice");
      expect(src).not.toMatch(/Adicionar ao pedido|carrinho|Pedir agora/i);
      expect(src).not.toContain("login");
    }
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain('data-empty-photo="compact"'); // placeholder elegante (etapa 1), sem texto cru no card
    expect(shared).not.toMatch(/>\s*Sem foto\s*</);
    expect(shared).toContain("Destaque");
    expect(shared).toContain("Indisponível");
    expect(shared).toContain("Este restaurante ainda não publicou itens no cardápio");
    expect(shared).toContain("Nenhum item encontrado para");
    expect(shared).toContain("WhatsApp");
    expect(shared).toContain("Instagram");
    expect(shared).toContain("Delivery");
    // FOOD ORDER: botao Pedir real nos templates; sem login de consumidor.
    expect(shared).toContain("AddToCartButton");
    // Sprint 3 B: plataforma só no crédito discreto do rodapé.
    expect(shared).toContain("MENU_PLATFORM_CREDIT");
    expect(shared).not.toContain("login");
  });
  it("cada template tem marcadores de layout proprios (nao e so estilo)", () => {
    const minimal = read("src/modules/menu/components/templates/minimal.tsx");
    expect(minimal).toContain("sm:h-24 sm:w-24");
    expect(minimal).toContain("flex gap-3");
    const premium = read("src/modules/menu/components/templates/premium.tsx");
    expect(premium).toContain("h-40 w-full sm:h-52"); // Premium compacto no mobile, nome fora da foto
    // Etapa 1 iFood: cabeçalho à esquerda, logo sobrepondo o banner.
    expect(premium).toContain("bg-ink-950");
    expect(premium).toContain("ring-4 ring-ink-950");
    expect(premium).toContain("-mt-10");
    const fastFood = read("src/modules/menu/components/templates/fastFood.tsx");
    expect(fastFood).toContain("grid-cols-2");
    expect(fastFood).toContain("uppercase");
    expect(fastFood).toContain("aspect-[4/3]");
    expect(fastFood).toContain("bg-[var(--menu-primary-strong"); // cor escurecida p/ contraste AA
    const natural = read("src/modules/menu/components/templates/natural.tsx");
    expect(natural).toContain("rounded-2xl"); // cantos simples (minimalista)
    expect(natural).toContain("bg-cream-50");
    expect(natural).toContain("h-36 w-full rounded-xl sm:h-44");
    // Grade e escolha do cliente (lista/grade) em todos os templates;
    // a identidade de cada um continua propria.
    expect(minimal).toContain("grid-cols-2");
    // Retrabalho UX/UI 2026-12-16: raio grande virou sistema comum;
    // a distincao fica no layout/identidade de cada template.
    expect(minimal).toContain("padStart(2"); // categorias numeradas editoriais
    expect(fastFood).toContain("border border-ink-200"); // sem sombra dura/borda grossa
  });
  it("MenuBrowser delega por variante e aplica cores e tipografia validas", () => {
    const browser = stripComments(read("src/modules/menu/components/MenuBrowser.tsx"));
    expect(browser).toContain("MinimalMenu");
    expect(browser).toContain("PremiumMenu");
    expect(browser).toContain("FastFoodMenu");
    expect(browser).toContain("NaturalMenu");
    expect(browser).toContain("templateVariant");
    expect(browser).toContain("typographyFontStack");
    expect(browser).toContain("--menu-font");
    expect(browser).toContain("--menu-primary");
    expect(browser).toContain("isValidHexColor");
    expect(browser).not.toContain("createServiceRoleClient");
    expect(browser).not.toContain('from("products")');
  });
});

describe("Fase 6 - Identidade no FOOD MANAGER", () => {
  it("pagina existe, roda no Edge e tem os campos de identidade", () => {
    const pagePath = "src/app/(manager)/manager/identity/page.tsx";
    expect(existsSync(path.join(root, pagePath))).toBe(true);
    const page = read(pagePath);
    expect(page).toContain('export const runtime = "edge"');
    expect(page).toContain('name="template_id"');
    expect(page).toContain('name="primary_color"');
    expect(page).toContain('name="secondary_color"');
    expect(page).toContain('name="typography"');
    expect(page).toContain('name="remove_logo"');
    expect(page).toContain('name="remove_banner"');
    expect(page).toContain("uploadLogoAction");
    expect(page).toContain("uploadBannerAction");
    expect(page).toContain("Disponível nos planos Grow e Pro");
    expect(page).toContain("/menu/${manager.tenant.slug}");
    // Navegacao por funcao vive em roles.ts (equipe/operacao 2026-12-16).
    expect(read("src/lib/auth/roles.ts")).toContain('"/manager/identity"');
    expect(read("src/app/(manager)/layout.tsx")).toContain("navForRole");
  });
  it("actions validam no backend: portao de plano, Zod, upsert e auditoria", () => {
    const actions = stripComments(read("src/app/(manager)/manager/identity/actions.ts"));
    expect(actions).toContain("templateAllowedByPlan");
    expect(actions).toContain("tenantBrandingSchema");
    expect(actions).toContain("upsertTenantBranding");
    expect(actions).toContain("recordManagerAudit");
    expect(actions).toContain('"branding.update"');
    expect(actions).toContain("uploadBrandingImageFile");
    expect(actions).toContain('revalidatePath("/manager/identity")');
    expect(actions).toContain("requireCatalogWriter");
    expect(actions).not.toContain("createServiceRoleClient");
  });
  it("servico de identidade faz upsert por tenant com cliente de sessao", () => {
    const service = read("src/modules/branding/service.ts");
    expect(service).toContain("upsertTenantBranding");
    expect(service).toContain('from("tenant_branding")');
    expect(service).toContain('onConflict: "tenant_id"');
    expect(service).not.toContain("createServiceRoleClient");
  });
  it("upload de logo/banner usa o bucket product-images em pasta propria", () => {
    const storage = read("src/lib/manager/storage.ts");
    expect(storage).toContain("uploadBrandingImageFile");
    expect(storage).toContain('`${tenantId}/branding/${kind}-');
    expect(storage).toContain("PRODUCT_IMAGES_BUCKET");
  });
  it("nenhuma migration nova foi necessaria: as colunas ja existem", () => {
    const branding = read("supabase/migrations/0004_branding.sql");
    for (const column of ["template_id", "logo_path", "banner_path", "primary_color", "secondary_color", "typography"]) {
      expect(branding).toContain(column);
    }
    expect(existsSync(path.join(root, "supabase/migrations/0015_branding.sql"))).toBe(false);
  });
});
