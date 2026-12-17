"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import {
  createFinanceEntry,
  deleteFinanceEntry,
  financeEntrySchema,
  setLowMarginThreshold,
  setMonthlyGoal,
  updateFinanceEntry,
} from "@/modules/finance/service";

const PERIODS = ["today", "7d", "30d", "month"];

/** Volta para o mesmo periodo que o dono estava vendo. */
function periodOf(formData: FormData): string {
  const period = formText(formData, "period");
  return PERIODS.includes(period) ? period : "month";
}

/** Sucesso: token novo faz o formulario de novo lançamento limpar. */
function savedUrl(formData: FormData, scope = "geral"): string {
  return `/manager/finance?period=${periodOf(formData)}&saved=${scope}-${Date.now()}`;
}

/** Erro: preserva periodo e token anterior para o formulario não limpar. */
function errorUrl(formData: FormData, message: string): string {
  const previous = formText(formData, "_saved");
  const saved = previous ? `&saved=${encodeURIComponent(previous)}` : "";
  return `/manager/finance?period=${periodOf(formData)}&error=${encodeURIComponent(message)}${saved}`;
}

function parseEntry(formData: FormData) {
  const entryDate = formText(formData, "entry_date");
  const dueDate = formText(formData, "due_date");
  // Contas a pagar/receber (0025): checkbox marcado = realizado na data
  // do lancamento (meio-dia UTC); desmarcado = previsto (paid_at null).
  const paidAt =
    formData.get("paid") === "on" ? `${entryDate}T12:00:00.000Z` : null;
  return financeEntrySchema.safeParse({
    kind: formText(formData, "kind"),
    entry_date: entryDate,
    description: formText(formData, "description"),
    category: formText(formData, "category"),
    amount_cents: parsePriceBRL(formData.get("amount")) ?? -1,
    due_date: dueDate || undefined,
    paid_at: paidAt,
  });
}

export async function createFinanceEntryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = parseEntry(formData);
  if (!parsed.success) {
    redirect(errorUrl(formData, parsed.error.issues[0]?.message ?? "Confira os campos do lançamento."));
  }
  try {
    const entry = await createFinanceEntry(client, manager.tenantId, manager.user.id, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "finance.entry.create", entity: "finance_entries", entityId: entry.id,
      after: { ...parsed.data },
    });
  } catch {
    redirect(errorUrl(formData, "save"));
  }
  revalidatePath("/manager/finance");
  redirect(savedUrl(formData, "lancamento"));
}

export async function updateFinanceEntryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = parseEntry(formData);
  const id = formText(formData, "id");
  if (!parsed.success || !id) {
    redirect(errorUrl(formData, parsed.success ? "Lançamento inválido." : parsed.error.issues[0]?.message ?? "Confira os campos."));
  }
  try {
    await updateFinanceEntry(client, manager.tenantId, id, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "finance.entry.update", entity: "finance_entries", entityId: id,
      after: { ...parsed.data },
    });
  } catch {
    redirect(errorUrl(formData, "save"));
  }
  revalidatePath("/manager/finance");
  redirect(savedUrl(formData));
}

export async function deleteFinanceEntryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  if (formData.get("confirm_delete") !== "on") redirect(errorUrl(formData, "confirm"));
  const id = formText(formData, "id");
  try {
    await deleteFinanceEntry(client, manager.tenantId, id);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "finance.entry.delete", entity: "finance_entries", entityId: id,
    });
  } catch {
    redirect(errorUrl(formData, "save"));
  }
  revalidatePath("/manager/finance");
  redirect(savedUrl(formData));
}

export async function setMonthlyGoalAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const raw = formText(formData, "monthly_goal");
  const goal = raw === "" ? null : parsePriceBRL(formData.get("monthly_goal"));
  if (raw !== "" && (goal === null || goal <= 0)) {
    redirect(errorUrl(formData, "goal"));
  }
  try {
    await setMonthlyGoal(client, manager.tenantId, goal);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "finance.goal.update", entity: "finance_settings", entityId: manager.tenantId,
      after: { monthly_goal_cents: goal },
    });
  } catch {
    redirect(errorUrl(formData, "save"));
  }
  revalidatePath("/manager/finance");
  redirect(savedUrl(formData));
}

export async function setLowMarginThresholdAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const percent = Number(formText(formData, "threshold"));
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    redirect(errorUrl(formData, "Limiar inválido: use um número inteiro entre 0 e 100."));
  }
  try {
    await setLowMarginThreshold(client, manager.tenantId, percent);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "finance.threshold.update", entity: "finance_settings", entityId: manager.tenantId,
      after: { low_margin_threshold_percent: percent },
    });
  } catch {
    redirect(errorUrl(formData, "save"));
  }
  revalidatePath("/manager/finance");
  revalidatePath("/manager/catalog");
  redirect(savedUrl(formData));
}
