// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listQrCodes, listTables } from "@/modules/qr/service";
import { menuUrl, resolvePublicOrigin, tableMenuUrl } from "@/modules/qr/url";
import { QrCard } from "@/modules/qr/components/QrCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createTableAction,
  deleteTableAction,
  registerMenuQrAction,
  updateTableAction,
} from "@/app/(manager)/manager/qr/actions";

/**
 * FOOD MANAGER - QR Codes e mesas (Fase 7).
 * QR geral do menu (qualquer plano) + QR por mesa (max_tables do
 * plano, D2 proposto: Start 0 / Grow 20 / Pro 100). A URL usa a
 * origem publica configurada (NEXT_PUBLIC_SITE_URL) ou a origem da
 * requisicao — nunca o subdominio katagrowth.com.br, que ainda nao
 * resolve. Formato da URL de mesa documentado em modules/qr/url.ts.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados invalidos. O numero da mesa vai de 1 a 9999 e o rotulo tem ate 60 caracteres.",
  duplicate: "Ja existe uma mesa com esse numero.",
  limit: "Limite de mesas do seu plano atingido. Fale com o operador da plataforma (DAYVI MASTER) para subir de plano.",
  save: "Nao foi possivel salvar. Tente de novo.",
};

export default async function QrPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const [tables, qrCodes, plan] = await Promise.all([
    listTables(client, manager.tenantId),
    listQrCodes(client, manager.tenantId),
    getTenantPlanLimits(client, manager.tenant),
  ]);

  const headerList = headers();
  const origin = resolvePublicOrigin(
    process.env.NEXT_PUBLIC_SITE_URL,
    headerList.get("host"),
    headerList.get("x-forwarded-proto"),
  );
  const generalUrl = menuUrl(origin, manager.tenant.slug);
  const menuQr = qrCodes.find((q) => q.destination === "menu") ?? null;
  const qrByTable = new Map(
    qrCodes.filter((q) => q.destination === "table" && q.table_id).map((q) => [q.table_id as string, q]),
  );
  const tablesAllowed = plan.limits.max_tables > 0;
  const atLimit = tables.length >= plan.limits.max_tables;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">QR Codes e mesas</h1>
        <p className="mt-1 text-sm text-neutral-600">
          QR do cardapio para divulgar e QR por mesa para o salao. Baixe o SVG e imprima, ou copie o link.
        </p>
        <p className="mt-1 text-sm text-neutral-600">
          Plano atual: {plan.planName ?? "Food Start (padrao)"} · Mesas: {tables.length} de {plan.limits.max_tables}
        </p>
      </div>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Salvo.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{ERROR_MESSAGES[searchParams.error] ?? ERROR_MESSAGES.save}</p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente gerenciam mesas e QR Codes.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">QR geral do cardapio</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Aponta para o menu publico do restaurante. Vale em qualquer plano.
          {menuQr ? " Registrado na plataforma." : " Ainda nao registrado na plataforma."}
        </p>
        <div className="mt-4 max-w-xs">
          <QrCard title={manager.tenant.name} url={generalUrl} downloadName={`qr-menu-${manager.tenant.slug}.svg`} />
        </div>
        {canWrite && !menuQr && (
          <form action={registerMenuQrAction} className="mt-4">
            <Button type="submit" variant="secondary">Registrar QR do menu</Button>
          </form>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Mesas do salao ({tables.length})</h2>
        {!tablesAllowed && (
          <p className="mt-2 text-sm text-neutral-600">
            QR por mesa nao esta incluido no seu plano atual (limite de mesas: 0). O QR geral do cardapio acima
            continua disponivel. Para mesas, fale com o operador da plataforma (DAYVI MASTER) sobre os planos
            Grow e Pro.
          </p>
        )}
        {tablesAllowed && tables.length === 0 && (
          <p className="mt-2 text-sm text-neutral-600">
            Nenhuma mesa cadastrada ainda. Cadastre a primeira abaixo e o QR dela e gerado na hora.
          </p>
        )}

        {tables.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => {
              const qr = qrByTable.get(table.id);
              const url = qr
                ? tableMenuUrl(origin, manager.tenant.slug, table.number, qr.token)
                : generalUrl;
              return (
                <div key={table.id} className="flex flex-col gap-3">
                  <QrCard
                    title={`Mesa ${table.number}${table.label ? ` · ${table.label}` : ""}`}
                    url={url}
                    downloadName={`qr-mesa-${table.number}-${manager.tenant.slug}.svg`}
                  />
                  {canWrite && (
                    <div className="flex flex-col gap-2">
                      <form action={updateTableAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="table_id" value={table.id} />
                        <label className="flex flex-col gap-1 text-xs font-medium">
                          Numero
                          <Input name="number" type="number" min={1} max={9999} defaultValue={table.number} className="w-24" required />
                        </label>
                        <label className="flex flex-1 flex-col gap-1 text-xs font-medium">
                          Rotulo (opcional)
                          <Input name="label" type="text" maxLength={60} defaultValue={table.label ?? ""} placeholder="Ex.: Varanda" />
                        </label>
                        <Button type="submit" variant="secondary" className="px-3 py-1.5 text-xs">Salvar</Button>
                      </form>
                      <form action={deleteTableAction}>
                        <input type="hidden" name="table_id" value={table.id} />
                        <Button type="submit" variant="secondary" className="px-3 py-1.5 text-xs">
                          Excluir mesa {table.number}
                        </Button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {canWrite && tablesAllowed && (
          <form action={createTableAction} className="mt-6 flex flex-wrap items-end gap-3 border-t border-neutral-100 pt-4">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Numero da mesa
              <Input name="number" type="number" min={1} max={9999} placeholder="1" className="w-28" required />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
              Rotulo (opcional)
              <Input name="label" type="text" maxLength={60} placeholder="Ex.: Varanda, Balcao" />
            </label>
            <Button type="submit" disabled={atLimit}>
              {atLimit ? "Limite de mesas atingido" : "Adicionar mesa e gerar QR"}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
