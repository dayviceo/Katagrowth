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

const COMING_SOON = [
  { title: "Faturas e pagamentos", phase: "Fase 8", text: "Cobranca via Asaas com webhook validado. Ainda nao disponivel." },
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="kg-title">Dashboard</h1>
        <p className="mt-1 text-sm text-ink-600">
          {tenant.name} · {tenant.slug} · {TENANT_STATUS_LABELS[tenant.status]}
        </p>
      </div>

      {searchParams.error === "role" && (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm text-red-900">
            Seu cargo ({manager.role}) e somente leitura no catalogo e nas configuracoes. Pecao ao dono do restaurante
            para subir seu cargo para gerente.
          </p>
        </Card>
      )}

      {planInfo.source === "fallback-start" && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            Este restaurante ainda nao tem plano associado no Master. Os limites exibidos sao os <strong>propostos do
            Food Start</strong> (max. {planInfo.limits.max_products} produtos, {planInfo.limits.max_categories} categorias,{" "}
            {planInfo.limits.max_addon_groups} grupos de adicionais) ate o operador confirmar o plano.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-400">Categorias ativas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">
            {categoryCount} <span className="text-sm font-normal text-ink-500">/ {planInfo.limits.max_categories}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-50" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.min(100, planInfo.limits.max_categories > 0 ? (categoryCount / planInfo.limits.max_categories) * 100 : 0)}%` }} />
          </div>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-400">Produtos ativos</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">
            {productCount} <span className="text-sm font-normal text-ink-500">/ {planInfo.limits.max_products}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-50" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.min(100, planInfo.limits.max_products > 0 ? (productCount / planInfo.limits.max_products) * 100 : 0)}%` }} />
          </div>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-400">Imagens de produtos</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">
            {imageCount} <span className="text-sm font-normal text-ink-500">/ {planInfo.limits.max_images}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-50" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.min(100, planInfo.limits.max_images > 0 ? (imageCount / planInfo.limits.max_images) * 100 : 0)}%` }} />
          </div>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-ink-400">Grupos de adicionais</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">
            {addonGroupCount} <span className="text-sm font-normal text-ink-500">/ {planInfo.limits.max_addon_groups}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-50" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.min(100, planInfo.limits.max_addon_groups > 0 ? (addonGroupCount / planInfo.limits.max_addon_groups) * 100 : 0)}%` }} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className={newOrders && newOrders > 0 ? "border-brand-400 bg-brand-50 ring-2 ring-brand-200" : ""}>
          <h2 className="font-semibold">Pedidos</h2>
          <p className="mt-2 text-sm text-ink-600">
            {newOrders === null
              ? "Delivery, retirada e mesa pelo QR Code."
              : newOrders > 0
                ? `${newOrders} pedido(s) novo(s) aguardando aceite.`
                : "Nenhum pedido novo aguardando aceite."}
          </p>
          <p className="mt-2">
            <Link href="/manager/orders" className="text-sm font-semibold underline underline-offset-4">
              Abrir pedidos
            </Link>
          </p>
        </Card>
        <Card>
          <h2 className="font-semibold">Assinatura</h2>
          {subscription ? (
            <div className="mt-2 text-sm leading-relaxed">
              <p>
                Plano: <strong>{plan?.name ?? "—"}</strong>
                {typeof plan?.price_cents === "number" ? ` · ${formatBRL(plan.price_cents)}/mes` : ""}
              </p>
              <p>Status: <strong>{String(subscription.status)}</strong></p>
              <p>Proximo vencimento: {formatDate(subscription.next_billing_at as string | null)}</p>
              <p className="mt-2">
                <Link href="/manager/subscription" className="text-sm underline underline-offset-4">
                  Ver assinatura e historico
                </Link>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-600">
              Nenhuma assinatura registrada para este restaurante. O operador da plataforma cria a assinatura no Master
              (Fase 8: pagamento via Asaas).
            </p>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Identidade visual</h2>
          <p className="mt-2 text-sm text-ink-600">
            {branding?.template_id
              ? "Template aplicado ao cardapio publico."
              : "Nenhum template aplicado ainda. Escolha o visual do cardapio na tela Identidade."}
          </p>
          <p className="mt-2 text-sm">
            <Link href="/manager/identity" className="underline underline-offset-4">
              Editar identidade
            </Link>
            {" · "}
            <Link href="/manager/qr" className="underline underline-offset-4">
              QR Codes e mesas
            </Link>
            {" · "}
            <Link href="/manager/domains" className="underline underline-offset-4">
              Dominios
            </Link>
          </p>
        </Card>
      </div>

      <div>
        <h2 className="font-semibold">Em breve (fases seguintes)</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {COMING_SOON.map((item) => (
            <Card key={item.title}>
              <p className="text-sm font-semibold">
                {item.title} <span className="ml-1 rounded bg-ink-50 px-2 py-0.5 text-xs font-normal text-ink-600">{item.phase}</span>
              </p>
              <p className="mt-1 text-sm text-ink-600">{item.text}</p>
            </Card>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-500">
          Esses modulos aparecem aqui como informacao, nao como botoes: nao ha pagina quebrada por tras deles.
        </p>
      </div>
    </div>
  );
}
