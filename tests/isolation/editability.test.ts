import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { updateAddonGroupSchema, updateAddonOptionSchema } from "@/modules/catalog/schemas";
import { dailyBarHeightPercent } from "@/modules/finance/calc";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const TENANT = "c5962a5d-76c0-4e8a-99c1-c33defe2770a";
const GROUP = "11111111-1111-4111-8111-111111111111";
const OPTION = "22222222-2222-4222-8222-222222222222";

describe("Adicionais editaveis - validacao", () => {
  it("editar opcao corrige preco zerado para R$ 5,00", () => {
    const parsed = updateAddonOptionSchema.parse({
      tenant_id: TENANT,
      id: OPTION,
      name: "Bacon",
      extra_price_cents: 500,
      is_available: true,
    });
    expect(parsed.extra_price_cents).toBe(500);
  });

  it("preco zero continua permitido (adicional gratis) e negativo nao", () => {
    expect(
      updateAddonOptionSchema.safeParse({
        tenant_id: TENANT, id: OPTION, name: "Molho da casa",
        extra_price_cents: 0, is_available: true,
      }).success,
    ).toBe(true);
    expect(
      updateAddonOptionSchema.safeParse({
        tenant_id: TENANT, id: OPTION, name: "Bacon",
        extra_price_cents: -100, is_available: true,
      }).success,
    ).toBe(false);
  });

  it("editar grupo mantem regra minimo <= maximo com mensagem especifica", () => {
    const bad = updateAddonGroupSchema.safeParse({
      tenant_id: TENANT, id: GROUP, name: "Complementos",
      is_required: false, min_choices: 2, max_choices: 1,
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues[0].message).toContain("mínimo de escolhas não pode ser maior que o máximo");
    }
    expect(
      updateAddonGroupSchema.safeParse({
        tenant_id: TENANT, id: GROUP, name: "Complementos",
        is_required: true, min_choices: 1, max_choices: 3,
      }).success,
    ).toBe(true);
  });

  it("edicao exige id valido (nao edita sem identificar o registro)", () => {
    expect(
      updateAddonOptionSchema.safeParse({
        tenant_id: TENANT, id: "bacon", name: "Bacon",
        extra_price_cents: 500, is_available: true,
      }).success,
    ).toBe(false);
  });
});

describe("Adicionais editaveis - isolamento estatico", () => {
  const service = read("src/modules/catalog/service.ts");
  const actions = read("src/app/(manager)/manager/addons/actions.ts");
  const page = read("src/app/(manager)/manager/addons/page.tsx");

  it("update filtra por id + tenant_id + nao deletado", () => {
    for (const fn of ["updateAddonGroup", "updateAddonOption"]) {
      const start = service.indexOf(`export async function ${fn}`);
      expect(start).toBeGreaterThan(-1);
      const body = service.slice(start, start + 900);
      expect(body).toContain('.eq("tenant_id", parsed.tenant_id)');
      expect(body).toContain('.is("deleted_at", null)');
    }
  });

  it("actions de edicao usam tenant da sessao e gravam auditoria", () => {
    expect(actions).toContain("updateAddonGroupAction");
    expect(actions).toContain("updateAddonOptionAction");
    expect(actions).toContain("tenant_id: manager.tenantId");
    expect(actions).toContain('"addon_group.update"');
    expect(actions).toContain('"addon_option.update"');
    expect(actions).not.toContain('formText(formData, "tenant_id")');
  });

  it("remover exige confirmacao marcada", () => {
    expect(actions).toContain('formData.get("confirm_delete") !== "on"');
    expect(page).toContain('name="confirm_delete"');
  });

  it("tela mostra vinculo e proximo passo para vincular ao produto", () => {
    expect(page).toContain("Vinculado a:");
    expect(page).toContain("vincular em Cardápio");
    expect(page).toContain('href="/manager/catalog"');
  });
});

describe("Formularios de criacao limpam apos salvar", () => {
  const resettable = read("src/components/ui/resettable-form.tsx");
  const addonActions = read("src/app/(manager)/manager/addons/actions.ts");
  const financeActions = read("src/app/(manager)/manager/finance/actions.ts");
  const financePage = read("src/app/(manager)/manager/finance/page.tsx");

  it("ResettableForm reseta so quando o token de sucesso muda", () => {
    expect(resettable).toContain("formRef.current?.reset()");
    expect(resettable).toContain("savedToken !== previousToken.current");
    expect(resettable).toContain('name="_saved"');
  });

  it("sucesso gera token novo; erro preserva o token anterior", () => {
    expect(addonActions).toContain("saved=${scope}-${Date.now()}");
    expect(addonActions).toContain('formText(formData, "_saved")');
    expect(financeActions).toContain('savedUrl(formData, "lancamento")');
    expect(financeActions).toContain('formText(formData, "_saved")');
  });

  it("financeiro usa o formulario que limpa e preserva o periodo", () => {
    expect(financePage).toContain("<ResettableForm");
    expect(financePage).toContain('name="period"');
    expect(financeActions).toContain("period=${periodOf(formData)}");
  });
});

describe("Grafico do Financeiro - barras visiveis", () => {
  it("dia sem receita nao tem barra; dia com receita tem minimo visual", () => {
    expect(dailyBarHeightPercent(0, 2590)).toBe(0);
    expect(dailyBarHeightPercent(2590, 0)).toBe(0);
    expect(dailyBarHeightPercent(2590, 2590)).toBe(100);
    // R$ 25,90 ao lado de um dia de R$ 1.000 nao some: minimo de 10%.
    expect(dailyBarHeightPercent(2590, 100000)).toBe(10);
    expect(dailyBarHeightPercent(50000, 100000)).toBe(50);
  });

  it("pagina usa area fixa de grafico e rotulo de valor", () => {
    const page = read("src/app/(manager)/manager/finance/page.tsx");
    expect(page).toContain("dailyBarHeightPercent(d.revenueCents, maxDaily)");
    expect(page).toContain("h-40 w-full items-end");
    expect(page).toContain("showValue ? formatBRL(d.revenueCents)");
  });
});

describe("Som persistente (verificacao de codigo, nao ao vivo)", () => {
  const sound = read("src/modules/orders/components/OrdersAutoRefresh.tsx");

  it("preferencia restaura do localStorage por restaurante", () => {
    expect(sound).toContain("katagrowth:orders-sound:${tenantId}");
    expect(sound).toContain('window.localStorage.getItem(storageKey) === "on"');
    expect(sound).toContain('window.localStorage.setItem(storageKey, on ? "on" : "off")');
  });

  it("aviso de toque aparece quando ligado mas audio nao liberado", () => {
    expect(sound).toContain("sound && !audioReady");
    expect(sound).toContain("Toque uma vez na tela para liberar o som");
  });
});
