/**
 * Preview real (piloto do dono) — Equipe, Configurações e Conta.
 *
 * Somente leitura real + forms das MESMAS server actions oficiais:
 * - Equipe: listTeamMembers (modules/team/service) + actions de
 *   app/(manager)/manager/team/actions.ts.
 * - Configurações: getTenantSettings (modules/branding/service),
 *   getOperationSettings (modules/team/service), listDeliveryZones
 *   (modules/delivery/service) + actions de
 *   app/(manager)/manager/settings/actions.ts.
 * - Conta: dados da sessão (ManagerSession) + signOutManager
 *   (app/manager/login/actions.ts).
 *
 * Honestidade: permissão fina por pessoa, conectar banco/Pix QR e
 * cobrança do plano nesta tela NÃO existem no backend hoje — aparecem
 * com selo "ainda não conectado", sem campo falso e sem dado inventado.
 * As actions oficiais redirecionam para /manager/team e
 * /manager/settings após salvar (não aceitam back_to); a permissão
 * (dono/gerente) é conferida no servidor em cada action.
 */
import Link from "next/link";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ManagerSession } from "@/lib/auth/manager";
import { MEMBER_ROLE_LABELS, MEMBER_ROLES } from "@/lib/auth/roles";
import { formatBRL } from "@/lib/format";
import { WEEKDAYS, WEEKDAY_LABELS } from "@/modules/branding/schemas";
import { getTenantSettings } from "@/modules/branding/service";
import { listDeliveryZones } from "@/modules/delivery/service";
import type { DeliveryZone } from "@/modules/delivery/zones";
import { parseOrderSettings } from "@/modules/orders/pricing";
import { getOperationSettings, listTeamMembers } from "@/modules/team/service";
import { inviteUrl } from "@/modules/team/invite";
import { describeSchedule } from "@/modules/team/schedule";
import {
  AVAILABILITY_LABELS,
  MEMBER_STATUS_LABELS,
  type TeamMember,
} from "@/modules/team/types";
import { TENANT_STATUS_LABELS, type Tenant } from "@/modules/tenancy/types";
import {
  editTeamMemberAction,
  inviteTeamMemberAction,
  regenerateInviteLinkAction,
  removePendingInviteAction,
  setTeamMemberStatusAction,
} from "@/app/(manager)/manager/team/actions";
import {
  deleteDeliveryZoneAction,
  saveDeliveryZoneAction,
  saveOperationSettingsAction,
  saveOrderSettingsAction,
  saveSettingsAction,
} from "@/app/(manager)/manager/settings/actions";
import { signOutManager } from "@/app/manager/login/actions";

export interface OwnerSearchParams {
  saved?: string;
  error?: string;
  invite_member?: string;
  invite_token?: string;
  email_status?: string;
}

const wrap = { maxWidth: 1100, margin: "0 auto" } as const;
const grid = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
} as const;
const labelStyle = { marginTop: 0 } as const;
const selectStyle = {
  minHeight: 52,
  border: "1.5px solid var(--pv-line)",
  borderRadius: 12,
  padding: "0 14px",
  background: "var(--pv-surface)",
  color: "var(--pv-ink)",
  fontSize: 16,
  width: "100%",
} as const;
const ctaStyle = { width: "auto", margin: 0, minHeight: 52 } as const;
const rowStyle = { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 } as const;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/* ------------------------------- Equipe ------------------------------- */

const ROLE_HELP: Record<string, string> = {
  owner: "Acesso total, incluindo equipe e financeiro.",
  manager: "Gerencia catálogo, pedidos e equipe (menos o dono).",
  staff: "Atendente: opera pedidos e vê o painel, sem editar configurações.",
  waiter: "Garçom: tela própria, recebe pedidos de mesa prontos.",
  kitchen: "Cozinha: painel de preparo (TV/notebook/celular).",
  courier: "Entregador: tela própria, recebe delivery pronto.",
};

