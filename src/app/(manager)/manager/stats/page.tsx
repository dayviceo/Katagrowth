// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { countBy, listRecentDomainEvents } from "@/modules/analytics/service";
import { countTenantRows } from "@/lib/manager/limits";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { Card } from "@/components/ui/card";

/**
 * FOOD MANAGER - Estatisticas basicas (Fase 4).
 * Somente contagens de dados que ja existem (catalogo, eventos
 * internos). Nenhum numero de trafego, visita ou venda e inventado:
 * essas metricas chegam com eventos do Menu (Fase 5) e Pedidos (Fase 9).
 */
export default async function StatsPage() {
  const manager = await requireManager();
  const client = createSessionClient();
  const [categories, products, imageCount, addonGroupCount, events] = await Promise.all([
    listCategories(client, manager.tenantId),
    listProducts(client, manager.tenantId),
    countTenantRows(client, "product_images", manager.tenantId),
    countTenantRows(client, "addon_groups", manager.tenantId),
    listRecentDomainEvents(client, 100),
  ]);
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
        <h1 className="text-2xl font-bold">Estatisticas</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Contagens do catalogo e dos eventos internos do restaurante. Sem dados de trafego ou vendas nesta fase.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <p className="text-xs text-neutral-500">Categorias</p>
          <p className="mt-1 text-2xl font-bold">{categories.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Produtos</p>
          <p className="mt-1 text-2xl font-bold">{products.length}</p>
          <p className="text-xs text-neutral-500">
            {availableCount} disponiveis · {featuredCount} em destaque
          </p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Imagens</p>
          <p className="mt-1 text-2xl font-bold">{imageCount}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Grupos de adicionais</p>
          <p className="mt-1 text-2xl font-bold">{addonGroupCount}</p>
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Produtos por categoria</h2>
        {products.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Nenhum produto cadastrado ainda.</p>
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
          <p className="mt-2 text-sm text-neutral-600">Nenhum evento interno registrado para este restaurante ainda.</p>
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
        <p className="mt-3 text-xs text-neutral-500">
          Metricas de acesso ao Menu e de pedidos chegam nas Fases 5 e 9.
        </p>
      </Card>
    </div>
  );
}
