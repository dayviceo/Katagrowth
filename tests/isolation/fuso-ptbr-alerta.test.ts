import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  APP_TIME_ZONE,
  dateKeyInAppTimeZone,
  formatDate,
  formatDateTime,
  formatTime,
  minutesInAppTimeZone,
  weekdayInAppTimeZone,
} from "@/lib/format";
import { spDateKey } from "@/modules/finance/calc";
import { AVAILABILITY_LABELS } from "@/modules/team/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

// Sprint 2 Confianca P1 (parte A): fuso unico America/Sao_Paulo na
// exibicao/agrupamento, rotulos pt-BR e alerta global legivel.
// Instantes do banco sao UTC; 2026-12-16T11:43:00Z = 08:43 em SP.
describe("fuso unico America/Sao_Paulo", () => {
  it("constante do fuso exportada", () => {
    expect(APP_TIME_ZONE).toBe("America/Sao_Paulo");
  });

  it("formatDateTime/formatTime convertem UTC para Sao Paulo", () => {
    expect(formatDateTime("2026-12-16T11:43:00Z")).toContain("16/12/2026");
    expect(formatDateTime("2026-12-16T11:43:00Z")).toContain("08:43");
    expect(formatTime("2026-12-16T11:43:00Z")).toBe("08:43");
  });

  it("virada do dia: 01:30Z ainda e o dia anterior em Sao Paulo", () => {
    expect(formatDate("2026-12-16T01:30:00Z")).toBe("15/12/2026");
    expect(formatDateTime("2026-12-16T01:30:00Z")).toContain("22:30");
    expect(dateKeyInAppTimeZone(new Date("2026-12-16T01:30:00Z"))).toBe("2026-12-15");
    // Agrupamento financeiro usa a mesma chave (sem quebrar o calculo).
    expect(spDateKey(new Date("2026-12-16T01:30:00Z"))).toBe("2026-12-15");
  });

  it("data pura YYYY-MM-DD nao desloca o dia (entry_date/grafico)", () => {
    expect(formatDate("2026-12-16")).toBe("16/12/2026");
    expect(formatDate("2026-01-01")).toBe("01/01/2026");
  });

  it("nulo/invalido vira travessao, sem lancar", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatTime(null)).toBe("—");
    expect(formatDateTime("nao-e-data")).toBe("—");
  });

  it("dia da semana e minutos no fuso do app (escala/horario de hoje)", () => {
    // 2026-12-16 e quarta; 01:30Z ainda e terca 22:30 em SP.
    expect(weekdayInAppTimeZone(new Date("2026-12-16T01:30:00Z"))).toBe(2);
    expect(weekdayInAppTimeZone(new Date("2026-12-16T11:43:00Z"))).toBe(3);
    expect(minutesInAppTimeZone(new Date("2026-12-16T11:43:00Z"))).toBe(8 * 60 + 43);
    expect(minutesInAppTimeZone(new Date("2026-12-16T03:00:00Z"))).toBe(0);
  });

  it("nenhuma formatacao de data fora de src/lib/format.ts", () => {
    const files = [
      "src/app/(manager)/manager/orders/page.tsx",
      "src/app/(manager)/manager/kitchen/page.tsx",
      "src/app/(manager)/manager/finance/page.tsx",
      "src/app/(manager)/manager/notifications/page.tsx",
      "src/app/(manager)/manager/team/page.tsx",
      "src/modules/team/components/DeliveryScreen.tsx",
      "src/modules/team/schedule.ts",
      "src/modules/menu/helpers.ts",
      "src/modules/finance/calc.ts",
      "src/modules/email/brevo.ts",
    ];
    for (const file of files) {
      const source = read(file);
      expect(source, file).not.toMatch(/toLocale(Date|Time)?String|Intl\.DateTimeFormat/);
      expect(source, file).not.toMatch(/\.get(Hours|Minutes|Day|Date|Month|FullYear)\(/);
    }
    expect(read("src/lib/format.ts")).toContain("timeZone: APP_TIME_ZONE");
  });
});

describe("rotulos pt-BR de disponibilidade", () => {
  it("mapa reutilizavel cobre os tres estados", () => {
    expect(AVAILABILITY_LABELS).toEqual({
      available: "Disponível",
      busy: "Ocupado",
      offline: "Fora de serviço",
    });
  });

  it("seletor de garcom/entregador nao mostra 'available' cru", () => {
    const page = read("src/app/(manager)/manager/orders/page.tsx");
    expect(page).toContain("AVAILABILITY_LABELS[m.availability]");
    expect(page).not.toContain("({m.availability})");
  });
});

describe("alerta global legivel", () => {
  it("texto explicativo nao e miudo: base, semibold, cartao de alto contraste", () => {
    const alert = read("src/modules/orders/components/GlobalOrderAlert.tsx");
    const note = alert.slice(alert.indexOf("O selo em Pedidos continua") - 220);
    expect(note).toContain("text-base");
    expect(note).toContain("font-semibold");
    expect(note).not.toContain("text-sm");
    expect(note).not.toContain("text-xs");
  });

  it("prioridade, som, vibracao e acoes preservados", () => {
    const alert = read("src/modules/orders/components/GlobalOrderAlert.tsx");
    expect(alert).toContain('role="alertdialog"');
    expect(alert).toContain("navigator.vibrate");
    expect(alert).toContain("operateOrderAction");
    expect(alert).toContain("ALERT_RENOTIFY_MS");
  });
});
