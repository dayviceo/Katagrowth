import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pickPreviewProduct, templatePreviewSpec } from "@/modules/branding/preview";
import { MENU_PLATFORM_CREDIT, emptyPhotoClass } from "@/modules/menu/helpers";
import type { TemplateVariant } from "@/modules/menu/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const VARIANTS: TemplateVariant[] = ["minimal", "premium", "fast_food", "natural"];
const TEMPLATE_FILES: Record<TemplateVariant, string> = {
  minimal: "src/modules/menu/components/templates/minimal.tsx",
  premium: "src/modules/menu/components/templates/premium.tsx",
  fast_food: "src/modules/menu/components/templates/fastFood.tsx",
  natural: "src/modules/menu/components/templates/natural.tsx",
};

const product = (overrides: Record<string, unknown> = {}) => ({
  id: "p1",
  category_id: "c1",
  name: "Produto real",
  description: null,
  price_cents: 2590,
  is_available: true,
  is_featured: false,
  sort_order: 0,
  ...overrides,
});
const categories = [{ id: "c1", name: "Lanches" }];
const url = (storagePath: string) => `https://cdn.exemplo/${storagePath}`;

describe("Sprint 3 B - prévia usa produto real do tenant", () => {
  it("prefere disponível+destaque com foto; foto é a primeira aprovada", () => {
    const chosen = pickPreviewProduct(
      [
        product({ id: "sem-foto", name: "Sem foto", is_featured: true, sort_order: 0 }),
        product({ id: "com-foto", name: "Com foto", sort_order: 1 }),
        product({ id: "destaque-foto", name: "Destaque com foto", is_featured: true, sort_order: 2 }),
      ],
      categories,
      [
        { product_id: "destaque-foto", storage_path: "b.jpg", sort_order: 2 },
        { product_id: "destaque-foto", storage_path: "a.jpg", sort_order: 1 },
        { product_id: "com-foto", storage_path: "c.jpg", sort_order: 0 },
      ],
      url,
    );
    expect(chosen?.id).toBe("destaque-foto");
    expect(chosen?.image_url).toBe("https://cdn.exemplo/a.jpg");
    expect(chosen?.category_name).toBe("Lanches");
    expect(chosen?.price_cents).toBe(2590);
  });

  it("produto real sem foto continua sendo o da prévia, com image_url null", () => {
    const chosen = pickPreviewProduct([product()], categories, [], url);
    expect(chosen?.name).toBe("Produto real");
    expect(chosen?.image_url).toBeNull();
  });

  it("sem produto cadastrado devolve null (nunca item fictício)", () => {
    expect(pickPreviewProduct([], categories, [], url)).toBeNull();
  });

  it("indisponível só entra se não houver disponível", () => {
    const chosen = pickPreviewProduct(
      [
        product({ id: "off", name: "Indisponível", is_available: false, is_featured: true }),
        product({ id: "on", name: "Disponível", sort_order: 9 }),
      ],
      categories,
      [{ product_id: "off", storage_path: "off.jpg", sort_order: 0 }],
      url,
    );
    expect(chosen?.id).toBe("on");
  });

  it("serviço busca só do próprio tenant, foto aprovada e não removida", () => {
    const service = stripComments(read("src/modules/branding/service.ts"));
    expect(service).toContain("getTemplatePreviewProduct");
    expect(service).toContain('from("products")');
    expect(service).toContain('from("product_images")');
    expect(service).toContain('.eq("tenant_id", tenantId)');
    expect(service).toContain('.eq("approved", true)');
    expect(service).toContain('.is("deleted_at", null)');
    expect(service).not.toContain("createServiceRoleClient");
  });
});

