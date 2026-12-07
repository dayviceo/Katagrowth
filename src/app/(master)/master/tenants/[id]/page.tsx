// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getTenant, listTenantDomains, listTenantMembers } from "@/modules/tenancy/service";
import { listPlans, listSubscriptions } from "@/modules/billing/service";
import { getTenantBranding, listTemplates } from "@/modules/branding/service";
import { TENANT_STATUS_LABELS, type TenantStatus } from "@/modules/tenancy/types";
import { updateTenantStatusAction } from "@/app/(master)/master/tenants/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate, formatDateTime } from "@/lib/format";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Nao foi possivel atualizar o status.",
};

const STATUSES: TenantStatus[] = ["trial", "active", "suspended", "cancelled"];

/**
 * DAYVI MASTER - detalhe do cliente (Fase 3): dominios, membros,
 * assinaturas e template de identidade. Somente leitura, exceto a
 * mudanca de status (admin, com auditoria).
 */
export default async function TenantDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { error?: string };
}) {
  const supabase = createSessionClient();
  const tenant = await getTenant(supabase, params.id);
  if (!tenant) notFound();
  const [domains, members, subscriptions, plans, branding, templates] = await Promise.all([
    listTenantDomains(supabase, tenant.id),
    listTenantMembers(supabase, tenant.id),
    listSubscriptions(supabase),
    listPlans(supabase),
    getTenantBranding(supabase, tenant.id),
    listTemplates(supabase),
  ]);
  const tenantSubs = subscriptions.filter((s) => s.tenant_id === tenant.id);
  const planNameById = new Map(plans.map((p) => [p.id, p.name]));
  const templateNameById = new Map(templates.map((t) => [t.id, t.name]));
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{tenant.name}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {tenant.slug}.katagrowth.com.br · {TENANT_STATUS_LABELS[tenant.status]} · desde {formatDate(tenant.created_at)}
        </p>
      </div>

      {errorMessage && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Status do cliente</h2>
        <form action={updateTenantStatusAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={tenant.id} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Novo status
            <Select name="status" defaultValue={tenant.status} className="w-56">
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {TENANT_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary">
            Atualizar status
          </Button>
        </form>
        <p className="mt-2 text-xs text-neutral-500">A mudanca de status e registrada em audit_logs.</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Dominios ({domains.length})</h2>
          {domains.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">Nenhum dominio cadastrado.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {domains.map((d) => (
                <li key={d.id} className="flex flex-wrap gap-x-3">
                  <span className="font-medium">{d.domain}</span>
                  <span className="text-neutral-600">tipo: {d.type}</span>
                  <span className="text-neutral-600">{d.verified_at ? `verificado em ${formatDateTime(d.verified_at)}` : "nao verificado"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Membros ({members.length})</h2>
          {members.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-500">Nenhum membro vinculado a este restaurante.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap gap-x-3">
                  <span className="font-medium">{m.role}</span>
                  <span className="text-neutral-600">{m.user_id}</span>
                  <span className="text-neutral-500">desde {formatDate(m.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Assinaturas ({tenantSubs.length})</h2>
        {tenantSubs.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhuma assinatura para este cliente.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {tenantSubs.map((s) => (
              <li key={s.id} className="flex flex-wrap gap-x-4 py-2">
                <span className="font-medium">{s.plan_name ?? planNameById.get(s.plan_id) ?? "—"}</span>
                <span>{s.status}</span>
                <span className="text-neutral-600">proximo vencimento: {formatDate(s.next_billing_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Identidade</h2>
        {!branding ? (
          <p className="mt-2 text-sm text-neutral-500">Nenhuma identidade configurada para este cliente.</p>
        ) : (
          <p className="mt-2 text-sm">
            Template: {branding.template_id ? (templateNameById.get(branding.template_id) ?? "—") : "nenhum template vinculado"}
            {branding.primary_color ? ` · cor principal: ${branding.primary_color}` : ""}
          </p>
        )}
      </Card>
    </div>
  );
}
