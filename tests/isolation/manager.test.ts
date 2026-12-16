import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { parsePriceBRL } from "@/lib/manager/forms";
import { isWithinLimit, PROPOSED_LIMITS } from "@/lib/plans/limits";
import { canManageCatalog, canManageMembers } from "@/lib/auth/roles";
import {
  addonGroupSchema,
  addonOptionSchema,
  categorySchema,
  productSchema,
  updateCategorySchema,
  updateProductSchema,
} from "@/modules/catalog/schemas";
import { BLOCKED_TENANT_STATUSES, isTenantBlocked } from "@/lib/auth/manager";
import { createTicketSchema } from "@/modules/support/schemas";
import { openingHoursSchema, tenantSettingsSchema } from "@/modules/branding/schemas";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("FOOD MANAGER - validacao de catalogo (Fase 4)", () => {
  it("categoria: aceita nome e ordem, rejeita nome vazio e ordem negativa", () => {
    expect(categorySchema.parse({ tenant_id: "00000000-0000-0000-0000-000000000000", name: "Lanches" }).name).toBe("Lanches");
    expect(() => categorySchema.parse({ tenant_id: "00000000-0000-0000-0000-000000000000", name: "" })).toThrow();
    expect(() => categorySchema.parse({ tenant_id: "00000000-0000-0000-0000-000000000000", name: "X", sort_order: -1 })).toThrow();
    expect(() => categorySchema.parse({ tenant_id: "nao-uuid", name: "X" })).toThrow();
  });
  it("produto: aceita preco em centavos, rejeita preco negativo e categoria sem uuid", () => {
    const base = {
      tenant_id: "00000000-0000-0000-0000-000000000000",
      category_id: "00000000-0000-0000-0000-000000000001",
      name: "X-Burger",
      price_cents: 1250,
    };
    expect(productSchema.parse(base).price_cents).toBe(1250);
    expect(() => productSchema.parse({ ...base, price_cents: -1 })).toThrow();
    expect(() => productSchema.parse({ ...base, category_id: "abc" })).toThrow();
    expect(() => productSchema.parse({ ...base, name: "" })).toThrow();
  });
  it("atualizacao exige id uuid valido", () => {
    expect(() =>
      updateCategorySchema.parse({ id: "nao-uuid", tenant_id: "00000000-0000-0000-0000-000000000000", name: "X" }),
    ).toThrow();
    expect(() =>
      updateProductSchema.parse({
        id: "00000000-0000-0000-0000-000000000000",
        tenant_id: "00000000-0000-0000-0000-000000000000",
        category_id: "00000000-0000-0000-0000-000000000001",
        name: "X",
        price_cents: 100,
      }),
    ).not.toThrow();
  });
  it("grupo de adicionais: max_choices precisa ser >= min_choices", () => {
    const base = { tenant_id: "00000000-0000-0000-0000-000000000000", name: "Extras" };
    expect(addonGroupSchema.parse({ ...base, min_choices: 0, max_choices: 3 }).max_choices).toBe(3);
    expect(() => addonGroupSchema.parse({ ...base, min_choices: 2, max_choices: 1 })).toThrow();
    expect(() => addonOptionSchema.parse({
      tenant_id: "00000000-0000-0000-0000-000000000000",
      group_id: "00000000-0000-0000-0000-000000000001",
      name: "Queijo",
      extra_price_cents: -50,
    })).toThrow();
  });
});

describe("FOOD MANAGER - preco digitado em reais vira centavos", () => {
  it("parsePriceBRL aceita virgula e ponto, rejeita texto e negativos", () => {
    expect(parsePriceBRL("12,50")).toBe(1250);
    expect(parsePriceBRL("12.50")).toBe(1250);
    expect(parsePriceBRL("12")).toBe(1200);
    expect(parsePriceBRL("0,00")).toBe(0);
    expect(parsePriceBRL("")).toBeNull();
    expect(parsePriceBRL("doze")).toBeNull();
    expect(parsePriceBRL("-5,00")).toBeNull();
    expect(parsePriceBRL("12,999")).toBeNull();
    expect(parsePriceBRL(null)).toBeNull();
  });
});

