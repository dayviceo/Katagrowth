// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getTenant, listTenantDomains, listTenantMembers } from "@/modules/tenancy/service";
import { listPlans, listSubscriptions } from "@/modules/billing/service";
import { getTenantBranding, listTemplates } from "@/modules/branding/service";
import { TENANT_STATUS_LABELS, type TenantStatus } from "@/modules/tenancy/types";
import { updateTenantStatusAction } from "@/app/(master)/master/tenants/actions";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate, formatDateTime } from "@/lib/format";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Não foi possível atualizar o status.",
};

const STATUSES: TenantStatus[] = ["trial", "active", "suspended", "cancelled"];
/** Selo de status do Master: cor pelo significado, texto original. */
function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("activ") || s.includes("ativ") || s === "paid" || s === "delivered")
    return "bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]";
  if (s.includes("trial") || s.includes("pend") || s.includes("past_due") || s.includes("grace"))
    return "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]";
  if (s.includes("suspend") || s.includes("cancel") || s.includes("fail") || s.includes("overdue"))
    return "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]";
  return "bg-[var(--kg-surface-2)] text-[var(--kg-muted)]";
}


/**
 * DAYVI MASTER - detalhe do cliente (Fase 3): domínios, membros,
 * assinaturas e template de identidade. Somente leitura, exceto a
 * mudança de status (admin, com auditoria).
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
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title={tenant.name}
        subtitle={
          <>
            <span className="break-all font-mono text-sm">{tenant.slug}.katagrowth.com.br</span> · desde{" "}
            {formatDate(tenant.created_at)}
          </>
        }
      >
        <span className={`kg-badge px-3.5 py-1.5 text-sm ${statusBadgeClass(tenant.status)}`}>
          {TENANT_STATUS_LABELS[tenant.status]}
        </span>
      </IdentityHeader>

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}

      <Card>
        <h2 className="kg-section-title">Status do cliente</h2>
        <form action={updateTenantStatusAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={tenant.id} />
          <label className="kg-label min-w-0 flex-1 basis-56 sm:flex-none">
            Novo status
            <Select name="status" defaultValue={tenant.status} className="w-full sm:w-64">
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
        <p className="mt-2 text-sm text-[var(--kg-muted)]">A mudança de status é registrada em audit_logs.</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="kg-section-title">Domínios ({domains.length})</h2>
          {domains.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhum domínio cadastrado.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-base">
              {domains.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-2.5">
                  <span className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--kg-text)]">{d.domain}</span>
                  <Badge>{d.type}</Badge>
                  {d.verified_at ? (
                    <Badge tone="brand">verificado em {formatDateTime(d.verified_at)}</Badge>
                  ) : (
                    <Badge tone="amber">não verificado</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="kg-section-title">Membros ({members.length})</h2>
          {members.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhum membro vinculado a este restaurante.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-base">
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-2.5">
                  <Badge>{m.role}</Badge>
                  <span className="min-w-0 break-all font-mono text-sm text-[var(--kg-muted)]">{m.user_id}</span>
                  <span className="text-sm tabular-nums text-[var(--kg-muted)] sm:ml-auto">desde {formatDate(m.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Assinaturas ({tenantSubs.length})</h2>
        {tenantSubs.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhuma assinatura para este cliente.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--kg-border)] text-base">
            {tenantSubs.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="font-bold text-[var(--kg-text)]">{s.plan_name ?? planNameById.get(s.plan_id) ?? "—"}</span>
                <span className={`kg-badge ${statusBadgeClass(s.status)}`}>{s.status}</span>
                <span className="font-semibold tabular-nums text-[var(--kg-text)] sm:ml-auto">próximo vencimento: {formatDate(s.next_billing_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Identidade</h2>
        {!branding ? (
          <div className="mt-3"><EmptyState>Nenhuma identidade configurada para este cliente.</EmptyState></div>
        ) : (
          <p className="mt-3 flex flex-wrap items-center gap-2.5 break-words text-base text-[var(--kg-text)]">
            <span>
              Template:{" "}
              <strong>{branding.template_id ? (templateNameById.get(branding.template_id) ?? "—") : "nenhum template vinculado"}</strong>
            </span>
            {branding.primary_color && (
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-6 w-6 rounded-full border border-[var(--kg-border)] shadow-soft"
                  style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(branding.primary_color) ? branding.primary_color : "#e5e5e5" }}
                />
                <span className="font-mono text-sm font-semibold uppercase text-[var(--kg-text)]">{branding.primary_color}</span>
              </span>
            )}
          </p>
        )}
      </Card>
    </div>
  );
}
