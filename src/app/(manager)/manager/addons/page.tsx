// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listAddonGroups, listAddonOptions } from "@/modules/catalog/service";
import { formatBRL } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AddonGroupForm } from "@/app/(manager)/manager/addons/AddonGroupForm";
import {
  createAddonOptionAction,
  deleteAddonGroupAction,
  deleteAddonOptionAction,
} from "@/app/(manager)/manager/addons/actions";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Nao foi possivel salvar. Confira os campos e tente de novo.",
  price: "Preco adicional invalido. Use o formato 2,50 (ou 0 para gratis).",
};

/**
 * FOOD MANAGER - Adicionais (Fase 4).
 * Grupos de adicionais e suas opcoes com preco extra. O vinculo com
 * produtos e feito na pagina de detalhe do produto.
 */
export default async function AddonsPage({
  searchParams,
}: {
  searchParams: { error?: string };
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
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;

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
          marca o que quer e o preco entra no pedido. Depois de criar o grupo, vincule ele ao
          produto em Cardapio &gt; produto &gt; Grupos de adicionais vinculados.
        </p>
        <p className="mt-2 text-sm text-neutral-700">
          <strong>Combo nao e adicional:</strong> combo e um produto com preco fechado. Crie a
          categoria &quot;Combos&quot; no Cardapio e um produto como &quot;Combo X-Burger + refrigerante&quot;
          pelo preco do conjunto.
        </p>
      </Card>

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
          return (
            <Card key={g.id}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {g.name} {g.is_required && <span className="text-xs text-neutral-500">(obrigatorio)</span>}
                  </p>
                  <p className="text-xs text-neutral-500">
                    Escolhas: min. {g.min_choices} · max. {g.max_choices} · {options.length} opcao(oes)
                  </p>
                </div>
                {canWrite && (
                  <form action={deleteAddonGroupAction}>
                    <input type="hidden" name="id" value={g.id} />
                    <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                      Remover grupo
                    </Button>
                  </form>
                )}
              </div>
              {options.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2">
                  {options.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 text-sm">
                      <span className="flex-1">
                        {o.name} · +{formatBRL(o.extra_price_cents)}
                        {!o.is_available && <span className="text-xs text-neutral-500"> (indisponivel)</span>}
                      </span>
                      {canWrite && (
                        <form action={deleteAddonOptionAction}>
                          <input type="hidden" name="id" value={o.id} />
                          <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                            Remover
                          </Button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && (
                <form action={createAddonOptionAction} className="mt-3 flex flex-wrap items-end gap-2 border-t border-neutral-100 pt-3">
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
                </form>
              )}
            </Card>
          );
        })
      )}

      {canWrite && (
        <Card>
          <h2 className="font-semibold">Novo grupo de adicionais</h2>
          <AddonGroupForm />
        </Card>
      )}
    </div>
  );
}
