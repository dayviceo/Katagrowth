import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { nextTheme, resolveTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "@/lib/theme/theme";
import {
  parseDashboardPeriod,
  summarizePeriod,
  type DashboardOrder,
} from "@/modules/dashboard/dashboard";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const globals = read("src/app/globals.css");
const kitchen = read("src/app/(manager)/manager/kitchen/page.tsx");
const dashboard = read("src/app/(manager)/manager/page.tsx");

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
  const block = theme === "light"
    ? globals.slice(globals.indexOf('[data-theme="light"]'), globals.indexOf('[data-theme="dark"]'))
    : globals.slice(globals.indexOf('[data-theme="dark"]'));
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!match) throw new Error(`token ${name} ausente no tema ${theme}`);
  return match[1];
}

describe("rebrand fase 1 — tokens e contraste claro/escuro", () => {
  it("pares de texto passam AA nos dois temas", () => {
    for (const theme of ["light", "dark"] as const) {
      const pairs: [string, string][] = [
        ["--kg-text", "--kg-bg"], ["--kg-text", "--kg-surface"],
        ["--kg-muted", "--kg-surface"], ["--kg-faint", "--kg-surface"],
        ["--kg-on-primary", "--kg-primary"],
        ["--kg-status-new-fg", "--kg-status-new-bg"],
        ["--kg-status-prep-fg", "--kg-status-prep-bg"],
        ["--kg-status-ready-fg", "--kg-status-ready-bg"],
        ["--kg-status-late-fg", "--kg-status-late-bg"],
      ];
      for (const [fg, bg] of pairs) {
        expect(contrast(token(theme, fg), token(theme, bg)), `${theme} ${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("rebrand fase 1 — tema persistente", () => {
  it("escolha salva manda; sem escolha vale o sistema", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme("lixo", false)).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(read("src/app/layout.tsx")).toContain("THEME_INIT_SCRIPT");
    expect(read("src/app/(manager)/layout.tsx")).toContain("ThemeToggle");
    expect(read("src/components/ui/theme-toggle.tsx")).toContain("localStorage.setItem");
  });
});

describe("rebrand fase 1 — cozinha sem bloco preto nem banner saturado", () => {
  it("usa tokens semanticos e vazio tracejado leve", () => {
    expect(kitchen).not.toContain("bg-amber-400");
    expect(kitchen).not.toContain("bg-ink-900");
    expect(kitchen).toContain("kg-kitchen-empty");
    expect(kitchen).toContain("md:grid-cols-2");
    expect(kitchen).toContain("xl:grid-cols-3");
    expect(kitchen).toContain("advanceKitchenAction");
  });
});

const NOW = new Date("2026-12-16T15:00:00Z"); // 12:00 em Sao Paulo
function order(partial: Partial<DashboardOrder>): DashboardOrder {
  return {
    id: Math.random().toString(36), short_code: "KG-X", status: "completed",
    fulfillment: "table", table_number: 1, customer_name: null,
    total_cents: 10000, delivery_fee_cents: 0,
    created_at: "2026-12-16T14:00:00Z", items: [], ...partial,
  };
}

describe("rebrand fase 1 — dashboard periodo/canal so dado real", () => {
  it("periodo invalido cai para hoje", () => {
    expect(parseDashboardPeriod(undefined)).toBe("today");
    expect(parseDashboardPeriod("year")).toBe("year");
    expect(parseDashboardPeriod("ontem")).toBe("today");
  });

  it("canais sao so mesa/delivery/retirada e receita so de concluidos", () => {
    const summary = summarizePeriod([
      order({ fulfillment: "table", total_cents: 10000 }),
      order({ fulfillment: "delivery", total_cents: 5000, delivery_fee_cents: 700 }),
      order({ fulfillment: "pickup", status: "received", total_cents: 99999 }),
      order({ fulfillment: "table", status: "cancelled", total_cents: 88888 }),
    ], [], "today", NOW);
    expect(summary.revenueCents).toBe(15000);
    expect(summary.channels.map((c) => c.label)).toEqual(["Mesa", "Delivery", "Retirada"]);
    expect(summary.deliveryFeesCents).toBe(700);
    expect(summary.resultCents).toBeNull(); // sem despesa lancada, sem lucro inventado
  });

  it("resultado so com despesa lancada; semana exclui fora do periodo", () => {
    const summary = summarizePeriod([
      order({ total_cents: 20000 }),
      order({ total_cents: 50000, created_at: "2026-11-01T14:00:00Z" }),
    ], [{ kind: "expense", entry_date: "2026-12-15", amount_cents: 3000 }], "week", NOW);
    expect(summary.revenueCents).toBe(20000);
    expect(summary.resultCents).toBe(17000);
    expect(summary.bars).toHaveLength(7);
  });

  it("pagina tem abas de periodo e nenhum canal inventado", () => {
    expect(dashboard).toContain("SegmentedTabs");
    expect(dashboard).toContain("Vendas por canal");
    expect(dashboard).not.toContain("Comanda");
    expect(dashboard).not.toContain("Balcão");
  });
});
