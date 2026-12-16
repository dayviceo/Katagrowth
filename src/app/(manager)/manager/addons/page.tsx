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
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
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
 * Grupos e opções sao editaveis na própria tela (nome, preço,
 * disponibilidade, min/max) sem remover e recriar. O vínculo com
 * produtos e feito na página de detalhe do produto; aqui a tela
 * mostra onde cada grupo já esta vinculado e o próximo passo.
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
    /* sem vinculos exibidos; edição continua funcionando */
  }
  const errorMessage = searchParams.error ? decodeURIComponent(searchParams.error) : null;

  return (
    <div className={`${pageIdentityClass("extras")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="extras"
        title="Adicionais"
        subtitle="Grupos de extras que o cliente combina ao pedir: Bacon, ovo, molho extra — cada opção com seu preço."
      >
        <div className="flex flex-wrap gap-2">
          <span className="kg-chip border-pink-200 bg-pink-50 text-pink-800">{groups.length} grupo(s)</span>
          <span className="kg-chip border-ink-200 bg-white text-ink-600">
            Limite: {planInfo.limits.max_addon_groups} grupos
            {planInfo.planName ? ` (${planInfo.planName})` : " (plano a confirmar)"}
          </span>
        </div>
      </IdentityHeader>

      <div className="grid gap-3 md:grid-cols-3">
      <Card className="border-pink-100 bg-pink-50/60">
        <h2 className="font-bold text-pink-900">O que é um grupo de adicionais?</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-700">
          São as escolhas extras que o cliente faz ao pedir um produto. Exemplo: grupo
          &quot;Adicionais do lanche&quot; com opções Bacon +R$ 5,00 e Ovo +R$ 3,00 — o cliente
          marca o que quer e o preço entra no pedido. Tudo aqui é editável: errou o preço,
          abra &quot;Editar&quot; na opção e corrija, sem remover.
        </p>
      </Card>
      <Card className="border-pink-100 bg-white">
        <h2 className="font-bold text-pink-900">Próximo passo depois de criar</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-700">
          Vincule o grupo a um produto em{" "}
          <Link href="/manager/catalog" className="font-medium underline">
            Cardápio
          </Link>{" "}
          &gt; Editar produto &gt; Grupos de adicionais vinculados. Sem vínculo, o grupo não
          aparece para o cliente.
        </p>
      </Card>
      <Card className="border-pink-100 bg-white">
        <h2 className="font-bold text-pink-900">Combo não é adicional</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-700">
          Combo é um produto com preço fechado. Crie a
          categoria &quot;Combos&quot; no Cardápio e um produto como &quot;Combo X-Burger + refrigerante&quot;
          pelo preço do conjunto.
        </p>
      </Card>
      </div>

      {searchParams.saved && !errorMessage && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({manager.role}) é somente leitura. Apenas o dono ou o gerente editam adicionais.</p>
      )}

      {groups.length === 0 ? (
        <EmptyState>Nenhum grupo de adicionais ainda. Crie o primeiro abaixo — por exemplo, &quot;Adicionais do lanche&quot; com Bacon e Ovo.</EmptyState>
      ) : (
        groups.map((g) => {
          const options = optionsByGroup.get(g.id) ?? [];
          const linked = linkedNamesByGroup.get(g.id) ?? [];
          return (
            <Card key={g.id}>
              <div className="flex min-w-0 items-start gap-3">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-600 text-xl font-extrabold text-white shadow-soft">+</span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-lg font-extrabold tracking-tight text-ink-950">
                    {g.name}
                    {g.is_required && <Badge tone="amber">Obrigatório</Badge>}
                    <span className="kg-badge bg-pink-100 text-pink-800">{options.length} opção(ões)</span>
                  </p>
                  <p className="mt-1 text-xs font-semibold text-ink-500">
                    Escolhas: mín. {g.min_choices} · máx. {g.max_choices}
                  </p>
                  {linked.length > 0 ? (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
                      <span className="font-semibold">Vinculado a:</span>
                      {linked.map((name) => (
                        <span key={name} className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 font-medium text-pink-900">{name}</span>
                      ))}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs font-medium text-amber-800">
                      Ainda não vinculado a nenhum produto —{" "}
                      <Link href="/manager/catalog" className="font-bold underline underline-offset-2">
                        vincular em Cardápio &gt; Editar produto
                      </Link>
                    </p>
                  )}
                </div>
              </div>

              {canWrite && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-ink-600">
                    Editar grupo / remover
                  </summary>
                  <form
                    key={`${g.id}-${g.name}-${g.min_choices}-${g.max_choices}-${g.is_required}`}
                    action={updateAddonGroupAction}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="id" value={g.id} />
                    <label className="kg-label">
                      Nome do grupo
                      <Input name="name" required maxLength={80} defaultValue={g.name} className="w-56" />
                    </label>
                    <label className="kg-label">
                      Min. escolhas
                      <Input name="min_choices" type="number" min={0} max={50} defaultValue={g.min_choices} className="w-20" />
                    </label>
                    <label className="kg-label">
                      Max. escolhas
                      <Input name="max_choices" type="number" min={1} max={50} defaultValue={g.max_choices} className="w-20" />
                    </label>
                    <label className="flex items-center gap-1 text-sm">
                      <input type="checkbox" name="is_required" defaultChecked={g.is_required} /> Obrigatório
                    </label>
                    <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                      Salvar grupo
                    </Button>
                  </form>
                  <form action={deleteAddonGroupAction} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={g.id} />
                    <label className="flex items-center gap-1 text-xs text-ink-600">
                      <input type="checkbox" name="confirm_delete" required /> confirmo a remoção do grupo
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
                    <li key={o.id} className="rounded-2xl border border-pink-100 bg-pink-50/40 px-3.5 py-2.5 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink-900">{o.name}</span>
                        <span className="rounded-full bg-pink-600 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">+{formatBRL(o.extra_price_cents)}</span>
                        {!o.is_available && <Badge>Indisponível</Badge>}
                      </span>
                      {canWrite && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs font-medium text-ink-600">
                            Editar opção / remover
                          </summary>
                          <form
                            key={`${o.id}-${o.name}-${o.extra_price_cents}-${o.is_available}`}
                            action={updateAddonOptionAction}
                            className="mt-2 flex flex-wrap items-end gap-2"
                          >
                            <input type="hidden" name="id" value={o.id} />
                            <label className="kg-label">
                              Nome
                              <Input name="name" required maxLength={80} defaultValue={o.name} className="w-48" />
                            </label>
                            <label className="kg-label">
                              Preço extra (R$)
                              <Input
                                name="extra_price"
                                required
                                inputMode="decimal"
                                defaultValue={priceInputValue(o.extra_price_cents)}
                                className="w-24"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-sm">
                              <input type="checkbox" name="is_available" defaultChecked={o.is_available} /> Disponível
                            </label>
                            <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                              Salvar opção
                            </Button>
                          </form>
                          <form action={deleteAddonOptionAction} className="mt-2 flex flex-wrap items-center gap-2">
                            <input type="hidden" name="id" value={o.id} />
                            <label className="flex items-center gap-1 text-xs text-ink-600">
                              <input type="checkbox" name="confirm_delete" required /> confirmo a remoção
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
                  className="mt-3 flex flex-wrap items-end gap-2 border-t border-ink-50 pt-3"
                >
                  <input type="hidden" name="group_id" value={g.id} />
                  <label className="kg-label">
                    Nova opção
                    <Input name="name" required maxLength={80} placeholder="Ex.: Bacon" className="w-48" />
                  </label>
                  <label className="kg-label">
                    Preço extra (R$)
                    <Input name="extra_price" required inputMode="decimal" placeholder="Ex.: 5,00" defaultValue="0,00" className="w-24" />
                  </label>
                  <label className="flex items-center gap-1 text-sm">
                    <input type="checkbox" name="is_available" defaultChecked /> Disponível
                  </label>
                  <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                    Adicionar opção
                  </Button>
                </ResettableForm>
              )}
            </Card>
          );
        })
      )}

      {canWrite && (
        <Card className="border-l-4 border-l-pink-600">
          <h2 className="kg-section-title">Novo grupo de adicionais</h2>
          <AddonGroupForm savedToken={searchParams.saved?.startsWith("grupo-") ? searchParams.saved : undefined} />
        </Card>
      )}
    </div>
  );
}
