// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { publicImageUrl } from "@/lib/manager/storage";
import {
  getProduct,
  listAddonGroups,
  listCategories,
  listProductAddonGroups,
  listProductImages,
} from "@/modules/catalog/service";
import { formatBRL } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { updateProductAction } from "@/app/(manager)/manager/catalog/actions";
import {
  deleteProductImageAction,
  linkAddonGroupAction,
  unlinkAddonGroupAction,
  uploadProductImageAction,
} from "@/app/(manager)/manager/catalog/products/[id]/actions";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Nao foi possivel salvar. Confira os campos e tente de novo.",
  price: "Preco invalido. Use o formato 12,50.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "O arquivo precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A imagem pode ter no maximo 5 MB.",
  nobucket:
    "O bucket de imagens (product-images) ainda nao foi criado no Supabase. Pecao ao operador para criar o bucket em Storage (passo documentado no relatorio da Fase 4). Nenhuma imagem foi enviada.",
};

/**
 * FOOD MANAGER - detalhe do produto (Fase 4).
 * Edicao, imagens (upload para o Storage, com aprovacao pelo Studio
 * nas fases seguintes) e vinculo de grupos de adicionais.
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
  // Defensivo (video 2026-12-15): uma consulta que falha vira aviso na
  // tela, nunca Application error. Causa raiz era grant faltando
  // (migration 0018), mas a pagina nao pode quebrar por isso de novo.
  let product = null;
  try {
    product = await getProduct(client, manager.tenantId, params.id);
  } catch {
    return (
      <div className="flex flex-col gap-6">
        <Link href="/manager/catalog" className="text-sm underline underline-offset-4">
          ← Voltar ao cardapio
        </Link>
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            Nao foi possivel carregar este produto agora. Se a migration 0018 ainda nao foi aplicada ao vivo,
            aplique-a no SQL Editor do Supabase e recarregue esta pagina.
          </p>
        </Card>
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
  ]);
  const [categories, images, addonGroups, linked] = settled.map((r, i) => {
    if (r.status === "fulfilled") return r.value;
    warnings.push(
      [
        "Nao foi possivel carregar as categorias.",
        "Nao foi possivel carregar as imagens deste produto.",
        "Nao foi possivel carregar os grupos de adicionais.",
        "Nao foi possivel carregar os adicionais vinculados (migration 0018 pendente?).",
      ][i],
    );
    return [];
  }) as [
    Awaited<ReturnType<typeof listCategories>>,
    Awaited<ReturnType<typeof listProductImages>>,
    Awaited<ReturnType<typeof listAddonGroups>>,
    Awaited<ReturnType<typeof listProductAddonGroups>>,
  ];
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;
  const linkedIds = new Set(linked.map((l) => l.group_id));
  const unlinkedGroups = addonGroups.filter((g) => !linkedIds.has(g.id));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/manager/catalog" className="text-sm underline underline-offset-4">
          ← Voltar ao cardapio
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{product.name}</h1>
        <p className="mt-1 text-sm text-neutral-600">{formatBRL(product.price_cents)}</p>
      </div>

      {errorMessage && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}
      {warnings.map((w) => (
        <Card key={w} className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">{w} O restante da pagina continua utilizavel.</p>
        </Card>
      ))}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Seu cargo ({manager.role}) e somente leitura nesta pagina.</p>
        </Card>
      )}

      {canWrite && (
        <Card>
          <h2 className="font-semibold">Editar produto</h2>
          <form action={updateProductAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={product.id} />
            <label className="flex flex-col gap-1 text-sm font-medium">
              Categoria
              <Select name="category_id" required className="w-48" defaultValue={product.category_id}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Nome
              <Input name="name" required maxLength={120} defaultValue={product.name} className="w-56" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Preco (R$)
              <Input name="price" required inputMode="decimal" defaultValue={(product.price_cents / 100).toFixed(2).replace(".", ",")} className="w-28" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Descricao
              <Input name="description" maxLength={500} defaultValue={product.description ?? ""} className="w-56" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Ordem
              <Input name="sort_order" type="number" min={0} defaultValue={product.sort_order} className="w-20" />
            </label>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="is_available" defaultChecked={product.is_available} /> Disponivel
            </label>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="is_featured" defaultChecked={product.is_featured} /> Destaque
            </label>
            <Button type="submit">Salvar produto</Button>
          </form>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Imagens</h2>
        {images.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Nenhuma imagem vinculada a este produto.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((img) => (
              <div key={img.id} className="overflow-hidden rounded-lg border border-neutral-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={publicImageUrl(img.storage_path)} alt={product.name} className="h-32 w-full object-cover" />
                <div className="flex items-center justify-between gap-2 p-2">
                  <span className="text-xs text-neutral-500">{img.approved ? "Aprovada" : "Aguardando aprovacao (Studio)"}</span>
                  {canWrite && (
                    <form action={deleteProductImageAction}>
                      <input type="hidden" name="id" value={img.id} />
                      <input type="hidden" name="product_id" value={product.id} />
                      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                        Remover
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {canWrite && (
          <form action={uploadProductImageAction} className="mt-4 flex flex-wrap items-end gap-2" encType="multipart/form-data">
            <input type="hidden" name="product_id" value={product.id} />
            <label className="flex flex-col gap-1 text-sm font-medium">
              Nova imagem (JPG, PNG ou WebP, ate 5 MB)
              <Input name="file" type="file" accept="image/*" required />
            </label>
            <Button type="submit">Enviar imagem</Button>
          </form>
        )}
        <p className="mt-3 text-xs text-neutral-500">
          Imagens enviadas entram como nao aprovadas e so aparecem no Menu publico depois da aprovacao no FOOD STUDIO
          (fases seguintes). Nunca apresente uma imagem gerada por IA como foto real do restaurante.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Grupos de adicionais vinculados</h2>
        {linked.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Nenhum grupo vinculado a este produto.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {linked.map((l) => {
              const group = addonGroups.find((g) => g.id === l.group_id);
              return (
                <li key={l.id} className="flex items-center gap-3 text-sm">
                  <span className="flex-1">{group?.name ?? l.group_id}</span>
                  {canWrite && (
                    <form action={unlinkAddonGroupAction}>
                      <input type="hidden" name="product_id" value={product.id} />
                      <input type="hidden" name="group_id" value={l.group_id} />
                      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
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
            <label className="flex flex-col gap-1 text-sm font-medium">
              Vincular grupo
              <Select name="group_id" required className="w-56" defaultValue={unlinkedGroups[0].id}>
                {unlinkedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit">Vincular</Button>
          </form>
        )}
        {addonGroups.length === 0 && (
          <p className="mt-2 text-sm text-neutral-600">
            Nenhum grupo de adicionais criado ainda. Crie grupos na pagina <Link href="/manager/addons" className="underline underline-offset-4">Adicionais</Link>.
          </p>
        )}
      </Card>
    </div>
  );
}
