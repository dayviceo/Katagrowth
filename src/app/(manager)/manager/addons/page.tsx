// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import {
  listAddonGroupLinks,
  listAddonGroups,
  listAddonOptions,
  listProducts,
} from "@/modules/catalog/service";
import { formatBRL } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResettableForm } from "@/components/ui/resettable-form";
import { AddonGroupForm } from "@/app/(manager)/manager/addons/AddonGroupForm";
import {
  createAddonOptionAction,
  deleteAddonGroupAction,
  deleteAddonOptionAction,
  updateAddonGroupAction,
  updateAddonOptionAction,
} from "@/app/(manager)/manager/addons/actions";

function priceInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * FOOD MANAGER - Adicionais (Fase 4 + editabilidade 2026-12-15).
 * Grupos e opcoes sao editaveis na propria tela (nome, preco,
 * disponibilidade, min/max) sem remover e recriar. O vinculo com
 * produtos e feito na pagina de detalhe do produto; aqui a tela
 * mostra onde cada grupo ja esta vinculado e o proximo passo.
 */
export default async function AddonsPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [planInfo, groups] = await Promise.all([
    getTenantPlanLimits(client, manager.tenant),
    listAddonGroups(client, manager.tenantId),
  ]);
  const optionsByGroup = new Map<string, Awaited<ReturnType<typeof listAddonOptions>>>();
  for (const g of groups) {
    optionsByGroup.set(g.id, await listAddonOptions(client, manager.tenantId, g.id));
  }
  // Vinculos grupo -> produtos (defensivo: se falhar, a tela continua).
  const linkedNamesByGroup = new Map<string, string[]>();
  try {
    const [links, products] = await Promise.all([
      listAddonGroupLinks(client, manager.tenantId),
      listProducts(client, manager.tenantId),
    ]);
    const productName = new Map(products.map((p) => [p.id, p.name]));
    for (const link of links) {
      const name = productName.get(link.product_id);
      if (!name) continue;
      const list = linkedNamesByGroup.get(link.group_id) ?? [];
      list.push(name);
      linkedNamesByGroup.set(link.group_id, list);
    }
  } catch {
    /* sem vinculos exibidos; edicao continua funcionando */
  }
  const errorMessage = searchParams.error ? decodeURIComponent(searchParams.error) : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Adicionais</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {groups.length} grupos · limite do plano: {planInfo.limits.max_addon_groups} grupos
          {planInfo.planName ? ` (${planInfo.planName})` : " (plano a confirmar)"}
        </p>
      </div>

      <Card className="border-green-200 bg-green-50">
        <h2 className="font-semibold">O que e um grupo de adicionais?</h2>
        <p className="mt-1 text-sm text-neutral-700">
          Sao as escolhas extras que o cliente faz ao pedir um produto. Exemplo: grupo
          &quot;Adicionais do lanche&quot; com opcoes Bacon +R$ 5,00 e Ovo +R$ 3,00 — o cliente
          marca o que quer e o preco entra no pedido. Tudo aqui e editavel: errou o preco,
          abra &quot;Editar&quot; na opcao e corrija, sem remover.
        </p>
        <p className="mt-2 text-sm text-neutral-700">
          <strong>Proximo passo depois de criar:</strong> vincule o grupo a um produto em{" "}
          <Link href="/manager/catalog" className="font-medium underline">
            Cardapio
          </Link>{" "}
          &gt; Editar produto &gt; Grupos de adicionais vinculados. Sem vinculo, o grupo nao
          aparece para o cliente.
        </p>
        <p className="mt-2 text-sm text-neutral-700">
          <strong>Combo nao e adicional:</strong> combo e um produto com preco fechado. Crie a
          categoria &quot;Combos&quot; no Cardapio e um produto como &quot;Combo X-Burger + refrigerante&quot;
          pelo preco do conjunto.
        </p>
      </Card>

      {searchParams.saved && !errorMessage && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Salvo.</p>
        </Card>
      )}
      {errorMessage && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente editam adicionais.</p>
        </Card>
      )}

      {groups.length === 0 ? (
        <Card>
          <p className="text-sm text-neutral-600">Nenhum grupo de adicionais ainda. Crie o primeiro abaixo.</p>
        </Card>
      ) : (
        groups.map((g) => {
          const options = optionsByGroup.get(g.id) ?? [];
          const linked = linkedNamesByGroup.get(g.id) ?? [];
          return (
            <Card key={g.id}>
              <div className="min-w-0">
                <p className="font-medium">
                  {g.name} {g.is_required && <span className="text-xs text-neutral-500">(obrigatorio)</span>}
                </p>
                <p className="text-xs text-neutral-500">
                  Escolhas: min. {g.min_choices} · max. {g.max_choices} · {options.length} opcao(oes)
                </p>
                <p className="mt-1 text-xs text-neutral-600">
                  {linked.length > 0 ? (
                    <>Vinculado a: {linked.join(", ")}</>
                  ) : (
                    <>
                      Ainda nao vinculado a nenhum produto —{" "}
                      <Link href="/manager/catalog" className="font-medium underline">
                        vincular em Cardapio &gt; Editar produto
                      </Link>
                    </>
                  )}
                </p>
              </div>

              {canWrite && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-neutral-600">
                    Editar grupo / remover
                  </summary>
                  <form
                    key={`${g.id}-${g.name}-${g.min_choices}-${g.max_choices}-${g.is_required}`}
                    action={updateAddonGroupAction}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="id" value={g.id} />
                    <label className="flex flex-col gap-1 text-sm font-medium">
                      Nome do grupo
                      <Input name="name" required maxLength={80} defaultValue={g.name} className="w-56" />
                    </label>
                    <label className="flex flex-col gap-1 text-sm font-medium">
                      Min. escolhas
                      <Input name="min_choices" type="number" min={0} max={50} defaultValue={g.min_choices} className="w-20" />
                    </label>
                    <label className="flex flex-col gap-1 text-sm font-medium">
                      Max. escolhas
                      <Input name="max_choices" type="number" min={1} max={50} defaultValue={g.max_choices} className="w-20" />
                    </label>
                    <label className="flex items-center gap-1 text-sm">
                      <input type="checkbox" name="is_required" defaultChecked={g.is_required} /> Obrigatorio
                    </label>
                    <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                      Salvar grupo
                    </Button>
                  </form>
                  <form action={deleteAddonGroupAction} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={g.id} />
                    <label className="flex items-center gap-1 text-xs text-neutral-600">
                      <input type="checkbox" name="confirm_delete" required /> confirmo a remocao do grupo
                    </label>
                    <Button type="submit" variant="secondary" className="px-3 py-1 text-xs text-red-700">
                      Remover grupo
                    </Button>
                  </form>
                </details>
              )}

              {options.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2">
                  {options.map((o) => (
                    <li key={o.id} className="border-t border-neutral-100 pt-2 text-sm first:border-0 first:pt-0">
                      <span>
                        {o.name} · +{formatBRL(o.extra_price_cents)}
                        {!o.is_available && <span className="text-xs text-neutral-500"> (indisponivel)</span>}
                      </span>
                      {canWrite && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs font-medium text-neutral-600">
                            Editar opcao / remover
                          </summary>
                          <form
                            key={`${o.id}-${o.name}-${o.extra_price_cents}-${o.is_available}`}
                            action={updateAddonOptionAction}
                            className="mt-2 flex flex-wrap items-end gap-2"
                          >
                            <input type="hidden" name="id" value={o.id} />
                            <label className="flex flex-col gap-1 text-sm font-medium">
                              Nome
                              <Input name="name" required maxLength={80} defaultValue={o.name} className="w-48" />
                            </label>
                            <label className="flex flex-col gap-1 text-sm font-medium">
                              Preco extra (R$)
                              <Input
                                name="extra_price"
                                required
                                inputMode="decimal"
                                defaultValue={priceInputValue(o.extra_price_cents)}
                                className="w-24"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-sm">
                              <input type="checkbox" name="is_available" defaultChecked={o.is_available} /> Disponivel
                            </label>
                            <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                              Salvar opcao
                            </Button>
                          </form>
                          <form action={deleteAddonOptionAction} className="mt-2 flex flex-wrap items-center gap-2">
                            <input type="hidden" name="id" value={o.id} />
                            <label className="flex items-center gap-1 text-xs text-neutral-600">
                              <input type="checkbox" name="confirm_delete" required /> confirmo a remocao
                            </label>
                            <Button type="submit" variant="secondary" className="px-3 py-1 text-xs text-red-700">
                              Remover
                            </Button>
                          </form>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && (
                <ResettableForm
                  action={createAddonOptionAction}
                  savedToken={searchParams.saved?.startsWith(`${g.id}-`) ? searchParams.saved : undefined}
                  className="mt-3 flex flex-wrap items-end gap-2 border-t border-neutral-100 pt-3"
                >
                  <input type="hidden" name="group_id" value={g.id} />
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Nova opcao
                    <Input name="name" required maxLength={80} placeholder="Ex.: Bacon" className="w-48" />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Preco extra (R$)
                    <Input name="extra_price" required inputMode="decimal" placeholder="Ex.: 5,00" defaultValue="0,00" className="w-24" />
                  </label>
                  <label className="flex items-center gap-1 text-sm">
                    <input type="checkbox" name="is_available" defaultChecked /> Disponivel
                  </label>
                  <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                    Adicionar opcao
                  </Button>
                </ResettableForm>
              )}
            </Card>
          );
        })
      )}

      {canWrite && (
        <Card>
          <h2 className="font-semibold">Novo grupo de adicionais</h2>
          <AddonGroupForm savedToken={searchParams.saved?.startsWith("grupo-") ? searchParams.saved : undefined} />
        </Card>
      )}
    </div>
  );
}
