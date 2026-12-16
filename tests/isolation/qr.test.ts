import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { PROPOSED_LIMITS } from "@/lib/plans/limits";
import { customDomainSchema, tableSchema } from "@/modules/qr/schemas";
import { menuUrl, qrModules, qrSvg, resolvePublicOrigin, tableMenuUrl } from "@/modules/qr/url";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1")
    .replace(/(^|\s)--.*$/gm, "$1");

describe("Fase 7 - URLs publicas do QR", () => {
  it("origem: NEXT_PUBLIC_SITE_URL vence; senao origem da requisicao", () => {
    expect(resolvePublicOrigin("https://katagrowth.pages.dev/", "outro.host", "https")).toBe(
      "https://katagrowth.pages.dev",
    );
    expect(resolvePublicOrigin("", "katagrowth.pages.dev", "https")).toBe("https://katagrowth.pages.dev");
    expect(resolvePublicOrigin(undefined, "localhost:3000", "http")).toBe("http://localhost:3000");
    expect(resolvePublicOrigin("nao-e-url", null, null)).toBe("");
  });

  it("menu geral e mesa seguem o formato documentado p/ Fase 9", () => {
    expect(menuUrl("https://katagrowth.pages.dev", "cantina-teste")).toBe(
      "https://katagrowth.pages.dev/menu/cantina-teste",
    );
    expect(tableMenuUrl("https://katagrowth.pages.dev", "cantina-teste", 7, "abc123")).toBe(
      "https://katagrowth.pages.dev/menu/cantina-teste?mesa=7&qr=abc123",
    );
  });

  it("QR real: matriz quadrada, cantos de localizacao escuros, SVG gerado", () => {
    const modules = qrModules("https://katagrowth.pages.dev/menu/cantina-teste");
    expect(modules.length).toBeGreaterThanOrEqual(21);
    expect(modules.every((row) => row.length === modules.length)).toBe(true);
    expect(modules[0][0]).toBe(true);
    expect(modules[0][modules.length - 1]).toBe(true);
    expect(modules[modules.length - 1][0]).toBe(true);
    const svg = qrSvg("https://katagrowth.pages.dev/menu/cantina-teste");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<path");
    // URLs diferentes geram QRs diferentes (nao e imagem fixa).
    expect(qrSvg("https://katagrowth.pages.dev/menu/outra")).not.toBe(svg);
  });
});

describe("Fase 7 - validacao de mesa e dominio (Zod)", () => {
  it("mesa valida; numero fora do intervalo e rotulo longo nao", () => {
    expect(tableSchema.safeParse({ number: 1, label: "Varanda" }).success).toBe(true);
    expect(tableSchema.safeParse({ number: 12, label: "" }).data?.label).toBeNull();
    expect(tableSchema.safeParse({ number: 0 }).success).toBe(false);
    expect(tableSchema.safeParse({ number: 10000 }).success).toBe(false);
    expect(tableSchema.safeParse({ number: 1.5 }).success).toBe(false);
    expect(tableSchema.safeParse({ number: 3, label: "x".repeat(61) }).success).toBe(false);
  });

  it("dominio personalizado: hostname puro, sem plataforma", () => {
    expect(customDomainSchema.safeParse({ domain: "Cardapio.Meu-Restaurante.com.br" }).data?.domain).toBe(
      "cardapio.meu-restaurante.com.br",
    );
    expect(customDomainSchema.safeParse({ domain: "https://meu-restaurante.com.br" }).success).toBe(false);
    expect(customDomainSchema.safeParse({ domain: "meu-restaurante.com.br/menu" }).success).toBe(false);
    expect(customDomainSchema.safeParse({ domain: "cantina-teste.katagrowth.com.br" }).success).toBe(false);
    expect(customDomainSchema.safeParse({ domain: "katagrowth.pages.dev" }).success).toBe(false);
    expect(customDomainSchema.safeParse({ domain: "sem-dominio" }).success).toBe(false);
  });

  it("portoes de plano propostos: mesas e dominios (D2)", () => {
    expect(PROPOSED_LIMITS.start.max_tables).toBe(0);
    expect(PROPOSED_LIMITS.grow.max_tables).toBe(20);
    expect(PROPOSED_LIMITS.pro.max_tables).toBe(100);
    expect(PROPOSED_LIMITS.start.max_custom_domains).toBe(0);
    expect(PROPOSED_LIMITS.grow.max_custom_domains).toBe(1);
    expect(PROPOSED_LIMITS.pro.max_custom_domains).toBe(3);
  });
});

describe("Fase 7 - estrutura estatica (rotas, tenant da sessao, sem segredo)", () => {
  const files = [
    "src/app/(manager)/manager/qr/page.tsx",
    "src/app/(manager)/manager/qr/actions.ts",
    "src/app/(manager)/manager/domains/page.tsx",
    "src/app/(manager)/manager/domains/actions.ts",
    "src/modules/qr/service.ts",
    "src/modules/qr/schemas.ts",
    "src/modules/qr/url.ts",
    "src/modules/qr/types.ts",
    "src/modules/qr/components/QrCard.tsx",
  ];

  it("arquivos existem e rotas dinamicas exportam runtime edge", () => {
    for (const f of files) expect(existsSync(path.join(root, f)), f).toBe(true);
    for (const f of [files[0], files[2]]) {
      expect(read(f)).toContain('export const runtime = "edge"');
    }
  });

  it("actions usam requireCatalogWriter e tenant da sessao, sem service_role", () => {
    for (const f of [files[1], files[3], files[4]]) {
      const code = stripComments(read(f));
      expect(code).not.toContain("service_role");
      expect(code).not.toContain("createServiceRoleClient");
    }
    expect(read(files[1])).toContain("requireCatalogWriter");
    expect(read(files[3])).toContain("requireCatalogWriter");
    expect(read(files[4])).toContain("tenant_id: tenantId");
  });

  it("menu publico continua sem service_role e exibe mesa valida", () => {
    const menuPage = stripComments(read("src/app/menu/[domain]/page.tsx"));
    expect(menuPage).not.toContain("service_role");
    // Faixa de mesa fixa vive no MenuBrowser (menu+carrinho+checkout).
    const browser = stripComments(read("src/modules/menu/components/MenuBrowser.tsx"));
    expect(browser).toContain("Mesa {tableNumber} — pedido para esta mesa");
  });

  it("dashboard nao anuncia mais Identidade/QR como indisponiveis", () => {
    const dashboard = read("src/app/(manager)/manager/page.tsx");
    expect(dashboard).not.toContain("edicao chega na Fase 6");
    expect(dashboard).not.toContain("QR Codes e mesas\", phase: \"Fase 7\"");
    expect(dashboard).toContain('href="/manager/qr"');
    expect(dashboard).toContain('href="/manager/identity"');
  });

  it("migration 0015 registra grants e documenta duplicidade do 0014", () => {
    const migration = read("supabase/migrations/0015_authenticated_grants.sql");
    expect(migration).toContain("0014_menu_anon_grants.sql");
    expect(migration).toContain("0014_menu_auth_grants.sql");
    expect(migration).toContain("2026-12-15");
    for (const table of ["tenant_members", "tenants", "profiles", "tenant_domains", '"tables"', "qr_codes", "audit_logs"]) {
      expect(migration).toContain(`public.${table} to authenticated`);
    }
    // Nenhum arquivo 0014 foi apagado/renomeado.
    expect(existsSync(path.join(root, "supabase/migrations/0014_menu_anon_grants.sql"))).toBe(true);
    expect(existsSync(path.join(root, "supabase/migrations/0014_menu_auth_grants.sql"))).toBe(true);
  });
});
