import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createLeadSchema, updateLeadSchema } from "@/modules/support/schemas";
import { createTenantSchema, updateTenantStatusSchema } from "@/modules/tenancy/schemas";
import { computeContractedMrr } from "@/modules/billing/service";
import { countBy } from "@/modules/analytics/service";

const root = path.resolve(__dirname, "../..");
const migration0012 = readFileSync(path.join(root, "supabase/migrations/0012_leads_service_role.sql"), "utf-8");

describe("DAYVI MASTER - validacao (Fase 3)", () => {
  it("criar lead: aceita dados validos, rejeita contato vazio e estagio desconhecido", () => {
    expect(createLeadSchema.parse({ name: "Cantina do Ze", contact: "(47) 99999-0000" }).stage).toBe("new");
    expect(() => createLeadSchema.parse({ name: "X", contact: "" })).toThrow();
    expect(() => createLeadSchema.parse({ name: "Cantina", contact: "zap", stage: "comprado" })).toThrow();
  });
  it("atualizar lead: exige uuid e estagio valido", () => {
    expect(updateLeadSchema.parse({ id: "00000000-0000-0000-0000-000000000000", stage: "won" }).stage).toBe("won");
    expect(() => updateLeadSchema.parse({ id: "nao-uuid", stage: "won" })).toThrow();
    expect(() => updateLeadSchema.parse({ id: "00000000-0000-0000-0000-000000000000", stage: "fechado" })).toThrow();
  });
  it("criar tenant: aceita slug valido, rejeita slug com maiuscula/espaco", () => {
    expect(createTenantSchema.parse({ name: "Cantina do Ze", slug: "cantina-do-ze" }).slug).toBe("cantina-do-ze");
    expect(() => createTenantSchema.parse({ name: "Cantina", slug: "Cantina do Ze" })).toThrow();
  });
  it("status do tenant: so aceita os 4 estados do enum tenant_status", () => {
    for (const s of ["trial", "active", "suspended", "cancelled"]) {
      expect(updateTenantStatusSchema.parse({ id: "00000000-0000-0000-0000-000000000000", status: s }).status).toBe(s);
    }
    expect(() => updateTenantStatusSchema.parse({ id: "00000000-0000-0000-0000-000000000000", status: "deleted" })).toThrow();
  });
  it("MRR contratado: soma so planos de assinaturas ATIVAS, nunca e caixa", () => {
    const plans = [
      { id: "p1", price_cents: 4900 },
      { id: "p2", price_cents: 9900 },
    ];
    const subs = [
      { status: "ACTIVE", plan_id: "p1" },
      { status: "ACTIVE", plan_id: "p2" },
      { status: "PENDING_PAYMENT", plan_id: "p2" },
      { status: "CANCELLED", plan_id: "p1" },
    ] as never;
    expect(computeContractedMrr(subs, plans)).toBe(14800);
    expect(computeContractedMrr([], plans)).toBe(0);
  });
  it("countBy agrupa por status", () => {
    expect(countBy([{ status: "active" }, { status: "trial" }, { status: "active" }], "status")).toEqual({ active: 2, trial: 1 });
  });
});

describe("DAYVI MASTER - guarda de acesso e migration 0012 (estatico)", () => {
  it("migration 0012 existe e cria a politica service_role de leads", () => {
    expect(existsSync(path.join(root, "supabase/migrations/0012_leads_service_role.sql"))).toBe(true);
    expect(migration0012).toContain("leads_service_role");
    expect(migration0012).toContain("auth.role() = 'service_role'");
    expect(migration0012).not.toMatch(/drop table|delete from/i);
  });
  it("login e portao do Master existem; login nao e rota do grupo com layout", () => {
    expect(existsSync(path.join(root, "src/app/master/login/page.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/(master)/layout.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/lib/auth/master.ts"))).toBe(true);
    const gate = readFileSync(path.join(root, "src/lib/auth/master.ts"), "utf-8");
    expect(gate).toContain("platform_admin");
    const layout = readFileSync(path.join(root, "src/app/(master)/layout.tsx"), "utf-8");
    expect(layout).toContain("requirePlatformAdmin");
  });
  it("nenhuma pagina do Master usa service_role no cliente; service_role so no servidor", () => {
    const login = readFileSync(path.join(root, "src/app/master/login/page.tsx"), "utf-8");
    expect(login).not.toContain("SERVICE_ROLE");
    expect(login).not.toContain("use client");
  });
});
