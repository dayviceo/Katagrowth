"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formInt, formText, requireCatalogWriter } from "@/lib/manager/forms";
import { serviceAreaSchema, tableSchema } from "@/modules/qr/schemas";
import {
  createServiceArea,
  createTableWithQr,
  deleteServiceArea,
  deleteTable,
  ensureMenuQrCode,
  listServiceAreas,
  listTables,
  setServiceAreaPhoto,
  setTablePhoto,
  updateServiceArea,
  updateTable,
} from "@/modules/qr/service";
import { optionalImageFile } from "@/lib/manager/image-file";
import { uploadVenueImageFile } from "@/lib/manager/storage";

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
    area_id: formText(formData, "area_id"),
  });
  if (!parsed.success) redirect("/manager/qr?error=invalid");
  const photo = optionalImageFile(formData);
  if (!photo.ok) redirect(`/manager/qr?error=${photo.error}`);

  const plan = await getTenantPlanLimits(client, manager.tenant);
  const tables = await listTables(client, manager.tenantId);
  if (tables.some((t) => t.number === parsed.data.number)) {
    redirect("/manager/qr?error=duplicate");
  }
  if (tables.length >= plan.limits.max_tables) {
    redirect("/manager/qr?error=limit");
  }
  let tableId: string;
  try {
    const { table } = await createTableWithQr(client, manager.tenantId, parsed.data);
    tableId = table.id;
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "table.create",
      entity: "tables",
      entityId: table.id,
      after: { number: table.number, label: table.label, area_id: table.area_id },
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  if (photo.file) {
    try {
      const path = await uploadVenueImageFile(manager.tenantId, "tables", tableId, photo.file);
      await setTablePhoto(client, manager.tenantId, tableId, path);
    } catch {
      // Mesa e QR ja criados; a foto pode ser enviada no cartao da mesa.
      revalidatePath("/manager/qr");
      redirect("/manager/qr?error=upload");
    }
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
    area_id: formText(formData, "area_id"),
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
      after: { number: table.number, label: table.label, area_id: table.area_id },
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

/* ---------------- areas de servico e fotos (Etapa 2) ---------------- */

export async function createAreaAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = serviceAreaSchema.safeParse({
    name: formText(formData, "name"),
    sort_order: formInt(formData, "sort_order"),
  });
  if (!parsed.success) redirect("/manager/qr?error=area_invalid");
  const photo = optionalImageFile(formData);
  if (!photo.ok) redirect(`/manager/qr?error=${photo.error}`);
  const areas = await listServiceAreas(client, manager.tenantId).catch(() => []);
  if (areas.some((a) => a.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
    redirect("/manager/qr?error=area_duplicate");
  }
  let areaId: string;
  try {
    const area = await createServiceArea(client, manager.tenantId, parsed.data);
    areaId = area.id;
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "service_area.create",
      entity: "service_areas",
      entityId: area.id,
      after: { name: area.name },
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  if (photo.file) {
    try {
      const path = await uploadVenueImageFile(manager.tenantId, "areas", areaId, photo.file);
      await setServiceAreaPhoto(client, manager.tenantId, areaId, path);
    } catch {
      revalidatePath("/manager/qr");
      redirect("/manager/qr?error=upload");
    }
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function updateAreaAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const areaId = formText(formData, "area_id");
  const parsed = serviceAreaSchema.safeParse({
    name: formText(formData, "name"),
    sort_order: formInt(formData, "sort_order"),
  });
  if (!areaId || !parsed.success) redirect("/manager/qr?error=area_invalid");
  const areas = await listServiceAreas(client, manager.tenantId).catch(() => []);
  if (
    areas.some(
      (a) => a.id !== areaId && a.name.trim().toLowerCase() === parsed.data.name.toLowerCase(),
    )
  ) {
    redirect("/manager/qr?error=area_duplicate");
  }
  try {
    const area = await updateServiceArea(client, manager.tenantId, areaId, parsed.data);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "service_area.update",
      entity: "service_areas",
      entityId: area.id,
      after: { name: area.name },
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function deleteAreaAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const areaId = formText(formData, "area_id");
  if (!areaId) redirect("/manager/qr?error=area_invalid");
  try {
    await deleteServiceArea(client, manager.tenantId, areaId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "service_area.delete",
      entity: "service_areas",
      entityId: areaId,
    });
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function uploadAreaPhotoAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const areaId = formText(formData, "area_id");
  const photo = optionalImageFile(formData);
  if (!areaId || !photo.ok || !photo.file) {
    redirect(`/manager/qr?error=${photo.ok ? "file" : photo.error}`);
  }
  try {
    const path = await uploadVenueImageFile(manager.tenantId, "areas", areaId, photo.file);
    await setServiceAreaPhoto(client, manager.tenantId, areaId, path);
  } catch {
    redirect("/manager/qr?error=upload");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function removeAreaPhotoAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const areaId = formText(formData, "area_id");
  if (!areaId) redirect("/manager/qr?error=area_invalid");
  try {
    await setServiceAreaPhoto(client, manager.tenantId, areaId, null);
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function uploadTablePhotoAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const tableId = formText(formData, "table_id");
  const photo = optionalImageFile(formData);
  if (!tableId || !photo.ok || !photo.file) {
    redirect(`/manager/qr?error=${photo.ok ? "file" : photo.error}`);
  }
  try {
    const path = await uploadVenueImageFile(manager.tenantId, "tables", tableId, photo.file);
    await setTablePhoto(client, manager.tenantId, tableId, path);
  } catch {
    redirect("/manager/qr?error=upload");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}

export async function removeTablePhotoAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const tableId = formText(formData, "table_id");
  if (!tableId) redirect("/manager/qr?error=invalid");
  try {
    await setTablePhoto(client, manager.tenantId, tableId, null);
  } catch {
    redirect("/manager/qr?error=save");
  }
  revalidatePath("/manager/qr");
  redirect("/manager/qr?saved=1");
}
