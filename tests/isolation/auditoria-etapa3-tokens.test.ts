import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function walk(dir: string): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(path.join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });
}

// --- contraste WCAG a partir dos hex reais de globals.css ---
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
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("etapa 3 frente A — ativo preto/branco", () => {
  it("tokens --kg-active-* com os hex pedidos e AA nos dois temas", () => {
    const light = tokens("light");
    const dark = tokens("dark");
    expect(light["--kg-active-bg"]).toBe("#17211c");
    expect(light["--kg-active-fg"]).toBe("#ffffff");
    expect(dark["--kg-active-bg"]).toBe("#f2f5f0");
    expect(dark["--kg-active-fg"]).toBe("#101613");
    expect(contrast(light["--kg-active-fg"], light["--kg-active-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark["--kg-active-fg"], dark["--kg-active-bg"])).toBeGreaterThanOrEqual(4.5);
  });

  it("segmento ativo e .kg-active usam os tokens, não o verde primário", () => {
    expect(globals).toMatch(
      /\.kg-segment\[aria-current="page"\][^{]*\{[^}]*var\(--kg-active-bg\)[^}]*var\(--kg-active-fg\)/,
    );
    expect(globals).toMatch(/\.kg-active \{[^}]*var\(--kg-active-bg\)[^}]*var\(--kg-active-fg\)/);
    // Verde continua na ação primária.
    expect(globals).toMatch(/\.kg-btn-primary \{[^}]*var\(--kg-primary\)/);
  });

  it("ativo aplicado em navegação, Pedidos e períodos", () => {
    for (const file of [
      "src/components/manager/ManagerNav.tsx",
      "src/app/(master)/layout.tsx",
      "src/app/(manager)/manager/orders/page.tsx",
      "src/app/(manager)/manager/finance/page.tsx",
    ]) {
      expect(read(file), file).toContain("kg-active");
    }
    // Dashboard usa SegmentedTabs (.kg-segment ativo nos tokens).
    expect(read("src/app/(manager)/manager/page.tsx")).toContain("SegmentedTabs");
  });

  it("sem brand-* fixo no escopo Manager/Master/entrada/equipe", () => {
    // Exceções documentadas: marca do restaurante no cardápio público e
    // nos modelos, QR de impressão, home (outra frente) e os arquivos da
    // outra frente (OrderCart/OrderTracking).
    const exempt = [
      "src/app/page.tsx",
      "src/modules/orders/components/OrderCart.tsx",
      "src/modules/orders/components/OrderTracking.tsx",
      "src/modules/orders/components/ReceiptPrint.tsx",
      "src/modules/catalog/placeholder.ts",
      "src/modules/branding/components/TemplatePreview.tsx",
    ];
    const files = walk("src").filter(
      (f) =>
        /\.(tsx|ts)$/.test(f) &&
        !exempt.includes(f) &&
        !f.startsWith("src/modules/menu/"),
    );
    for (const file of files) {
      expect(read(file), file).not.toMatch(/\b(?:bg|text|border|ring|accent|fill|stroke)-brand-\d/);
    }
  });
});

describe("etapa 3 frente A — contraste não-textual", () => {
  it("--kg-border-strong >= 3:1 sobre bg/surface/surface-2 nos dois temas", () => {
    for (const theme of ["light", "dark"] as const) {
      const t = tokens(theme);
      for (const surface of ["--kg-bg", "--kg-surface", "--kg-surface-2"]) {
        expect(contrast(t["--kg-border-strong"], t[surface]), `${theme} ${surface}`)
          .toBeGreaterThanOrEqual(3);
      }
    }
    // A borda do campo usa esse token.
    expect(globals).toMatch(/\.kg-input \{[^}]*border: 1px solid var\(--kg-border-strong\)/);
  });

  it("sem texto abaixo de 12px no painel", () => {
    const files = walk("src").filter(
      (f) =>
        f.endsWith(".tsx") &&
        !f.endsWith("OrderCart.tsx") &&
        !f.endsWith("OrderTracking.tsx") &&
        f !== "src/app/page.tsx" &&
        !f.startsWith("src/modules/menu/"),
    );
    for (const file of files) {
      expect(read(file), file).not.toMatch(/text-\[(?:10|11)px\]/);
    }
  });
});

describe("etapa 3 frente A — jargão fora das telas", () => {
  const screens = walk("src/app").filter(
    (f) =>
      f.endsWith(".tsx") &&
      !f.startsWith("src/app/api/") &&
      f !== "src/app/page.tsx" &&
      !f.startsWith("src/app/menu/") &&
      !f.startsWith("src/app/pedido/"),
  );

  it("sem migration/SQL/bucket/webhook/Asaas/Brevo/Supabase em texto exibido", () => {
    for (const file of screens) {
      // Só linhas com texto entre aspas ou JSX; comentários e imports fora.
      const visible = read(file)
        .split("\n")
        .filter((line) => !/^\s*(\*|\/\/|\/\*|import )/.test(line))
        // Identificadores internos (isSupabaseConfigured, tabela audit_logs)
        // não são texto exibido; chaves internas não mudam.
        .filter((line) => !/isSupabaseConfigured|\.from\("audit_logs"\)/.test(line))
        .join("\n");
      expect(visible, file).not.toMatch(
        /[Mm]igration|SQL Editor|\b[Bb]ucket\b|[Ww]ebhook|Asaas|Brevo|\bSupabase\b|audit_logs|platform_admin/,
      );
    }
  });

  it("cargo e situação nunca crus na tela do dono", () => {
    for (const file of screens) {
      const code = read(file);
      expect(code, file).not.toContain("({manager.role})");
      expect(code, file).not.toMatch(/\{String\(subscription\.status\)\}/);
      expect(code, file).not.toMatch(/<Badge>\{t\.status\}<\/Badge>/);
      expect(code, file).not.toMatch(/<Badge>\{m\.role\}<\/Badge>/);
    }
    expect(read("src/modules/team/types.ts")).not.toContain('offline: "Offline"');
  });

  it("Resultado do Financeiro aparece uma vez; Avisos tem rótulo único", () => {
    const finance = read("src/app/(manager)/manager/finance/page.tsx");
    expect(finance.match(/Resultado do período/g)).toHaveLength(1);
    const notifications = read("src/app/(manager)/manager/notifications/page.tsx");
    expect(notifications.match(/Marcar todos como lidos/g)).toHaveLength(1);
  });

  it("erro distinto de vazio em Avisos, Suporte e Assinatura; sucesso no Suporte", () => {
    for (const file of [
      "src/app/(manager)/manager/notifications/page.tsx",
      "src/app/(manager)/manager/support/page.tsx",
      "src/app/(manager)/manager/subscription/page.tsx",
    ]) {
      expect(read(file), file).toContain("loadError");
      expect(read(file), file).toMatch(/Não foi possível carregar/);
    }
    expect(read("src/app/(manager)/manager/support/page.tsx")).toContain("Chamado enviado");
    expect(read("src/app/(manager)/manager/support/actions.ts")).toContain("saved=1");
  });

  it("PWA e página sem conexão alinhados aos tokens", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest")) as Record<string, string>;
    expect(manifest.theme_color).toBe(tokens("light")["--kg-active-bg"]);
    expect(manifest.background_color).toBe(tokens("light")["--kg-bg"]);
    const offline = read("public/offline.html");
    expect(offline).toContain("prefers-color-scheme: dark");
    expect(offline).toContain(tokens("dark")["--kg-bg"]);
    expect(offline).toContain(tokens("light")["--kg-bg"]);
  });
});
