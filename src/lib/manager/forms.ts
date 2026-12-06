/**
 * FOOD MANAGER - utilidades compartilhadas das server actions (Fase 4).
 * Preco digitado em reais (ex.: "12,50" ou "12.50") vira centavos no
 * backend; o banco so guarda integer de centavos (0005).
 */
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { requireManager, type ManagerSession } from "@/lib/auth/manager";
import { canManageCatalog } from "@/lib/auth/roles";
import type { SupabaseClient } from "@supabase/supabase-js";

/** "12,50" | "12.50" | "12" -> 1250 | 1250 | 1200. Retorna null se invalido. */
export function parsePriceBRL(raw: FormDataEntryValue | null): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(parseFloat(text) * 100);
  if (!Number.isFinite(cents) || cents < 0 || cents > 100_000_00) return null;
  return cents;
}

export function formCheckbox(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}

export function formText(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export function formInt(formData: FormData, name: string, fallback = 0): number {
  const n = parseInt(String(formData.get(name) ?? ""), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Manager logado + cliente de sessao (RLS do membro). */
export async function getManagerContext(): Promise<{ manager: ManagerSession; client: SupabaseClient }> {
  const manager = await requireManager();
  return { manager, client: createSessionClient() };
}

/**
 * Manager logado com permissao de escrita no catalogo/configuracoes
 * (owner ou manager; staff e somente leitura — ver roles.ts).
 * Sem permissao, redireciona com erro=role (a tela explica o motivo).
 */
export async function requireCatalogWriter(): Promise<{ manager: ManagerSession; client: SupabaseClient }> {
  const ctx = await getManagerContext();
  if (!canManageCatalog(ctx.manager.role)) {
    redirect("/manager?error=role");
  }
  return ctx;
}
