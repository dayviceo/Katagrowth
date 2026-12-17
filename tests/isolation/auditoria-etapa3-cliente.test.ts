import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { adjustForContrast, contrastRatio, menuColorVars } from "@/modules/menu/helpers";
import { friendlyFormError } from "@/lib/auth/form-error";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const cart = read("src/modules/orders/components/OrderCart.tsx");
const tracking = read("src/modules/orders/components/OrderTracking.tsx");

// --- contraste WCAG a partir dos tokens reais de globals.css ---
const globals = read("src/app/globals.css");
function tokens(theme: "light" | "dark"): Record<string, string> {
  const block =
    theme === "light"
      ? globals.split('[data-theme="dark"]')[0]
      : globals.split('[data-theme="dark"]')[1];
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--kg-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}

describe("etapa 3 frente C — diálogos do cliente na casca única", () => {
  it("produto, carrinho/checkout e cancelar usam Dialog (sem overlay próprio)", () => {
    for (const [name, code] of [["OrderCart", cart], ["OrderTracking", tracking]] as const) {
      expect(code, name).toContain('from "@/components/ui/dialog"');
      expect(code, name).not.toContain("fixed inset-0");
      expect(code, name).not.toMatch(/\bz-40\b/);
      // Sem transição fantasma e sem Escape próprio (a casca cuida).
      expect(code, name).not.toContain("animate-fade-up");
      expect(code, name).not.toContain('"Escape"');
    }
    expect(cart).toContain("label={product.name}");
    expect(cart).toContain('label="Seu pedido"');
    expect(tracking).toContain('labelledBy="cancel-title"');
  });

  it("foco inicial seguro: fechar no checkout, 'manter' nas destrutivas", () => {
    expect(cart).toContain("initialFocusRef={closeButtonRef}");
    expect(cart).toContain("initialFocusRef={keepItemRef}");
    expect(cart).toContain("initialFocusRef={keepProfileRef}");
    expect(tracking).toContain("initialFocusRef={keepOrderRef}");
    // Nunca nasce focado no botão destrutivo de cancelar.
    expect(tracking).not.toContain("cancelConfirmRef");
  });

  it("confirmações destrutivas: remover item, diminuir até zero, apagar dados", () => {
    expect(cart).toContain("pendingRemove");
    expect(cart).toContain("Remover este item?");
    expect(cart).toContain("line.quantity <= 1 ? setPendingRemove(line)");
    expect(cart).toContain("confirmClearProfile");
    expect(cart).toContain("Apagar seus dados salvos?");
    // Fluxos preservados: pedido, pagamento registrado, avaliação, relato.
    expect(cart).toContain('fetch("/api/orders"');
    expect(tracking).toContain("/cancel");
    expect(tracking).toContain("/rating");
    expect(tracking).toContain("/issue");
  });

  it("erro de carregamento não é vazio: alerta com tentar de novo", () => {
    expect(tracking).toContain("Tentar de novo");
    expect(tracking).toContain('className="kg-alert-error mt-6 w-full" role="alert"');
    expect(cart).toContain("kg-empty");
  });
});