describe("Sprint 3 B - 4 prévias diferenciadas, fiéis ao template", () => {
  it("specs dos 4 templates são todas distintas", () => {
    const specs = VARIANTS.map((v) => templatePreviewSpec(v));
    expect(new Set(specs.map((s) => JSON.stringify(s))).size).toBe(4);
    expect(templatePreviewSpec("minimal")).toMatchObject({
      background: "white",
      categoryStyle: "numbered",
      productLayout: "row",
      buttonStyle: "outline",
    });
    expect(templatePreviewSpec("premium")).toMatchObject({
      background: "dark",
      headerAlign: "center",
      categoryStyle: "ruled",
    });
    expect(templatePreviewSpec("fast_food")).toMatchObject({
      headerBand: true,
      nameUppercase: true,
      logoShape: "rounded",
      categoryStyle: "band",
    });
    expect(templatePreviewSpec("natural")).toMatchObject({
      headerAlign: "center",
      categoryStyle: "leaf",
    });
    expect(templatePreviewSpec("desconhecido").variant).toBe("minimal");
  });

  it("miniatura monta nome/logo/banner/cor/produto reais, sem botão morto", () => {
    const preview = stripComments(read("src/modules/branding/components/TemplatePreview.tsx"));
    expect(preview).toContain("data-template-preview");
    expect(preview).toContain("restaurantName");
    expect(preview).toContain("logoUrl");
    expect(preview).toContain("bannerUrl");
    expect(preview).toContain("product.image_url");
    expect(preview).toContain("Sem foto");
    expect(preview).toContain("menuColorVars");
    expect(preview).toContain("typographyFontStack");
    expect(preview).toContain("formatBRL(product.price_cents)");
    expect(preview).not.toContain("<button");
    // Marcadores fiéis de cada layout real.
    expect(preview).toContain("bg-ink-950"); // Premium escuro
    expect(preview).toContain("uppercase"); // Fast Food caixa alta
    expect(preview).toContain("Leaf"); // Natural
    expect(preview).toContain(">01<"); // Minimal numerado
  });

  it("Identidade usa a prévia, marca o atual e mantém gate/salvamento", () => {
    const page = read("src/app/(manager)/manager/identity/page.tsx");
    expect(page).toContain("<TemplatePreview");
    expect(page).toContain("getTemplatePreviewProduct");
    expect(page).toContain("product={previewProduct}");
    expect(page).toContain(">Atual</Badge>");
    expect(page).toContain("Disponível nos planos Grow e Pro");
    expect(page).toContain("disabled={!canWrite || !allowed}");
    expect(page).toContain('name="template_id"');
    expect(page).toContain("saveIdentityAction");
    // A barra de cor idêntica nos 4 templates não existe mais.
    expect(page).not.toContain('className="mb-1 h-12 rounded-2xl"');
  });
});

describe("Sprint 3 B - marca do restaurante manda no cardápio", () => {
  it("crédito da plataforma é só a frase discreta do rodapé", () => {
    expect(MENU_PLATFORM_CREDIT).toBe("Cardápio por KataGrowth");
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain("MENU_PLATFORM_CREDIT");
    expect(shared).not.toContain("Cardápio digital KataGrowth");
    expect(shared).not.toContain("Template:");
  });

  it("logo real ou monograma do restaurante; nunca marca da plataforma", () => {
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain("export function RestaurantLogo");
    expect(shared).toContain("Logo de ${restaurantName}");
    expect(shared).toContain("charAt(0).toUpperCase()");
    for (const variant of VARIANTS) {
      const src = stripComments(read(TEMPLATE_FILES[variant]));
      expect(src).toContain("<RestaurantLogo");
      expect(src).toContain("restaurantName={data.tenant.name}");
      expect(src).toContain("branding?.banner_url");
      expect(src).toContain("{data.tenant.name}");
      expect(src).not.toContain("KataGrowth");
      expect(src).not.toContain("templateName=");
    }
  });

  it("título da aba é do restaurante e o manifest por tenant fica", () => {
    const page = stripComments(read("src/app/menu/[domain]/page.tsx"));
    expect(page).toContain("loadMenuManifestInfo");
    expect(page).toContain("${restaurantName} — Cardápio");
    expect(page).toContain("/manifest.webmanifest`");
    expect(page).not.toContain("Cardápio | KataGrowth");
  });
});

describe("Sprint 3 B - 'Sem foto' compacto nos 4 templates, lista e grade", () => {
  it("altura contida (máx. h-20) em todas as combinações", () => {
    for (const variant of VARIANTS) {
      for (const viewMode of ["list", "grid"] as const) {
        const cls = emptyPhotoClass(variant, viewMode);
        const height = Number(cls.match(/\bh-(\d+)\b/)?.[1]);
        expect(height).toBeGreaterThan(0);
        expect(height).toBeLessThanOrEqual(20);
        expect(cls).not.toContain("aspect-");
      }
      expect(emptyPhotoClass(variant, "grid")).toContain("h-12");
    }
  });

  it("templates usam emptyPhotoClass e o bloco tem ícone discreto", () => {
    for (const variant of VARIANTS) {
      const src = stripComments(read(TEMPLATE_FILES[variant]));
      expect(src).toContain(`emptyPhotoClass("${variant}", viewMode)`);
    }
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain('data-empty-photo="compact"');
    expect(shared).toContain('data-empty-photo="compact"'); // placeholder elegante (etapa 1), sem texto cru no card
    expect(shared).not.toMatch(/>\s*Sem foto\s*</);
    expect(shared).toContain("text-xs");
  });
});
