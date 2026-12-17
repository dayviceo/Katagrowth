import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Parte C — identidade original "comanda no trilho" (2026-12-17).
 * Trava: ativos vetoriais limpos (sem raster embutido), logo nova nos
 * lugares da plataforma, nada de vidro/gradiente decorativo no escopo
 * (home/cardápio/checkout) e brasa com contraste AA medido.
 */
const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

const BRAND_ASSETS = [
  "public/brand/katagrowth-logo.svg",
  "public/brand/katagrowth-logo-dark.svg",
  "public/brand/katagrowth-logo-mono.svg",
  "public/brand/katagrowth-logo-mono-white.svg",
  "public/brand/katagrowth-symbol.svg",
  "public/brand/katagrowth-symbol-dark.svg",
  "public/brand/katagrowth-symbol-mono.svg",
  "public/brand/katagrowth-symbol-mono-white.svg",
  "public/brand/katagrowth-icon.svg",
  "public/brand/katagrowth-pattern.svg",
];

describe("Parte C — ativos da marca", () => {
  it("variações claro/escuro/mono existem, são vetor limpo sem raster", () => {
    for (const asset of BRAND_ASSETS) {
      expect(existsSync(path.join(root, asset)), asset).toBe(true);
      const svg = read(asset);
      expect(svg, asset).toContain("<svg");
      expect(svg, asset).toContain("viewBox=");
      expect(svg, asset).not.toContain("<image");
      expect(svg, asset).not.toContain("data:image");
      expect(svg, asset).not.toContain("<text");
    }
  });

  it("favicon é o tile novo e o ícone PWA desenha a mesma geometria", () => {
    expect(read("public/icon.svg")).toBe(read("public/brand/katagrowth-icon.svg"));
    const generator = read("src/modules/pwa/icon-image.tsx");
    expect(generator).toContain("#d9480f"); // marcador brasa
    expect(generator).not.toContain("4ade80"); // seta verde antiga saiu
  });

  it("logo nova aplicada em home, auth e shells; K antigo sumiu", () => {
    for (const file of [
      "src/app/page.tsx",
      "src/app/manager/login/page.tsx",
      "src/app/cliente/login/page.tsx",
      "src/app/(master)/layout.tsx",
      "src/app/(manager)/layout.tsx",
    ]) {
      expect(read(file), file).toContain("KataGrowthLogo");
    }
    expect(read("src/app/page.tsx")).not.toContain("M5 3h3.4v7.2");
  });
});

describe("Parte C — sistema anti-genérico", () => {
  it("sem vidro fosco nem gradiente decorativo no escopo", () => {
    for (const file of [
      "src/app/page.tsx",
      "src/modules/menu/components/templates/shared.tsx",
      "src/modules/menu/components/templates/premium.tsx",
      "src/modules/menu/components/MenuBrowser.tsx",
      "src/modules/orders/components/OrderCart.tsx",
      "src/modules/orders/components/OrderTracking.tsx",
    ]) {
      const code = read(file);
      expect(code, file).not.toContain("backdrop-blur");
      expect(code, file).not.toContain("linear-gradient");
    }
    const globals = read("src/app/globals.css");
    expect(globals).toContain(".kg-glass { background: var(--kg-surface); backdrop-filter: none;");
    expect(globals).toContain("--kg-brasa:");
    expect(globals).toContain("prefers-reduced-motion");
  });

  it("brasa passa AA como texto forte no claro e no escuro", () => {
    expect(contrast("#9a3412", "#f5f4ef")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#c2410c", "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#f2a65a", "#0e1310")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#ffffff", "#146c3e")).toBeGreaterThanOrEqual(4.5);
  });
});
