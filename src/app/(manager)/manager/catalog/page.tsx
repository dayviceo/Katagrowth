// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import {
  countAssemblyStepsByProduct,
  listCategories,
  listDeletedCategories,
  listProducts,
  listTenantProductImages,
} from "@/modules/catalog/service";
import { publicImageUrl } from "@/lib/manager/storage";
import { AssemblyStepsEditor } from "@/modules/catalog/components/AssemblyStepsEditor";
import { ImageUploadField } from "@/modules/branding/components/ImageUploadField";
import { formatBRL } from "@/lib/format";
import { dishMargin } from "@/modules/finance/margin";
import { getLowMarginThreshold } from "@/modules/finance/service";
import { ProductPhotoPlaceholder } from "@/modules/catalog/components/ProductPhotoPlaceholder";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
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
  save: "Não foi possível salvar. Confira os campos e tente de novo.",
  price: "Preço inválido. Use o formato 12,50.",
  has_products: "Esta categoria ainda tem produtos. Remova ou mova os produtos antes de excluir a categoria.",
  filetype: "A foto precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A foto pode ter no máximo 5 MB.",
};

/**
 * FOOD MANAGER - Cardápio (Fase 4).
 * CRUD de categorias e produtos do tenant. Limites do plano sao
 * mostrados e aplicados na criacao (ver actions.ts). Staff ve tudo,
 * mas só owner/manager escrevem.
 */
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [planInfo, categories, deletedCategories, products, productImages] = await Promise.all([
    getTenantPlanLimits(client, manager.tenant),
    listCategories(client, manager.tenantId),
    listDeletedCategories(client, manager.tenantId),
    listProducts(client, manager.tenantId),
    listTenantProductImages(client, manager.tenantId).catch(() => []),
  ]);
  // Montagem (0022): se a migration ainda nao foi aplicada, a lista
  // segue sem o selo de etapas em vez de quebrar a tela inteira.
  const assemblyCounts = await countAssemblyStepsByProduct(client, manager.tenantId).catch(
    () => new Map<string, number>(),
  );
  const marginThreshold = await getLowMarginThreshold(client, manager.tenantId).catch(() => 20);
  const firstImageByProduct = new Map<string, (typeof productImages)[number]>();
  for (const img of productImages) {
    if (!firstImageByProduct.has(img.product_id)) firstImageByProduct.set(img.product_id, img);
  }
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
    <div className={`${pageIdentityClass("catalog")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="catalog"
        title="Cardápio"
        subtitle="Categorias e produtos do cardápio público."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{categories.length} categoria(s)</span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{products.length} produto(s)</span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            Limite: {planInfo.limits.max_categories} cat. / {planInfo.limits.max_products} prod.
            {planInfo.planName ? ` (${planInfo.planName})` : " (plano a confirmar)"}
          </span>
        </div>
      </IdentityHeader>

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">
          Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente editam o cardápio.
        </p>
      )}

      <section>
        <h2 className="kg-section-title">Categorias</h2>
        {categories.length === 0 ? (
          <div className="mt-3">
            <EmptyState>Nenhuma categoria ainda. Crie a primeira abaixo — os produtos vivem dentro das categorias.</EmptyState>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {categories.map((c) => (
              <Card key={c.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 break-words text-base font-bold text-[var(--kg-text)]">
                      {c.name}
                      {c.is_active ? <Badge tone="brand">Ativa</Badge> : <Badge>Inativa</Badge>}
                    </p>
                    <p className="mt-0.5 text-sm text-[var(--kg-muted)]">
                      Ordem {c.sort_order} · {productsByCategory.get(c.id)?.length ?? 0} produto(s)
                    </p>
                  </div>
                  {canWrite && (
                    <form action={deleteCategoryAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <Button type="submit" variant="secondary">
                        Remover
                      </Button>
                    </form>
                  )}
                </div>
                {canWrite && (
                  <form action={updateCategoryAction} className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--kg-border)] pt-3">
                    <input type="hidden" name="id" value={c.id} />
                    <label className="kg-label min-w-0 flex-1 basis-40">
                      Nome
                      <Input name="name" defaultValue={c.name} required className="w-full" />
                    </label>
                    <label className="kg-label w-24">
                      Ordem
                      <Input name="sort_order" type="number" min={0} defaultValue={c.sort_order} className="w-full" />
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_active" defaultChecked={c.is_active} /> Ativa
                    </label>
                    <Button type="submit" variant="secondary">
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
            <p className="text-sm font-semibold text-[var(--kg-muted)]">Removidas (restauráveis):</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {deletedCategories.map((c) => (
                <form key={c.id} action={restoreCategoryAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <Button type="submit" variant="secondary">
                    Restaurar {c.name}
                  </Button>
                </form>
              ))}
            </div>
          </div>
        )}
        {canWrite && (
          <Card className="kg-rise kg-rise-2 mt-4">
            <h3 className="kg-section-title">Nova categoria</h3>
            <form action={createCategoryAction} className="mt-3 flex flex-wrap items-end gap-2">
              <label className="kg-label min-w-0 flex-1 basis-56">
                Nome da categoria
                <Input name="name" required maxLength={80} placeholder="Ex.: Lanches" className="w-full" />
              </label>
              <label className="kg-label w-24">
                Ordem
                <Input name="sort_order" type="number" min={0} defaultValue={0} className="w-full" />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_active" defaultChecked /> Ativa
              </label>
              <Button type="submit" className="w-full sm:w-auto">Criar categoria</Button>
            </form>
          </Card>
        )}
      </section>

      <section>
        <h2 className="kg-section-title">Produtos</h2>
        {products.length === 0 ? (
          <div className="mt-3">
            <EmptyState>
              Nenhum produto ainda. {categories.length === 0 ? "Crie uma categoria primeiro." : "Use o formulário abaixo para criar o primeiro."}
            </EmptyState>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => {
              const category = categories.find((c) => c.id === p.category_id);
              const photo = firstImageByProduct.get(p.id);
              const stepCount = assemblyCounts.get(p.id) ?? 0;
              return (
                <Card key={p.id} className="overflow-hidden p-0">
                  <div className="relative border-b border-[var(--kg-border)]">
                    {photo ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={publicImageUrl(photo.storage_path)}
                        alt={`Foto de ${p.name}`}
                        loading="lazy"
                        className="h-28 w-full object-cover"
                      />
                    ) : (
                      <ProductPhotoPlaceholder name={p.name} />
                    )}
                    <span className="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
                      {p.is_featured && <span className="kg-badge bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]">Destaque</span>}
                      {!p.is_available && <span className="kg-badge kg-active">Indisponível</span>}
                      {photo && !photo.approved && <span className="kg-badge kg-active">Foto oculta</span>}
                      {stepCount > 0 && (
                        <span className="kg-badge bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]">
                          Montagem: {stepCount} etapa{stepCount === 1 ? "" : "s"}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="break-words text-lg font-bold text-[var(--kg-text)]">{p.name}</p>
                    <p className="mt-0.5 break-words text-sm font-semibold text-[var(--kg-muted)]">
                      {category?.name ?? "Sem categoria"}
                    </p>
                    {p.description && <p className="mt-1.5 line-clamp-2 text-base leading-relaxed text-[var(--kg-muted)]">{p.description}</p>}
                    <p className="mt-2 text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(p.price_cents)}</p>
                    {(() => {
                      const m = dishMargin(p.price_cents, p.cost_cents, marginThreshold);
                      if (!m) return <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">Custo não cadastrado — margem desconhecida.</p>;
                      const pct = m.marginPercent === null ? "" : ` (${String(m.marginPercent).replace(".", ",")}%)`;
                      if (m.state === "negative") return <p className="mt-1 text-sm font-bold text-[var(--kg-status-late-fg)]">⚠ No vermelho: margem {formatBRL(m.marginCents)}{pct} · custo {formatBRL(p.cost_cents ?? 0)}</p>;
                      if (m.state === "low") return <p className="mt-1 text-sm font-bold text-[var(--kg-status-late-fg)]">⚠ Margem baixa: {formatBRL(m.marginCents)}{pct} · custo {formatBRL(p.cost_cents ?? 0)}</p>;
                      return <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">Margem {formatBRL(m.marginCents)}{pct} · custo {formatBRL(p.cost_cents ?? 0)}</p>;
                    })()}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link
                        href={`/manager/catalog/products/${p.id}`}
                        className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--kg-primary)] px-4 py-2 text-center text-base font-bold text-[var(--kg-on-primary)] shadow-soft transition-colors hover:bg-[var(--kg-primary-hover)]"
                      >
                        Editar produto
                      </Link>
                      {canWrite && (
                        <form action={deleteProductAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <Button type="submit" variant="secondary">
                            Remover
                          </Button>
                        </form>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        {canWrite && categories.length > 0 && (
          <Card className="kg-rise kg-rise-3 mt-4">
            <h3 className="kg-section-title">Novo produto</h3>
            <form action={createProductAction} encType="multipart/form-data" className="mt-3 flex flex-wrap items-end gap-2">
              <label className="kg-label min-w-0 flex-1 basis-48">
                Categoria
                <Select name="category_id" required className="w-full" defaultValue={categories[0].id}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="kg-label min-w-0 flex-1 basis-56">
                Nome
                <Input name="name" required maxLength={120} placeholder="Ex.: X-Burger" className="w-full" />
              </label>
              <label className="kg-label w-32">
                Preço (R$)
                <Input name="price" required inputMode="decimal" placeholder="12,50" className="w-full" />
              </label>
              <label className="kg-label w-32">
                Custo do prato (R$, opcional)
                <Input name="cost" inputMode="decimal" placeholder="5,00" className="w-full" />
              </label>
              <label className="kg-label min-w-0 flex-1 basis-56">
                Descrição
                <Input name="description" maxLength={500} placeholder="Opcional" className="w-full" />
              </label>
              <label className="kg-label w-24">
                Ordem
                <Input name="sort_order" type="number" min={0} defaultValue={0} className="w-full" />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_available" defaultChecked /> Disponível
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_featured" /> Destaque
              </label>
              <div className="w-full">
                <AssemblyStepsEditor initialSteps={[]} />
              </div>
              <div className="flex w-full min-w-0 flex-col gap-1.5">
                <p className="text-sm font-semibold text-[var(--kg-text)]">
                  Foto do prato (opcional, JPG, PNG ou WebP, até 5 MB)
                </p>
                <ImageUploadField id="new-product-photo" ariaLabel="Escolher foto do novo produto" required={false} />
                <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
                  A foto enviada entra no cardápio público na hora; dá para ocultar ou remover depois, na edição do produto.
                </p>
              </div>
              <Button type="submit" pendingLabel="Criando…" className="w-full sm:w-auto">Criar produto</Button>
            </form>
          </Card>
        )}
      </section>
    </div>
  );
}
