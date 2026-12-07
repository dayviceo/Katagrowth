// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listBillingEvents, listPlans } from "@/modules/billing/service";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";

/**
 * FOOD MANAGER - Assinatura (Fase 4, somente leitura).
 * Plano atual, status, proximo vencimento e historico de eventos de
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Assinatura</h1>
        <p className="mt-1 text-sm text-neutral-600">Plano atual e historico de cobranca do restaurante.</p>
      </div>

      <Card>
        <h2 className="font-semibold">Assinatura atual</h2>
        {subscription ? (
          <div className="mt-2 text-sm leading-relaxed">
            <p>
              Plano: <strong>{plan?.name ?? "—"}</strong>
              {typeof plan?.price_cents === "number" ? ` · ${formatBRL(plan.price_cents)}/mes` : ""}
            </p>
            <p>Status: <strong>{String(subscription.status)}</strong></p>
            <p>Inicio: {formatDate(subscription.starts_at as string | null)}</p>
            <p>Proximo vencimento: {formatDate(subscription.next_billing_at as string | null)}</p>
            <p className="text-xs text-neutral-500">ID externo (Asaas): {String(subscription.external_id ?? "—")}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">
            Nenhuma assinatura registrada. O operador da plataforma cria a assinatura no Master.
          </p>
        )}
        <p className="mt-3 text-xs text-neutral-500">
          Pagamento nunca e confirmado pela tela: so vale o webhook do Asaas validado no backend (Fase 8).
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Historico de eventos de cobranca</h2>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Nenhum evento de cobranca registrado para esta assinatura.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-3">
                <span className="font-medium">{e.external_event_id}</span>
                <span className="text-neutral-500">{e.provider}</span>
                <span className="text-neutral-500">processado em {formatDateTime(e.processed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Planos disponiveis (somente leitura)</h2>
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-wrap gap-x-3">
              <span className="font-medium">{p.name}</span>
              <span>{formatBRL(p.price_cents)}/mes</span>
              {subscription && (subscription.plan_id as string) === p.id && (
                <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">Plano atual</span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-neutral-500">
          Para trocar de plano, fale com o operador da plataforma. A troca com cobranca chega na Fase 8.
        </p>
      </Card>
    </div>
  );
}
