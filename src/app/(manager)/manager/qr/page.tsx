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
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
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
 * origem pública configurada (NEXT_PUBLIC_SITE_URL) ou a origem da
 * requisicao — nunca o subdomínio katagrowth.com.br, que ainda não
 * resolve. Formato da URL de mesa documentado em modules/qr/url.ts.
 */

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Dados inválidos. O número da mesa vai de 1 a 9999 e o rótulo tem até 60 caracteres.",
  duplicate: "Ja existe uma mesa com esse número.",
  limit: "Limite de mesas do seu plano atingido. Fale com o operador da plataforma (DAYVI MASTER) para subir de plano.",
  save: "Não foi possível salvar. Tente de novo.",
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
    <div className={`${pageIdentityClass("print")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="print"
        title="QR Codes e mesas"
        subtitle="QR do cardápio para divulgar e QR por mesa para o salão. Baixe o SVG e imprima, ou copie o link."
      >
        <div className="flex flex-wrap gap-2">
          <span className="kg-chip border-slate-300 bg-slate-50 text-slate-800">
            Mesas: {tables.length} de {plan.limits.max_tables}
          </span>
          <span className="kg-chip border-ink-200 bg-white text-ink-600">
            Plano: {plan.planName ?? "Food Start (padrão)"}
          </span>
        </div>
      </IdentityHeader>

      {searchParams.saved === "1" && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">{ERROR_MESSAGES[searchParams.error] ?? ERROR_MESSAGES.save}</p>
      )}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">
          Seu cargo ({manager.role}) é somente leitura. Apenas o dono ou o gerente gerenciam mesas e QR Codes.
        </p>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">QR geral do cardápio</h2>
          {menuQr ? <Badge tone="brand">Registrado na plataforma</Badge> : <Badge tone="amber">Ainda não registrado</Badge>}
        </div>
        <p className="mt-1 text-sm text-ink-600">
          Aponta para o menu público do restaurante. Vale em qualquer plano — imprima para balcão, vitrine e delivery.
        </p>
        <div className="mt-4 max-w-xs rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3">
          <QrCard title={manager.tenant.name} url={generalUrl} downloadName={`qr-menu-${manager.tenant.slug}.svg`} />
        </div>
        {canWrite && !menuQr && (
          <form action={registerMenuQrAction} className="mt-4">
            <Button type="submit" variant="secondary">Registrar QR do menu</Button>
          </form>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Mesas do salão ({tables.length})</h2>
        {!tablesAllowed && (
          <p className="kg-alert-warn mt-3" role="status">
            QR por mesa não está incluído no seu plano atual (limite de mesas: 0). O QR geral do cardápio acima
            continua disponível. Para mesas, fale com o operador da plataforma (DAYVI MASTER) sobre os planos
            Grow e Pro.
          </p>
        )}
        {tablesAllowed && tables.length === 0 && (
          <div className="mt-3">
            <EmptyState>Nenhuma mesa cadastrada ainda. Cadastre a primeira abaixo e o QR dela é gerado na hora, pronto para imprimir e colar na mesa.</EmptyState>
          </div>
        )}

        {tables.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => {
              const qr = qrByTable.get(table.id);
              const url = qr
                ? tableMenuUrl(origin, manager.tenant.slug, table.number, qr.token)
                : generalUrl;
              return (
                <div key={table.id} className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3">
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
                          Número
                          <Input name="number" type="number" min={1} max={9999} defaultValue={table.number} className="w-24" required />
                        </label>
                        <label className="flex flex-1 flex-col gap-1 text-xs font-medium">
                          Rótulo (opcional)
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
          <form action={createTableAction} className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
            <label className="kg-label">
              Número da mesa
              <Input name="number" type="number" min={1} max={9999} placeholder="1" className="w-28" required />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
              Rótulo (opcional)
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
