import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sanitizePostResetPath } from "@/lib/auth/password-reset";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const exists = (p: string) => existsSync(path.join(root, p));

// --- contraste WCAG a partir dos tokens reais de globals.css ---
const globals = read("src/app/globals.css");
function tokens(theme: "light" | "dark"): Record<string, string> {
  const block =
    theme === "light"
      ? globals.split('[data-theme="dark"]')[0]
      : globals.split('[data-theme="dark"]')[1];
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--kg-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) {
    out[m[1]] = m[2];
  }
  return out;
}
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("auditoria etapa 2 — transições e not-found", () => {
  it("loading.tsx existe por área, nos tokens, sem título duplicado", () => {
    const areas = [
      "src/app/(master)/loading.tsx",
      "src/app/manager/loading.tsx",
      "src/app/cliente/loading.tsx",
      "src/app/auth/loading.tsx",
      "src/app/convite/[token]/loading.tsx",
      "src/app/pedido/[token]/loading.tsx",
      "src/app/menu/[domain]/loading.tsx",
    ];
    for (const file of areas) {
      expect(exists(file), file).toBe(true);
      const code = read(file);
      expect(code, file).toMatch(/LoadingSkeleton|Carregando/);
      expect(code, file).not.toMatch(/<h1/);
    }
    const skeleton = read("src/components/ui/loading-skeleton.tsx");
    // Fundo opaco nos tokens: skeleton não se mistura com a tela anterior.
    expect(skeleton).toContain("var(--kg-bg)");
    expect(skeleton).toContain('aria-busy="true"');
    expect(skeleton).not.toContain("bg-ink-950");
    // Loading do cardápio tokenizado (era text-ink-700 fixo, 1,73:1 no escuro).
    expect(read("src/app/menu/[domain]/loading.tsx")).not.toContain("text-ink-700");
  });

  it("not-found próprio em pt-BR nos tokens, com volta", () => {
    const code = read("src/app/not-found.tsx");
    expect(code).toContain("ErrorScreen");
    expect(code).toMatch(/não encontrada|nao encontrada/i);
  });
});

describe("auditoria etapa 2 — casca única de diálogo", () => {
  const dialog = read("src/components/ui/dialog.tsx");

  it("camadas acima da barra inferior e foco preso com retorno", () => {
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain("z-[70]"); // folhas acima da barra z-40
    expect(dialog).toContain("Escape");
    expect(dialog).toMatch(/Tab/);
    expect(dialog).toMatch(/previouslyFocused|returnFocus|foco/i);
  });

  it("sheets e alertas usam a casca; cancelar não foca o destrutivo", () => {
    for (const file of [
      "src/modules/orders/components/PaymentSheet.tsx",
      "src/modules/orders/components/QuickActions.tsx",
      "src/modules/orders/components/ManagerCancelOrder.tsx",
      "src/modules/orders/components/ReceiptPrint.tsx",
      "src/modules/orders/components/GlobalOrderAlert.tsx",
      "src/modules/team/components/AssignmentAlert.tsx",
      "src/components/manager/ManagerNav.tsx",
    ]) {
      expect(read(file), file).toMatch(/Dialog/);
    }
    const cancel = read("src/modules/orders/components/ManagerCancelOrder.tsx");
    expect(cancel).toContain("Não, manter pedido");
    expect(cancel).not.toMatch(/autoFocus[^>]*Sim, cancelar/);
  });
});

