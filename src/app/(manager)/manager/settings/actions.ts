"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formCheckbox, formInt, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import { WEEKDAYS, tenantSettingsSchema } from "@/modules/branding/schemas";
import { getTenantSettings, upsertTenantSettings } from "@/modules/branding/service";
import { deliveryZoneSchema, orderSettingsSchema } from "@/modules/orders/schemas";
import { parseNeighborhoodsInput } from "@/modules/delivery/zones";
import { createDeliveryZone, deleteDeliveryZone, updateDeliveryZone } from "@/modules/delivery/service";
import { orderSettingsToMenuOptions } from "@/modules/orders/pricing";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { operationSettingsSchema } from "@/modules/team/schemas";
import { saveOperationSettings } from "@/modules/team/service";

/** Salva horários, contatos e links externos do restaurante. */
export async function saveSettingsAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const openingHours: Record<string, { open: string; close: string }> = {};
  for (const day of WEEKDAYS) {
    const open = formText(formData, `hours_${day}_open`);
    const close = formText(formData, `hours_${day}_close`);
    if (open && close) openingHours[day] = { open, close };
  }
  const parsed = tenantSettingsSchema.safeParse({
    tenant_id: manager.tenantId,
    opening_hours: openingHours,
    external_links: { delivery_url: formText(formData, "delivery_url") || null },
    contacts: {
      whatsapp: formText(formData, "whatsapp") || null,
      instagram: formText(formData, "instagram") || null,
      address: formText(formData, "address") || null,
    },
    menu_options: {},
  });
  if (!parsed.success) {
    redirect("/manager/settings?error=invalid");
  }
  try {
    await upsertTenantSettings(client, {
      tenant_id: parsed.data.tenant_id,
      opening_hours: parsed.data.opening_hours,
      external_links: parsed.data.external_links,
      contacts: parsed.data.contacts,
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "settings.update",
      entity: "tenant_settings",
      entityId: manager.tenantId,
      after: { opening_hours: parsed.data.opening_hours },
    });
  } catch {
    redirect("/manager/settings?error=save");
  }
  revalidatePath("/manager/settings");
  redirect("/manager/settings?saved=1");
}

/** Salva a configuração de pedidos em menu_options.orders (preserva o resto). */
export async function saveOrderSettingsAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const etaRaw = formText(formData, "eta_minutes");
  const parsed = orderSettingsSchema.safeParse({
    accepting: formCheckbox(formData, "accepting"),
    deliveryFeeCents: parsePriceBRL(formData.get("delivery_fee")) ?? -1,
    minOrderCents: parsePriceBRL(formData.get("min_order")) ?? -1,
    etaMinutes: etaRaw ? formInt(formData, "eta_minutes", 0) || null : null,
    deliveryFallback: formText(formData, "delivery_fallback") === "block" ? "block" : "default_fee",
    originLatitude: formText(formData, "origin_latitude")
      ? Number(formText(formData, "origin_latitude").replace(",", "."))
      : null,
    originLongitude: formText(formData, "origin_longitude")
      ? Number(formText(formData, "origin_longitude").replace(",", "."))
      : null,
  });
  if (!parsed.success) redirect("/manager/settings?error=invalid");
  try {
    const existing = await getTenantSettings(client, manager.tenantId);
    await upsertTenantSettings(client, {
      tenant_id: manager.tenantId,
      opening_hours: (existing?.opening_hours ?? {}) as Record<string, { open: string; close: string }>,
      external_links: (existing?.external_links ?? {}) as Record<string, unknown>,
      contacts: (existing?.contacts ?? {}) as Record<string, unknown>,
      menu_options: orderSettingsToMenuOptions(
        (existing?.menu_options ?? {}) as Record<string, unknown>,
        parsed.data,
      ),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "orders.settings.update",
      entity: "tenant_settings",
      entityId: manager.tenantId,
      after: { ...parsed.data },
    });
  } catch {
    redirect("/manager/settings?error=save");
  }
  revalidatePath("/manager/settings");
  redirect("/manager/settings?saved=1");
}

/** Salva a operação da equipe: atribuição automática, fluxo da
 * cozinha (manual/automático) e entregas simultâneas por pessoa. */
export async function saveOperationSettingsAction(formData: FormData): Promise<void> {
  const { manager } = await requireCatalogWriter();
  const parsed = operationSettingsSchema.safeParse({
    autoAssign: formCheckbox(formData, "auto_assign"),
    kitchenFlow: formText(formData, "kitchen_flow"),
    maxSimultaneous: formInt(formData, "max_simultaneous", 1),
    acceptTimeoutSeconds: formInt(formData, "accept_timeout_seconds", 60),
  });
  if (!parsed.success) redirect("/manager/settings?error=invalid");
  try {
    await saveOperationSettings(createServiceRoleClient(), manager.tenantId, manager.user.id, parsed.data);
  } catch {
    redirect("/manager/settings?error=save");
  }
  revalidatePath("/manager/settings");
  revalidatePath("/manager/kitchen");
  redirect("/manager/settings?saved=1");
}

/** Zonas de entrega (0026): criar/editar/excluir, tudo editável. */

function parseZoneForm(formData: FormData) {
  const radiusRaw = formText(formData, "radius_km").replace(",", ".");
  const etaRaw = formText(formData, "eta_minutes");
  return deliveryZoneSchema.safeParse({
    name: formText(formData, "name"),
    neighborhoods: parseNeighborhoodsInput(formText(formData, "neighborhoods")),
    radiusKm: radiusRaw ? Number(radiusRaw) : null,
    feeCents: parsePriceBRL(formData.get("fee")) ?? -1,
    minOrderCents: parsePriceBRL(formData.get("min_order")) ?? -1,
    etaMinutes: etaRaw ? formInt(formData, "eta_minutes", 0) || null : null,
    isActive: formCheckbox(formData, "is_active"),
    sortOrder: formInt(formData, "sort_order", 0),
  });
}

export async function saveDeliveryZoneAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const zoneId = formText(formData, "zone_id");
  const parsed = parseZoneForm(formData);
  if (!parsed.success) redirect("/manager/settings?error=zone");
  try {
    if (zoneId) {
      await updateDeliveryZone(client, manager.tenantId, zoneId, parsed.data);
    } else {
      await createDeliveryZone(client, manager.tenantId, parsed.data);
    }
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: zoneId ? "delivery.zone.update" : "delivery.zone.create",
      entity: "delivery_zones",
      entityId: zoneId || manager.tenantId,
      after: { name: parsed.data.name },
    });
  } catch {
    redirect("/manager/settings?error=save");
  }
  revalidatePath("/manager/settings");
  redirect("/manager/settings?saved=1");
}

export async function deleteDeliveryZoneAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const zoneId = formText(formData, "zone_id");
  if (!zoneId) redirect("/manager/settings?error=zone");
  try {
    await deleteDeliveryZone(client, manager.tenantId, zoneId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "delivery.zone.delete",
      entity: "delivery_zones",
      entityId: zoneId,
      after: {},
    });
  } catch {
    redirect("/manager/settings?error=save");
  }
  revalidatePath("/manager/settings");
  redirect("/manager/settings?saved=1");
}
