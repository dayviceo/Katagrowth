/**
 * Formatacao de valores (pt-BR). Precos sempre em centavos no banco.
 *
 * FUSO UNICO DO APP: America/Sao_Paulo. Toda data/hora exibida e todo
 * agrupamento por dia (financeiro, escala, horário de funcionamento,
 * dedupe de aviso) usa este fuso, nunca o do servidor (UTC no Edge)
 * nem o do aparelho. Instantes vem do banco em UTC (timestamptz);
 * converter só na exibicao/agrupamento, nunca no calculo financeiro.
 */
export const APP_TIME_ZONE = "America/Sao_Paulo";

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseInstant(iso: string | null): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Data e hora de um instante, no fuso do app. Ex.: "16/12/2026, 08:43". */
export function formatDateTime(iso: string | null): string {
  const date = parseInstant(iso);
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: APP_TIME_ZONE,
  }).format(date);
}

/**
 * Data de um instante no fuso do app. Ex.: "16/12/2026".
 * Data pura "YYYY-MM-DD" (entry_date, dia do grafico) e data de
 * calendário, sem hora: exibida como esta, sem deslocar o dia pelo fuso.
 */
export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const dateOnly = DATE_ONLY_RE.exec(iso);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const date = parseInstant(iso);
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: APP_TIME_ZONE,
  }).format(date);
}

/** Hora de um instante no fuso do app (24h). Ex.: "08:43". */
export function formatTime(iso: string | null): string {
  const date = parseInstant(iso);
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: APP_TIME_ZONE,
  }).format(date);
}

/** Dia (YYYY-MM-DD) de um instante no fuso do app — chave de agrupamento. */
export function dateKeyInAppTimeZone(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/** Dia da semana (0=domingo ... 6=sábado) de um instante no fuso do app. */
export function weekdayInAppTimeZone(instant: Date): number {
  const [y, m, d] = dateKeyInAppTimeZone(instant).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Minutos desde a meia-noite no fuso do app (para escala/turno). */
export function minutesInAppTimeZone(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}