describe("FOOD MANAGER - limites de plano e cargos", () => {
  it("limite bloqueia quando atinge o maximo (current >= max)", () => {
    expect(isWithinLimit(29, PROPOSED_LIMITS.start.max_products)).toBe(true);
    expect(isWithinLimit(30, PROPOSED_LIMITS.start.max_products)).toBe(false);
    expect(isWithinLimit(9, PROPOSED_LIMITS.start.max_categories)).toBe(true);
    expect(isWithinLimit(10, PROPOSED_LIMITS.start.max_categories)).toBe(false);
  });
  it("staff e somente leitura; manager e owner escrevem e gerenciam equipe", () => {
    expect(canManageCatalog("staff")).toBe(false);
    expect(canManageCatalog("manager")).toBe(true);
    expect(canManageCatalog("owner")).toBe(true);
    // Equipe (2026-12-16): dono ou gerente cadastram funcionarios;
    // gerente nao mexe em dono (trava no servico de equipe).
    expect(canManageMembers("manager")).toBe(true);
    expect(canManageMembers("owner")).toBe(true);
    expect(canManageMembers("staff")).toBe(false);
  });
});

describe("FOOD MANAGER - configuracoes e suporte", () => {
  it("horarios: aceita HH:MM, rejeita hora invalida", () => {
    const parsedHours = openingHoursSchema.parse({ seg: { open: "09:00", close: "18:00" } });
    expect(parsedHours.seg?.open).toBe("09:00");
    expect(() => openingHoursSchema.parse({ seg: { open: "9h", close: "18:00" } })).toThrow();
    expect(() => openingHoursSchema.parse({ seg: { open: "25:00", close: "18:00" } })).toThrow();
  });
  it("settings: aceita colunas reais de tenant_settings, sem campo inventado", () => {
    const parsed = tenantSettingsSchema.parse({
      tenant_id: "00000000-0000-0000-0000-000000000000",
      opening_hours: {},
      external_links: { delivery_url: "https://exemplo.com" },
      contacts: { whatsapp: "(47) 99999-0000" },
    });
    expect(parsed.contacts.whatsapp).toBe("(47) 99999-0000");
    expect(() => tenantSettingsSchema.parse({ tenant_id: "x", opening_hours: {} })).toThrow();
  });
  it("chamado: exige assunto e mensagem com tamanho minimo", () => {
    expect(
      createTicketSchema.parse({
        tenant_id: "00000000-0000-0000-0000-000000000000",
        subject: "Ajuda",
        message: "Nao consigo subir foto.",
      }).subject,
    ).toBe("Ajuda");
    expect(() =>
      createTicketSchema.parse({ tenant_id: "00000000-0000-0000-0000-000000000000", subject: "Oi", message: "x" }),
    ).toThrow();
  });
});

describe("FOOD MANAGER - tenant suspenso/cancelado bloqueado (auditoria gap 2)", () => {
  it("suspended e cancelled bloqueiam; active e trial entram", () => {
    expect(isTenantBlocked("suspended")).toBe(true);
    expect(isTenantBlocked("cancelled")).toBe(true);
    expect(isTenantBlocked("active")).toBe(false);
    // trial e o padrao de criacao (0002): bloquear trancaria o primeiro uso.
    expect(isTenantBlocked("trial")).toBe(false);
    expect(BLOCKED_TENANT_STATUSES).toEqual(["suspended", "cancelled"]);
  });
  it("requireManager redireciona tenant bloqueado para /manager/suspended", () => {
    const guard = read("src/lib/auth/manager.ts");
    // P0-3: estado diagnosticavel — blocked nasce de isTenantBlocked e
    // o destino do portao e a pagina de suspenso.
    expect(guard).toContain("isTenantBlocked(facts.manager.tenant.status)");
    expect(guard).toContain('return "/manager/suspended"');
    expect(guard).toContain("managerLoginRedirectPath(state");
    // o status vem da leitura do tenant no banco, nunca do cliente
    expect(guard).toContain('.from("tenants")');
  });
  it("pagina de suspensao existe fora do grupo com layout (sem loop) e explica o bloqueio", () => {
    const page = read("src/app/manager/suspended/page.tsx");
    expect(page).toContain("suspenso");
    expect(page).toContain("getCurrentManager");
    expect(page).not.toContain("requireManager");
    expect(existsSync(path.join(root, "src/app/(manager)/manager/suspended/page.tsx"))).toBe(false);
    // login com sessao valida de tenant bloqueado cai na pagina, nao no painel
    expect(read("src/app/manager/login/page.tsx")).toContain('redirect("/manager/suspended")');
  });
  it("Master nao e afetado: o portao de admin nao le status de tenant", () => {
    const master = read("src/lib/auth/master.ts");
    expect(master).toContain("platform_admin");
    expect(master).not.toContain("isTenantBlocked");
    expect(master).not.toContain("suspended");
    expect(master).not.toContain("cancelled");
  });
});

