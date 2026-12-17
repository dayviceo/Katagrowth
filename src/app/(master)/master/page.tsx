// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { createSessionClient } from "@/lib/supabase/server";
import { listTenants } from "@/modules/tenancy/service";
import { listPlans, listSubscriptions, computeContractedMrr } from "@/modules/billing/service";
import { listRecentDomainEvents, countBy } from "@/modules/analytics/service";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { formatBRL, formatDateTime } from "@/lib/format";
import { TENANT_STATUS_LABELS, type TenantStatus } from "@/modules/tenancy/types";
import { subscriptionStatusLabel } from "@/lib/plans/subscription";

const DELIVERY_LABELS: Record<string, string> = { pending: "aguardando envio", delivered: "entregue", failed: "falhou no envio" };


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
        title="Visão geral da plataforma"
        subtitle="Restaurantes, assinaturas, receita mensal contratada e acontecimentos recentes."
      >
        <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
          {subsByStatus.ACTIVE ?? 0} assinatura(s) ativa(s)
        </span>
      </IdentityHeader>

      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Restaurantes</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{tenants.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Assinaturas</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{subscriptions.length}</p>
        </Card>
        <Card className="kg-active">
          <p className="text-xs font-bold uppercase tracking-wide opacity-80">Receita mensal contratada</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight tabular-nums">{formatBRL(mrrCents)}</p>
          <p className="mt-1 text-sm opacity-80">Soma dos planos ativos. Não é dinheiro já recebido.</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Assinaturas ativas</p>
          <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-[var(--kg-text)]">{subsByStatus.ACTIVE ?? 0}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="kg-section-title">Restaurantes por situação</h2>
          {tenants.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhum restaurante cadastrado ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-base">
              {Object.entries(tenantsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-2.5">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{TENANT_STATUS_LABELS[status as TenantStatus] ?? "Situação registrada"}</span>
                  <span className="text-lg font-extrabold tabular-nums text-[var(--kg-text)]">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="kg-section-title">Assinaturas por situação</h2>
          {subscriptions.length === 0 ? (
            <div className="mt-3"><EmptyState>Nenhuma assinatura registrada ainda.</EmptyState></div>
          ) : (
            <ul className="mt-3 flex flex-col gap-1.5 text-base">
              {Object.entries(subsByStatus).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-2.5">
                  <span className={`kg-badge ${statusBadgeClass(status)}`}>{subscriptionStatusLabel(status)}</span>
                  <span className="text-lg font-extrabold tabular-nums text-[var(--kg-text)]">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Acontecimentos recentes</h2>
        {events.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum acontecimento registrado ainda.</EmptyState></div>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--kg-border)] text-base">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="min-w-0 break-words text-base font-semibold text-[var(--kg-text)]">Registro da plataforma</span>
                <span className="text-sm tabular-nums text-[var(--kg-muted)]">{formatDateTime(event.created_at)}</span>
                <span className={`kg-badge ml-auto ${statusBadgeClass(event.delivery_status)}`}>
                  {DELIVERY_LABELS[event.delivery_status] ?? "registrado"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
