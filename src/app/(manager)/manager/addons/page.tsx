// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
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
        subtitle="Extras que o cliente combina ao pedir."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{groups.length} grupo(s)</span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            Limite: {planInfo.limits.max_addon_groups} grupos
            {planInfo.planName ? ` (${planInfo.planName})` : " (plano a confirmar)"}
          </span>
        </div>
      </IdentityHeader>

      <details open={groups.length === 0} className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] shadow-soft">
        <summary className="flex min-h-12 cursor-pointer items-center px-5 py-3 text-base font-extrabold text-[var(--kg-text)]">Como funcionam os adicionais</summary>
        <div className="grid gap-4 px-5 pb-5 md:grid-cols-3">
      <div>
        <h2 className="text-lg font-bold text-[var(--kg-text)]">O que é um grupo de adicionais?</h2>
        <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">
          São as escolhas extras que o cliente faz ao pedir um produto. Exemplo: grupo
          &quot;Adicionais do lanche&quot; com opções Bacon +R$ 5,00 e Ovo +R$ 3,00 — o cliente
          marca o que quer e o preço entra no pedido. Tudo aqui é editável: errou o preço,
          abra &quot;Editar&quot; na opção e corrija, sem remover.
        </p>
      </div>
      <div>
        <h2 className="text-lg font-bold text-[var(--kg-text)]">Próximo passo depois de criar</h2>
        <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">
          Vincule o grupo a um produto em{" "}
          <Link href="/manager/catalog" className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
            Cardápio
          </Link>{" "}
          &gt; Editar produto &gt; Grupos de adicionais vinculados. Sem vínculo, o grupo não
          aparece para o cliente.
        </p>
      </div>
      <div>
        <h2 className="text-lg font-bold text-[var(--kg-text)]">Combo não é adicional</h2>
        <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">
          Combo é um produto com preço fechado. Crie a
          categoria &quot;Combos&quot; no Cardápio e um produto como &quot;Combo X-Burger + refrigerante&quot;
          pelo preço do conjunto.
        </p>
      </div>
        </div>
      </details>

      {searchParams.saved && !errorMessage && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente editam adicionais.</p>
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
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl kg-active text-xl font-extrabold shadow-soft">+</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 break-words text-lg font-extrabold tracking-tight text-[var(--kg-text)]">
                    {g.name}
                    {g.is_required && <Badge tone="amber">Obrigatório</Badge>}
                    <span className="kg-badge bg-[var(--kg-surface-2)] text-[var(--kg-text)]">{options.length} opção(ões)</span>
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--kg-muted)]">
                    Escolhas: mín. {g.min_choices} · máx. {g.max_choices}
                  </p>
                  {linked.length > 0 ? (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-[var(--kg-muted)]">
                      <span className="font-semibold">Vinculado a:</span>
                      {linked.map((name) => (
                        <span key={name} className="max-w-full break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-1 font-semibold text-[var(--kg-text)]">{name}</span>
                      ))}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--kg-status-new-fg)]">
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
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[var(--kg-text)]">
                    Editar grupo / remover
                  </summary>
                  <form
                    key={`${g.id}-${g.name}-${g.min_choices}-${g.max_choices}-${g.is_required}`}
                    action={updateAddonGroupAction}
                    className="mt-2 flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="id" value={g.id} />
                    <label className="kg-label min-w-0 flex-1 basis-56">
                      Nome do grupo
                      <Input name="name" required maxLength={80} defaultValue={g.name} className="w-full" />
                    </label>
                    <label className="kg-label w-28">
                      Mín. escolhas
                      <Input name="min_choices" type="number" min={0} max={50} defaultValue={g.min_choices} className="w-full" />
                    </label>
                    <label className="kg-label w-28">
                      Máx. escolhas
                      <Input name="max_choices" type="number" min={1} max={50} defaultValue={g.max_choices} className="w-full" />
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_required" defaultChecked={g.is_required} /> Obrigatório
                    </label>
                    <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                      Salvar grupo
                    </Button>
                  </form>
                  <form action={deleteAddonGroupAction} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={g.id} />
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--kg-text)]">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="confirm_delete" required /> confirmo a remoção do grupo
                    </label>
                    <Button type="submit" variant="secondary" className="w-full text-[var(--kg-status-late-fg)] sm:w-auto">
                      Remover grupo
                    </Button>
                  </form>
                </details>
              )}

              {options.length > 0 && (
                <ul className="mt-1 flex flex-col">
                  {options.map((o) => (
                    <li key={o.id} className="border-b border-[var(--kg-border)] py-3 text-base last:border-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="break-words font-semibold text-[var(--kg-text)]">{o.name}</span>
                        <span className="rounded-full kg-active px-3 py-1 text-sm font-extrabold tabular-nums">+{formatBRL(o.extra_price_cents)}</span>
                        {!o.is_available && <Badge>Indisponível</Badge>}
                      </span>
                      {canWrite && (
                        <details className="mt-1">
                          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[var(--kg-text)]">
                            Editar opção / remover
                          </summary>
                          <form
                            key={`${o.id}-${o.name}-${o.extra_price_cents}-${o.is_available}`}
                            action={updateAddonOptionAction}
                            className="mt-2 flex flex-wrap items-end gap-2"
                          >
                            <input type="hidden" name="id" value={o.id} />
                            <label className="kg-label min-w-0 flex-1 basis-48">
                              Nome
                              <Input name="name" required maxLength={80} defaultValue={o.name} className="w-full" />
                            </label>
                            <label className="kg-label w-32">
                              Preço extra (R$)
                              <Input
                                name="extra_price"
                                required
                                inputMode="decimal"
                                defaultValue={priceInputValue(o.extra_price_cents)}
                                className="w-full"
                              />
                            </label>
                            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_available" defaultChecked={o.is_available} /> Disponível
                            </label>
                            <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                              Salvar opção
                            </Button>
                          </form>
                          <form action={deleteAddonOptionAction} className="mt-2 flex flex-wrap items-center gap-2">
                            <input type="hidden" name="id" value={o.id} />
                            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--kg-text)]">
                              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="confirm_delete" required /> confirmo a remoção
                            </label>
                            <Button type="submit" variant="secondary" className="w-full text-[var(--kg-status-late-fg)] sm:w-auto">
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
                  className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--kg-border)] pt-3"
                >
                  <input type="hidden" name="group_id" value={g.id} />
                  <label className="kg-label min-w-0 flex-1 basis-48">
                    Nova opção
                    <Input name="name" required maxLength={80} placeholder="Ex.: Bacon" className="w-full" />
                  </label>
                  <label className="kg-label w-32">
                    Preço extra (R$)
                    <Input name="extra_price" required inputMode="decimal" placeholder="Ex.: 5,00" defaultValue="0,00" className="w-full" />
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="is_available" defaultChecked /> Disponível
                  </label>
                  <Button type="submit" variant="secondary" className="w-full sm:w-auto">
                    Adicionar opção
                  </Button>
                </ResettableForm>
              )}
            </Card>
          );
        })
      )}

      {canWrite && (
        <Card className="kg-rise kg-rise-3">
          <h2 className="kg-section-title">Novo grupo de adicionais</h2>
          <AddonGroupForm savedToken={searchParams.saved?.startsWith("grupo-") ? searchParams.saved : undefined} />
        </Card>
      )}
    </div>
  );
}
