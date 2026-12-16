// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listBillingEvents, listPlans } from "@/modules/billing/service";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/**
 * FOOD MANAGER - Assinatura (Fase 4, somente leitura).
 * Plano atual, status, próximo vencimento e histórico de eventos de
 * billing. Nenhuma acao de pagamento aqui: pagamento so existe apos
 * webhook Asaas validado no backend (Fase 8, regra 17).
 */
export default async function SubscriptionPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const { data: subscription } = await client
    .from("subscriptions")
    .select("id, plan_id, status, starts_at, next_billing_at, external_id, created_at, plans(name, price_cents)")
    .eq("tenant_id", manager.tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  const plans = await listPlans(client);
  const events = subscription ? await listBillingEvents(client, subscription.id as string) : [];
  const plan = subscription?.plans as { name?: string; price_cents?: number } | null;

  return (
    <div className={`${pageIdentityClass("plan")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="plan"
        title="Assinatura"
        subtitle="Plano atual e histórico de cobrança. Somente leitura."
      >
        {subscription ? (
          <span className="kg-chip max-w-full break-words border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] font-bold text-[var(--kg-status-new-fg)]">
            Status: {String(subscription.status)}
          </span>
        ) : (
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">Sem assinatura registrada</span>
        )}
      </IdentityHeader>

      {subscription ? (
        <section aria-label="Assinatura atual" className="overflow-hidden rounded-2xl bg-ink-900 p-5 text-white shadow-soft sm:p-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-100">Assinatura atual</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <p className="min-w-0 break-words text-3xl font-extrabold tracking-tight">{plan?.name ?? "—"}</p>
            {typeof plan?.price_cents === "number" && (
              <p className="text-2xl font-extrabold tabular-nums">
                {formatBRL(plan.price_cents)}
                <span className="text-base font-semibold text-ink-100">/mês</span>
              </p>
            )}
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2 text-base sm:gap-3">
            <div className="min-w-0 border-t border-white/20 pt-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-100 sm:text-xs">Status</dt>
              <dd className="mt-0.5 break-words text-base font-bold sm:text-lg">{String(subscription.status)}</dd>
            </div>
            <div className="min-w-0 border-t border-white/20 pt-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-100 sm:text-xs">Início</dt>
              <dd className="mt-0.5 break-words text-base font-bold tabular-nums sm:text-lg">{formatDate(subscription.starts_at as string | null)}</dd>
            </div>
            <div className="min-w-0 border-t border-white/20 pt-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-100 sm:text-xs">Próximo vencimento</dt>
              <dd className="mt-0.5 break-words text-base font-bold tabular-nums sm:text-lg">{formatDate(subscription.next_billing_at as string | null)}</dd>
            </div>
          </dl>
          <p className="mt-4 break-all font-mono text-sm text-ink-100">
            ID externo (Asaas): {String(subscription.external_id ?? "—")}
          </p>
        </section>
      ) : (
        <EmptyState>
          Nenhuma assinatura registrada. O operador da plataforma cria a assinatura no Master — fale com ele para ativar seu plano.
        </EmptyState>
      )}
      <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
        Pagamento nunca é confirmado pela tela: só vale o webhook do Asaas validado no backend (Fase 8).
      </p>

      <Card>
        <h2 className="kg-section-title">Histórico de eventos de cobrança</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum evento de cobrança registrado para esta assinatura.</p>
        ) : (
          <ul className="mt-1 flex flex-col text-base">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--kg-border)] py-3 last:border-0">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" />
                <span className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--kg-text)]">{e.external_event_id}</span>
                <Badge>{e.provider}</Badge>
                <span className="text-sm text-[var(--kg-muted)]">processado em {formatDateTime(e.processed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Planos disponíveis (somente leitura)</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {plans.map((p) => {
            const isCurrent = Boolean(subscription && (subscription.plan_id as string) === p.id);
            return (
              <li
                key={p.id}
                className={`rounded-2xl border p-4 sm:p-5 ${isCurrent ? "border-brand-600 bg-[var(--kg-primary-soft)] ring-2 ring-brand-600/30" : "border-[var(--kg-border)] bg-[var(--kg-surface)]"}`}
              >
                <p className="flex flex-wrap items-center gap-2 break-words text-lg font-extrabold tracking-tight text-[var(--kg-text)]">
                  {p.name}
                  {isCurrent && <Badge tone="brand">Plano atual</Badge>}
                </p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--kg-text)]">
                  {formatBRL(p.price_cents)}
                  <span className="text-base font-semibold text-[var(--kg-muted)]">/mês</span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-[var(--kg-muted)]">
          Para trocar de plano, fale com o operador da plataforma. A troca com cobrança chega na Fase 8.
        </p>
      </Card>
    </div>
  );
}
