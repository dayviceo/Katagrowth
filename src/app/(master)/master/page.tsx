// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listTenants } from "@/modules/tenancy/service";
import { listPlans, listSubscriptions, computeContractedMrr } from "@/modules/billing/service";
import { listRecentDomainEvents, countBy } from "@/modules/analytics/service";
import { Card } from "@/components/ui/card";
import { formatBRL, formatDateTime } from "@/lib/format";

/**
 * DAYVI MASTER - dashboard geral (Fase 3).
 * Tudo vem do banco ao vivo; sem registros, mostra estado vazio.
 * "MRR contratado" = soma dos planos das assinaturas ATIVAS. E receita
 * contratada, NAO caixa recebido: nao ha cobranca registrada aqui.
 */
export default async function MasterPage() {
  const supabase = createSessionClient();
  const [tenants, subscriptions, plans, events] = await Promise.all([
    listTenants(supabase),
    listSubscriptions(supabase),
    listPlans(supabase),
    listRecentDomainEvents(supabase, 10),
  ]);
  const tenantsByStatus = countBy(tenants, "status");
  const subsByStatus = countBy(subscriptions, "status");
  const mrrCents = computeContractedMrr(subscriptions, plans);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="kg-title">Dashboard</h1>
        <p className="mt-1 text-sm text-ink-600">Visao consolidada da plataforma.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-ink-500">Restaurantes</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{tenants.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">Assinaturas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{subscriptions.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">MRR contratado</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{formatBRL(mrrCents)}</p>
          <p className="mt-1 text-xs text-ink-500">Soma dos planos ativos. Nao e caixa recebido.</p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">Assinaturas ativas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{subsByStatus.ACTIVE ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Restaurantes por status</h2>
          {tenants.length === 0 ? (
            <p className="mt-2 text-sm text-ink-500">Nenhum restaurante cadastrado ainda.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {Object.entries(tenantsByStatus).map(([status, count]) => (
                <li key={status} className="flex justify-between">
                  <span>{status}</span>
                  <span className="font-medium">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Assinaturas por status</h2>
          {subscriptions.length === 0 ? (
            <p className="mt-2 text-sm text-ink-500">Nenhuma assinatura registrada ainda.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {Object.entries(subsByStatus).map(([status, count]) => (
                <li key={status} className="flex justify-between">
                  <span>{status}</span>
                  <span className="font-medium">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Eventos recentes</h2>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">Nenhum evento interno registrado ainda.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap gap-x-3 py-2">
                <span className="font-medium">{event.type}</span>
                <span className="text-ink-500">{formatDateTime(event.created_at)}</span>
                <span className="text-ink-500">entrega: {event.delivery_status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
