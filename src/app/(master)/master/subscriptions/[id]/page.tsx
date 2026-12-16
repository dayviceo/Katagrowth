// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getSubscription, listBillingEvents } from "@/modules/billing/service";
import { getTenant } from "@/modules/tenancy/service";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatDate, formatDateTime } from "@/lib/format";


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
 * DAYVI MASTER - detalhe da assinatura (Fase 3): histórico de eventos
 * de billing (somente leitura). Os eventos so passam a existir com o
 * webhook Asaas validado (Fase 8); até la, a lista fica vazia.
 */
export default async function SubscriptionDetailPage({ params }: { params: { id: string } }) {
  const supabase = createSessionClient();
  const subscription = await getSubscription(supabase, params.id);
  if (!subscription) notFound();
  const [tenant, events] = await Promise.all([
    getTenant(supabase, subscription.tenant_id),
    listBillingEvents(supabase, subscription.id),
  ]);

  return (
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4`}>
      <IdentityHeader
        identity="platform"
        title={`Assinatura — ${tenant?.name ?? "Cliente removido"}`}
        subtitle={`Plano: ${subscription.plan_name ?? "—"}`}
      >
        <span className={`kg-badge px-3.5 py-1.5 text-sm ${statusBadgeClass(subscription.status)}`}>
          {subscription.status}
        </span>
      </IdentityHeader>

      <Card>
        <h2 className="kg-section-title">Contrato</h2>
        <dl className="mt-3 grid gap-3 text-base sm:grid-cols-2">
          <div className="rounded-2xl border border-ink-200 bg-cream-100 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-600">Início</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-ink-950">{formatDate(subscription.starts_at)}</dd>
          </div>
          <div className="rounded-2xl border border-ink-200 bg-cream-100 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-600">Próximo vencimento</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-ink-950">{formatDate(subscription.next_billing_at)}</dd>
          </div>
          <div className="rounded-2xl border border-ink-200 bg-cream-100 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-600">ID externo (Asaas)</dt>
            <dd className="mt-0.5 break-all font-mono text-sm font-semibold text-ink-950">
              {subscription.external_id ?? "sem id externo — assinatura ainda sem cobrança no Asaas"}
            </dd>
          </div>
          <div className="rounded-2xl border border-ink-200 bg-cream-100 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-600">Criada em</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-ink-950">{formatDateTime(subscription.created_at)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-ink-600">
          Nenhum pagamento é confirmado por esta tela. Pagamento só existe
          após webhook Asaas validado no backend (Fase 8, regra 17).
        </p>
      </Card>

      <Card>
        <h2 className="kg-section-title">Histórico de eventos de billing ({events.length})</h2>
        {events.length === 0 ? (
          <div className="mt-3">
            <EmptyState>
              Nenhum evento de billing registrado para esta assinatura. Os eventos passam a aparecer com a integração Asaas (Fase 8).
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-ink-100 text-base">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <Badge>{event.provider}</Badge>
                <span className="min-w-0 break-all font-mono text-sm font-semibold text-ink-900">{event.external_event_id}</span>
                <span className="text-sm tabular-nums text-ink-700">processado: {formatDateTime(event.processed_at)}</span>
                <span className="text-sm tabular-nums text-ink-600 sm:ml-auto">recebido em {formatDateTime(event.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
