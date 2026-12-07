"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { templateAllowedByPlan } from "@/lib/plans/limits";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formCheckbox, formText, requireCatalogWriter } from "@/lib/manager/forms";
import { uploadBrandingImageFile } from "@/lib/manager/storage";
import { tenantBrandingSchema } from "@/modules/branding/schemas";
import { getTenantBranding, listTemplates, upsertTenantBranding } from "@/modules/branding/service";

/** Salva template, cores e tipografia da identidade (Fase 6).
 * A escolha do template passa pelo portao do plano (minimal em
 * qualquer plano; os demais exigem features.all_templates) e pela
 * validacao Zod (template existente e ativo, cores #rrggbb,
 * tipografia fechada). Logo/banner nao mudam aqui, salvo remocao. */
export async function saveIdentityAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const existing = await getTenantBranding(client, manager.tenantId);
  // Radio desabilitado (template fora do plano) nao e enviado pelo
  // navegador: sem valor no formulario, mantem o template atual.
  const templateId = formText(formData, "template_id") || existing?.template_id || null;
  const parsed = tenantBrandingSchema.safeParse({
    tenant_id: manager.tenantId,
    template_id: templateId,
    primary_color: formText(formData, "primary_color") || null,
    secondary_color: formText(formData, "secondary_color") || null,
    typography: formText(formData, "typography") || "system",
  });
  if (!parsed.success) {
    redirect("/manager/identity?error=invalid");
  }
  const templates = await listTemplates(client);
  const template = templates.find((t) => t.id === parsed.data.template_id);
  if (parsed.data.template_id && (!template || !template.is_active)) {
    redirect("/manager/identity?error=invalid");
  }
  const plan = await getTenantPlanLimits(client, manager.tenant);
  if (template && !templateAllowedByPlan(plan.limits, template.slug)) {
    redirect("/manager/identity?error=template");
  }
  try {
    await upsertTenantBranding(client, {
      tenant_id: parsed.data.tenant_id,
      template_id: parsed.data.template_id,
      logo_path: formCheckbox(formData, "remove_logo") ? null : (existing?.logo_path ?? null),
      banner_path: formCheckbox(formData, "remove_banner") ? null : (existing?.banner_path ?? null),
      primary_color: parsed.data.primary_color,
      secondary_color: parsed.data.secondary_color,
      typography: parsed.data.typography,
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "branding.update",
      entity: "tenant_branding",
      entityId: manager.tenantId,
      after: {
        template_id: parsed.data.template_id,
        primary_color: parsed.data.primary_color,
        secondary_color: parsed.data.secondary_color,
        typography: parsed.data.typography,
      },
    });
  } catch {
    redirect("/manager/identity?error=save");
  }
  revalidatePath("/manager/identity");
  revalidatePath(`/menu/${manager.tenant.slug}`);
  redirect("/manager/identity?saved=1");
}

async function uploadBrandingAction(formData: FormData, kind: "logo" | "banner"): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`/manager/identity?error=file`);
  }
  if (!file.type.startsWith("image/")) {
    redirect(`/manager/identity?error=filetype`);
  }
  if (file.size > 5 * 1024 * 1024) {
    redirect(`/manager/identity?error=filesize`);
  }
  try {
    const storagePath = await uploadBrandingImageFile(manager.tenantId, kind, file);
    const existing = await getTenantBranding(client, manager.tenantId);
    await upsertTenantBranding(client, {
      tenant_id: manager.tenantId,
      template_id: existing?.template_id ?? null,
      logo_path: kind === "logo" ? storagePath : (existing?.logo_path ?? null),
      banner_path: kind === "banner" ? storagePath : (existing?.banner_path ?? null),
      primary_color: existing?.primary_color ?? null,
      secondary_color: existing?.secondary_color ?? null,
      typography: existing?.typography ?? "system",
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: `branding.upload_${kind}`,
      entity: "tenant_branding",
      entityId: manager.tenantId,
      after: { [`${kind}_path`]: storagePath },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "save";
    if (message.includes("Bucket not found") || message.includes("bucket")) {
      redirect(`/manager/identity?error=nobucket`);
    }
    redirect(`/manager/identity?error=save`);
  }
  revalidatePath("/manager/identity");
  revalidatePath(`/menu/${manager.tenant.slug}`);
  redirect("/manager/identity?saved=1");
}

/** Upload da logo (Storage, bucket product-images). Exige bucket criado. */
export async function uploadLogoAction(formData: FormData): Promise<void> {
  await uploadBrandingAction(formData, "logo");
}

/** Upload do banner (Storage, bucket product-images). Exige bucket criado. */
export async function uploadBannerAction(formData: FormData): Promise<void> {
  await uploadBrandingAction(formData, "banner");
}
