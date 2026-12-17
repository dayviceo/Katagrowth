// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { listTenants } from "@/modules/tenancy/service";
import { listPlans } from "@/modules/billing/service";
import { TENANT_STATUS_LABELS } from "@/modules/tenancy/types";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatDate } from "@/lib/format";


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
 * DAYVI MASTER - gestão de clientes (Fase 3): lista de tenants.
 */
export default async function TenantsPage() {
  const supabase = createSessionClient();
  const [tenants, plans] = await Promise.all([listTenants(supabase), listPlans(supabase)]);
  const planNameById = new Map(plans.map((p) => [p.id, p.name]));

  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title="Clientes"
        subtitle={`Restaurantes cadastrados na plataforma (${tenants.length}). Abra um cliente para ver domínios, membros e assinaturas.`}
      >
        <Link href="/master/tenants/new" className="kg-btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-base font-bold">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5 shrink-0" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          Novo cliente
        </Link>
      </IdentityHeader>

      <Card className="kg-rise kg-rise-1">
        {tenants.length === 0 ? (
          <EmptyState>Nenhum restaurante cadastrado ainda. Use &quot;Novo cliente&quot; para cadastrar o primeiro.</EmptyState>
        ) : (
          <ul className="divide-y divide-[var(--kg-border)] text-base">
            {tenants.map((tenant) => (
              <li key={tenant.id} className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-2 transition-colors hover:bg-[var(--kg-surface-2)] py-3">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full kg-active text-base font-extrabold">
                  {tenant.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="min-w-0">
                  <Link href={`/master/tenants/${tenant.id}`} className="inline-flex min-h-11 items-center break-words font-bold text-[var(--kg-text)] underline-offset-4 hover:underline">
                    {tenant.name}
                  </Link>
                  <span className="block break-all font-mono text-sm text-[var(--kg-muted)]">{tenant.slug}.katagrowth.com.br</span>
                </span>
                <span className={`kg-badge ${statusBadgeClass(tenant.status)}`}>{TENANT_STATUS_LABELS[tenant.status]}</span>
                <span className="rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3 py-1 text-sm font-semibold text-[var(--kg-text)]">
                  Plano: {tenant.current_plan_id ? (planNameById.get(tenant.current_plan_id) ?? "—") : "nenhum"}
                </span>
                <span className="text-sm tabular-nums text-[var(--kg-muted)] sm:ml-auto">desde {formatDate(tenant.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
