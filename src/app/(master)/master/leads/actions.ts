"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/master";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { createLead, updateLead } from "@/modules/support/service";
import { createLeadSchema, updateLeadSchema } from "@/modules/support/schemas";
import { recordAudit, recordDomainEvent } from "@/lib/master/audit";

/** CRM de leads: criar lead (somente platform_admin, validado com Zod). */
export async function createLeadAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin();
  const parsed = createLeadSchema.safeParse({
    name: formData.get("name"),
    contact: formData.get("contact"),
    source: formData.get("source") || null,
    stage: formData.get("stage") || "new",
    next_action: formData.get("next_action") || null,
  });
  if (!parsed.success) {
    redirect("/master/leads?error=invalid");
  }
  try {
    const lead = await createLead(createServiceRoleClient(), parsed.data);
    await recordAudit({
      actorId: admin.user.id,
      action: "lead.create",
      entity: "leads",
      entityId: lead.id,
      after: { name: lead.name, contact: lead.contact, stage: lead.stage },
    });
    await recordDomainEvent({
      type: "novo_lead",
      tenantId: null,
      payload: { lead_id: lead.id, name: lead.name, source: lead.source },
    });
  } catch {
    redirect("/master/leads?error=save");
  }
  revalidatePath("/master/leads");
  redirect("/master/leads");
}

/** CRM de leads: mudar estagio / proxima acao (somente platform_admin). */
export async function updateLeadAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin();
  const parsed = updateLeadSchema.safeParse({
    id: formData.get("id"),
    stage: formData.get("stage"),
    next_action: formData.get("next_action") || null,
  });
  if (!parsed.success) {
    redirect("/master/leads?error=invalid");
  }
  try {
    const lead = await updateLead(createServiceRoleClient(), parsed.data);
    await recordAudit({
      actorId: admin.user.id,
      action: "lead.update",
      entity: "leads",
      entityId: lead.id,
      after: { stage: lead.stage, next_action: lead.next_action },
    });
  } catch {
    redirect("/master/leads?error=save");
  }
  revalidatePath("/master/leads");
  redirect("/master/leads");
}
