// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listCategories, listDeletedCategories, listProducts } from "@/modules/catalog/service";
import { formatBRL } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createCategoryAction,
  createProductAction,
  deleteCategoryAction,
  deleteProductAction,
  restoreCategoryAction,
  updateCategoryAction,
} from "@/app/(manager)/manager/catalog/actions";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Nao foi possivel salvar. Confira os campos e tente de novo.",
  price: "Preco invalido. Use o formato 12,50.",
  has_products: "Esta categoria ainda tem produtos. Remova ou mova os produtos antes de excluir a categoria.",
};

/**
 * FOOD MANAGER - Cardapio (Fase 4).
 * CRUD de categorias e produtos do tenant. Limites do plano sao
 * mostrados e aplicados na criacao (ver actions.ts). Staff ve tudo,
 * mas so owner/manager escrevem.
 */
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [planInfo, categories, deletedCategories, products] = await Promise.all([
    getTenantPlanLimits(client, manager.tenant),
    listCategories(client, manager.tenantId),
    listDeletedCategories(client, manager.tenantId),
    listProducts(client, manager.tenantId),
  ]);
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;

  const productsByCategory = new Map<string, typeof products>();
  for (const p of products) {
    const list = productsByCategory.get(p.category_id) ?? [];
    list.push(p);
    productsByCategory.set(p.category_id, list);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Cardapio</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {categories.length} categorias · {products.length} produtos · limite do plano: {planInfo.limits.max_categories} categorias /{" "}
          {planInfo.limits.max_products} produtos{planInfo.planName ? ` (${planInfo.planName})` : " (plano a confirmar)"}
        </p>
      </div>

      {errorMessage && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente editam o cardapio.
          </p>
        </Card>
      )}

      <section>
        <h2 className="font-semibold">Categorias</h2>
        {categories.length === 0 ? (
          <Card className="mt-3">
            <p className="text-sm text-neutral-600">Nenhuma categoria ainda. Crie a primeira abaixo.</p>
          </Card>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            {categories.map((c) => (
              <Card key={c.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {c.name} {!c.is_active && <span className="text-xs text-neutral-500">(inativa)</span>}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Ordem {c.sort_order} · {productsByCategory.get(c.id)?.length ?? 0} produto(s)
                    </p>
                  </div>
                  {canWrite && (
                    <form action={deleteCategoryAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                        Remover
                      </Button>
                    </form>
                  )}
                </div>
                {canWrite && (
                  <form action={updateCategoryAction} className="mt-3 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={c.id} />
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      Nome
                      <Input name="name" defaultValue={c.name} required className="w-48" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      Ordem
                      <Input name="sort_order" type="number" min={0} defaultValue={c.sort_order} className="w-20" />
                    </label>
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name="is_active" defaultChecked={c.is_active} /> Ativa
                    </label>
                    <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                      Salvar
                    </Button>
                  </form>
                )}
              </Card>
            ))}
          </div>
        )}
        {deletedCategories.length > 0 && canWrite && (
          <div className="mt-3">
            <p className="text-xs text-neutral-500">Removidas (restauraveis):</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {deletedCategories.map((c) => (
                <form key={c.id} action={restoreCategoryAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                    Restaurar {c.name}
                  </Button>
                </form>
              ))}
            </div>
          </div>
        )}
        {canWrite && (
          <Card className="mt-4">
            <form action={createCategoryAction} className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Nova categoria
                <Input name="name" required maxLength={80} placeholder="Ex.: Lanches" className="w-56" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Ordem
                <Input name="sort_order" type="number" min={0} defaultValue={0} className="w-20" />
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input type="checkbox" name="is_active" defaultChecked /> Ativa
              </label>
              <Button type="submit">Criar categoria</Button>
            </form>
          </Card>
        )}
      </section>

      <section>
        <h2 className="font-semibold">Produtos</h2>
        {products.length === 0 ? (
          <Card className="mt-3">
            <p className="text-sm text-neutral-600">
              Nenhum produto ainda. {categories.length === 0 ? "Crie uma categoria primeiro." : "Use o formulario abaixo."}
            </p>
          </Card>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {products.map((p) => {
              const category = categories.find((c) => c.id === p.category_id);
              return (
                <Card key={p.id}>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {p.name} {p.is_featured && <span className="text-xs text-amber-700">(destaque)</span>}
                        {!p.is_available && <span className="text-xs text-neutral-500"> (indisponivel)</span>}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {category?.name ?? "Sem categoria"} · {formatBRL(p.price_cents)}
                        {p.description ? ` · ${p.description}` : ""}
                      </p>
                    </div>
                    <Link href={`/manager/catalog/products/${p.id}`} className="text-sm underline underline-offset-4">
                      Editar / imagens / adicionais
                    </Link>
                    {canWrite && (
                      <form action={deleteProductAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                          Remover
                        </Button>
                      </form>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        {canWrite && categories.length > 0 && (
          <Card className="mt-4">
            <form action={createProductAction} className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Categoria
                <Select name="category_id" required className="w-48" defaultValue={categories[0].id}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Nome
                <Input name="name" required maxLength={120} placeholder="Ex.: X-Burger" className="w-56" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Preco (R$)
                <Input name="price" required inputMode="decimal" placeholder="12,50" className="w-28" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Descricao
                <Input name="description" maxLength={500} placeholder="Opcional" className="w-56" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Ordem
                <Input name="sort_order" type="number" min={0} defaultValue={0} className="w-20" />
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input type="checkbox" name="is_available" defaultChecked /> Disponivel
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input type="checkbox" name="is_featured" /> Destaque
              </label>
              <Button type="submit">Criar produto</Button>
            </form>
          </Card>
        )}
      </section>
    </div>
  );
}
