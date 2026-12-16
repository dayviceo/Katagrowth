// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { countTenantRows, getTenantPlanLimits } from "@/lib/manager/limits";
import { getTenantBranding } from "@/modules/branding/service";
import { countNewOrders } from "@/modules/orders/service";
import { formatBRL, formatDate } from "@/lib/format";
import { TENANT_STATUS_LABELS } from "@/modules/tenancy/types";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

const COMING_SOON = [
  { title: "Faturas e pagamentos", phase: "Fase 8", text: "Cobrança via Asaas com webhook validado. Ainda não disponível." },
];

/**
 * FOOD MANAGER - dashboard do restaurante (Fase 4).
 * Resumo real do tenant: contagens do catalogo, assinatura atual e
 * template de identidade (somente leitura). Sem numeros inventados:
 * com 0 registros, mostra zero e estado vazio.
 */
export default async function ManagerDashboardPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const tenant = manager.tenant;

  const [planInfo, categoryCount, productCount, imageCount, addonGroupCount, branding, subscription] = await Promise.all([
    getTenantPlanLimits(client, tenant),
    countTenantRows(client, "categories", tenant.id),
    countTenantRows(client, "products", tenant.id),
    countTenantRows(client, "product_images", tenant.id),
    countTenantRows(client, "addon_groups", tenant.id),
    getTenantBranding(client, tenant.id),
    client
      .from("subscriptions")
      .select("id, plan_id, status, next_billing_at, created_at, plans(name, price_cents)")
      .eq("tenant_id", tenant.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()
      .then((r) => (r.error ? null : (r.data as Record<string, unknown> | null))),
  ]);

  const plan = subscription?.plans as { name?: string; price_cents?: number } | null;
  // Pedidos novos reais; antes da migration 0016 ao vivo, null (sem inventar).
  const newOrders = await countNewOrders(client, tenant.id).catch(() => null);

  return (
    <div className={`${pageIdentityClass("command")} flex flex-col gap-5 sm:gap-6`}>
      <IdentityHeader
        identity="command"
        title="Dashboard"
        subtitle={`${tenant.name} · ${tenant.slug} · ${TENANT_STATUS_LABELS[tenant.status]}`}
      >
        {newOrders !== null && (
          <Link
            href="/manager/orders"
            className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-2 text-base font-extrabold ${
              newOrders > 0
                ? "bg-brand-600 text-white"
                : "border border-ink-200 bg-white text-ink-800"
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${newOrders > 0 ? "animate-pulse bg-white" : "bg-brand-600"}`} aria-hidden="true" />
            {newOrders > 0 ? `${newOrders} pedido(s) novo(s)` : "Nenhum pedido novo"}
          </Link>
        )}
      </IdentityHeader>

      {searchParams.error === "role" && (
        <div className="kg-alert-error" role="alert">
          Seu cargo ({manager.role}) é somente leitura no catálogo e nas configurações. Peça ao dono do restaurante
          para subir seu cargo para gerente.
        </div>
      )}

      {planInfo.source === "fallback-start" && (
        <div className="kg-alert-warn" role="alert">
          Este restaurante ainda não tem plano associado no Master. Os limites exibidos são os <strong>propostos do
          Food Start</strong> (máx. {planInfo.limits.max_products} produtos, {planInfo.limits.max_categories} categorias,{" "}
          {planInfo.limits.max_addon_groups} grupos de adicionais) até o operador confirmar o plano.
        </div>
      )}

      <section aria-label="Uso do plano" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          { label: "Categorias ativas", value: categoryCount, limit: planInfo.limits.max_categories },
          { label: "Produtos ativos", value: productCount, limit: planInfo.limits.max_products },
          { label: "Imagens de produtos", value: imageCount, limit: planInfo.limits.max_images },
          { label: "Grupos de adicionais", value: addonGroupCount, limit: planInfo.limits.max_addon_groups },
        ].map((metric) => {
          const pct = metric.limit > 0 ? Math.min(100, (metric.value / metric.limit) * 100) : 0;
          return (
            <Card key={metric.label}>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink-600">{metric.label}</p>
              <p className="mt-1.5 text-4xl font-extrabold tabular-nums tracking-tight text-ink-950">
                {metric.value}
                <span className="ml-1.5 text-base font-semibold text-ink-600">/ {metric.limit}</span>
              </p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
                <div
                  className={`h-full rounded-full ${pct >= 90 ? "bg-amber-600" : "bg-brand-600"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-1.5 text-sm font-semibold tabular-nums text-ink-600">{Math.round(pct)}% do limite do plano</p>
            </Card>
          );
        })}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="border-ink-900 bg-ink-900 text-white">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-300">Pedidos aguardando aceite</p>
          <p className="mt-2 text-5xl font-extrabold tabular-nums tracking-tight">
            {newOrders === null ? "—" : newOrders}
          </p>
          <p className="mt-2 text-base leading-relaxed text-ink-100">
            {newOrders === null
              ? "Delivery, retirada e mesa pelo QR Code."
              : newOrders > 0
                ? "Pedido novo esperando: abra a fila e aceite."
                : "Nenhum pedido novo aguardando aceite."}
          </p>
          <Link
            href="/manager/orders"
            className={`mt-4 inline-flex min-h-11 items-center rounded-full px-5 py-2.5 text-base font-extrabold ${
              newOrders && newOrders > 0 ? "bg-brand-600 text-white hover:bg-brand-700" : "bg-white text-ink-950"
            }`}
          >
            Abrir pedidos
          </Link>
        </Card>
        <Card>
          <h2 className="kg-section-title">Assinatura</h2>
          {subscription ? (
            <div className="mt-2 text-base leading-relaxed text-ink-800">
              <p>
                Plano: <strong>{plan?.name ?? "—"}</strong>
                {typeof plan?.price_cents === "number" ? ` · ${formatBRL(plan.price_cents)}/mês` : ""}
              </p>
              <p>Status: <strong>{String(subscription.status)}</strong></p>
              <p>Próximo vencimento: {formatDate(subscription.next_billing_at as string | null)}</p>
              <p className="mt-2">
                <Link href="/manager/subscription" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
                  Ver assinatura e histórico
                </Link>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-base leading-relaxed text-ink-700">
              Nenhuma assinatura registrada para este restaurante. O operador da plataforma cria a assinatura no Master
              (Fase 8: pagamento via Asaas).
            </p>
          )}
        </Card>
        <Card>
          <h2 className="kg-section-title">Identidade visual</h2>
          <p className="mt-2 text-base leading-relaxed text-ink-700">
            {branding?.template_id
              ? "Template aplicado ao cardápio público."
              : "Nenhum template aplicado ainda. Escolha o visual do cardápio na tela Identidade."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/manager/identity" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
              Editar identidade
            </Link>
            <Link href="/manager/qr" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
              QR Codes e mesas
            </Link>
            <Link href="/manager/domains" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 px-4 py-2 text-base font-bold text-ink-900">
              Domínios
            </Link>
          </div>
        </Card>
      </div>

      <div>
        <h2 className="kg-section-title">Em breve (fases seguintes)</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {COMING_SOON.map((item) => (
            <Card key={item.title} className="border-dashed bg-cream-100/60 shadow-none">
              <p className="text-base font-semibold text-ink-950">
                {item.title} <span className="ml-1 rounded-full bg-ink-100 px-2.5 py-0.5 text-sm font-semibold text-ink-800">{item.phase}</span>
              </p>
              <p className="mt-1 text-base leading-relaxed text-ink-700">{item.text}</p>
            </Card>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink-600">
          Esses módulos aparecem aqui como informação, não como botões: não há página quebrada por trás deles.
        </p>
      </div>
    </div>
  );
}
