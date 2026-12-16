// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { countBy, listRecentDomainEvents } from "@/modules/analytics/service";
import { countTenantRows } from "@/lib/manager/limits";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/**
 * FOOD MANAGER - Estatísticas basicas (Fase 4, defensiva desde o
 * vídeo de 2026-12-15: consulta que falha vira aviso, nunca tela de
 * erro; causa raiz era grant faltando, migration 0018).
 * Receita/resultado vivem no Financeiro — aqui so contagens, para
 * não duplicar números divergentes.
 */
export default async function StatsPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const warnings: string[] = [];
  const settled = await Promise.allSettled([
    listCategories(client, manager.tenantId),
    listProducts(client, manager.tenantId),
    countTenantRows(client, "product_images", manager.tenantId),
    countTenantRows(client, "addon_groups", manager.tenantId),
    listRecentDomainEvents(client, 100),
  ]);
  const pick = <T,>(i: number, fallback: T, label: string): T => {
    const r = settled[i];
    if (r.status === "fulfilled") return r.value as T;
    warnings.push(label);
    return fallback;
  };
  const categories = pick<Awaited<ReturnType<typeof listCategories>>>(0, [], "Não foi possível carregar as categorias.");
  const products = pick<Awaited<ReturnType<typeof listProducts>>>(1, [], "Não foi possível carregar os produtos.");
  const imageCount = pick<number>(2, 0, "Não foi possível contar as imagens.");
  const addonGroupCount = pick<number>(3, 0, "Não foi possível contar os grupos de adicionais.");
  const events = pick<Awaited<ReturnType<typeof listRecentDomainEvents>>>(
    4, [], "Eventos internos indisponíveis (migration 0018 pendente?).",
  );
  const productsByCategory = countBy(products, "category_id");
  const availableCount = products.filter((p) => p.is_available).length;
  const featuredCount = products.filter((p) => p.is_featured).length;
  const eventsByType = countBy(
    events.filter((e) => e.tenant_id === manager.tenantId),
    "type",
  );
  const maxCategoryCount = Math.max(1, ...categories.map((c) => productsByCategory[c.id] ?? 0));
  const maxEventCount = Math.max(1, ...Object.values(eventsByType));

  return (
    <div className={`${pageIdentityClass("analysis")} flex flex-col gap-5 tabular-nums`}>
      <IdentityHeader
        identity="analysis"
        title="Estatísticas"
        subtitle={
          <>
            Contagens do catálogo e dos eventos internos. Receita, despesas e resultado ficam no{" "}
            <Link href="/manager/finance" className="font-bold text-indigo-700 underline underline-offset-4">Financeiro</Link>.
          </>
        }
      >
        <span className="kg-chip border-indigo-200 bg-indigo-50 text-indigo-900">{products.length} produto(s) no catálogo</span>
      </IdentityHeader>

      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w} O restante da página continua utilizável.</p>
      ))}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="border-t-4 border-t-indigo-600">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-900/60">Categorias</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{categories.length}</p>
        </Card>
        <Card className="border-t-4 border-t-indigo-500">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-900/60">Produtos</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{products.length}</p>
          <p className="text-xs text-ink-500">
            {availableCount} disponíveis · {featuredCount} em destaque
          </p>
        </Card>
        <Card className="border-t-4 border-t-indigo-400">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-900/60">Imagens</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{imageCount}</p>
        </Card>
        <Card className="border-t-4 border-t-indigo-300">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-900/60">Grupos de adicionais</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{addonGroupCount}</p>
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Produtos por categoria</h2>
        {products.length === 0 ? (
          <div className="mt-3">
            <EmptyState>Nenhum produto cadastrado ainda. Cadastre produtos no Cardápio para ver a distribuição por categoria aqui.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-3 text-sm">
            {categories.map((c) => {
              const count = productsByCategory[c.id] ?? 0;
              return (
                <li key={c.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-ink-800">{c.name}</span>
                    <span className="font-extrabold tabular-nums text-indigo-800">{count}</span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-indigo-100" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-700 to-indigo-400"
                      style={{ width: `${Math.round((count / maxCategoryCount) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Eventos internos recentes (por tipo)</h2>
        {Object.keys(eventsByType).length === 0 ? (
          <div className="mt-3">
            <EmptyState>Nenhum evento interno registrado para este restaurante ainda.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-3 text-sm">
            {Object.entries(eventsByType).map(([type, count]) => (
              <li key={type}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="break-all font-mono text-[13px] font-medium text-ink-700">{type}</span>
                  <span className="font-extrabold tabular-nums text-indigo-800">{count}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-indigo-100" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-indigo-400"
                    style={{ width: `${Math.round((count / maxEventCount) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-500">
          Pedidos, ticket médio e produtos mais vendidos:{" "}
          <Link href="/manager/finance" className="underline underline-offset-4">abrir o Financeiro</Link>.
        </p>
      </Card>
    </div>
  );
}
