/**
 * Referências Visuais Etapa 3 — KDS cozinha com foto + Modo Montagem.
 * Agrupamento puro (foto preferida, ordem das etapas, estado honesto)
 * + presença na tela da cozinha sem quebrar operação/polling.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildKitchenVisuals, EMPTY_KITCHEN_VISUAL } from "@/modules/orders/kitchen-visual";

const urlFor = (path: string) => `https://exemplo.test/${path}`;

describe("buildKitchenVisuals", () => {
  it("foto aprovada tem preferência e só a primeira vira referência", () => {
    const visuals = buildKitchenVisuals(
      [{ id: "p1", description: "Pão, carne e queijo" }],
      [
        { product_id: "p1", storage_path: "oculta.jpg", approved: false, sort_order: 0 },
        { product_id: "p1", storage_path: "aprovada.jpg", approved: true, sort_order: 1 },
        { product_id: "p1", storage_path: "outra.jpg", approved: true, sort_order: 2 },
      ],
      [],
      urlFor,
    );
    expect(visuals.get("p1")?.photoUrl).toBe("https://exemplo.test/aprovada.jpg");
    expect(visuals.get("p1")?.description).toBe("Pão, carne e queijo");
  });

  it("foto oculta do cliente ainda serve de referência interna", () => {
    const visuals = buildKitchenVisuals(
      [{ id: "p1", description: null }],
      [{ product_id: "p1", storage_path: "interna.jpg", approved: false, sort_order: 0 }],
      [],
      urlFor,
    );
    expect(visuals.get("p1")?.photoUrl).toBe("https://exemplo.test/interna.jpg");
  });

  it("montagem sai na ordem cadastrada, só do produto certo", () => {
    const visuals = buildKitchenVisuals(
      [
        { id: "p1", description: null },
        { id: "p2", description: null },
      ],
      [],
      [
        { product_id: "p1", title: "3º molhos", instruction: "Barbecue", sort_order: 2 },
        { product_id: "p1", title: "1º base", instruction: null, sort_order: 0 },
        { product_id: "p2", title: "Outra", instruction: null, sort_order: 0 },
        { product_id: "p1", title: "2º proteína", instruction: "  Ao ponto  ", sort_order: 1 },
      ],
      urlFor,
    );
    expect(visuals.get("p1")?.steps.map((s) => s.title)).toEqual([
      "1º base",
      "2º proteína",
      "3º molhos",
    ]);
    expect(visuals.get("p1")?.steps[1].instruction).toBe("Ao ponto");
    expect(visuals.get("p2")?.steps).toHaveLength(1);
  });

  it("sem foto/montagem é estado honesto, nunca foto falsa", () => {
    const visuals = buildKitchenVisuals([{ id: "p1", description: "   " }], [], [], urlFor);
    expect(visuals.get("p1")).toEqual({ photoUrl: null, description: null, steps: [] });
    expect(EMPTY_KITCHEN_VISUAL.photoUrl).toBeNull();
  });
});

describe("tela da cozinha (Etapa 3)", () => {
  const page = readFileSync(
    join(process.cwd(), "src/app/(manager)/manager/kitchen/page.tsx"),
    "utf8",
  );
  const visual = readFileSync(
    join(process.cwd(), "src/modules/orders/components/KitchenItemVisual.tsx"),
    "utf8",
  );

  it("item tem miniatura tocável e adicionais em destaque no card", () => {
    expect(page).toContain("KitchenItemVisual");
    expect(page).toContain('aria-label="Adicionais escolhidos"');
    expect(visual).toContain("Ver montagem de");
    expect(visual).toContain('loading="lazy"');
  });

  it("ficha destaca adicionais do pedido, observação e montagem numerada", () => {
    expect(visual).toContain("Neste pedido, incluir:");
    expect(visual).toContain("Obs. do item:");
    expect(visual).toContain("Montagem ainda não cadastrada");
    expect(visual).toContain("Dialog");
  });

  it("foto/montagem nunca derrubam a operação (leitura tolerante)", () => {
    expect(page).toContain("listTenantAssemblySteps(client, manager.tenantId).catch(() => [])");
    expect(page).toContain("listTenantProductImages(client, manager.tenantId).catch(() => [])");
    // Polling/alerta e ação de avançar intactos.
    expect(page).toContain("OperationAutoRefresh");
    expect(page).toContain("advanceKitchenAction");
  });
});
