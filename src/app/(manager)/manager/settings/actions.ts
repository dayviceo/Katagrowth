"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, requireCatalogWriter } from "@/lib/manager/forms";
import { WEEKDAYS, tenantSettingsSchema } from "@/modules/branding/schemas";
import { upsertTenantSettings } from "@/modules/branding/service";

/** Salva horarios, contatos e links externos do restaurante. */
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
