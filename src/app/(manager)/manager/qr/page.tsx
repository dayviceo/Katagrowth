// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { getTenantPlanLimits } from "@/lib/manager/limits";
import { listQrCodes, listServiceAreas, listTables } from "@/modules/qr/service";
import { publicImageUrl } from "@/lib/manager/storage";
import { ImageUploadField } from "@/modules/branding/components/ImageUploadField";
import { menuUrl, resolvePublicOrigin, tableMenuUrl } from "@/modules/qr/url";
import { QrCard } from "@/modules/qr/components/QrCard";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createAreaAction,
  createTableAction,
  deleteAreaAction,
  deleteTableAction,
  registerMenuQrAction,
  removeAreaPhotoAction,
  removeTablePhotoAction,
  updateAreaAction,
  updateTableAction,
  uploadAreaPhotoAction,
  uploadTablePhotoAction,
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
  duplicate: "Já existe uma mesa com esse número.",
  limit: "Limite de mesas do seu plano atingido. Fale com a equipe da plataforma para subir de plano.",
  save: "Não foi possível salvar. Tente de novo.",
  area_invalid: "Dados da área inválidos. O nome tem até 60 caracteres.",
  area_duplicate: "Já existe uma área com esse nome.",
  file: "Escolha um arquivo de imagem para enviar.",
  filetype: "A foto precisa ser uma imagem (JPG, PNG ou WebP).",
  filesize: "A foto pode ter no máximo 5 MB.",
  upload:
    "Não foi possível enviar a foto agora. O cadastro foi salvo sem a foto — envie de novo pelo cartão.",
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
  // Areas (0022): sem a migration aplicada, a secao some com aviso e
  // mesas/QR seguem como antes.
  const areasResult = await listServiceAreas(client, manager.tenantId)
    .then((areas) => ({ areas, failed: false }))
    .catch(() => ({ areas: [] as Awaited<ReturnType<typeof listServiceAreas>>, failed: true }));
  const areas = areasResult.areas;
  const areaById = new Map(areas.map((a) => [a.id, a]));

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
        subtitle="Áreas do restaurante, mesas do salão e QR geral do cardápio no fim da página. Prontos para imprimir."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            Mesas: {tables.length} de {plan.limits.max_tables}
          </span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            Áreas: {areas.length}
          </span>
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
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
          Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente gerenciam mesas e QR Codes.
        </p>
      )}

      <Card className="kg-rise kg-rise-1">
        <h2 className="kg-section-title">Áreas de serviço ({areas.length})</h2>
        <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">
          Ambientes do restaurante — Salão Interno, Varanda, Deck, Área VIP. A foto real do
          local ajuda a equipe e o cliente a reconhecer onde a mesa fica. Mesa sem área
          continua valendo normalmente.
        </p>
        {areasResult.failed && (
          <p className="kg-alert-warn mt-3" role="status">
            Áreas indisponíveis agora. As mesas e os QR Codes abaixo continuam funcionando.
          </p>
        )}
        {!areasResult.failed && areas.length === 0 && (
          <div className="mt-3">
            <EmptyState>Nenhuma área cadastrada ainda. Crie a primeira abaixo — ex.: Varanda — e depois ligue cada mesa à sua área.</EmptyState>
          </div>
        )}
        {areas.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {areas.map((area) => {
              const areaTables = tables.filter((t) => t.area_id === area.id);
              return (
                <div key={area.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-3">
                  {area.photo_path ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={publicImageUrl(area.photo_path)} alt={`Foto da área ${area.name}`} loading="lazy" className="h-28 w-full rounded-xl object-cover" />
                  ) : (
                    <div aria-hidden="true" className="flex h-28 w-full items-center justify-center rounded-xl bg-[var(--kg-surface-2)] text-3xl font-extrabold text-[var(--kg-muted)]">
                      {area.name.trim().charAt(0).toUpperCase() || "Á"}
                    </div>
                  )}
                  <p className="break-words text-base font-bold text-[var(--kg-text)]">
                    {area.name}
                    <span className="mt-0.5 block text-sm font-medium text-[var(--kg-muted)]">
                      {areaTables.length} mesa(s){areaTables.length > 0 ? `: ${areaTables.map((t) => t.number).join(", ")}` : ""}
                    </span>
                  </p>
                  {canWrite && (
                    <div className="flex flex-col gap-2">
                      <form action={updateAreaAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="area_id" value={area.id} />
                        <label className="kg-label min-w-0 flex-1 basis-36">
                          Nome da área
                          <Input name="name" type="text" maxLength={60} defaultValue={area.name} className="w-full" required />
                        </label>
                        <label className="kg-label w-20">
                          Ordem
                          <Input name="sort_order" type="number" min={0} max={999} defaultValue={area.sort_order} className="w-full" />
                        </label>
                        <Button type="submit" variant="secondary" className="w-full sm:w-auto">Salvar</Button>
                      </form>
                      <form action={uploadAreaPhotoAction} encType="multipart/form-data" className="flex flex-col gap-2">
                        <input type="hidden" name="area_id" value={area.id} />
                        <p className="text-sm font-semibold text-[var(--kg-text)]">
                          {area.photo_path ? "Trocar foto da área" : "Foto real da área"} (JPG, PNG ou WebP, até 5 MB)
                        </p>
                        <ImageUploadField id={`area-photo-${area.id}`} ariaLabel={`Escolher foto da área ${area.name}`} />
                        <Button type="submit" variant="secondary" pendingLabel="Enviando…" className="w-full">Enviar foto</Button>
                      </form>
                      {area.photo_path && (
                        <form action={removeAreaPhotoAction}>
                          <input type="hidden" name="area_id" value={area.id} />
                          <Button type="submit" variant="secondary" className="w-full">Remover foto da área</Button>
                        </form>
                      )}
                      <form action={deleteAreaAction}>
                        <input type="hidden" name="area_id" value={area.id} />
                        <Button type="submit" variant="secondary" className="w-full">
                          Excluir área (mesas ficam sem área)
                        </Button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {canWrite && !areasResult.failed && (
          <form action={createAreaAction} encType="multipart/form-data" className="mt-6 flex flex-wrap items-end gap-3 border-t border-[var(--kg-border)] pt-4">
            <label className="kg-label min-w-0 flex-1 basis-48">
              Nova área
              <Input name="name" type="text" maxLength={60} placeholder="Ex.: Varanda" className="w-full" required />
            </label>
            <label className="kg-label w-20">
              Ordem
              <Input name="sort_order" type="number" min={0} max={999} defaultValue={0} className="w-full" />
            </label>
            <div className="flex w-full min-w-0 flex-col gap-1.5">
              <p className="text-sm font-semibold text-[var(--kg-text)]">Foto real da área (opcional, até 5 MB)</p>
              <ImageUploadField id="new-area-photo" ariaLabel="Escolher foto da nova área" required={false} />
            </div>
            <Button type="submit" pendingLabel="Criando…" className="w-full sm:w-auto">Criar área</Button>
          </form>
        )}
      </Card>

      <Card className="kg-rise kg-rise-2">
        <h2 className="kg-section-title">Mesas do salão ({tables.length})</h2>
        {!tablesAllowed && (
          <p className="kg-alert-warn mt-3" role="status">
            QR por mesa não está incluído no seu plano atual (limite de mesas: 0). O QR geral do cardápio abaixo
            continua disponível. Para mesas, fale com a equipe da plataforma sobre os planos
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
              const area = table.area_id ? areaById.get(table.area_id) : undefined;
              const thumbPath = table.photo_path ?? area?.photo_path ?? null;
              return (
                <div key={table.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] p-3">
                  <div className="relative">
                    {thumbPath ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={publicImageUrl(thumbPath)} alt={`Foto do local da mesa ${table.number}`} loading="lazy" className="h-24 w-full rounded-xl object-cover" />
                    ) : (
                      <div aria-hidden="true" className="flex h-24 w-full items-center justify-center rounded-xl bg-[var(--kg-surface-2)] text-2xl font-extrabold text-[var(--kg-muted)]">
                        Mesa {table.number}
                      </div>
                    )}
                    <span className="kg-badge absolute left-2.5 top-2.5 max-w-[calc(100%-1.25rem)] bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]">
                      {area ? area.name : "Sem área"}
                    </span>
                  </div>
                  <QrCard
                    title={`Mesa ${table.number}${table.label ? ` · ${table.label}` : ""}`}
                    url={url}
                    downloadName={`qr-mesa-${table.number}-${manager.tenant.slug}.svg`}
                  />
                  {canWrite && (
                    <div className="flex flex-col gap-2">
                      <form action={updateTableAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="table_id" value={table.id} />
                        <label className="kg-label w-24">
                          Número
                          <Input name="number" type="number" min={1} max={9999} defaultValue={table.number} className="w-full" required />
                        </label>
                        <label className="kg-label min-w-0 flex-1 basis-40">
                          Rótulo (opcional)
                          <Input name="label" type="text" maxLength={60} defaultValue={table.label ?? ""} placeholder="Ex.: perto da janela" className="w-full" />
                        </label>
                        {areasResult.failed ? (
                          <input type="hidden" name="area_id" value={table.area_id ?? ""} />
                        ) : (
                          <label className="kg-label min-w-0 flex-1 basis-40">
                            Área
                            <Select name="area_id" defaultValue={table.area_id ?? ""} className="w-full">
                              <option value="">Sem área</option>
                              {areas.map((a) => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                              ))}
                            </Select>
                          </label>
                        )}
                        <Button type="submit" variant="secondary" className="w-full sm:w-auto">Salvar</Button>
                      </form>
                      <form action={uploadTablePhotoAction} encType="multipart/form-data" className="flex flex-col gap-2">
                        <input type="hidden" name="table_id" value={table.id} />
                        <p className="text-sm font-semibold text-[var(--kg-text)]">
                          {table.photo_path ? "Trocar foto desta mesa" : "Foto própria desta mesa"} (opcional, até 5 MB)
                        </p>
                        <ImageUploadField id={`table-photo-${table.id}`} ariaLabel={`Escolher foto da mesa ${table.number}`} />
                        <Button type="submit" variant="secondary" pendingLabel="Enviando…" className="w-full">Enviar foto</Button>
                      </form>
                      {table.photo_path && (
                        <form action={removeTablePhotoAction}>
                          <input type="hidden" name="table_id" value={table.id} />
                          <Button type="submit" variant="secondary" className="w-full">Remover foto da mesa</Button>
                        </form>
                      )}
                      <form action={deleteTableAction}>
                        <input type="hidden" name="table_id" value={table.id} />
                        <Button type="submit" variant="secondary" className="w-full">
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
          <form action={createTableAction} encType="multipart/form-data" className="mt-6 flex flex-wrap items-end gap-3 border-t border-[var(--kg-border)] pt-4">
            <label className="kg-label min-w-0 flex-1 basis-32 sm:flex-none sm:basis-auto sm:w-36">
              Número da mesa
              <Input name="number" type="number" min={1} max={9999} placeholder="1" className="w-full" required />
            </label>
            <label className="kg-label min-w-0 flex-1 basis-48">
              Rótulo (opcional)
              <Input name="label" type="text" maxLength={60} placeholder="Ex.: perto da janela" className="w-full" />
            </label>
            <label className="kg-label min-w-0 flex-1 basis-48">
              Área
              <Select name="area_id" defaultValue="" className="w-full">
                <option value="">Sem área</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </label>
            <div className="flex w-full min-w-0 flex-col gap-1.5">
              <p className="text-sm font-semibold text-[var(--kg-text)]">Foto própria da mesa (opcional, até 5 MB)</p>
              <ImageUploadField id="new-table-photo" ariaLabel="Escolher foto da nova mesa" required={false} />
            </div>
            <Button type="submit" disabled={atLimit} pendingLabel="Criando…" className="w-full sm:w-auto">
              {atLimit ? "Limite de mesas atingido" : "Adicionar mesa e gerar QR"}
            </Button>
          </form>
        )}
      </Card>

      <Card className="kg-rise kg-rise-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="kg-section-title">QR geral do cardápio</h2>
          {menuQr ? <Badge tone="brand">Registrado na plataforma</Badge> : <Badge tone="amber">Ainda não registrado</Badge>}
        </div>
        <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">
          Aponta para o menu público do restaurante. Vale em qualquer plano — imprima para balcão, vitrine e delivery.
        </p>
        <div className="mx-auto mt-4 max-w-xs rounded-2xl border-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] p-3 sm:mx-0">
          <QrCard title={manager.tenant.name} url={generalUrl} downloadName={`qr-menu-${manager.tenant.slug}.svg`} />
        </div>
        {canWrite && !menuQr && (
          <form action={registerMenuQrAction} className="mt-4">
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">Registrar QR do menu</Button>
          </form>
        )}
      </Card>

    </div>
  );
}
