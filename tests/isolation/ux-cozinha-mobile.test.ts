import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Correção UX cozinha mobile (screenshots do celular, 2026-12-16 18:04):
 * título "Cozinha", descrição e colunas Novos/Preparando/Prontos em
 * branco sobre fundo claro. Causa: as classes do fundo escuro eram
 * montadas por template em page-identity.tsx (`kg-id-${identity}`) e o
 * Tailwind podava `.kg-id-tv`/`.kg-page-tv` de `@layer components` no
 * CSS gerado, mantendo só o texto branco das regras filhas.
 * Correção: painel escuro inteiro (celular e TV), literais completos,
 * especificidade dupla, vazio compacto no celular, som em tom escuro.
 * Estes testes travam a causa e os pares de cor reais do código.
 */

const kitchen = read("src/app/(manager)/manager/kitchen/page.tsx");
const identity = read("src/components/ui/page-identity.tsx");
const globals = read("src/app/globals.css");
const sound = read("src/modules/team/components/OperationAutoRefresh.tsx");
const tailwind = read("tailwind.config.ts");

describe("causa raiz — fundo escuro não some do CSS gerado", () => {
  it("classes de identidade são literais completos, sem template", () => {
    expect(identity).toContain('tv: "kg-id-tv"');
    expect(identity).toContain('tv: "kg-page-tv"');
    expect(identity).not.toContain("kg-id-${");
    expect(identity).not.toContain("kg-page-${");
  });

  it("fundo ink-950 com especificidade dupla vence o cabeçalho claro", () => {
    expect(globals).toMatch(/\.kg-id-header\.kg-id-tv \{[^}]*bg-ink-950/);
    expect(globals).toMatch(/\.kg-page\.kg-page-tv \{[^}]*bg-ink-950[^}]*text-white/);
  });

  it("título e descrição brancos só sobre o painel escuro", () => {
    expect(globals).toContain(
      ".kg-id-tv .kg-id-title { @apply text-[30px] text-white sm:text-[36px]; }",
    );
    expect(globals).toMatch(/\.kg-id-tv \.kg-id-subtitle \{[^}]*text-white/);
    expect(kitchen).toContain('pageIdentityClass("tv")');
    expect(kitchen).toContain('identity="tv"');
  });

  it("ícone da cozinha é cloche legível, não a silhueta antiga", () => {
    expect(identity).toContain("M4 17a8 8 0 0 1 16 0H4Z");
    expect(identity).not.toContain("M12 3a7 7 0 0 0-7 7");
  });
});

describe("mobile compacto, TV com leitura de longe", () => {
  it("estado vazio enxuto no celular e presente no lg", () => {
    expect(kitchen).toContain(
      "border-dashed border-ink-400 bg-ink-900 px-4 py-3.5 text-center text-base font-bold leading-snug text-white lg:px-5 lg:py-8 lg:text-xl",
    );
    expect(kitchen).not.toContain("px-5 py-6 text-center text-lg");
  });

  it("colunas e contadores legíveis nos dois modos", () => {
    expect(kitchen).toContain("text-2xl font-extrabold tracking-tight text-white lg:text-3xl");
    expect(kitchen).toContain("bg-white px-3 py-0.5 text-lg font-extrabold tabular-nums text-ink-950");
    expect(kitchen).toContain(
      "bg-amber-400 px-4 py-2.5 text-center text-base font-extrabold tabular-nums text-ink-950 lg:text-lg",
    );
    for (const title of ["Novos", "Preparando", "Prontos"]) {
      expect(kitchen).toContain(`title: "${title}"`);
    }
  });

  it("som discreto no painel escuro, sem faixa branca nem marrom", () => {
    expect(kitchen).toContain('tone="dark"');
    expect(kitchen).toContain("border border-ink-600 bg-ink-900 px-3");
    expect(kitchen).not.toContain("rounded-xl bg-white px-3");
    expect(sound).toContain('dark ? "text-white" : "text-ink-900"');
    expect(sound).toContain('dark ? "text-amber-300" : "text-amber-900"');
    expect(sound).toContain('dark ? "text-brand-300" : "text-brand-800"');
    expect(sound).toContain("Toque uma vez na tela para liberar o som.");
    // Polling/alerta preservados; padrão claro de garçom/entregador intacto.
    expect(sound).toContain("useOrdersVersionRefresh(initialSignature, intervalMs)");
    expect(sound).toContain('tone = "light"');
  });
});