export async function Equipe({
  client,
  tenantId,
  searchParams,
}: {
  client: SupabaseClient;
  tenantId: string;
  searchParams: OwnerSearchParams;
}) {
  let members: TeamMember[] = [];
  let loadError = false;
  try {
    members = await listTeamMembers(client, tenantId);
  } catch {
    loadError = true;
  }
  const host = headers().get("host");
  const origin =
    (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "") ||
    (host ? `https://${host}` : "");
  const counts = {
    active: members.filter((m) => m.status === "active").length,
    pending: members.filter((m) => m.status === "pending").length,
    inactive: members.filter((m) => m.status === "inactive").length,
  };

  return (
    <section style={wrap} aria-label="Equipe">
      <h2>Equipe</h2>
      <p className="pv-sub">
        Funcionários e funções reais desta loja. Cada um cria a própria senha — você nunca vê
        nem define a senha de ninguém.
      </p>

      {searchParams.saved && (
        <p className="pv-note" role="status">
          {searchParams.saved === "invite" || searchParams.saved === "invite-link"
            ? searchParams.email_status === "sent"
              ? "Convite pronto e e-mail enviado automaticamente. O link no funcionário também funciona."
              : searchParams.email_status === "failed"
                ? "Convite pronto, mas o e-mail automático falhou. Use o link no funcionário."
                : "Convite pronto: copie o link no funcionário ou envie no WhatsApp. O e-mail automático está desligado."
            : searchParams.saved === "invite-no-link"
              ? "Funcionário cadastrado, mas o link de convite ainda não está liberado. Peça para ele criar a conta com o mesmo e-mail."
              : "Equipe atualizada de verdade."}
        </p>
      )}
      {searchParams.error && (
        <p className="pv-error" role="alert">{safeDecode(searchParams.error)}</p>
      )}
      {loadError && (
        <p className="pv-error" role="alert">
          Não foi possível carregar a equipe agora. Recarregue em alguns instantes.
        </p>
      )}

      <div className="pv-metrics" style={{ margin: "14px 0" }}>
        <div className="pv-metric"><span>Ativos</span><b>{counts.active}</b></div>
        <div className="pv-metric"><span>Convites pendentes</span><b>{counts.pending}</b></div>
        <div className="pv-metric"><span>Desativados</span><b>{counts.inactive}</b></div>
        <div className="pv-metric"><span>Total cadastrado</span><b>{members.length}</b></div>
      </div>

      <p className="pv-note">
        <span className="pv-seal" style={{ marginLeft: 0 }}>Ainda não conectado</span>{" "}
        Permissão fina por pessoa/tela (ex.: liberar só uma tela para alguém) ainda não existe:
        hoje vale o papel (função) de cada um, conferido no servidor. Dono é protegido: nesta
        tela ninguém edita, desativa nem remove um dono, e convite novo não cria dono.
      </p>

      <div className="pv-queue">
        {members.length === 0 && !loadError && (
          <p className="pv-note">
            Nenhum funcionário cadastrado ainda. Cadastre a primeira pessoa no formulário abaixo
            e ela recebe o convite para criar a própria senha.
          </p>
        )}
        {members.map((member) => {
          const isOwner = member.role === "owner";
          const name = member.display_name ?? member.invited_email ?? "Funcionário";
          const inviteLink =
            searchParams.invite_token && searchParams.invite_member === member.id && origin
              ? inviteUrl(origin, searchParams.invite_token)
              : null;
          return (
            <article key={member.id} className="pv-card">
              <strong>{name}</strong>{" "}
              <span className="pv-sub">
                {MEMBER_ROLE_LABELS[member.role]} · {MEMBER_STATUS_LABELS[member.status]}
                {member.status === "active" &&
                (member.role === "waiter" || member.role === "courier")
                  ? ` · ${AVAILABILITY_LABELS[member.availability]}`
                  : ""}
              </span>
              {member.invited_email && <p className="pv-sub" style={{ overflowWrap: "anywhere" }}>{member.invited_email}</p>}
              {member.phone && <p className="pv-sub">WhatsApp: {member.phone}</p>}
              <p className="pv-sub">Escala: {describeSchedule(member.schedule)}</p>
              {isOwner && (
                <p className="pv-note">
                  Dono protegido: papel e acesso de dono não mudam por aqui. A loja precisa de
                  pelo menos um dono ativo (trava no servidor).
                </p>
              )}
              {member.status === "pending" && (
                <p className="pv-sub">
                  Aguardando a pessoa abrir o link do convite e criar a senha (ou entrar com
                  Google). Sem o link, ela também pode criar a conta com este e-mail.
                </p>
              )}
              {inviteLink && (
                <p className="pv-note" style={{ overflowWrap: "anywhere" }}>
                  Link do convite (vale 7 dias): <a href={inviteLink}>{inviteLink}</a>
                </p>
              )}

              {!isOwner && (
                <form action={editTeamMemberAction} style={{ ...grid, marginTop: 12 }}>
                  <input type="hidden" name="member_id" value={member.id} />
                  <label style={labelStyle}>
                    Nome
                    <input name="display_name" defaultValue={member.display_name ?? ""} required maxLength={80} />
                  </label>
                  <label style={labelStyle}>
                    Telefone/WhatsApp
                    <input name="phone" defaultValue={member.phone ?? ""} maxLength={30} placeholder="(47) 99999-1234" />
                  </label>
                  <label style={labelStyle}>
                    Função
                    <select name="role" defaultValue={member.role} style={selectStyle}>
                      {MEMBER_ROLES.filter((role) => role !== "owner").map((role) => (
                        <option key={role} value={role}>{MEMBER_ROLE_LABELS[role]}</option>
                      ))}
                    </select>
                  </label>
                  <div style={{ alignSelf: "end" }}>
                    <button type="submit" className="pv-btn2">Salvar</button>
                  </div>
                </form>
              )}

              {!isOwner && (
                <div style={rowStyle}>
                  {member.status === "active" && (
                    <form action={setTeamMemberStatusAction}>
                      <input type="hidden" name="member_id" value={member.id} />
                      <input type="hidden" name="status" value="inactive" />
                      <button type="submit" className="pv-back">Desativar acesso</button>
                    </form>
                  )}
                  {member.status === "inactive" && (
                    <form action={setTeamMemberStatusAction}>
                      <input type="hidden" name="member_id" value={member.id} />
                      <input type="hidden" name="status" value="active" />
                      <button type="submit" className="pv-btn2">Reativar</button>
                    </form>
                  )}
                  {member.status === "pending" && (
                    <form action={regenerateInviteLinkAction}>
                      <input type="hidden" name="member_id" value={member.id} />
                      <button type="submit" className="pv-btn2">Gerar novo link do convite</button>
                    </form>
                  )}
                  {member.status === "pending" && (
                    <form action={removePendingInviteAction}>
                      <input type="hidden" name="member_id" value={member.id} />
                      <button type="submit" className="pv-back">Remover convite</button>
                    </form>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <details open={members.length === 0} className="pv-card" style={{ marginTop: 14 }}>
        <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 44 }}>
          + Cadastrar funcionário
        </summary>
        <form action={inviteTeamMemberAction} style={{ ...grid, marginTop: 12 }}>
          <label style={labelStyle}>
            Nome
            <input name="display_name" required maxLength={80} placeholder="Ex.: Maria Garçom" />
          </label>
          <label style={labelStyle}>
            E-mail (o mesmo que ele vai usar para entrar)
            <input name="email" type="email" required maxLength={160} placeholder="maria@email.com" />
          </label>
          <label style={labelStyle}>
            Telefone/WhatsApp (para enviar o convite)
            <input name="phone" maxLength={30} placeholder="(47) 99999-1234" />
          </label>
          <label style={labelStyle}>
            Função
            <select name="role" defaultValue="waiter" style={selectStyle}>
              {MEMBER_ROLES.filter((role) => role !== "owner").map((role) => (
                <option key={role} value={role}>{MEMBER_ROLE_LABELS[role]}</option>
              ))}
            </select>
          </label>
          <div style={{ alignSelf: "end" }}>
            <button type="submit" className="pv-cta" style={ctaStyle}>Cadastrar e convidar</button>
          </div>
        </form>
        <ul style={{ paddingLeft: 18 }}>
          {MEMBER_ROLES.map((role) => (
            <li key={role}>
              <strong>{MEMBER_ROLE_LABELS[role]}</strong> — {ROLE_HELP[role]}
            </li>
          ))}
        </ul>
      </details>

      <p className="pv-sub">
        Só dono ou gerente gerenciam a equipe (o servidor confere). Ao salvar, a action oficial
        volta para a tela de Equipe do painel oficial.
      </p>
    </section>
  );
}

/* --------------------------- Configurações --------------------------- */

function ZoneFields({ zone }: { zone: DeliveryZone | null }) {
  return (
    <div style={{ ...grid, marginTop: 12 }}>
      <label style={labelStyle}>
        Nome da zona
        <input name="name" defaultValue={zone?.name ?? ""} placeholder="Ex.: Centro e arredores" required />
      </label>
      <label style={labelStyle}>
        Bairros (separados por vírgula)
        <input name="neighborhoods" defaultValue={zone?.neighborhoods.join(", ") ?? ""} placeholder="Centro, Velha, Itoupava Seca" />
      </label>
      <label style={labelStyle}>
        Raio em km (opcional)
        <input name="radius_km" defaultValue={zone?.radiusKm ?? ""} placeholder="Ex.: 5" inputMode="decimal" />
      </label>
      <label style={labelStyle}>
        Taxa da zona (R$)
        <input name="fee" defaultValue={centsToInput(zone?.feeCents ?? 0)} placeholder="0,00" inputMode="decimal" />
      </label>
      <label style={labelStyle}>
        Pedido mínimo da zona (R$)
        <input name="min_order" defaultValue={centsToInput(zone?.minOrderCents ?? 0)} placeholder="0,00" inputMode="decimal" />
      </label>
      <label style={labelStyle}>
        Tempo estimado (min, opcional)
        <input name="eta_minutes" defaultValue={zone?.etaMinutes ?? ""} placeholder="Ex.: 45" inputMode="numeric" />
      </label>
      <label style={labelStyle}>
        Ordem (menor primeiro)
        <input name="sort_order" type="number" min={0} defaultValue={zone?.sortOrder ?? 0} />
      </label>
      <label className="pv-extra" style={{ ...labelStyle, alignSelf: "end", minHeight: 52 }}>
        <input type="checkbox" name="is_active" defaultChecked={zone?.isActive ?? true} />
        Zona ativa
      </label>
    </div>
  );
}

export async function Configuracoes({
  client,
  tenantId,
  searchParams,
  tenant,
}: {
  client: SupabaseClient;
  tenantId: string;
  searchParams: OwnerSearchParams;
  tenant: Tenant;
}) {
  const [settings, operationSettings, zonesResult] = await Promise.all([
    getTenantSettings(client, tenantId).catch(() => null),
    getOperationSettings(client, tenantId).catch(() => null),
    listDeliveryZones(client, tenantId)
      .then((zones) => ({ zones, error: false }))
      .catch(() => ({ zones: [] as DeliveryZone[], error: true })),
  ]);
  const deliveryZones = zonesResult.zones;
  const hours = (settings?.opening_hours ?? {}) as Record<string, { open: string; close: string }>;
  const contacts = (settings?.contacts ?? {}) as Record<string, unknown>;
  const links = (settings?.external_links ?? {}) as Record<string, unknown>;
  const orderSettings = parseOrderSettings(settings?.menu_options);
  const hasHours = WEEKDAYS.some((day) => hours[day]?.open && hours[day]?.close);
  const hasOrigin = orderSettings.originLatitude !== null && orderSettings.originLongitude !== null;

  const checklist: { done: boolean; label: string }[] = [
    { done: hasHours, label: "Horários de funcionamento preenchidos" },
    { done: Boolean(str(contacts.whatsapp)), label: "WhatsApp da loja cadastrado" },
    { done: Boolean(str(contacts.address)), label: "Endereço da loja cadastrado" },
    {
      done: orderSettings.accepting,
      label: orderSettings.accepting
        ? "Loja aceitando pedidos pelo cardápio"
        : "Loja pausada: não está aceitando pedidos pelo cardápio",
    },
    { done: hasOrigin, label: "Coordenada da loja (latitude/longitude) para raio e mapa" },
    { done: deliveryZones.some((z) => z.isActive), label: "Pelo menos uma zona de entrega ativa (sem zona, vale a taxa padrão)" },
    { done: false, label: "Conectar banco / Pix QR e copia-e-cola — ainda não conectado" },
    { done: false, label: "Cobrança do plano nesta tela — ainda não conectado (veja Assinatura no painel oficial)" },
  ];

  return (
    <section style={wrap} aria-label="Configurações">
      <h2>Configurações</h2>
      <p className="pv-sub">
        {tenant.name} · /{tenant.slug} · {TENANT_STATUS_LABELS[tenant.status]}. Cada grupo salva
        separado, de verdade, pelas actions oficiais (só dono ou gerente editam; o servidor
        confere). Ao salvar, você volta para Configurações do painel oficial.
      </p>

      {searchParams.saved && (
        <p className="pv-note" role="status">Configurações salvas de verdade.</p>
      )}
      {searchParams.error && (
        <p className="pv-error" role="alert">
          {searchParams.error === "invalid"
            ? "Confira os campos: horário em HH:MM (ex.: 09:00) ou os dois vazios para o dia fechado."
            : searchParams.error === "zone"
              ? "Confira a zona: nome, taxa e pedido mínimo são obrigatórios."
              : "Não foi possível salvar. Tente de novo."}
        </p>
      )}

      <nav className="pv-filters" aria-label="Seções das configurações" style={{ margin: "12px 0" }}>
        <a href="#pv-loja">Loja e horários</a>
        <a href="#pv-recebimento">Recebimento de pedidos</a>
        <a href="#pv-zonas">Zonas de entrega</a>
        <a href="#pv-oper">Operação da equipe</a>
        <a href="#pv-pagamentos">Pagamentos e plano</a>
        <a href="#pv-checklist">O que falta</a>
      </nav>

      <article id="pv-loja" className="pv-card" style={{ marginTop: 14 }}>
        <h3>Loja, horários e contatos</h3>
        <p className="pv-sub">
          Nome e identidade visual da loja ficam na tela de Identidade do painel oficial; aqui
          vão horários, contatos e link externo.
        </p>
        <form action={saveSettingsAction}>
          <div className="pv-queue">
            {WEEKDAYS.map((day) => (
              <div key={day} style={grid}>
                <strong style={{ alignSelf: "end", paddingBottom: 14 }}>{WEEKDAY_LABELS[day]}</strong>
                <label style={labelStyle}>
                  Abre
                  <input name={`hours_${day}_open`} placeholder="09:00" defaultValue={hours[day]?.open ?? ""} />
                </label>
                <label style={labelStyle}>
                  Fecha
                  <input name={`hours_${day}_close`} placeholder="18:00" defaultValue={hours[day]?.close ?? ""} />
                </label>
              </div>
            ))}
          </div>
          <p className="pv-sub">Deixe abertura e fechamento vazios nos dias em que a loja fecha.</p>
          <div style={grid}>
            <label style={labelStyle}>
              WhatsApp
              <input name="whatsapp" defaultValue={str(contacts.whatsapp)} placeholder="(47) 99999-0000" />
            </label>
            <label style={labelStyle}>
              Instagram
              <input name="instagram" defaultValue={str(contacts.instagram)} placeholder="@restaurante" />
            </label>
            <label style={labelStyle}>
              Endereço
              <input name="address" defaultValue={str(contacts.address)} placeholder="Rua, número, bairro, cidade" />
            </label>
            <label style={labelStyle}>
              Link de delivery (externo)
              <input name="delivery_url" defaultValue={str(links.delivery_url)} placeholder="https://..." />
            </label>
          </div>
          <div style={rowStyle}>
            <button type="submit" className="pv-cta" style={ctaStyle}>Salvar loja e horários</button>
          </div>
        </form>
      </article>

      <article id="pv-recebimento" className="pv-card" style={{ marginTop: 14 }}>
        <h3>Recebimento de pedidos (pausa, taxa e tempo)</h3>
        <p className="pv-sub">
          Vale para o cardápio público na hora. Desmarcar &ldquo;aceitar pedidos&rdquo; pausa a
          loja. Pagamento hoje é apenas registrado (Pix, dinheiro ou cartão direto com o
          cliente) — nenhuma cobrança online.
        </p>
        <form action={saveOrderSettingsAction}>
          <label className="pv-extra" style={{ ...labelStyle, minHeight: 52 }}>
            <input type="checkbox" name="accepting" defaultChecked={orderSettings.accepting} />
            Aceitar pedidos pelo cardápio {orderSettings.accepting ? "" : "(loja pausada agora)"}
          </label>
          <div style={{ ...grid, marginTop: 12 }}>
            <label style={labelStyle}>
              Taxa de entrega padrão (R$)
              <input name="delivery_fee" defaultValue={centsToInput(orderSettings.deliveryFeeCents)} placeholder="0,00" inputMode="decimal" />
            </label>
            <label style={labelStyle}>
              Pedido mínimo (R$)
              <input name="min_order" defaultValue={centsToInput(orderSettings.minOrderCents)} placeholder="0,00" inputMode="decimal" />
            </label>
            <label style={labelStyle}>
              Bairro fora das zonas
              <select name="delivery_fallback" defaultValue={orderSettings.deliveryFallback} style={selectStyle}>
                <option value="default_fee">Usar a taxa de entrega padrão</option>
                <option value="block">Bloquear: não entregamos neste bairro</option>
              </select>
            </label>
            <label style={labelStyle}>
              Tempo estimado (minutos, opcional)
              <input name="eta_minutes" defaultValue={orderSettings.etaMinutes ?? ""} placeholder="Ex.: 40" inputMode="numeric" />
            </label>
            <label style={labelStyle}>
              Latitude da loja (opcional, p/ raio/mapa)
              <input name="origin_latitude" defaultValue={orderSettings.originLatitude ?? ""} placeholder="-26.9194" inputMode="decimal" />
            </label>
            <label style={labelStyle}>
              Longitude da loja (opcional)
              <input name="origin_longitude" defaultValue={orderSettings.originLongitude ?? ""} placeholder="-49.0661" inputMode="decimal" />
            </label>
          </div>
          <div style={rowStyle}>
            <button type="submit" className="pv-cta" style={ctaStyle}>Salvar recebimento</button>
          </div>
        </form>
      </article>

      <article id="pv-zonas" className="pv-card" style={{ marginTop: 14 }}>
        <h3>Zonas de entrega</h3>
        <p className="pv-sub">
          Cada zona casa por bairro e/ou raio em km (linha reta, estimativa). Taxa, mínimo e
          tempo da zona valem no checkout — o servidor recalcula, o cliente nunca manda a taxa.
          {!hasOrigin &&
            " Sem latitude/longitude da loja, zonas por bairro funcionam, mas raio/mapa não."}
        </p>
        {zonesResult.error && (
          <p className="pv-error" role="alert">Não foi possível carregar as zonas agora.</p>
        )}
        <div className="pv-queue">
          {deliveryZones.map((zone) => (
            <article key={zone.id} className="pv-card">
              <strong>{zone.name}</strong>{" "}
              <span className="pv-sub">
                {zone.isActive ? "Ativa" : "Inativa"} · taxa{" "}
                {zone.feeCents > 0 ? formatBRL(zone.feeCents) : "grátis"}
                {zone.radiusKm !== null ? ` · raio ${String(zone.radiusKm).replace(".", ",")} km` : ""}
                {zone.neighborhoods.length > 0 ? ` · ${zone.neighborhoods.join(", ")}` : ""}
              </span>
              <form action={saveDeliveryZoneAction}>
                <input type="hidden" name="zone_id" value={zone.id} />
                <ZoneFields zone={zone} />
                <div style={rowStyle}>
                  <button type="submit" className="pv-btn2">Salvar zona</button>
                </div>
              </form>
              <form action={deleteDeliveryZoneAction} style={{ marginTop: 8 }}>
                <input type="hidden" name="zone_id" value={zone.id} />
                <button type="submit" className="pv-back">Excluir zona {zone.name}</button>
              </form>
            </article>
          ))}
          {deliveryZones.length === 0 && !zonesResult.error && (
            <p className="pv-note">
              Nenhuma zona ainda: o delivery usa a taxa padrão para todos os bairros. Crie a
              primeira abaixo quando quiser taxa ou tempo diferentes por bairro ou raio.
            </p>
          )}
          <article className="pv-card">
            <strong>Nova zona</strong>
            <form action={saveDeliveryZoneAction}>
              <ZoneFields zone={null} />
              <div style={rowStyle}>
                <button type="submit" className="pv-cta" style={ctaStyle}>Criar zona</button>
              </div>
            </form>
          </article>
        </div>
      </article>

      <article id="pv-oper" className="pv-card" style={{ marginTop: 14 }}>
        <h3>Operação da equipe</h3>
        <p className="pv-sub">
          Pedido pronto chama garçom (mesa) ou entregador (delivery) disponível, na fila justa.
          Retirada avisa o cliente no balcão.
        </p>
        <form action={saveOperationSettingsAction}>
          <label className="pv-extra" style={{ ...labelStyle, minHeight: 52 }}>
            <input type="checkbox" name="auto_assign" defaultChecked={operationSettings?.autoAssign ?? true} />
            Atribuição automática ao ficar pronto
          </label>
          <div style={{ ...grid, marginTop: 12 }}>
            <label style={labelStyle}>
              Fluxo da cozinha
              <select name="kitchen_flow" defaultValue={operationSettings?.kitchenFlow ?? "manual"} style={selectStyle}>
                <option value="manual">Manual: aceitar, depois preparando, depois pronto</option>
                <option value="auto">Automático: aceitar já entra preparando</option>
              </select>
            </label>
            <label style={labelStyle}>
              Entregas simultâneas por pessoa
              <select name="max_simultaneous" defaultValue={operationSettings?.maxSimultaneous ?? 1} style={selectStyle}>
                <option value="1">1 por vez (só recebe outra depois de entregar)</option>
                <option value="2">Até 2 (pode levar dois pedidos juntos)</option>
              </select>
            </label>
            <label style={labelStyle}>
              Tempo para aceitar a atribuição (segundos)
              <input
                name="accept_timeout_seconds"
                type="number"
                min={15}
                max={600}
                defaultValue={operationSettings?.acceptTimeoutSeconds ?? 60}
              />
            </label>
          </div>
          <div style={rowStyle}>
            <button type="submit" className="pv-cta" style={ctaStyle}>Salvar operação</button>
          </div>
        </form>
      </article>

      <article id="pv-pagamentos" className="pv-card" style={{ marginTop: 14 }}>
        <h3>Pagamentos, banco e plano</h3>
        <p className="pv-note">
          <span className="pv-seal" style={{ marginLeft: 0 }}>Ainda não conectado</span>{" "}
          Conectar banco, Pix QR/copia-e-cola no checkout e cartão online ainda não existem —
          por isso não há campo de chave aqui. Hoje o cliente escolhe Pix, dinheiro ou cartão e
          paga direto com a loja; o pedido só registra a forma escolhida. Também não existe
          liga-desliga por forma de pagamento.
        </p>
        <p className="pv-note">
          <span className="pv-seal" style={{ marginLeft: 0 }}>Ainda não conectado</span>{" "}
          Cobrança do plano nesta tela ainda não existe. Situação da loja:{" "}
          {TENANT_STATUS_LABELS[tenant.status]}
          {tenant.current_plan_id
            ? " · plano registrado (nome, valor e vencimento na Assinatura do painel oficial)."
            : " · nenhum plano registrado."}{" "}
          <Link href="/manager/subscription">Abrir Assinatura (somente leitura)</Link>
        </p>
      </article>

      <article id="pv-checklist" className="pv-card" style={{ marginTop: 14 }}>
        <h3>O que falta</h3>
        <ul style={{ listStyle: "none", paddingLeft: 0 }}>
          {checklist.map((item) => (
            <li key={item.label} className="pv-line">
              <span>{item.done ? "✓" : "○"} {item.label}</span>
              <b>{item.done ? "feito" : "falta"}</b>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}

/* ------------------------------- Conta ------------------------------- */

export async function Conta({ manager }: { manager: ManagerSession }) {
  const email = manager.user.email ?? manager.member.invited_email ?? null;
  return (
    <section style={wrap} aria-label="Conta">
      <h2>Conta</h2>
      <article className="pv-card">
        <div className="pv-line">
          <span>Nome<small>quem está logado neste aparelho</small></span>
          <b>{manager.name}</b>
        </div>
        <div className="pv-line">
          <span>E-mail</span>
          <b style={{ overflowWrap: "anywhere", textAlign: "right" }}>{email ?? "—"}</b>
        </div>
        <div className="pv-line">
          <span>Papel nesta loja</span>
          <b>{MEMBER_ROLE_LABELS[manager.role]}</b>
        </div>
        <div className="pv-line">
          <span>Loja</span>
          <b>{manager.tenant.name} (/{manager.tenant.slug})</b>
        </div>
        <div className="pv-line">
          <span>Situação da loja</span>
          <b>{TENANT_STATUS_LABELS[manager.tenant.status]}</b>
        </div>
        <div className="pv-line">
          <span>
            Plano
            <small>nome, valor e vencimento ficam na Assinatura do painel oficial</small>
          </span>
          <b>{manager.tenant.current_plan_id ? "Plano registrado" : "Sem plano registrado"}</b>
        </div>
        <div style={rowStyle}>
          <Link href="/manager/subscription" className="pv-btn2" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            Ver assinatura
          </Link>
          <Link href="/manager" className="pv-btn2" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            Painel oficial
          </Link>
          <form action={signOutManager}>
            <button type="submit" className="pv-back">Sair da conta</button>
          </form>
        </div>
        <p className="pv-sub">
          Sair encerra a sessão neste aparelho e volta para o login. Trocar senha e dados da
          conta ainda ficam fora desta tela.
        </p>
      </article>
    </section>
  );
}
