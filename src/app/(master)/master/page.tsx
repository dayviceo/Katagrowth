// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listTenants } from "@/modules/tenancy/service";
import { listPlans, listSubscriptions, computeContractedMrr } from "@/modules/billing/service";
import { listRecentDomainEvents, countBy } from "@/modules/analytics/service";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatBRL, formatDateTime } from "@/lib/format";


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
 * DAYVI MASTER - dashboard geral (Fase 3).
 * Tudo vem do banco ao vivo; sem registros, mostra estado vazio.
 * "MRR contratado" = soma dos planos das assinaturas ATIVAS. E receita
 * contratada, NAO caixa recebido: não ha cobrança registrada aqui.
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
    <div className={`${pageIdentityClass("platform")} flex flex-col gap-4 tabular-nums`}>
      <IdentityHeader
        identity="platform"
        title="Dashboard da plataforma"
        subtitle="Visão consolidada: restaurantes, assinaturas, MRR contratado e eventos recentes — tudo do banco ao vivo."
      >
        <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">
          {subsByStatus.ACTIVE ?? 0} assinatura(s) ativa(s)
        </span>
      </IdentityHeader>

      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Restaurantes</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-ink-950">{tenants.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Assinaturas</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-ink-950">{subscriptions.length}</p>
        </Card>
        <Card className="border-ink-900 bg-ink-900 text-white">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-100">MRR contratado</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight tabular-nums">{formatBRL(mrrCents)}</p>
          <p className="mt-1 text-sm text-ink-100">Soma dos planos ativos. Não é caixa recebido.</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Assinaturas ativas</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-ink-950">{subsByStatus.ACTIVE ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="kg-section-title">Restaurantes por status</h2>
          {tenants.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhum restaurante cadastrado ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-base">
              {Object.entries(tenantsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-cream-100 px-3 py-2.5">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{status}</span>
                  <span className="text-lg font-extrabold tabular-nums text-ink-950">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="kg-section-title">Assinaturas por status</h2>
          {subscriptions.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhuma assinatura registrada ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-base">
              {Object.entries(subsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-cream-100 px-3 py-2.5">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{status}</span>
                  <span className="text-lg font-extrabold tabular-nums text-ink-950">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Eventos recentes</h2>
        {events.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum evento interno registrado ainda.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-ink-100 text-base">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="min-w-0 break-all font-mono text-sm font-semibold text-ink-900">{event.type}</span>
                <span className="text-sm tabular-nums text-ink-600">{formatDateTime(event.created_at)}</span>
                <span className={`kg-badge ml-auto ${statusBadgeClass(event.delivery_status)}`}>
                  entrega: {event.delivery_status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
