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
          <span className="kg-chip border-ink-200 bg-white text-ink-600">Sem assinatura registrada</span>
        )}
      </IdentityHeader>

      {subscription ? (
        <section aria-label="Assinatura atual" className="overflow-hidden rounded-[28px] bg-gradient-to-br from-amber-800 via-amber-700 to-amber-600 p-6 text-white shadow-pop">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-100/90">Assinatura atual</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <p className="text-3xl font-extrabold tracking-tight">{plan?.name ?? "—"}</p>
            {typeof plan?.price_cents === "number" && (
              <p className="text-2xl font-extrabold tabular-nums">
                {formatBRL(plan.price_cents)}
                <span className="text-sm font-semibold text-amber-100">/mês</span>
              </p>
            )}
          </div>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-amber-100/90">Status</dt>
              <dd className="mt-0.5 font-bold">{String(subscription.status)}</dd>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-amber-100/90">Início</dt>
              <dd className="mt-0.5 font-bold tabular-nums">{formatDate(subscription.starts_at as string | null)}</dd>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3">
              <dt className="text-xs font-bold uppercase tracking-wide text-amber-100/90">Próximo vencimento</dt>
              <dd className="mt-0.5 font-bold tabular-nums">{formatDate(subscription.next_billing_at as string | null)}</dd>
            </div>
          </dl>
          <p className="mt-4 break-all font-mono text-xs text-amber-100/80">
            ID externo (Asaas): {String(subscription.external_id ?? "—")}
          </p>
        </section>
      ) : (
        <EmptyState>
          Nenhuma assinatura registrada. O operador da plataforma cria a assinatura no Master — fale com ele para ativar seu plano.
        </EmptyState>
      )}
      <p className="text-xs leading-relaxed text-ink-500">
        Pagamento nunca é confirmado pela tela: só vale o webhook do Asaas validado no backend (Fase 8).
      </p>

      <Card>
        <h2 className="kg-section-title">Histórico de eventos de cobrança</h2>
        {events.length === 0 ? (
          <div className="mt-3"><EmptyState>Nenhum evento de cobrança registrado para esta assinatura.</EmptyState></div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-amber-100 bg-amber-50/50 px-4 py-3">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-600" />
                <span className="break-all font-mono font-medium">{e.external_event_id}</span>
                <Badge>{e.provider}</Badge>
                <span className="text-ink-500">processado em {formatDateTime(e.processed_at)}</span>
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
                className={`rounded-3xl border p-5 ${isCurrent ? "border-amber-500 bg-amber-50 ring-2 ring-amber-500/50" : "border-ink-100 bg-white"}`}
              >
                <p className="flex flex-wrap items-center gap-2 font-extrabold tracking-tight text-ink-950">
                  {p.name}
                  {isCurrent && <Badge tone="amber">Plano atual</Badge>}
                </p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink-950">
                  {formatBRL(p.price_cents)}
                  <span className="text-sm font-semibold text-ink-500">/mês</span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-ink-500">
          Para trocar de plano, fale com o operador da plataforma. A troca com cobrança chega na Fase 8.
        </p>
      </Card>
    </div>
  );
}