describe("etapa 3 frente C — tema e marca no checkout/acompanhamento", () => {
  it("sem cor fixa clara dominante em OrderCart/OrderTracking", () => {
    for (const [name, code] of [["OrderCart", cart], ["OrderTracking", tracking]] as const) {
      const fixed = code.match(
        /\b(?:bg|text|border|ring)-(?:white|ink-\d+|cream-\d+|brand-\d+|amber-\d+|red-\d+)\b/g,
      );
      expect(fixed ?? [], name).toEqual([]);
      expect(code, name).toContain("var(--kg-surface)");
      expect(code, name).toContain("var(--kg-text)");
    }
  });

  it("marca do restaurante chega por prop (portal perde as vars do cardápio)", () => {
    expect(cart).toContain("brandColor");
    expect(cart).toContain("menuColorVars(brandColor)");
    expect(cart).toContain("--client-primary");
    expect(cart).toContain("--client-accent");
    const browser = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(browser.match(/brandColor=\{primary\}/g)).toHaveLength(2);
  });

  it("contraste AA medido: tokens usados nos dois temas", () => {
    for (const theme of ["light", "dark"] as const) {
      const t = tokens(theme);
      const pairs: [string, string][] = [
        ["--kg-text", "--kg-surface"], ["--kg-text", "--kg-bg"],
        ["--kg-muted", "--kg-surface"], ["--kg-muted", "--kg-bg"],
        ["--kg-danger", "--kg-surface"], ["--kg-on-danger", "--kg-danger"],
        ["--kg-on-primary", "--kg-primary"],
        ["--kg-on-primary-soft", "--kg-surface"],
        ["--kg-status-new-fg", "--kg-status-new-bg"],
        ["--kg-status-late-fg", "--kg-status-late-bg"],
      ];
      for (const [fg, bg] of pairs) {
        expect(contrastRatio(t[fg], t[bg]), `${theme} ${fg} sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("ação primária na cor da marca: branco AA mesmo com cor clara", () => {
    for (const brand of ["#facc15", "#ffffff", "#22c55e", "#7c3aed", "#111827"]) {
      const vars = menuColorVars(brand);
      expect(contrastRatio("#ffffff", vars["--menu-primary-strong"]), brand).toBeGreaterThanOrEqual(4.7);
      // Texto de destaque sobre superfície clara e escura.
      expect(contrastRatio(adjustForContrast(brand, "#ffffff", 4.7), "#ffffff")).toBeGreaterThanOrEqual(4.7);
      expect(contrastRatio(adjustForContrast(brand, "#1a211d", 4.7), "#1a211d")).toBeGreaterThanOrEqual(4.7);
    }
  });
});

describe("etapa 3 frente C — formulários e senha", () => {
  const passwordPages = [
    "src/app/manager/login/page.tsx",
    "src/app/manager/signup/page.tsx",
    "src/app/cliente/login/page.tsx",
    "src/app/cliente/cadastro/page.tsx",
    "src/app/convite/[token]/page.tsx",
    "src/app/master/login/page.tsx",
    "src/app/auth/reset-password/page.tsx",
  ];

  it("mostrar/ocultar senha acessível em todas as portas", () => {
    const component = read("src/components/ui/password-input.tsx");
    expect(component).toContain('type="button"');
    expect(component).toContain('"Mostrar senha"');
    expect(component).toContain('"Ocultar senha"');
    expect(component).toContain("aria-pressed={visible}");
    expect(component).toMatch(/min-h-11/);
    expect(component).toMatch(/min-w-11/);
    for (const page of passwordPages) {
      const code = read(page);
      expect(code, page).toContain("PasswordInput");
      expect(code, page).not.toContain('type="password"');
    }
  });

  it("erro 'config' cru vira linguagem clara", () => {
    expect(friendlyFormError("config")).toMatch(/não está configurado/);
    expect(friendlyFormError("config")).not.toBe("config");
    expect(friendlyFormError("algum_codigo")).toMatch(/Não foi possível/);
    expect(friendlyFormError(encodeURIComponent("E-mail ou senha inválidos."))).toBe(
      "E-mail ou senha inválidos.",
    );
    expect(friendlyFormError(null)).toBeNull();
    for (const page of passwordPages) {
      const code = read(page);
      expect(code, page).not.toContain("decodeURIComponent(searchParams.error)");
      expect(code, page).not.toContain("NEXT_PUBLIC_SUPABASE");
    }
  });

  it("aria-invalid com mensagem ligada onde o erro é do campo", () => {
    const reset = read("src/app/auth/reset-password/page.tsx");
    expect(reset).toContain("aria-invalid={error");
    expect(reset).toContain('aria-describedby={error ? "reset-erro" : undefined}');
    expect(reset).toContain('id="reset-erro"');
    // Checkout já ligava erro ao campo; continua.
    expect(cart).toContain("aria-invalid={!!fieldError(");
    expect(cart).toContain("checkout-erro-");
  });
});
