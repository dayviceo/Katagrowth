// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { WEEKDAYS, WEEKDAY_LABELS } from "@/modules/branding/schemas";
import { getTenantSettings } from "@/modules/branding/service";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { SoundToggle } from "@/components/ui/sound-toggle";
import { Input } from "@/components/ui/input";
import { deleteDeliveryZoneAction, saveDeliveryZoneAction, saveOperationSettingsAction, saveOrderSettingsAction, saveSettingsAction } from "@/app/(manager)/manager/settings/actions";
import { listDeliveryZones } from "@/modules/delivery/service";
import { DeliveryMap } from "@/modules/delivery/components/DeliveryMap";
import { formatBRL } from "@/lib/format";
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
  const deliveryZones = await listDeliveryZones(client, manager.tenantId).catch(() => []);
  const origin =
    orderSettings.originLatitude !== null && orderSettings.originLongitude !== null
      ? { latitude: orderSettings.originLatitude, longitude: orderSettings.originLongitude }
      : null;
  const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

  return (
    <div className={`${pageIdentityClass("settings")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="settings"
        title="Configurações"
        subtitle="Aparência deste aparelho, horários, contatos e regras. Cada grupo salva separado."
      >
        <span className="kg-chip max-w-full break-words border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">{manager.tenant.name}</span>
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
        <p className="kg-alert-warn" role="alert">Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura. Apenas o dono ou o gerente editam as configurações.</p>
      )}

      <nav aria-label="Seções das configurações" className="kg-rise kg-rise-1 -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[
          ["#aparencia", "Aparência"],
          ["#horarios", "Horários e contatos"],
          ["#pedidos", "Pedidos"],
          ["#zonas", "Zonas de entrega"],
          ["#equipe", "Operação da equipe"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="kg-chip kg-btn-secondary shrink-0">
            {label}
          </a>
        ))}
      </nav>

      <div id="aparencia" className="kg-rise kg-rise-1 scroll-mt-24">
        <Card>
          <h2 className="kg-section-title">Aparência e sons deste aparelho</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
            Tema e som são preferência de quem está usando este celular ou computador — não
            mudam o cardápio do cliente nem os outros aparelhos da equipe.
          </p>
          <div className="mt-3 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[var(--kg-border)] py-3">
              <span className="min-w-0 flex-1 basis-52">
                <strong className="block text-base text-[var(--kg-text)]">Tema claro ou escuro</strong>
                <span className="mt-0.5 block text-sm leading-relaxed text-[var(--kg-muted)]">
                  Escuro cansa menos à noite e na cozinha com pouca luz; a escolha fica salva
                  neste aparelho.
                </span>
              </span>
              <ThemeToggle className="min-w-11 justify-center" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-52">
                <strong className="block text-base text-[var(--kg-text)]">Sons de alerta e toque</strong>
                <span className="mt-0.5 block text-sm leading-relaxed text-[var(--kg-muted)]">
                  Pedido novo e pedido pronto apitam neste aparelho. Ao ligar, um som de amostra
                  toca para você conferir o volume. Desligado, os avisos continuam na tela.
                </span>
              </span>
              <SoundToggle className="min-w-11 justify-center" />
            </div>
          </div>
        </Card>
      </div>

      <div id="horarios" className="kg-rise kg-rise-2 scroll-mt-24">
      <Card>
        <form action={saveSettingsAction} className="flex flex-col gap-5">
          <fieldset className="border-t border-[var(--kg-border)] pt-4 first:border-t-0 first:pt-0">
            <legend className="kg-section-title">Horários de funcionamento</legend>
            <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">Deixe abertura e fechamento vazios nos dias em que o restaurante fecha.</p>
            <div className="mt-2 flex flex-col">
              {WEEKDAYS.map((day) => (
                <div key={day} className="flex flex-wrap items-center gap-2 border-b border-[var(--kg-border)] py-2.5 text-base last:border-0">
                  <span className="w-full font-bold text-[var(--kg-text)] min-[480px]:w-28">{WEEKDAY_LABELS[day]}</span>
                  <label className="flex min-w-0 flex-1 basis-32 items-center gap-2 text-sm font-semibold text-[var(--kg-text)]">
                    Abre
                    <Input
                      name={`hours_${day}_open`}
                      placeholder="09:00"
                      defaultValue={hours[day]?.open ?? ""}
                      disabled={!canWrite}
                      className="w-full min-w-0"
                    />
                  </label>
                  <label className="flex min-w-0 flex-1 basis-32 items-center gap-2 text-sm font-semibold text-[var(--kg-text)]">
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

          <fieldset className="border-t border-[var(--kg-border)] pt-4 first:border-t-0 first:pt-0">
            <legend className="kg-section-title">Contatos</legend>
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

          <fieldset className="border-t border-[var(--kg-border)] pt-4 first:border-t-0 first:pt-0">
            <legend className="kg-section-title">Links externos</legend>
            <div className="mt-3 flex flex-col gap-3">
              <label className="kg-label">
                Link de delivery
                <Input name="delivery_url" defaultValue={links.delivery_url ?? ""} disabled={!canWrite} placeholder="https://..." />
              </label>
            </div>
          </fieldset>

          {canWrite && <Button type="submit" className="w-full sm:w-auto sm:self-start">Salvar configurações</Button>}
        </form>
      </Card>
      </div>

      <div id="pedidos" className="kg-rise kg-rise-2 scroll-mt-24">
      <Card>
        <form action={saveOrderSettingsAction} className="flex flex-col gap-4">
          <fieldset>
            <legend className="kg-section-title">Pedidos (delivery, retirada e mesa)</legend>
            <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
              Vale para o cardápio público na hora. Pagamento é apenas registrado (Pix, dinheiro ou cartão direto
              com o cliente) — nenhuma cobrança online.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)] has-[:checked]:border-[var(--kg-active-bg)] has-[:checked]:bg-[var(--kg-surface-2)] has-[:checked]:ring-2 has-[:checked]:ring-[var(--kg-active-bg)] sm:col-span-3">
                <input type="checkbox" name="accepting" defaultChecked={orderSettings.accepting} disabled={!canWrite} className="h-5 w-5 accent-[var(--kg-primary)]" />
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
                Bairro fora das zonas
                <select name="delivery_fallback" defaultValue={orderSettings.deliveryFallback} disabled={!canWrite} className="kg-input">
                  <option value="default_fee">Usar a taxa de entrega padrão</option>
                  <option value="block">Bloquear: não entregamos neste bairro</option>
                </select>
              </label>
              <label className="kg-label">
                Latitude do restaurante (opcional, p/ raio/mapa)
                <Input name="origin_latitude" defaultValue={orderSettings.originLatitude ?? ""} disabled={!canWrite} placeholder="-26.9194" inputMode="decimal" />
              </label>
              <label className="kg-label">
                Longitude do restaurante (opcional)
                <Input name="origin_longitude" defaultValue={orderSettings.originLongitude ?? ""} disabled={!canWrite} placeholder="-49.0661" inputMode="decimal" />
              </label>
              <label className="kg-label">
                Tempo estimado (minutos, opcional)
                <Input name="eta_minutes" defaultValue={orderSettings.etaMinutes ?? ""} disabled={!canWrite} placeholder="Ex.: 40" inputMode="numeric" />
              </label>
            </div>
          </fieldset>
          {canWrite && <Button type="submit" className="w-full sm:w-auto sm:self-start">Salvar pedidos</Button>}
        </form>
      </Card>
      </div>

      <div id="zonas" className="kg-rise kg-rise-3 scroll-mt-24">
      <Card>
        <fieldset>
          <legend className="kg-section-title">Zonas de entrega</legend>
          <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
            Cada zona casa por bairro e/ou raio em km (linha reta, estimativa) a partir do
            restaurante. Taxa, pedido mínimo e tempo da zona valem no checkout — o servidor
            recalcula, o cliente nunca manda a taxa. Sem zona casando, vale a regra
            &ldquo;Bairro fora das zonas&rdquo; acima.
          </p>
          {origin && (
            <div className="mt-3">
              <DeliveryMap
                origin={origin}
                destination={null}
                circles={deliveryZones
                  .filter((z) => z.isActive && z.radiusKm !== null)
                  .map((z) => ({ center: origin, radiusKm: z.radiusKm!, label: z.name }))}
                label="Mapa das zonas de entrega por raio"
              />
            </div>
          )}
          {!origin && (
            <p className="mt-3 text-sm text-[var(--kg-muted)]">
              Cadastre latitude/longitude do restaurante (acima) para ver o mapa e usar zonas
              por raio. Zonas por bairro funcionam sem coordenada.
            </p>
          )}
          <div className="mt-4 flex flex-col gap-4">
            {deliveryZones.map((zone) => (
              <form key={zone.id} action={saveDeliveryZoneAction} className="rounded-2xl border border-[var(--kg-border)] p-4">
                <input type="hidden" name="zone_id" value={zone.id} />
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-base text-[var(--kg-text)]">{zone.name}</strong>
                  <span className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
                    {zone.isActive ? "Ativa" : "Inativa"} · taxa {zone.feeCents > 0 ? formatBRL(zone.feeCents) : "grátis"}
                    {zone.radiusKm !== null ? ` · raio ${String(zone.radiusKm).replace(".", ",")} km` : ""}
                  </span>
                </div>
                <ZoneFields zone={zone} canWrite={canWrite} centsToInput={centsToInput} />
                {canWrite && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="submit" className="w-full sm:w-auto">Salvar zona</Button>
                  </div>
                )}
              </form>
            ))}
            {deliveryZones.map((zone) =>
              canWrite ? (
                <form key={`del-${zone.id}`} action={deleteDeliveryZoneAction} className="-mt-2">
                  <input type="hidden" name="zone_id" value={zone.id} />
                  <button type="submit" className="min-h-11 rounded-full px-2 text-sm font-semibold text-[var(--kg-danger)] underline underline-offset-2">
                    Excluir zona {zone.name}
                  </button>
                </form>
              ) : null,
            )}
            {canWrite && (
              <form action={saveDeliveryZoneAction} className="rounded-2xl border border-dashed border-[var(--kg-border-strong)] p-4">
                <strong className="text-base text-[var(--kg-text)]">Nova zona</strong>
                <ZoneFields zone={null} canWrite={canWrite} centsToInput={centsToInput} />
                <Button type="submit" className="mt-3 w-full sm:w-auto">Criar zona</Button>
              </form>
            )}
            {deliveryZones.length === 0 && (
              <p className="kg-empty">
                Nenhuma zona ainda: o delivery usa a taxa padrão para todos os bairros. Crie a
                primeira zona acima quando quiser taxa ou tempo diferentes por bairro ou raio.
              </p>
            )}
          </div>
        </fieldset>
      </Card>
      </div>

      <div id="equipe" className="kg-rise kg-rise-3 scroll-mt-24">
      <Card>
        <form action={saveOperationSettingsAction} className="flex flex-col gap-4">
          <fieldset>
            <legend className="kg-section-title">Operação da equipe (garçom, cozinha, entregador)</legend>
            <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
              Pedido pronto chama garçom (mesa) ou entregador (delivery) disponível, na fila justa.
              Retirada avisa o cliente no balcão.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)] has-[:checked]:border-[var(--kg-active-bg)] has-[:checked]:bg-[var(--kg-surface-2)] has-[:checked]:ring-2 has-[:checked]:ring-[var(--kg-active-bg)] sm:col-span-2">
                <input
                  type="checkbox"
                  name="auto_assign"
                  defaultChecked={operationSettings?.autoAssign ?? true}
                  disabled={!canWrite}
                  className="h-5 w-5 accent-[var(--kg-primary)]"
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
                <span className="text-sm font-normal leading-relaxed text-[var(--kg-muted)]">
                  O alerta apita em tela cheia até aceitar/recusar; vencendo, o pedido vai para o
                  próximo disponível.
                </span>
              </label>
            </div>
          </fieldset>
          {canWrite && <Button type="submit" className="w-full sm:w-auto sm:self-start">Salvar operação</Button>}
        </form>
      </Card>
      </div>
    </div>
  );
}

function ZoneFields({
  zone,
  canWrite,
  centsToInput,
}: {
  zone: {
    name: string;
    neighborhoods: string[];
    radiusKm: number | null;
    feeCents: number;
    minOrderCents: number;
    etaMinutes: number | null;
    isActive: boolean;
    sortOrder: number;
  } | null;
  canWrite: boolean;
  centsToInput: (cents: number) => string;
}) {
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="kg-label">
        Nome da zona
        <Input name="name" defaultValue={zone?.name ?? ""} disabled={!canWrite} placeholder="Ex.: Centro e arredores" required />
      </label>
      <label className="kg-label sm:col-span-2">
        Bairros (separados por vírgula)
        <Input name="neighborhoods" defaultValue={zone?.neighborhoods.join(", ") ?? ""} disabled={!canWrite} placeholder="Centro, Velha, Itoupava Seca" />
      </label>
      <label className="kg-label">
        Raio em km (opcional)
        <Input name="radius_km" defaultValue={zone?.radiusKm ?? ""} disabled={!canWrite} placeholder="Ex.: 5" inputMode="decimal" />
      </label>
      <label className="kg-label">
        Taxa da zona (R$)
        <Input name="fee" defaultValue={centsToInput(zone?.feeCents ?? 0)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
      </label>
      <label className="kg-label">
        Pedido mínimo da zona (R$)
        <Input name="min_order" defaultValue={centsToInput(zone?.minOrderCents ?? 0)} disabled={!canWrite} placeholder="0,00" inputMode="decimal" />
      </label>
      <label className="kg-label">
        Tempo estimado (min, opcional)
        <Input name="eta_minutes" defaultValue={zone?.etaMinutes ?? ""} disabled={!canWrite} placeholder="Ex.: 45" inputMode="numeric" />
      </label>
      <label className="kg-label">
        Ordem (menor primeiro)
        <Input name="sort_order" type="number" min={0} defaultValue={zone?.sortOrder ?? 0} disabled={!canWrite} />
      </label>
      <label className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)]">
        <input type="checkbox" name="is_active" defaultChecked={zone?.isActive ?? true} disabled={!canWrite} className="h-5 w-5 accent-[var(--kg-primary)]" />
        Zona ativa
      </label>
    </div>
  );
}
