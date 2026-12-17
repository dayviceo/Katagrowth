import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  publicLeadSchema,
  publicLeadToLeadRow,
  registerAttempt,
  submitPublicLead,
} from "@/modules/support/public-lead";

/**
 * Auditoria Etapa 3 — Frente B: home que vende (planos + lead real).
 * Planos/preços/limites honestos, lead validado gravando na tabela
 * `leads` do Master sem fingir sucesso, nenhuma promessa de
 * pagamento online (Fase 8 pendente) e nenhum brand-* fixo na home.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const home = read("src/app/page.tsx");
const form = read("src/app/HomeLeadForm.tsx");
const action = read("src/app/home-lead-actions.ts");

const VALID = {
  restaurante: "Cantina da Maria",
  nomeResponsavel: "Maria Silva",
  whatsapp: "(47) 99999-9999",
  cidade: "Blumenau - SC",
  plano: "grow",
  site: "",
};

/** Cliente falso no formato que createLead usa: from().insert().select().single(). */
function fakeClient(result: { data: unknown; error: unknown }) {
  const insert = vi.fn(() => ({
    select: () => ({ single: async () => result }),
  }));
  const client = { from: vi.fn(() => ({ insert })) };
  return { client: client as unknown as SupabaseClient, insert, from: client.from };
}

describe("etapa 3 home — planos, preços e limites honestos", () => {
  it("Start R$ 49, Grow R$ 99 e Pro R$ 199 por mês", () => {
    expect(home).toMatch(/Start/);
    expect(home).toContain("R$ 49");
    expect(home).toMatch(/Grow/);
    expect(home).toContain("R$ 99");
    expect(home).toMatch(/Pro/);
    expect(home).toContain("R$ 199");
    expect(home).toContain("/mês");
  });

  it("templates: Minimal no Start, todos (Premium/Fast Food/Natural) no Grow/Pro", () => {
    expect(home).toContain("Template Minimal");
    expect(home).toContain("Minimal, Premium, Fast Food e Natural");
  });

  it("mesas QR 0/20/100 e domínios 0/1/3 como limites de lançamento", () => {
    expect(home).toContain("Sem QR por mesa");
    expect(home).toContain("até 20 mesas");
    expect(home).toContain("até 100 mesas");
    expect(home).toContain("Sem domínio personalizado");
    expect(home).toContain("1 domínio personalizado");
    expect(home).toContain("3 domínios personalizados");
    expect(home).toMatch(/limites de lançamento, confirmados na implantação/i);
  });

  it("Grow destacado sem prova social inventada", () => {
    expect(home).toContain("Recomendado para a maioria");
    expect(home).not.toMatch(/mais escolhido|mais vendido|clientes satisfeitos|\d+\s*restaurantes/i);
  });

  it("demonstração, painel e equipe com entrada clara e honesta", () => {
    expect(home).toContain("/menu/cantina-teste");
    expect(home).toContain("/manager/login");
    expect(home).toMatch(/equipe \(garçom, cozinha e entregador\) entra pelo convite/i);
  });
});

describe("etapa 3 home — sem promessa de pagamento online", () => {
  it("diz que ainda não há pagamento online/assinatura automática", () => {
    expect(home).toMatch(/ainda não há pagamento online/i);
    expect(home).toMatch(/cobrança[\s\S]*?combinada|combinar[\s\S]*?cobrança/i);
    expect(form).toMatch(/ainda não há pagamento online/i);
  });

  it("não promete checkout, cartão ou ativação imediata", () => {
    const tudo = `${home}\n${form}`;
    expect(tudo).not.toMatch(/pague agora|assine agora|checkout|cartão de crédito|ativação imediata|comece grátis|teste grátis/i);
  });
});

describe("etapa 3 home — visual nos tokens, sem brand-* fixo", () => {
  it("home e formulário sem classes brand-/ink- fixas", () => {
    expect(home).not.toMatch(/\b(?:bg|text|border|hover:bg)-brand-\d/);
    expect(home).not.toMatch(/\b(?:bg|text|border)-ink-\d/);
    expect(form).not.toMatch(/\b(?:bg|text|border|hover:bg)-brand-\d/);
    expect(home).toContain("var(--kg-on-primary-soft)"); // Parte C: verde via token/logo, sem brand fixo
    expect(home).toContain("var(--kg-text)");
    expect(home).toContain("var(--kg-bg)");
  });

  it("alvos de toque >= 44px nos CTAs e campos", () => {
    expect(home).toContain("min-h-12");
    expect(home).toContain("min-h-11");
    expect(form).toContain("min-h-12");
  });
});

