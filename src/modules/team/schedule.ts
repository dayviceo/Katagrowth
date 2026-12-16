/**
 * team/schedule - escala simples do funcionario (2026-12-16).
 * Dono define dias da semana + inicio/fim em Equipe; funcionario ve a
 * propria escala, recebe aviso no app quando o turno esta proximo ou
 * comecou (com o app aberto; push depende de configuracao VAPID).
 * Logica pura e testavel; dia/hora sempre no fuso do app
 * (America/Sao_Paulo), nunca no do servidor (UTC) ou do aparelho.
 */
import { minutesInAppTimeZone, weekdayInAppTimeZone } from "@/lib/format";

export interface ScheduleEntry {
  /** 0=domingo ... 6=sabado (getDay). */
  weekday: number;
  /** "HH:MM" 24h. */
  start: string;
  end: string;
}

export const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"] as const;
export const WEEKDAY_LABELS_FULL = [
  "Domingo",
  "Segunda",
  "Terca",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sabado",
] as const;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidScheduleEntry(entry: unknown): entry is ScheduleEntry {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Record<string, unknown>;
  return (
    Number.isInteger(e.weekday) &&
    (e.weekday as number) >= 0 &&
    (e.weekday as number) <= 6 &&
    typeof e.start === "string" &&
    TIME_RE.test(e.start) &&
    typeof e.end === "string" &&
    TIME_RE.test(e.end) &&
    e.start < e.end
  );
}

/** Parse defensivo do jsonb schedule; entradas invalidas sao descartadas. */
export function parseSchedule(raw: unknown): ScheduleEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries = raw.filter(isValidScheduleEntry);
  const byDay = new Map<number, ScheduleEntry>();
  for (const entry of entries) byDay.set(entry.weekday, entry);
  return [...byDay.values()].sort((a, b) => a.weekday - b.weekday);
}

export function scheduleForDay(schedule: ScheduleEntry[], date: Date): ScheduleEntry | null {
  return schedule.find((e) => e.weekday === weekdayInAppTimeZone(date)) ?? null;
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export type ShiftState = "none" | "upcoming" | "starting_soon" | "in_shift" | "finished";

/**
 * Estado do turno de hoje. starting_soon: comeca em ate 60 min.
 * Turno que vira a meia-noite nao e suportado nesta escala simples
 * (start < end sempre) — documentado no relatorio.
 */
export function shiftState(schedule: ScheduleEntry[], now: Date = new Date()): {
  state: ShiftState;
  entry: ScheduleEntry | null;
  minutesToStart: number | null;
} {
  const entry = scheduleForDay(schedule, now);
  if (!entry) return { state: "none", entry: null, minutesToStart: null };
  const nowMinutes = minutesInAppTimeZone(now);
  const start = minutesOf(entry.start);
  const end = minutesOf(entry.end);
  if (nowMinutes >= end) return { state: "finished", entry, minutesToStart: null };
  if (nowMinutes >= start) return { state: "in_shift", entry, minutesToStart: 0 };
  const minutesToStart = start - nowMinutes;
  return {
    state: minutesToStart <= 60 ? "starting_soon" : "upcoming",
    entry,
    minutesToStart,
  };
}

export function describeSchedule(schedule: ScheduleEntry[]): string {
  if (schedule.length === 0) return "Sem escala definida.";
  return schedule
    .map((e) => `${WEEKDAY_LABELS[e.weekday]} ${e.start}-${e.end}`)
    .join(" · ");
}
