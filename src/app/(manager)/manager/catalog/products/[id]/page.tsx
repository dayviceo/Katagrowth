// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { publicImageUrl } from "@/lib/manager/storage";
import {
  getProduct,
  listAddonGroups,
  listAssemblySteps,
  listCategories,
  listProductAddonGroups,
  listProductImages,
} from "@/modules/catalog/service";
import { AssemblyStepsEditor } from "@/modules/catalog/components/AssemblyStepsEditor";
import { formatBRL } from "@/lib/format";
import { ProductPhotoPlaceholder } from "@/modules/catalog/components/ProductPhotoPlaceholder";
import { Badge, Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { updateProductAction } from "@/app/(manager)/manager/catalog/actions";
import {
  deleteProductImageAction,
  linkAddonGroupAction,
  setProductImageApprovedAction,
  unlinkAddonGroupAction,
  uploadProductImageAction,
} from "@/app/(manager)/manager/catalog/products/[id]/actions";
import { ImageUploadField } from "@/modules/branding/components/ImageUploadField";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Não foi possível salvar. Confira os campos e tente de novo.",
  price: "Preço inválido. Use o formato 12,50.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "O arquivo precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A imagem pode ter no máximo 5 MB.",
  upload:
    "Não foi possível enviar a imagem agora. Nenhuma imagem foi enviada — tente de novo em alguns instantes.",
};

/**
 * FOOD MANAGER - detalhe do produto (Fase 4).
 * Edicao, imagens (upload para o Storage, com aprovação pelo Studio
 * nas fases seguintes) e vínculo de grupos de adicionais.
 */