describe("etapa 3 home — lead valida e grava no mecanismo do Master", () => {
  it("schema aceita lead válido e recusa WhatsApp/campos inválidos", () => {
    expect(publicLeadSchema.safeParse(VALID).success).toBe(true);
    expect(publicLeadSchema.safeParse({ ...VALID, whatsapp: "123" }).success).toBe(false);
    expect(publicLeadSchema.safeParse({ ...VALID, restaurante: "A" }).success).toBe(false);
    expect(publicLeadSchema.safeParse({ ...VALID, plano: "enterprise" }).success).toBe(false);
  });

  it("mapeia para a linha de `leads` sem migration (source home, plano no next_action)", () => {
    const row = publicLeadToLeadRow(publicLeadSchema.parse(VALID));
    expect(row.name).toBe("Cantina da Maria");
    expect(row.contact).toBe("+5547999999999");
    expect(row.source).toBe("home");
    expect(row.stage).toBe("new");
    expect(row.next_action).toContain("Maria Silva");
    expect(row.next_action).toContain("Blumenau - SC");
    expect(row.next_action).toContain("Grow (R$ 99/mês)");
    expect(row.next_action.length).toBeLessThanOrEqual(200);
  });

  it("sucesso só depois do insert confirmado na tabela leads", async () => {
    const { client, insert, from } = fakeClient({
      data: { id: "lead-1", tenant_id: null, name: VALID.restaurante, contact: "+5547999999999", source: "home", stage: "new", next_action: "x", created_at: "", updated_at: "" },
      error: null,
    });
    const result = await submitPublicLead(client, VALID);
    expect(result).toEqual({ ok: true, leadId: "lead-1" });
    expect(from).toHaveBeenCalledWith("leads");
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("erro do banco NÃO vira sucesso fingido", async () => {
    const { client } = fakeClient({ data: null, error: { message: "rls" } });
    const result = await submitPublicLead(client, VALID);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("save");
  });

  it("dado inválido não grava e devolve erro por campo", async () => {
    const { client, insert } = fakeClient({ data: null, error: null });
    const result = await submitPublicLead(client, { ...VALID, whatsapp: "abc" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("invalid");
      expect(result.fieldErrors.whatsapp).toBeTruthy();
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it("honeypot preenchido não grava nada", async () => {
    const { client, insert } = fakeClient({ data: null, error: null });
    const result = await submitPublicLead(client, { ...VALID, site: "http://spam" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("honeypot");
    expect(insert).not.toHaveBeenCalled();
  });

  it("limite simples barra rajada de tentativas e libera após a janela", () => {
    let attempts: number[] = [];
    for (let i = 0; i < 8; i++) {
      const gate = registerAttempt(attempts, 1_000 + i);
      expect(gate.allowed).toBe(true);
      attempts = gate.attempts;
    }
    expect(registerAttempt(attempts, 2_000).allowed).toBe(false);
    expect(registerAttempt(attempts, 1_000 + 11 * 60 * 1000).allowed).toBe(true);
  });

  it("server action reusa service_role + submitPublicLead, sem sucesso fixo", () => {
    expect(action).toContain("createServiceRoleClient");
    expect(action).toContain("submitPublicLead");
    expect(action).toContain('status: "success"');
    // Sucesso só no ramo result.ok.
    expect(action.indexOf("if (result.ok)")).toBeLessThan(action.indexOf('status: "success"'));
  });

  it("formulário acessível: labels, aria-invalid, foco e honeypot fora do teclado", () => {
    expect(form).toContain("htmlFor");
    expect(form).toContain("aria-invalid");
    expect(form).toContain("aria-describedby");
    expect(form).toContain('role="alert"');
    expect(form).toContain('role="status"');
    expect(form).toContain("tabIndex={-1}");
    expect(form).toMatch(/\.focus\(\)/);
    for (const campo of ["restaurante", "nomeResponsavel", "whatsapp", "cidade", "plano"]) {
      expect(form).toContain(campo);
    }
  });
});
