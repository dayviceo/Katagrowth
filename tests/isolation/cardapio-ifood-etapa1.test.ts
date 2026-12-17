import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { restaurantOpenStatus } from "@/modules/menu/helpers";

/**
 * Etapa 1 das referências visuais (2026-12-16): cardápio estilo
 * iFood + QR geral no fim da página de mesas. Status aberto/fechado
 * só do horário cadastrado; sem dado, sem selo inventado.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

// 2026-12-16 é quarta-feira; 15:00Z = 12:00 em America/Sao_Paulo.
const wedNoon = new Date("2026-12-16T15:00:00Z");
const wedNight = new Date("2026-12-17T02:30:00Z"); // qua 23:30 -03
const thuEarly = new Date("2026-12-17T04:00:00Z"); // qui 01:00 -03

describe("Etapa 1 - status aberto/fechado do horário cadastrado", () => {
  it("aberto dentro do horário, com hora de fechar", () => {
    const status = restaurantOpenStatus({ qua: { open: "11:00", close: "23:00" } }, wedNoon);
    expect(status.state).toBe("open");
    expect(status.detail).toBe("Fecha às 23:00");
    expect(status.today).toEqual({ open: "11:00", close: "23:00" });
  });

  it("fechado antes de abrir, com hora de abertura", () => {
    const status = restaurantOpenStatus({ qua: { open: "18:00", close: "23:00" } }, wedNoon);
    expect(status.state).toBe("closed");
    expect(status.detail).toBe("Abre às 18:00");
  });

  it("fechado depois do fechamento, sem prometer abertura", () => {
    const status = restaurantOpenStatus({ qua: { open: "11:00", close: "22:00" } }, wedNight);
    expect(status.state).toBe("closed");
    expect(status.detail).toBeNull();
  });

  it("virada da noite: 18:00-02:00 aberto às 23:30 e à 01:00 (entrada de ontem)", () => {
    const hours = { qua: { open: "18:00", close: "02:00" } };
    expect(restaurantOpenStatus(hours, wedNight).state).toBe("open");
    const early = restaurantOpenStatus(hours, thuEarly);
    expect(early.state).toBe("open");
    expect(early.detail).toBe("Fecha às 02:00");
  });

  it("sem horário cadastrado ou inválido: unknown, nunca inventa", () => {
    expect(restaurantOpenStatus(null, wedNoon).state).toBe("unknown");
    expect(restaurantOpenStatus({}, wedNoon).state).toBe("unknown");
    expect(restaurantOpenStatus({ qua: { open: "25:00", close: "23:00" } }, wedNoon).state).toBe(
      "unknown",
    );
    expect(restaurantOpenStatus({ seg: { open: "11:00", close: "23:00" } }, wedNoon).state).toBe(
      "unknown",
    );
  });
});

describe("Etapa 1 - cabeçalho iFood nos 4 templates e card tocável", () => {
  const templates = [
    "src/modules/menu/components/templates/minimal.tsx",
    "src/modules/menu/components/templates/premium.tsx",
    "src/modules/menu/components/templates/fastFood.tsx",
    "src/modules/menu/components/templates/natural.tsx",
  ];

  it("cada template mostra selos de status/tempo/entrega e logo sobre o banner", () => {
    for (const file of templates) {
      const src = stripComments(read(file));
      expect(src).toContain("MenuInfoChips");
      expect(src).toContain("orderInfo");
      expect(src).toContain("-mt-"); // logo sobrepondo o banner
      expect(src).toContain("productCardOpenProps"); // card inteiro abre o modal
      expect(src).toContain("MenuToolbar"); // categorias fixas + busca mantidas
    }
  });

  it("selos só com dado real: status do horário, ETA, taxa e mínimo condicionais", () => {
    const shared = stripComments(read("src/modules/menu/components/templates/shared.tsx"));
    expect(shared).toContain("restaurantOpenStatus(settings?.opening_hours)");
    expect(shared).toContain("Aberto agora");
    expect(shared).toContain("orderInfo.etaMinutes");
    expect(shared).toContain("orderInfo.deliveryFeeCents > 0");
    expect(shared).toContain("orderInfo.minOrderCents > 0");
    // Placeholder elegante: monograma, sem texto cru no card.
    expect(shared).toContain('data-empty-photo="compact"');
    expect(shared).not.toMatch(/>\s*Sem foto\s*</);
    // Busca com limpar e contador de resultados.
    expect(shared).toContain("Limpar busca");
    expect(shared).toContain("itens encontrados");
  });

  it("MenuBrowser passa os dados reais de pedido ao template", () => {
    const browser = stripComments(read("src/modules/menu/components/MenuBrowser.tsx"));
    expect(browser).toContain("etaMinutes: orderSettings.etaMinutes");
    expect(browser).toContain("deliveryFeeCents: orderSettings.deliveryFeeCents");
    expect(browser).toContain("minOrderCents: orderSettings.minOrderCents");
  });

  it("modal do produto: instrução e contador por grupo, placeholder sem foto", () => {
    const cart = stripComments(read("src/modules/orders/components/OrderCart.tsx"));
    expect(cart).toContain("Escolha 1 opção");
    expect(cart).toContain("escolhidas");
    // Lógica de preço/confirmação intacta (servidor recalcula).
    expect(cart).toContain("onConfirm({");
    expect(cart).toContain("unitPriceCents: product.price_cents");
  });
});

describe("Etapa 1 - QR geral no fim da página de mesas", () => {
  it("mesas do salão vêm antes do QR geral, ações mantidas", () => {
    const page = read("src/app/(manager)/manager/qr/page.tsx");
    const mesas = page.indexOf("Mesas do salão ({tables.length})");
    const geral = page.indexOf("<h2 className=\"kg-section-title\">QR geral do cardápio</h2>");
    expect(mesas).toBeGreaterThan(-1);
    expect(geral).toBeGreaterThan(mesas);
    expect(page).toContain("registerMenuQrAction");
    expect(page).toContain("Registrar QR do menu");
    expect(page).toContain("createTableAction");
    expect(page).toContain("updateTableAction");
    expect(page).toContain("deleteTableAction");
    expect(page).not.toContain("QR geral do cardápio acima");
  });
});
