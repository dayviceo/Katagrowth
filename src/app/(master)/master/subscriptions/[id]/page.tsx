// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { getSubscription, listBillingEvents } from "@/modules/billing/service";
import { getTenant } from "@/modules/tenancy/service";
import { Card } from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/format";

/**
 * DAYVI MASTER - detalhe da assinatura (Fase 3): historico de eventos
 * de billing (somente leitura). Os eventos so passam a existir com o
 * webhook Asaas validado (Fase 8); ate la, a lista fica vazia.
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Assinatura — {tenant?.name ?? "Cliente removido"}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Plano: {subscription.plan_name ?? "—"} · Status: {subscription.status}
        </p>
      </div>

      <Card>
        <h2 className="font-semibold">Contrato</h2>
        <dl className="mt-2 space-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-neutral-500">Inicio:</dt>
            <dd>{formatDate(subscription.starts_at)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-neutral-500">Proximo vencimento:</dt>
            <dd>{formatDate(subscription.next_billing_at)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-neutral-500">ID externo (Asaas):</dt>
            <dd>{subscription.external_id ?? "sem id externo — assinatura ainda sem cobranca no Asaas"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-neutral-500">Criada em:</dt>
            <dd>{formatDateTime(subscription.created_at)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-neutral-500">
          Nenhum pagamento e confirmado por esta tela. Pagamento so existe
          apos webhook Asaas validado no backend (Fase 8, regra 17).
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Historico de eventos de billing ({events.length})</h2>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">
            Nenhum evento de billing registrado para esta assinatura. Os eventos passam a aparecer com a integracao Asaas (Fase 8).
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap gap-x-4 py-2">
                <span className="font-medium">{event.provider}</span>
                <span className="text-neutral-600">{event.external_event_id}</span>
                <span className="text-neutral-600">processado: {formatDateTime(event.processed_at)}</span>
                <span className="text-neutral-500">recebido em {formatDateTime(event.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
