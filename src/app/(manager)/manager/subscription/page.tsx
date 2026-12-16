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
        subtitle="Plano atual, limites e histórico de cobrança do restaurante. Somente leitura nesta tela."
      >
        {subscription ? (
          <span className="kg-chip border-amber-300 bg-amber-50 font-bold text-amber-900">
            Status: {String(subscription.status)}
          </span>
        ) : (
          <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">Sem assinatura registrada</span>
        )}
      </IdentityHeader>

      {subscription ? (
        <section aria-label="Assinatura atual" className="overflow-hidden rounded-2xl bg-ink-900 p-5 text-white shadow-soft sm:p-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-100">Assinatura atual</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <p className="text-3xl font-extrabold tracking-tight">{plan?.name ?? "—"}</p>
            {typeof plan?.price_cents === "number" && (
              <p className="text-2xl font-extrabold tabular-nums">
                {formatBRL(plan.price_cents)}
                <span className="text-base font-semibold text-ink-100">/mês</span>
              </p>
            )}
          </div>
          <dl className="mt-5 grid gap-3 text-base sm:grid-cols-3">
            <div className="rounded-2xl border border-white/15 bg-ink-800 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-100">Status</dt>
              <dd className="mt-0.5 text-lg font-bold">{String(subscription.status)}</dd>
            </div>
            <div className="rounded-2xl border border-white/15 bg-ink-800 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-100">Início</dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums">{formatDate(subscription.starts_at as string | null)}</dd>
            </div>
            <div className="rounded-2xl border border-white/15 bg-ink-800 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-ink-100">Próximo vencimento</dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums">{formatDate(subscription.next_billing_at as string | null)}</dd>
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
      <p className="text-sm leading-relaxed text-ink-600">
        Pagamento nunca é confirmado pela tela: só vale o webhook do Asaas validado no backend (Fase 8).
      </p>

      <Card>
        <h2 className="kg-section-title">Histórico de eventos de cobrança</h2>
        {events.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum evento de cobrança registrado para esta assinatura.</EmptyState></div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-base">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-ink-200 bg-white px-4 py-3">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" />
                <span className="min-w-0 break-all font-mono text-sm font-semibold text-ink-900">{e.external_event_id}</span>
                <Badge>{e.provider}</Badge>
                <span className="text-sm text-ink-600">processado em {formatDateTime(e.processed_at)}</span>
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
                className={`rounded-2xl border p-5 ${isCurrent ? "border-brand-600 bg-brand-50 ring-2 ring-brand-600/30" : "border-ink-200 bg-white"}`}
              >
                <p className="flex flex-wrap items-center gap-2 break-words text-lg font-extrabold tracking-tight text-ink-950">
                  {p.name}
                  {isCurrent && <Badge tone="brand">Plano atual</Badge>}
                </p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink-950">
                  {formatBRL(p.price_cents)}
                  <span className="text-base font-semibold text-ink-600">/mês</span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-ink-600">
          Para trocar de plano, fale com o operador da plataforma. A troca com cobrança chega na Fase 8.
        </p>
      </Card>
    </div>
  );
}
