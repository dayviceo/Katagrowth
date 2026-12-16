// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { WEEKDAYS, WEEKDAY_LABELS } from "@/modules/branding/schemas";
import { getTenantSettings } from "@/modules/branding/service";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveOperationSettingsAction, saveOrderSettingsAction, saveSettingsAction } from "@/app/(manager)/manager/settings/actions";
import { getOperationSettings } from "@/modules/team/service";
import { parseOrderSettings } from "@/modules/orders/pricing";

/**
 * FOOD MANAGER - Configurações (Fase 4).
 * Horários de funcionamento, contatos e links externos — colunas reais
 * de tenant_settings (0004): opening_hours, external_links, contacts
 * (todos jsonb). menu_options não e editado aqui e e preservado.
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
    <div className={`${pageIdentityClass("settings")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="settings"
        title="Configurações"
        subtitle="Horários, contatos, links e regras de pedido e operação — cada grupo salva separado, sem mexer nos outros."
      >
        <span className="kg-chip max-w-full border-ink-200 bg-white text-ink-800">{manager.tenant.name}</span>
      </IdentityHeader>

      {searchParams.saved === "1" && <p className="kg-alert-ok" role="status">Configurações salvas.</p>}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">
          {searchParams.error === "invalid"
            ? "Horário inválido. Use o formato HH:MM (ex.: 09:00) ou deixe os dois campos vazios para o dia fechado."
            : "Não foi possível salvar. Tente de novo."}
        </p>
      )}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({manager.role}) é somente leitura. Apenas o dono ou o gerente editam as configurações.</p>
      )}

      <Card>
        <form action={saveSettingsAction} className="flex flex-col gap-5">
          <fieldset className="rounded-2xl border border-ink-200 bg-cream-100 p-4 sm:p-5">
            <legend className="kg-section-title px-1">Horários de funcionamento</legend>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">Deixe abertura e fechamento vazios nos dias em que o restaurante fecha.</p>
            <div className="mt-3 flex flex-col gap-2">
              {WEEKDAYS.map((day) => (
                <div key={day} className="flex flex-wrap items-center gap-2 rounded-2xl border border-ink-200 bg-white px-3.5 py-2.5 text-base shadow-soft">
                  <span className="w-full font-bold text-ink-950 min-[480px]:w-28">{WEEKDAY_LABELS[day]}</span>
                  <label className="flex min-w-0 flex-1 basis-32 items-center gap-2 text-sm font-semibold text-ink-900">
                    Abre
                    <Input
                      name={`hours_${day}_open`}
                      placeholder="09:00"
                      defaultValue={hours[day]?.open ?? ""}
                      disabled={!canWrite}
                      className="w-full min-w-0"
                    />
                  </label>
                  <label className="flex min-w-0 flex-1 basis-32 items-center gap-2 text-sm font-semibold text-ink-900">
                    Fecha
                    <Input
                      name={`hours_${day}_close`}
                      placeholder="18:00"
                      defaultValue={hours[day]?.close ?? ""}
                      disabled={!canWrite}
                      className="w-full min-w-0"
                    />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="rounded-2xl border border-ink-200 bg-cream-100 p-4 sm:p-5">
            <legend className="kg-section-title px-1">Contatos</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="kg-label">
                WhatsApp
                <Input name="whatsapp" defaultValue={contacts.whatsapp ?? ""} disabled={!canWrite} placeholder="(47) 99999-0000" />
              </label>
              <label className="kg-label">
                Instagram
                <Input name="instagram" defaultValue={contacts.instagram ?? ""} disabled={!canWrite} placeholder="@restaurante" />
              </label>
              <label className="kg-label sm:col-span-2">
                Endereço
                <Input name="address" defaultValue={contacts.address ?? ""} disabled={!canWrite} placeholder="Rua, número, bairro, cidade" />
              </label>
            </div>
          </fieldset>

          <fieldset className="rounded-2xl border border-ink-200 bg-cream-100 p-4 sm:p-5">
            <legend className="kg-section-title px-1">Links externos</legend>
            <div className="mt-3 flex flex-col gap-3">
              <label className="kg-label">
                Link de delivery
                <Input name="delivery_url" defaultValue={links.delivery_url ?? ""} disabled={!canWrite} placeholder="https://..." />
              </label>
            </div>
          </fieldset>

          {canWrite && <Button type="submit" className="self-start">Salvar configurações</Button>}
        </form>
      </Card>

      <Card>
        <form action={saveOrderSettingsAction} className="flex flex-col gap-4">
          <fieldset>
            <legend className="kg-section-title">Pedidos (delivery, retirada e mesa)</legend>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">
              Vale para o cardápio público na hora. Pagamento é apenas registrado (Pix, dinheiro ou cartão direto
              com o cliente) — nenhuma cobrança online.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-ink-200 bg-white px-4 py-3 text-base font-bold text-ink-900 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 sm:col-span-3">
                <input type="checkbox" name="accepting" defaultChecked={orderSettings.accepting} disabled={!canWrite} className="h-5 w-5 accent-brand-600" />
                Aceitar pedidos pelo cardápio
              </label>
              <label className="kg-label">
                Taxa de entrega (R$)
                <Input name="delivery_fee" defaultValue={centsToInput(orderSettings.deliveryFeeCents)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
              </label>
              <label className="kg-label">
                Pedido mínimo (R$)
                <Input name="min_order" defaultValue={centsToInput(orderSettings.minOrderCents)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
              </label>
              <label className="kg-label">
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
            <legend className="kg-section-title">Operação da equipe (garçom, cozinha, entregador)</legend>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">
              Quando um pedido fica pronto, o sistema chama automaticamente um garçom (mesa) ou entregador
              (delivery) disponível, na fila justa: quem tem menos entregas e está há mais tempo sem receber.
              Retirada avisa o cliente para pegar no balcão.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-ink-200 bg-white px-4 py-3 text-base font-bold text-ink-900 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 sm:col-span-2">
                <input
                  type="checkbox"
                  name="auto_assign"
                  defaultChecked={operationSettings?.autoAssign ?? true}
                  disabled={!canWrite}
                  className="h-5 w-5 accent-brand-600"
                />
                Atribuição automática ao ficar pronto
              </label>
              <label className="kg-label">
                Fluxo da cozinha
                <select
                  name="kitchen_flow"
                  defaultValue={operationSettings?.kitchenFlow ?? "manual"}
                  disabled={!canWrite}
                  className="kg-input"
                >
                  <option value="manual">Manual: aceitar, depois preparando, depois pronto</option>
                  <option value="auto">Automático: aceitar já entra preparando</option>
                </select>
              </label>
              <label className="kg-label">
                Entregas simultâneas por pessoa
                <select
                  name="max_simultaneous"
                  defaultValue={operationSettings?.maxSimultaneous ?? 1}
                  disabled={!canWrite}
                  className="kg-input"
                >
                  <option value="1">1 por vez (só recebe outra depois de entregar)</option>
                  <option value="2">Até 2 (pode levar dois pedidos juntos)</option>
                </select>
              </label>
              <label className="kg-label">
                Tempo para aceitar a atribuição (segundos)
                <Input
                  name="accept_timeout_seconds"
                  type="number"
                  min={15}
                  max={600}
                  defaultValue={operationSettings?.acceptTimeoutSeconds ?? 60}
                  disabled={!canWrite}
                />
                <span className="text-sm font-normal leading-relaxed text-ink-600">
                  O alerta apita em tela cheia até aceitar/recusar; vencendo, o pedido vai para o
                  próximo disponível.
                </span>
              </label>
            </div>
          </fieldset>
          {canWrite && <Button type="submit" className="self-start">Salvar operação</Button>}
        </form>
      </Card>
    </div>
  );
}
