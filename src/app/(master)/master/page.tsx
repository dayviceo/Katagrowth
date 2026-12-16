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
        <span className="kg-chip border-brand-200 bg-brand-50 text-brand-900">
          {subsByStatus.ACTIVE ?? 0} assinatura(s) ativa(s)
        </span>
      </IdentityHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="border-t-4 border-t-brand-800 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Restaurantes</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{tenants.length}</p>
        </Card>
        <Card className="border-t-4 border-t-brand-600 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Assinaturas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{subscriptions.length}</p>
        </Card>
        <Card className="border-brand-900 bg-brand-900 p-4 text-white">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-100/80">MRR contratado</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight tabular-nums">{formatBRL(mrrCents)}</p>
          <p className="mt-1 text-xs text-brand-100/80">Soma dos planos ativos. Não é caixa recebido.</p>
        </Card>
        <Card className="border-t-4 border-t-brand-500 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Assinaturas ativas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{subsByStatus.ACTIVE ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="kg-section-title">Restaurantes por status</h2>
          {tenants.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhum restaurante cadastrado ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {Object.entries(tenantsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl bg-cream-100/70 px-3 py-2">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{status}</span>
                  <span className="font-extrabold tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="kg-section-title">Assinaturas por status</h2>
          {subscriptions.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhuma assinatura registrada ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {Object.entries(subsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl bg-cream-100/70 px-3 py-2">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{status}</span>
                  <span className="font-extrabold tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="kg-section-title">Eventos recentes</h2>
        {events.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum evento interno registrado ainda.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-ink-50 text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="break-all font-mono text-[13px] font-semibold text-ink-800">{event.type}</span>
                <span className="tabular-nums text-ink-500">{formatDateTime(event.created_at)}</span>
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
