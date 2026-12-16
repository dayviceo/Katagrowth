// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { WEEKDAYS, WEEKDAY_LABELS } from "@/modules/branding/schemas";
import { getTenantSettings } from "@/modules/branding/service";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveOperationSettingsAction, saveOrderSettingsAction, saveSettingsAction } from "@/app/(manager)/manager/settings/actions";
import { getOperationSettings } from "@/modules/team/service";
import { parseOrderSettings } from "@/modules/orders/pricing";

/**
 * FOOD MANAGER - Configuracoes (Fase 4).
 * Horarios de funcionamento, contatos e links externos — colunas reais
 * de tenant_settings (0004): opening_hours, external_links, contacts
 * (todos jsonb). menu_options nao e editado aqui e e preservado.
 */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const settings = await getTenantSettings(client, manager.tenantId);
  const hours = (settings?.opening_hours ?? {}) as Record<string, { open: string; close: string }>;
  const contacts = (settings?.contacts ?? {}) as Record<string, string>;
  const links = (settings?.external_links ?? {}) as Record<string, string>;
  const orderSettings = parseOrderSettings(settings?.menu_options);
  const operationSettings = await getOperationSettings(client, manager.tenantId).catch(() => null);
  const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Configuracoes</h1>
        <p className="mt-1 text-sm text-neutral-600">Horarios, contatos e links externos do restaurante.</p>
      </div>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Configuracoes salvas.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">
            {searchParams.error === "invalid"
              ? "Horario invalido. Use o formato HH:MM (ex.: 09:00) ou deixe os dois campos vazios para o dia fechado."
              : "Nao foi possivel salvar. Tente de novo."}
          </p>
        </Card>
      )}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Seu cargo ({manager.role}) e somente leitura. Apenas o dono ou o gerente editam as configuracoes.</p>
        </Card>
      )}

      <Card>
        <form action={saveSettingsAction} className="flex flex-col gap-6">
          <fieldset>
            <legend className="font-semibold">Horarios de funcionamento</legend>
            <p className="mt-1 text-xs text-neutral-500">Deixe abertura e fechamento vazios nos dias em que o restaurante fecha.</p>
            <div className="mt-3 flex flex-col gap-2">
              {WEEKDAYS.map((day) => (
                <div key={day} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="w-20 font-medium">{WEEKDAY_LABELS[day]}</span>
                  <label className="flex items-center gap-1 text-xs">
                    Abre
                    <Input
                      name={`hours_${day}_open`}
                      placeholder="09:00"
                      defaultValue={hours[day]?.open ?? ""}
                      disabled={!canWrite}
                      className="w-24"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-xs">
                    Fecha
                    <Input
                      name={`hours_${day}_close`}
                      placeholder="18:00"
                      defaultValue={hours[day]?.close ?? ""}
                      disabled={!canWrite}
                      className="w-24"
                    />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-semibold">Contatos</legend>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm font-medium">
                WhatsApp
                <Input name="whatsapp" defaultValue={contacts.whatsapp ?? ""} disabled={!canWrite} placeholder="(47) 99999-0000" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Instagram
                <Input name="instagram" defaultValue={contacts.instagram ?? ""} disabled={!canWrite} placeholder="@restaurante" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Endereco
                <Input name="address" defaultValue={contacts.address ?? ""} disabled={!canWrite} placeholder="Rua, numero, bairro, cidade" />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-semibold">Links externos</legend>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Link de delivery
                <Input name="delivery_url" defaultValue={links.delivery_url ?? ""} disabled={!canWrite} placeholder="https://..." />
              </label>
            </div>
          </fieldset>

          {canWrite && <Button type="submit" className="self-start">Salvar configuracoes</Button>}
        </form>
      </Card>

      <Card>
        <form action={saveOrderSettingsAction} className="flex flex-col gap-4">
          <fieldset>
            <legend className="font-semibold">Pedidos (delivery, retirada e mesa)</legend>
            <p className="mt-1 text-xs text-neutral-500">
              Vale para o cardapio publico na hora. Pagamento e apenas registrado (Pix, dinheiro ou cartao direto
              com o cliente) — nenhuma cobranca online.
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="accepting" defaultChecked={orderSettings.accepting} disabled={!canWrite} />
                Aceitar pedidos pelo cardapio
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Taxa de entrega (R$)
                <Input name="delivery_fee" defaultValue={centsToInput(orderSettings.deliveryFeeCents)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Pedido minimo (R$)
                <Input name="min_order" defaultValue={centsToInput(orderSettings.minOrderCents)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Tempo estimado (minutos, opcional)
                <Input name="eta_minutes" defaultValue={orderSettings.etaMinutes ?? ""} disabled={!canWrite} placeholder="Ex.: 40" inputMode="numeric" />
              </label>
            </div>
          </fieldset>
          {canWrite && <Button type="submit" className="self-start">Salvar pedidos</Button>}
        </form>
      </Card>

      <Card>
        <form action={saveOperationSettingsAction} className="flex flex-col gap-4">
          <fieldset>
            <legend className="font-semibold">Operacao da equipe (garcom, cozinha, entregador)</legend>
            <p className="mt-1 text-xs text-neutral-500">
              Quando um pedido fica pronto, o sistema chama automaticamente um garcom (mesa) ou entregador
              (delivery) disponivel, na fila justa: quem tem menos entregas e esta ha mais tempo sem receber.
              Retirada avisa o cliente para pegar no balcao.
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  name="auto_assign"
                  defaultChecked={operationSettings?.autoAssign ?? true}
                  disabled={!canWrite}
                />
                Atribuicao automatica ao ficar pronto
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Fluxo da cozinha
                <select
                  name="kitchen_flow"
                  defaultValue={operationSettings?.kitchenFlow ?? "manual"}
                  disabled={!canWrite}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="manual">Manual: aceitar, depois preparando, depois pronto</option>
                  <option value="auto">Automatico: aceitar ja entra preparando</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Entregas simultaneas por pessoa
                <select
                  name="max_simultaneous"
                  defaultValue={operationSettings?.maxSimultaneous ?? 1}
                  disabled={!canWrite}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="1">1 por vez (so recebe outra depois de entregar)</option>
                  <option value="2">Ate 2 (pode levar dois pedidos juntos)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Tempo para aceitar a atribuicao (segundos)
                <Input
                  name="accept_timeout_seconds"
                  type="number"
                  min={15}
                  max={600}
                  defaultValue={operationSettings?.acceptTimeoutSeconds ?? 60}
                  disabled={!canWrite}
                />
                <span className="text-xs font-normal text-neutral-500">
                  O alerta apita em tela cheia ate aceitar/recusar; vencendo, o pedido vai para o
                  proximo disponivel.
                </span>
              </label>
            </div>
          </fieldset>
          {canWrite && <Button type="submit" className="self-start">Salvar operacao</Button>}
        </form>
      </Card>
    </div>
  );
}
