// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { listSubscriptions } from "@/modules/billing/service";
import { listTenants } from "@/modules/tenancy/service";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatDate } from "@/lib/format";


/** Selo de status do Master: cor pelo significado, texto original. */
function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("activ") || s.includes("ativ") || s === "paid" || s === "delivered")
    return "bg-brand-100 text-brand-800";
  if (s.includes("trial") || s.includes("pend") || s.includes("past_due") || s.includes("grace"))
    return "bg-amber-100 text-amber-900";
  if (s.includes("suspend") || s.includes("cancel") || s.includes("fail") || s.includes("overdue"))
    return "bg-red-100 text-red-800";
  return "bg-ink-50 text-ink-700";
}

/**
 * DAYVI MASTER - contratos e assinaturas (Fase 3): somente leitura.
 * Nenhuma acao de pagamento aqui: pagamento so e confirmado por webhook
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
        subtitle="Contratos e assinaturas dos clientes. Somente leitura nesta fase — pagamento só por webhook Asaas validado."
      >
        <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">{subscriptions.length} assinatura(s)</span>
      </IdentityHeader>

      <Card>
        {subscriptions.length === 0 ? (
          <EmptyState>Nenhuma assinatura registrada ainda.</EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 text-base">
                <Link href={`/master/subscriptions/${sub.id}`} className="inline-flex min-h-11 items-center break-words font-bold text-ink-950 underline-offset-4 hover:underline">
                  {tenantNameById.get(sub.tenant_id) ?? "Cliente removido"}
                </Link>
                <span className="rounded-full border border-ink-200 bg-white px-3 py-1 text-sm font-semibold text-ink-800">
                  {sub.plan_name ?? "—"}
                </span>
                <span className={`kg-badge ${statusBadgeClass(sub.status)}`}>{sub.status}</span>
                <span className="font-semibold tabular-nums text-ink-900">próximo vencimento: {formatDate(sub.next_billing_at)}</span>
                <span className="min-w-0 break-all font-mono text-sm text-ink-600 sm:ml-auto">
                  Asaas: {sub.external_id ?? "sem id externo"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
