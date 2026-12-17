// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { listSubscriptions } from "@/modules/billing/service";
import { listTenants } from "@/modules/tenancy/service";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatDate } from "@/lib/format";
import { subscriptionStatusLabel } from "@/lib/plans/subscription";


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
 * DAYVI MASTER - contratos e assinaturas (Fase 3): somente leitura.
 * Nenhuma ação de pagamento aqui: pagamento só e confirmado por webhook
 * Asaas validado no backend (Fase 8).
 */
export default async function SubscriptionsPage() {
  const supabase = createSessionClient();
  const [subscriptions, tenants] = await Promise.all([listSubscriptions(supabase), listTenants(supabase)]);
  const tenantNameById = new Map(tenants.map((t) => [t.id, t.name]));

  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title="Assinaturas"
        subtitle="Contratos e assinaturas dos clientes. Somente leitura — pagamento só é confirmado pela equipe da plataforma."
      >
        <span className="kg-chip max-w-full border-[var(--kg-border-strong)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{subscriptions.length} assinatura(s)</span>
      </IdentityHeader>

      <Card className="kg-rise kg-rise-1">
        {subscriptions.length === 0 ? (
          <EmptyState>Nenhuma assinatura registrada ainda.</EmptyState>
        ) : (
          <ul className="divide-y divide-[var(--kg-border)]">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-2 transition-colors hover:bg-[var(--kg-surface-2)] py-3 text-base">
                <Link href={`/master/subscriptions/${sub.id}`} className="inline-flex min-h-11 items-center break-words font-bold text-[var(--kg-text)] underline-offset-4 hover:underline">
                  {tenantNameById.get(sub.tenant_id) ?? "Cliente removido"}
                </Link>
                <span className="rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3 py-1 text-sm font-semibold text-[var(--kg-text)]">
                  {sub.plan_name ?? "—"}
                </span>
                <span className={`kg-badge ${statusBadgeClass(sub.status)}`}>{subscriptionStatusLabel(sub.status)}</span>
                <span className="font-semibold tabular-nums text-[var(--kg-text)]">próximo vencimento: {formatDate(sub.next_billing_at)}</span>
                <span className="min-w-0 break-all font-mono text-sm text-[var(--kg-muted)] sm:ml-auto">
                  Cobrança: {sub.external_id ?? "ainda sem cobrança ligada"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
