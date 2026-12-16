// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { countBy, listRecentDomainEvents } from "@/modules/analytics/service";
import { countTenantRows } from "@/lib/manager/limits";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { Card } from "@/components/ui/card";

/**
 * FOOD MANAGER - Estatisticas basicas (Fase 4, defensiva desde o
 * video de 2026-12-15: consulta que falha vira aviso, nunca tela de
 * erro; causa raiz era grant faltando, migration 0018).
 * Receita/resultado vivem no Financeiro — aqui so contagens, para
 * nao duplicar numeros divergentes.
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
  const categories = pick<Awaited<ReturnType<typeof listCategories>>>(0, [], "Nao foi possivel carregar as categorias.");
  const products = pick<Awaited<ReturnType<typeof listProducts>>>(1, [], "Nao foi possivel carregar os produtos.");
  const imageCount = pick<number>(2, 0, "Nao foi possivel contar as imagens.");
  const addonGroupCount = pick<number>(3, 0, "Nao foi possivel contar os grupos de adicionais.");
  const events = pick<Awaited<ReturnType<typeof listRecentDomainEvents>>>(
    4, [], "Eventos internos indisponiveis (migration 0018 pendente?).",
  );
  const productsByCategory = countBy(products, "category_id");
  const availableCount = products.filter((p) => p.is_available).length;
  const featuredCount = products.filter((p) => p.is_featured).length;
  const eventsByType = countBy(
    events.filter((e) => e.tenant_id === manager.tenantId),
    "type",
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="kg-title">Estatisticas</h1>
        <p className="mt-1 text-sm text-ink-600">
          Contagens do catalogo e dos eventos internos. Receita, despesas e resultado ficam no{" "}
          <Link href="/manager/finance" className="font-medium underline underline-offset-4">Financeiro</Link>.
        </p>
      </div>

      {warnings.map((w) => (
        <Card key={w} className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">{w} O restante da pagina continua utilizavel.</p>
        </Card>
      ))}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs text-ink-500">Categorias</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{categories.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">Produtos</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{products.length}</p>
          <p className="text-xs text-ink-500">
            {availableCount} disponiveis · {featuredCount} em destaque
          </p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">Imagens</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{imageCount}</p>
        </Card>
        <Card>
          <p className="text-xs text-ink-500">Grupos de adicionais</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{addonGroupCount}</p>
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Produtos por categoria</h2>
        {products.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Nenhum produto cadastrado ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {categories.map((c) => (
              <li key={c.id} className="flex justify-between gap-3">
                <span>{c.name}</span>
                <span className="font-medium">{productsByCategory[c.id] ?? 0}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Eventos internos recentes (por tipo)</h2>
        {Object.keys(eventsByType).length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Nenhum evento interno registrado para este restaurante ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {Object.entries(eventsByType).map(([type, count]) => (
              <li key={type} className="flex justify-between gap-3">
                <span>{type}</span>
                <span className="font-medium">{count}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-500">
          Pedidos, ticket medio e produtos mais vendidos:{" "}
          <Link href="/manager/finance" className="underline underline-offset-4">abrir o Financeiro</Link>.
        </p>
      </Card>
    </div>
  );
}
