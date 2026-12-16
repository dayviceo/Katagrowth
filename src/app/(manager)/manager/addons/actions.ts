"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { countTenantRows, getTenantPlanLimits, limitReachedMessage } from "@/lib/manager/limits";
import { formCheckbox, formInt, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import { recordManagerAudit } from "@/lib/manager/audit";
import { ZodError } from "zod";
import {
  createAddonGroup,
  createAddonOption,
  deleteAddonGroup,
  deleteAddonOption,
  updateAddonGroup,
  updateAddonOption,
} from "@/modules/catalog/service";

function specificError(e: unknown): string {
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Confira os campos.";
  if (e instanceof Error && e.message.includes("nao encontrado")) return e.message;
  return "Nao foi possivel salvar. Tente de novo; se persistir, confira se a migration 0018 foi aplicada.";
}

/** Sucesso: token novo em ?saved= faz o formulario de criacao limpar.
 * O prefixo diz QUAL formulario limpa (grupo novo ou opcao daquele grupo). */
function savedUrl(scope = "geral"): string {
  return `/manager/addons?saved=${scope}-${Date.now()}`;
}

/** Erro: preserva o token anterior para o formulario NAO limpar. */
function errorUrl(formData: FormData, message: string): string {
  const previous = formText(formData, "_saved");
  const saved = previous ? `&saved=${encodeURIComponent(previous)}` : "";
  return `/manager/addons?error=${encodeURIComponent(message)}${saved}`;
}

export async function createAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const plan = await getTenantPlanLimits(client, manager.tenant);
  const current = await countTenantRows(client, "addon_groups", manager.tenantId);
  if (current >= plan.limits.max_addon_groups) {
    redirect(errorUrl(formData, limitReachedMessage("grupos de adicionais", plan.limits.max_addon_groups, plan.planName)));
  }
  try {
    const group = await createAddonGroup(client, {
      tenant_id: manager.tenantId,
      name: formText(formData, "name"),
      is_required: formCheckbox(formData, "is_required"),
      min_choices: formInt(formData, "min_choices"),
      max_choices: Math.max(1, formInt(formData, "max_choices", 1)),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_group.create", entity: "addon_groups", entityId: group.id,
      after: { name: group.name, min_choices: group.min_choices, max_choices: group.max_choices },
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl("grupo"));
}

export async function updateAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    const group = await updateAddonGroup(client, {
      tenant_id: manager.tenantId,
      id: formText(formData, "id"),
      name: formText(formData, "name"),
      is_required: formCheckbox(formData, "is_required"),
      min_choices: formInt(formData, "min_choices"),
      max_choices: Math.max(1, formInt(formData, "max_choices", 1)),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_group.update", entity: "addon_groups", entityId: group.id,
      after: { name: group.name, min_choices: group.min_choices, max_choices: group.max_choices, is_required: group.is_required },
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl());
}

export async function deleteAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  if (formData.get("confirm_delete") !== "on") {
    redirect(errorUrl(formData, "Para remover o grupo, marque a confirmacao ao lado do botao."));
  }
  const id = formText(formData, "id");
  try {
    await deleteAddonGroup(client, manager.tenantId, id);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_group.delete", entity: "addon_groups", entityId: id,
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl());
}

export async function createAddonOptionAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const extra = parsePriceBRL(formData.get("extra_price"));
  if (extra === null) {
    redirect(errorUrl(formData, "Preco adicional invalido. Use o formato 2,50 (ou 0 para gratis)."));
  }
  try {
    const option = await createAddonOption(client, {
      tenant_id: manager.tenantId,
      group_id: formText(formData, "group_id"),
      name: formText(formData, "name"),
      extra_price_cents: extra,
      is_available: formCheckbox(formData, "is_available"),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_option.create", entity: "addon_options", entityId: option.id,
      after: { name: option.name, extra_price_cents: option.extra_price_cents },
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl(formText(formData, "group_id")));
}

export async function updateAddonOptionAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const extra = parsePriceBRL(formData.get("extra_price"));
  if (extra === null) {
    redirect(errorUrl(formData, "Preco adicional invalido. Use o formato 2,50 (ou 0 para gratis)."));
  }
  try {
    const option = await updateAddonOption(client, {
      tenant_id: manager.tenantId,
      id: formText(formData, "id"),
      name: formText(formData, "name"),
      extra_price_cents: extra,
      is_available: formCheckbox(formData, "is_available"),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_option.update", entity: "addon_options", entityId: option.id,
      after: { name: option.name, extra_price_cents: option.extra_price_cents, is_available: option.is_available },
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl());
}

export async function deleteAddonOptionAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  if (formData.get("confirm_delete") !== "on") {
    redirect(errorUrl(formData, "Para remover a opcao, marque a confirmacao ao lado do botao."));
  }
  const id = formText(formData, "id");
  try {
    await deleteAddonOption(client, manager.tenantId, id);
    await recordManagerAudit(client, {
      actorId: manager.user.id, tenantId: manager.tenantId,
      action: "addon_option.delete", entity: "addon_options", entityId: id,
    });
  } catch (e) {
    redirect(errorUrl(formData, specificError(e)));
  }
  revalidatePath("/manager/addons");
  redirect(savedUrl());
}
