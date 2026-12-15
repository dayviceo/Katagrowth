"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, requireCatalogWriter } from "@/lib/manager/forms";
import { customDomainSchema } from "@/modules/qr/schemas";
import {
  cancelCustomDomain,
  listTenantDomains,
  requestCustomDomain,
} from "@/modules/qr/service";

/**
 * Dominios (Fase 7): solicitar/cancelar dominio personalizado.
 * Nada e ativado aqui — DNS e Cloudflare continuam manuais e
 * futuros (D4). Portao: max_custom_domains (proposto, D2).
 */

export async function requestDomainAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const parsed = customDomainSchema.safeParse({ domain: formText(formData, "domain") });
  if (!parsed.success) redirect("/manager/domains?error=invalid");

  const plan = await getTenantPlanLimits(client, manager.tenant);
  const domains = await listTenantDomains(client, manager.tenantId);
  const customCount = domains.filter((d) => d.type === "custom").length;
  if (customCount >= plan.limits.max_custom_domains) {
    redirect("/manager/domains?error=limit");
  }
  if (domains.some((d) => d.domain === parsed.data.domain)) {
    redirect("/manager/domains?error=duplicate");
  }
  try {
    const domain = await requestCustomDomain(client, manager.tenantId, parsed.data.domain);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "domain.request",
      entity: "tenant_domains",
      entityId: domain.id,
      after: { domain: domain.domain },
    });
  } catch {
    redirect("/manager/domains?error=save");
  }
  revalidatePath("/manager/domains");
  redirect("/manager/domains?saved=1");
}

export async function cancelDomainAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const domainId = formText(formData, "domain_id");
  if (!domainId) redirect("/manager/domains?error=invalid");
  try {
    await cancelCustomDomain(client, manager.tenantId, domainId);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "domain.cancel_request",
      entity: "tenant_domains",
      entityId: domainId,
    });
  } catch {
    redirect("/manager/domains?error=save");
  }
  revalidatePath("/manager/domains");
  redirect("/manager/domains?saved=1");
}