describe("FOOD MANAGER - guarda de acesso e estrutura (estatico)", () => {
  it("portao do Manager existe e resolve o tenant por tenant_members", () => {
    const guard = read("src/lib/auth/manager.ts");
    expect(guard).toContain("tenant_members");
    expect(guard).toContain("requireManager");
    expect(guard).not.toContain("platform_admin");
    expect(existsSync(path.join(root, "src/app/manager/login/page.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/(manager)/layout.tsx"))).toBe(true);
  });
  it("rotas do Manager existem; login fica fora do grupo com layout", () => {
    for (const p of [
      "src/app/(manager)/manager/page.tsx",
      "src/app/(manager)/manager/catalog/page.tsx",
      "src/app/(manager)/manager/catalog/products/[id]/page.tsx",
      "src/app/(manager)/manager/addons/page.tsx",
      "src/app/(manager)/manager/settings/page.tsx",
      "src/app/(manager)/manager/subscription/page.tsx",
      "src/app/(manager)/manager/support/page.tsx",
      "src/app/(manager)/manager/stats/page.tsx",
    ]) {
      expect(existsSync(path.join(root, p)), p).toBe(true);
    }
  });
  it("nenhuma migration nova nesta fase: catalogo ja existe desde 0005", () => {
    const files = readdirSync(path.join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql"));
    expect(files).not.toContain("0013_manager.sql");
    const sql0005 = read("supabase/migrations/0005_catalog.sql");
    for (const t of ["categories", "products", "product_images", "addon_groups", "addon_options", "product_addon_groups"]) {
      expect(sql0005).toContain(`create table public.${t}`);
    }
    expect(read("supabase/migrations/0004_branding.sql")).toContain("create table public.tenant_settings");
  });
  it("escritas do Manager usam cliente de sessao (RLS), nunca service_role no browser", () => {
    const actions = read("src/app/(manager)/manager/catalog/actions.ts");
    expect(actions).toContain("requireCatalogWriter");
    expect(actions).not.toContain("createServiceRoleClient");
    expect(actions).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(read("src/lib/manager/forms.ts")).toContain("createSessionClient");
    expect(read("src/lib/supabase/client.ts")).not.toContain("SERVICE_ROLE");
  });
  it("paginas fora de escopo aparecem como informacao, nao como rota quebrada", () => {
    const dashboard = read("src/app/(manager)/manager/page.tsx");
    // Pedidos (FOOD ORDER, puxado p/ antes do Asaas) ja e rota real e
    // o dashboard linka para ela. Sprint 3: o card de promessa futura
    // ("Em breve"/Fase 8) saiu da tela principal do dono.
    expect(dashboard).not.toContain("Em breve");
    expect(dashboard).toContain("/manager/orders");
    expect(dashboard).toContain("/manager/qr");
    expect(dashboard).toContain("/manager/identity");
    expect(dashboard).not.toContain("ainda nao disponivel.\" },\n  { title: \"Identidade");
  });
});