// Contraste WCAG calculado dos hex reais: paleta do projeto em
// tailwind.config.ts (ink/brand) + amber/red padrão do Tailwind.
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contraste AA medido — celular e TV (mesmo painel escuro)", () => {
  const INK_950 = "#0e1511";
  const INK_900 = "#17211c";
  const INK_800 = "#223029";
  const INK_100 = "#e4e9e5";
  const BRAND_200 = "#b3d9c1";
  const BRAND_300 = "#7fbc97";
  const BRAND_600 = "#146c3e";
  const AMBER_300 = "#fcd34d";
  const AMBER_400 = "#fbbf24";
  const RED_600 = "#dc2626";
  const WHITE = "#ffffff";

  it("hex do cálculo são os da paleta real do projeto", () => {
    for (const hex of [INK_950, INK_900, INK_800, INK_100, BRAND_200, BRAND_300, BRAND_600]) {
      expect(tailwind).toContain(hex);
    }
  });

  it("título, descrição, colunas e contadores passam de AAA (7:1)", () => {
    const pairs: [string, string, string][] = [
      ["título branco sobre ink-950 (30px celular / 36px TV)", WHITE, INK_950],
      ["descrição branca sobre ink-950", WHITE, INK_950],
      ["colunas Novos/Preparando/Prontos brancas sobre ink-950", WHITE, INK_950],
      ["rótulo brand-200 sobre ink-950", BRAND_200, INK_950],
      ["contador da coluna ink-950 sobre branco", INK_950, WHITE],
      ["resumo 0 novos/preparando/prontos ink-950 sobre amber-400", INK_950, AMBER_400],
      ["ícone ink-950 sobre branco", INK_950, WHITE],
      ["vazio branco sobre ink-900", WHITE, INK_900],
      ["itens brancos sobre ink-900", WHITE, INK_900],
      ["secundário ink-100 sobre ink-900", INK_100, INK_900],
      ["observação amber-300 sobre ink-900", AMBER_300, INK_900],
      ["som: rótulo branco sobre ink-900", WHITE, INK_900],
      ["som: aviso amber-300 sobre ink-900", AMBER_300, INK_900],
      ["som: ligado brand-300 sobre ink-900", BRAND_300, INK_900],
      ["próximo passo ink-950 sobre amber-400", INK_950, AMBER_400],
      ["quem leva branco sobre ink-800", WHITE, INK_800],
      ["ponto Prontos brand-300 sobre ink-950", BRAND_300, INK_950],
      ["ponto Novos amber-400 sobre ink-950", AMBER_400, INK_950],
    ];
    for (const [label, fg, bg] of pairs) {
      expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(7);
    }
  });

  it("selos de ação passam de AA (4.5:1)", () => {
    expect(contrast(WHITE, BRAND_600), "delivery/botão branco sobre brand-600").toBeGreaterThanOrEqual(4.5);
    expect(contrast(WHITE, RED_600), "espera crítica branco sobre red-600").toBeGreaterThanOrEqual(4.5);
  });

  it("classes dos pares medidos são as que o código usa", () => {
    for (const token of ["bg-ink-950", "text-white", "text-brand-200"]) {
      expect(globals).toContain(token);
    }
    for (const token of ["bg-ink-900", "text-ink-100", "text-amber-300", "bg-amber-400", "text-ink-950"]) {
      expect(kitchen).toContain(token);
    }
    expect(sound).toContain("text-brand-300");
  });
});
