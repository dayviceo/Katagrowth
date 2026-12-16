"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { countTenantRows, getTenantPlanLimits, limitReachedMessage } from "@/lib/manager/limits";
import { formCheckbox, formInt, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import { ZodError } from "zod";
import { createAddonGroup, createAddonOption, deleteAddonGroup, deleteAddonOption } from "@/modules/catalog/service";

function specificError(e: unknown): string {
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Confira os campos.";
  return "Nao foi possivel salvar. Tente de novo; se persistir, confira se a migration 0018 foi aplicada.";
}

export async function createAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const plan = await getTenantPlanLimits(client, manager.tenant);
  const current = await countTenantRows(client, "addon_groups", manager.tenantId);
  if (current >= plan.limits.max_addon_groups) {
    redirect(`/manager/addons?error=${encodeURIComponent(limitReachedMessage("grupos de adicionais", plan.limits.max_addon_groups, plan.planName))}`);
  }
  try {
    await createAddonGroup(client, {
      tenant_id: manager.tenantId,
      name: formText(formData, "name"),
      is_required: formCheckbox(formData, "is_required"),
      min_choices: formInt(formData, "min_choices"),
      max_choices: Math.max(1, formInt(formData, "max_choices", 1)),
    });
  } catch (e) {
    redirect(`/manager/addons?error=${encodeURIComponent(specificError(e))}`);
  }
  revalidatePath("/manager/addons");
  redirect("/manager/addons");
}

export async function deleteAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await deleteAddonGroup(client, manager.tenantId, formText(formData, "id"));
  } catch (e) {
    redirect(`/manager/addons?error=${encodeURIComponent(specificError(e))}`);
  }
  revalidatePath("/manager/addons");
  redirect("/manager/addons");
}

export async function createAddonOptionAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const extra = parsePriceBRL(formData.get("extra_price"));
  if (extra === null) {
    redirect("/manager/addons?error=price");
  }
  try {
    await createAddonOption(client, {
      tenant_id: manager.tenantId,
      group_id: formText(formData, "group_id"),
      name: formText(formData, "name"),
      extra_price_cents: extra,
      is_available: formCheckbox(formData, "is_available"),
    });
  } catch (e) {
    redirect(`/manager/addons?error=${encodeURIComponent(specificError(e))}`);
  }
  revalidatePath("/manager/addons");
  redirect("/manager/addons");
}

export async function deleteAddonOptionAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await deleteAddonOption(client, manager.tenantId, formText(formData, "id"));
  } catch (e) {
    redirect(`/manager/addons?error=${encodeURIComponent(specificError(e))}`);
  }
  revalidatePath("/manager/addons");
  redirect("/manager/addons");
}
