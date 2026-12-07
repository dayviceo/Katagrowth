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
import {
  createAddonGroupAction,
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
                    <Input name="name" required maxLength={80} placeholder="Ex.: Queijo extra" className="w-48" />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Preco extra (R$)
                    <Input name="extra_price" required inputMode="decimal" placeholder="0,00" defaultValue="0,00" className="w-24" />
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
          <form action={createAddonGroupAction} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Nome
              <Input name="name" required maxLength={80} placeholder="Ex.: Adicionais" className="w-56" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Min. escolhas
              <Input name="min_choices" type="number" min={0} defaultValue={0} className="w-20" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Max. escolhas
              <Input name="max_choices" type="number" min={1} defaultValue={1} className="w-20" />
            </label>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="is_required" /> Obrigatorio
            </label>
            <Button type="submit">Criar grupo</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