describe("auditoria etapa 2 — contraste P0/P1", () => {
  it("pares de token AA nos dois temas (texto 4,5:1, gráfico 3:1)", () => {
    for (const theme of ["light", "dark"] as const) {
      const t = tokens(theme);
      expect(contrast(t["--kg-text"], t["--kg-bg"]), theme).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--kg-muted"], t["--kg-bg"]), theme).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--kg-on-primary"], t["--kg-primary"]), theme).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--kg-chart"], t["--kg-surface-2"]), theme).toBeGreaterThanOrEqual(3);
      expect(contrast(t["--kg-chart-alt"], t["--kg-surface-2"]), theme).toBeGreaterThanOrEqual(3);
    }
  });

  it("P0: estados públicos sem fundo claro fixo com texto de token", () => {
    const menu = read("src/app/menu/[domain]/page.tsx");
    const tracking = read("src/modules/orders/components/OrderTracking.tsx");
    expect(menu).toContain("var(--kg-bg)");
    expect(tracking).toContain("var(--kg-bg)");
  });

  it("QR: cartão branco inteiro com texto escuro fixo", () => {
    const qr = read("src/modules/qr/components/QrCard.tsx");
    expect(qr).toContain("bg-white");
    expect(qr).toMatch(/text-ink-9(50|00)/);
  });

  it("aba ativa de Pedidos e chip do Financeiro nos tokens primários", () => {
    const orders = read("src/app/(manager)/manager/orders/page.tsx");
    expect(orders).toContain("var(--kg-primary)");
    expect(orders).toContain("var(--kg-on-primary)");
    const finance = read("src/app/(manager)/manager/finance/page.tsx");
    expect(finance).toContain("var(--kg-chart)");
    expect(finance).toContain("var(--kg-chart-alt)");
  });

  it("CTA de entrada sem override bg-brand-600 sobre Button de token", () => {
    for (const file of [
      "src/app/convite/[token]/page.tsx",
      "src/app/cliente/login/page.tsx",
      "src/app/cliente/cadastro/page.tsx",
      "src/app/auth/forgot-password/page.tsx",
      "src/app/auth/reset-password/page.tsx",
      "src/app/master/login/page.tsx",
    ]) {
      const code = read(file);
      // Override era className com bg-brand-600 num Button; selo/ícone fixo ok.
      expect(code, file).not.toMatch(/<Button[^>]*bg-brand-600/);
    }
  });
});

describe("auditoria etapa 2 — becos sem saída", () => {
  it("suspended tem próximo passo clicável, sem contato inventado", () => {
    const code = read("src/app/manager/suspended/page.tsx");
    expect(code).toContain("/manager/login");
    expect(code).not.toMatch(/wa\.me|@gmail|@hotmail/);
  });

  it("reset sem código/token não gira para sempre", () => {
    const code = read("src/app/auth/reset-password/page.tsx");
    expect(code).toMatch(/invalid|inválid/i);
    expect(code).toMatch(/Pedir um link novo|pedir um link novo/);
  });

  it("cliente tem esqueci-senha e retorno preserva mesa/QR", () => {
    expect(read("src/app/cliente/login/page.tsx")).toContain("/auth/forgot-password");
    expect(read("src/app/auth/forgot-password/page.tsx")).toContain("/cliente/login");
    const next = encodeURIComponent("/menu/cantina-teste?mesa=1&qr=TOKEN");
    expect(decodeURIComponent(sanitizePostResetPath(`/cliente/login?next=${next}`))).toContain("mesa=1");
    expect(sanitizePostResetPath("/cliente/login?next=%2F%2Fevil.example")).not.toContain("evil");
    const bar = read("src/modules/menu/components/CustomerAccountBar.tsx");
    expect(bar).toMatch(/mesa/);
    expect(bar).toMatch(/qr/);
  });

  it("erro do acompanhamento tem tentar de novo e voltar", () => {
    const code = read("src/app/pedido/[token]/error.tsx");
    expect(code).toMatch(/Tentar de novo|tentar de novo/);
    expect(code).toMatch(/cardápio|início|inicio/i);
  });

  it("Master confirma antes de suspender/cancelar", () => {
    const form = read("src/app/(master)/master/tenants/[id]/TenantStatusForm.tsx");
    expect(form).toMatch(/Confirmar/);
    expect(form).toMatch(/Voltar, não/);
  });
});

describe("auditoria etapa 2 — larguras tablet/desktop", () => {
  it("cardápio cresce por breakpoint sem esticar texto", () => {
    const shared = read("src/modules/menu/components/templates/shared.tsx");
    expect(shared).toMatch(/MENU_CONTAINER_CLASS/);
    expect(shared).toMatch(/md:max-w-|lg:max-w-|xl:max-w-/);
  });

  it("cozinha: 2 colunas no tablet, 3 só no xl; manager teto maior no xl", () => {
    const kitchen = read("src/app/(manager)/manager/kitchen/page.tsx");
    expect(kitchen).toContain("md:grid-cols-2");
    expect(kitchen).toContain("xl:grid-cols-3");
    expect(read("src/app/(manager)/layout.tsx")).toMatch(/xl:max-w-/);
  });
});