export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { error?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  // Defensivo (vídeo 2026-12-15): uma consulta que falha vira aviso na
  // tela, nunca Application error. Causa raiz era grant faltando
  // (migration 0018), mas a página não pode quebrar por isso de novo.
  let product = null;
  try {
    product = await getProduct(client, manager.tenantId, params.id);
  } catch {
    return (
      <div className={`${pageIdentityClass("catalog")} flex flex-col gap-5`}>
        <IdentityHeader identity="catalog" title="Produto" subtitle="Não foi possível carregar este produto agora.">
          <Link href="/manager/catalog" className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] font-bold text-[var(--kg-text)]">
            ← Voltar ao cardápio
          </Link>
        </IdentityHeader>
        <p className="kg-alert-warn" role="alert">
          Não foi possível carregar esta parte agora. Recarregue a página em alguns instantes.
        </p>
      </div>
    );
  }
  if (!product) notFound();
  const warnings: string[] = [];
  const settled = await Promise.allSettled([
    listCategories(client, manager.tenantId),
    listProductImages(client, manager.tenantId, product.id),
    listAddonGroups(client, manager.tenantId),
    listProductAddonGroups(client, manager.tenantId, product.id),
    listAssemblySteps(client, manager.tenantId, product.id),
  ]);
  const [categories, images, addonGroups, linked, assemblySteps] = settled.map((r, i) => {
    if (r.status === "fulfilled") return r.value;
    warnings.push(
      [
        "Não foi possível carregar as categorias.",
        "Não foi possível carregar as imagens deste produto.",
        "Não foi possível carregar os grupos de adicionais.",
        "Não foi possível carregar os adicionais vinculados agora.",
        "Não foi possível carregar a montagem deste produto.",
      ][i],
    );
    return [];
  }) as [
    Awaited<ReturnType<typeof listCategories>>,
    Awaited<ReturnType<typeof listProductImages>>,
    Awaited<ReturnType<typeof listAddonGroups>>,
    Awaited<ReturnType<typeof listProductAddonGroups>>,
    Awaited<ReturnType<typeof listAssemblySteps>>,
  ];
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;
  const linkedIds = new Set(linked.map((l) => l.group_id));
  const unlinkedGroups = addonGroups.filter((g) => !linkedIds.has(g.id));

  return (
    <div className={`${pageIdentityClass("catalog")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="catalog"
        title={product.name}
        subtitle={
          <>
            {categories.find((c) => c.id === product.category_id)?.name ?? "Sem categoria"} ·{" "}
            <strong className="tabular-nums text-[var(--kg-text)]">{formatBRL(product.price_cents)}</strong>
            
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {product.is_featured && <Badge tone="amber">Destaque</Badge>}
          <Badge tone={product.is_available ? "brand" : "neutral"}>
            {product.is_available ? "Disponível" : "Indisponível"}
          </Badge>
          <Link href="/manager/catalog" className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] font-bold text-[var(--kg-text)]">
            ← Voltar ao cardápio
          </Link>
        </div>
      </IdentityHeader>

      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w} O restante da página continua utilizável.</p>
      ))}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura nesta página.</p>
      )}

      {canWrite && (
        <Card className="kg-rise kg-rise-1">
          <h2 className="kg-section-title">Editar produto</h2>
          <form action={updateProductAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={product.id} />
            <label className="kg-label min-w-0 flex-1 basis-48">
              Categoria
              <Select name="category_id" required className="w-full" defaultValue={product.category_id}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="kg-label min-w-0 flex-1 basis-56">
              Nome
              <Input name="name" required maxLength={120} defaultValue={product.name} className="w-full" />
            </label>
            <label className="kg-label w-32">
              Preço (R$)
              <Input name="price" required inputMode="decimal" defaultValue={(product.price_cents / 100).toFixed(2).replace(".", ",")} className="w-full" />
            </label>
            <label className="kg-label w-40">
              Custo do prato (R$, opcional)
              <Input name="cost" inputMode="decimal" placeholder="Sem custo" defaultValue={product.cost_cents === null ? "" : (product.cost_cents / 100).toFixed(2).replace(".", ",")} className="w-full" />
            </label>
            <label className="kg-label min-w-0 flex-1 basis-56">
              Descrição
              <Input name="description" maxLength={500} defaultValue={product.description ?? ""} className="w-full" />
            </label>
            <label className="kg-label w-24">
              Ordem
              <Input name="sort_order" type="number" min={0} defaultValue={product.sort_order} className="w-full" />
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_available" defaultChecked={product.is_available} /> Disponível
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_featured" defaultChecked={product.is_featured} /> Destaque
            </label>
            <div className="w-full">
              {settled[4].status === "fulfilled" ? (
                <AssemblyStepsEditor
                  initialSteps={assemblySteps.map((step) => ({
                    id: step.id,
                    title: step.title,
                    instruction: step.instruction,
                  }))}
                />
              ) : (
                <p className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-3 text-base leading-relaxed text-[var(--kg-muted)]">
                  Montagem indisponível agora — salvar o produto não altera as etapas já cadastradas.
                </p>
              )}
            </div>
            <Button type="submit" className="w-full sm:w-auto">Salvar produto</Button>
          </form>
        </Card>
      )}

      <Card className="kg-rise kg-rise-2">
        <h2 className="kg-section-title">Montagem do prato</h2>
        {assemblySteps.length === 0 ? (
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Nenhuma etapa cadastrada. {canWrite ? "Use o editor no formulário acima para montar o passo a passo (base, proteína, molhos, finalização)." : "O dono ou o gerente cadastra as etapas na edição do produto."}
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-4 sm:flex-row">
            {images[0] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={publicImageUrl(images[0].storage_path)}
                alt={`Foto de ${product.name}`}
                loading="lazy"
                className="aspect-[4/3] w-full shrink-0 rounded-2xl border border-[var(--kg-border)] object-cover sm:w-56"
              />
            )}
            <ol className="flex min-w-0 flex-1 flex-col gap-2.5">
              {assemblySteps.map((step, index) => (
                <li key={step.id} className="flex min-w-0 gap-2.5">
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-sm font-extrabold text-[var(--kg-on-primary)]">
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words text-base font-bold text-[var(--kg-text)]">{step.title}</span>
                    {step.instruction && (
                      <span className="block break-words text-base leading-relaxed text-[var(--kg-muted)]">{step.instruction}</span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <p className="mt-3 text-sm leading-relaxed text-[var(--kg-muted)]">
          A montagem é interna (cozinha) e não aparece para o cliente no cardápio.
        </p>
      </Card>

      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">Imagens</h2>
        {images.length === 0 ? (
          <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--kg-border)]">
            <ProductPhotoPlaceholder name={product.name} className="h-28" initialClassName="h-20 w-20 text-4xl" />
            <p className="bg-[var(--kg-surface)] px-4 py-3 text-base leading-relaxed text-[var(--kg-muted)]">
              Ainda sem foto: no catálogo ele aparece com a inicial acima. Envie a primeira foto abaixo
              quando tiver uma imagem real do produto.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {images.map((img) => (
              <div key={img.id} className="overflow-hidden rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] shadow-soft">
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicImageUrl(img.storage_path)} alt={product.name} className="aspect-[4/3] w-full object-cover" />
                  <span className={`kg-badge absolute left-2.5 top-2.5 max-w-[calc(100%-1.25rem)] max-w-[calc(100%-1.25rem)] ${img.approved ? "bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]" : "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]"}`}>
                    {img.approved ? "No cardápio" : "Oculta do cardápio"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 [&>form]:w-full sm:[&>form]:w-auto">
                  <span className="text-sm font-medium text-[var(--kg-muted)]">{img.approved ? "Visível para o cliente" : "Não aparece para o cliente"}</span>
                  {canWrite && (
                    <span className="flex w-full flex-wrap gap-2 sm:w-auto">
                      <form action={setProductImageApprovedAction} className="flex-1 sm:flex-none">
                        <input type="hidden" name="id" value={img.id} />
                        <input type="hidden" name="product_id" value={product.id} />
                        <input type="hidden" name="approved" value={img.approved ? "0" : "1"} />
                        <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                          {img.approved ? "Ocultar" : "Mostrar no cardápio"}
                        </Button>
                      </form>
                      <form action={deleteProductImageAction} className="flex-1 sm:flex-none">
                        <input type="hidden" name="id" value={img.id} />
                        <input type="hidden" name="product_id" value={product.id} />
                        <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                          Remover
                        </Button>
                      </form>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {canWrite && (
          <form action={uploadProductImageAction} className="mt-4 flex flex-col gap-3" encType="multipart/form-data">
            <input type="hidden" name="product_id" value={product.id} />
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-sm font-semibold text-[var(--kg-text)]">Nova imagem (JPG, PNG ou WebP, até 5 MB)</p>
              <ImageUploadField id="product-image-file" ariaLabel="Escolher imagem do produto" />
            </div>
            <Button type="submit" pendingLabel="Enviando…" className="w-full sm:w-auto sm:self-start">Enviar imagem</Button>
          </form>
        )}
        <p className="mt-3 text-sm leading-relaxed text-[var(--kg-muted)]">
          A foto que você envia entra no cardápio público na hora. Use “Ocultar” para tirar do
          cardápio sem apagar, ou “Remover” para excluir. Nunca apresente uma imagem gerada por
          IA como foto real do restaurante.
        </p>
      </Card>

      <Card>
        <h2 className="kg-section-title">Grupos de adicionais vinculados</h2>
        {linked.length === 0 ? (
          <div className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]"><p>Nenhum grupo vinculado a este produto. Vincule um grupo abaixo para o cliente escolher extras neste item.</p></div>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {linked.map((l) => {
              const group = addonGroups.find((g) => g.id === l.group_id);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--kg-border)] py-2.5 text-base last:border-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full kg-active text-base font-extrabold" aria-hidden="true">+</span>
                  <span className="min-w-0 flex-1 break-words font-semibold text-[var(--kg-text)]">{group?.name ?? l.group_id}</span>
                  {canWrite && (
                    <form action={unlinkAddonGroupAction}>
                      <input type="hidden" name="product_id" value={product.id} />
                      <input type="hidden" name="group_id" value={l.group_id} />
                      <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                        Desvincular
                      </Button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canWrite && unlinkedGroups.length > 0 && (
          <form action={linkAddonGroupAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="product_id" value={product.id} />
            <label className="kg-label min-w-0 flex-1 basis-56">
              Vincular grupo
              <Select name="group_id" required className="w-full" defaultValue={unlinkedGroups[0].id}>
                {unlinkedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" className="w-full sm:w-auto">Vincular</Button>
          </form>
        )}
        {addonGroups.length === 0 && (
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Nenhum grupo de adicionais criado ainda. Crie grupos na página <Link href="/manager/addons" className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">Adicionais</Link>.
          </p>
        )}
      </Card>
    </div>
  );
}
