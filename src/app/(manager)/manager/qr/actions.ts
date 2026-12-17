"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formInt, formText, requireCatalogWriter } from "@/lib/manager/forms";
import { tableSchema } from "@/modules/qr/schemas";
import {
  createTableWithQr,
  deleteTable,
  ensureMenuQrCode,
  listTables,
  updateTable,
} from "@/modules/qr/service";

/**
 * QR Codes e mesas (Fase 7). Owner/manager escrevem; staff e
 * somente leitura (requireCatalogWriter). O tenant vem da sessão.
 * Portao de plano: max_tables (proposto, D2) — Start 0, Grow 20,
 * Pro 100. O QR geral do menu vale em qualquer plano.
 */

export async function registerMenuQrAction(): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    const qr = await ensureMenuQrCode(client, manager.tenantId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "qr.register_menu",
      entity: "qr_codes",
      entityId: qr.id,
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function createTableAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = tableSchema.safeParse({
    number: formInt(formData, "number", -1),
    label: formText(formData, "label"),
  });
  if (!parsed.success) redirect("/manager/qr?error=invalid");

  const plan = await getTenantPlanLimits(client, manager.tenant);
  const tables = await listTables(client, manager.tenantId);
  if (tables.some((t) => t.number === parsed.data.number)) {
    redirect("/manager/qr?error=duplicate");
  }
  if (tables.length >= plan.limits.max_tables) {
    redirect("/manager/qr?error=limit");
  }
  try {
    const { table } = await createTableWithQr(client, manager.tenantId, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "table.create",
      entity: "tables",
      entityId: table.id,
      after: { number: table.number, label: table.label },
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function updateTableAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const tableId = formText(formData, "table_id");
  const parsed = tableSchema.safeParse({
    number: formInt(formData, "number", -1),
    label: formText(formData, "label"),
  });
  if (!tableId || !parsed.success) redirect("/manager/qr?error=invalid");
  const tables = await listTables(client, manager.tenantId);
  if (tables.some((t) => t.number === parsed.data.number && t.id !== tableId)) {
    redirect("/manager/qr?error=duplicate");
  }
  try {
    const table = await updateTable(client, manager.tenantId, tableId, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "table.update",
      entity: "tables",
      entityId: table.id,
      after: { number: table.number, label: table.label },
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function deleteTableAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const tableId = formText(formData, "table_id");
  if (!tableId) redirect("/manager/qr?error=invalid");
  try {
    await deleteTable(client, manager.tenantId, tableId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "table.delete",
      entity: "tables",
      entityId: tableId,
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}
