"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/master";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { createTenant, updateTenantStatus } from "@/modules/tenancy/service";
import { createTenantSchema, updateTenantStatusSchema } from "@/modules/tenancy/schemas";
import { recordAudit, recordDomainEvent } from "@/lib/master/audit";

/** Criar tenant (somente platform_admin). Status inicial 'trial' (default do banco, ver D3). */
export async function createTenantAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin();
  const parsed = createTenantSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
  });
  if (!parsed.success) {
    redirect("/master/tenants/new?error=invalid");
  }
  let tenantId = "";
  try {
    const tenant = await createTenant(createServiceRoleClient(), parsed.data);
    tenantId = tenant.id;
    await recordAudit({
      actorId: admin.user.id,
      tenantId: tenant.id,
      action: "tenant.create",
      entity: "tenants",
      entityId: tenant.id,
      after: { name: tenant.name, slug: tenant.slug, status: tenant.status },
    });
    await recordDomainEvent({
      type: "novo_cliente",
      tenantId: tenant.id,
      payload: { tenant_id: tenant.id, name: tenant.name, slug: tenant.slug },
    });
  } catch {
    redirect("/master/tenants/new?error=save");
  }
  revalidatePath("/master/tenants");
  redirect(`/master/tenants/${tenantId}`);
}

/** Mudar status do tenant (somente platform_admin; grava auditoria). */
export async function updateTenantStatusAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin();
  const parsed = updateTenantStatusSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    redirect("/master/tenants?error=invalid");
  }
  try {
    const tenant = await updateTenantStatus(createServiceRoleClient(), parsed.data);
    await recordAudit({
      actorId: admin.user.id,
      tenantId: tenant.id,
      action: "tenant.status_change",
      entity: "tenants",
      entityId: tenant.id,
      after: { status: tenant.status },
    });
  } catch {
    redirect(`/master/tenants/${parsed.data.id}?error=save`);
  }
  revalidatePath("/master/tenants");
  revalidatePath(`/master/tenants/${parsed.data.id}`);
  redirect(`/master/tenants/${parsed.data.id}`);
}
