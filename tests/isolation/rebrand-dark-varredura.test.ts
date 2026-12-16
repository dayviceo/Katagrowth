import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Varredura modo escuro (2026-12-16): nenhuma tela do painel/entrada
 * pode usar cor fixa de tema claro para texto/superfície — tudo via
 * tokens semânticos --kg-*. Exceções documentadas: blocos escuros
 * intencionais com texto claro (bg-ink-900/950 + text-white/ink-100),
 * botões saturados (bg-brand-600/700, bg-red-600/700/800 + branco),
 * cartão de QR para impressão (branco) e cardápio do cliente/prévia
 * de template (marca do restaurante), fora deste escopo.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const globals = read("src/app/globals.css");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(root, rel)).isDirectory()) out.push(...walk(rel));
    else if (rel.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

const SCOPE = [
  ...walk("src/app/(manager)"),
  ...walk("src/app/(master)"),
  ...walk("src/app/manager"),
  ...walk("src/app/master"),
  ...walk("src/app/auth"),
  ...walk("src/app/cliente"),
  ...walk("src/app/convite"),
  ...walk("src/components"),
  ...walk("src/modules/team/components"),
  "src/app/page.tsx",
  "src/app/global-error.tsx",
  "src/modules/branding/components/ImageUploadField.tsx",
  "src/modules/catalog/components/ProductPhotoPlaceholder.tsx",
  "src/modules/notifications/components/PushSubscribe.tsx",
  "src/modules/orders/components/GlobalOrderAlert.tsx",
  "src/modules/orders/components/ManagerCancelOrder.tsx",
  "src/modules/pwa/InstallPrompt.tsx",
];

const FORBIDDEN =
  /(?<![\w-])(?:text-ink-(?:400|500|600|700|800|900|950)|bg-cream-\d+|bg-ink-(?:50|100|200)|border-ink-(?:100|200|300|400)|divide-ink-\d+|text-brand-(?:600|700|800|900)|bg-brand-(?:50|100)|bg-amber-(?:50|100)|text-amber-(?:700|800|900|950)|bg-red-(?:50|100)|text-red-(?:700|800|900)|bg-sky-100|text-sky-900|bg-violet-100|text-violet-900)\b/;

describe("varredura dark — sem cor fixa de tema claro no painel", () => {
  it("nenhuma classe de texto/superfície fixa ilegível nas telas do escopo", () => {
    const offenders: string[] = [];
    for (const file of SCOPE) {
      const match = read(file).match(FORBIDDEN);
      if (match) offenders.push(`${file}: ${match[0]}`);
    }
    expect(offenders).toEqual([]);
  });

  it("bg-white só no cartão de QR para impressão", () => {
    const offenders = SCOPE.filter(
      (f) => f !== "src/app/(manager)/manager/qr/page.tsx" && /(?<![\w-])bg-white\b/.test(read(f)),
    );
    expect(offenders).toEqual([]);
    expect(read("src/app/(manager)/manager/qr/page.tsx")).toContain("border-dashed");
  });
});

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
function token(theme: "light" | "dark", name: string): string {
  const block =
    theme === "light"
      ? globals.slice(globals.indexOf('[data-theme="light"]'), globals.indexOf('[data-theme="dark"]'))
      : globals.slice(globals.indexOf('[data-theme="dark"]'));
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!match) throw new Error(`token ${name} ausente no tema ${theme}`);
  return match[1];
}

describe("varredura dark — contraste AA dos pares principais", () => {
  it("texto/apoio/placeholder/link/status passam AA sobre bg, surface e surface-2", () => {
    for (const theme of ["light", "dark"] as const) {
      const pairs: [string, string][] = [];
      for (const fg of ["--kg-text", "--kg-muted", "--kg-faint", "--kg-on-primary-soft"]) {
        for (const bg of ["--kg-bg", "--kg-surface", "--kg-surface-2"]) pairs.push([fg, bg]);
      }
      pairs.push(
        ["--kg-status-info-fg", "--kg-status-info-bg"],
        ["--kg-on-primary", "--kg-primary"],
        ["--kg-on-primary-soft", "--kg-primary-soft"],
      );
      for (const [fg, bg] of pairs) {
        expect(contrast(token(theme, fg), token(theme, bg)), `${theme} ${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
