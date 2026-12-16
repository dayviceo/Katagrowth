// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireManager } from "@/lib/auth/manager";
import { MEMBER_ROLE_LABELS, MEMBER_ROLES, canManageTeam } from "@/lib/auth/roles";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { emailConfigured } from "@/modules/email/brevo";
import { listTeamMembers } from "@/modules/team/service";
import { AVAILABILITY_LABELS, MEMBER_STATUS_LABELS, type TeamMember } from "@/modules/team/types";
import {
  editTeamMemberAction,
  inviteTeamMemberAction,
  regenerateInviteLinkAction,
  removePendingInviteAction,
  saveMemberScheduleAction,
  setTeamMemberStatusAction,
} from "@/app/(manager)/manager/team/actions";
import { InviteLinkActions } from "@/modules/team/components/InviteLinkActions";
import { inviteUrl, inviteWhatsAppUrl } from "@/modules/team/invite";
import { WEEKDAY_LABELS, describeSchedule } from "@/modules/team/schedule";
import { formatDateTime } from "@/lib/format";
import { MEMBER_ROLE_LABELS as ROLE_LABELS } from "@/lib/auth/roles";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const ROLE_HELP: Record<string, string> = {
  owner: "Acesso total, incluindo equipe e financeiro.",
  manager: "Gerencia catálogo, pedidos e equipe (menos o dono).",
  staff: "Atendente: opera pedidos e vê o painel, sem editar configurações.",
  waiter: "Garçom: tela própria, recebe pedidos de mesa prontos.",
  kitchen: "Cozinha: painel de preparo (TV/notebook/celular).",
  courier: "Entregador: tela própria, recebe delivery pronto.",
};

function MemberCard({
  member,
  actorRole,
  actorId,
  inviteLink,
  restaurantName,
  emailNote,
}: {
  member: TeamMember;
  actorRole: string;
  actorId: string | null;
  inviteLink: string | null;
  restaurantName: string;
  emailNote: string | null;
}) {
  const isSelf = member.user_id !== null && member.user_id === actorId;
  const canEdit = !(member.role === "owner" && actorRole !== "owner");
  const personName = member.display_name ?? member.invited_email ?? "Funcionário";
  const initials = personName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3.5">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-ink-900 text-lg font-extrabold text-white shadow-soft">
          {initials || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-lg font-extrabold tracking-tight text-[var(--kg-text)]">
            {personName}
            {isSelf ? " (você)" : ""}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="kg-badge bg-[var(--kg-surface-2)] text-[var(--kg-text)]">{MEMBER_ROLE_LABELS[member.role]}</span>
            <Badge tone={member.status === "active" ? "brand" : member.status === "pending" ? "amber" : "neutral"}>
              {MEMBER_STATUS_LABELS[member.status]}
            </Badge>
            {member.status === "active" && (member.role === "waiter" || member.role === "courier") && (
              <Badge tone={member.availability === "available" ? "brand" : "neutral"}>
                {AVAILABILITY_LABELS[member.availability]}
              </Badge>
            )}
          </p>
          {member.invited_email && <p className="mt-1 break-all text-base text-[var(--kg-muted)]">{member.invited_email}</p>}
          {member.phone && <p className="break-words text-base text-[var(--kg-muted)]">WhatsApp: {member.phone}</p>}
          <p className="mt-1 text-sm font-medium text-[var(--kg-muted)]">Escala: {describeSchedule(member.schedule)}</p>
          {member.status === "pending" && (
            <p className="mt-1 text-sm font-medium leading-relaxed text-[var(--kg-status-new-fg)]">
              Aguardando a pessoa abrir o link do convite, confirmar os dados e criar a senha (ou
              entrar com Google). Sem o link, ela também pode criar a conta com este e-mail.
            </p>
          )}
          {member.status === "pending" && emailNote && (
            <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">{emailNote}</p>
          )}
          {member.status === "pending" && inviteLink && (
            <InviteLinkActions
              url={inviteLink}
              whatsAppUrl={inviteWhatsAppUrl({
                phone: member.phone,
                employeeName: member.display_name ?? "funcionário",
                restaurantName,
                roleLabel: ROLE_LABELS[member.role],
                url: inviteLink,
              })}
            />
          )}
        </div>
      </div>

      {canEdit && (
        <form action={editTeamMemberAction} className="mt-4 grid gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
          <input type="hidden" name="member_id" value={member.id} />
          <label className="kg-label">
            Nome
            <Input name="display_name" defaultValue={member.display_name ?? ""} required maxLength={80} />
          </label>
          <label className="kg-label">
            Telefone/WhatsApp
            <Input name="phone" defaultValue={member.phone ?? ""} maxLength={30} placeholder="(47) 99999-1234" />
          </label>
          <label className="kg-label">
            Função
            <Select name="role" defaultValue={member.role}>
              {MEMBER_ROLES.filter((role) => role !== "owner" || actorRole === "owner").map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary" className="w-full sm:w-auto">
            Salvar
          </Button>
        </form>
      )}

      {canEdit && member.status !== "inactive" && (
        <form action={saveMemberScheduleAction} className="mt-4 border-t border-[var(--kg-border)] pt-4">
          <input type="hidden" name="member_id" value={member.id} />
          <p className="text-base font-bold text-[var(--kg-text)]">Escala de trabalho</p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            {WEEKDAY_LABELS.map((label, weekday) => (
              <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3.5 py-2 font-semibold text-[var(--kg-text)] transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-600 has-[:checked]:text-white">
                <input
                  type="checkbox"
                  name="schedule_day"
                  value={weekday}
                  defaultChecked={member.schedule.some((e) => e.weekday === weekday)}
                  className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="kg-label min-w-0 flex-1 basis-32 sm:flex-none sm:basis-auto sm:w-36">
              Início
              <Input name="schedule_start" type="time" defaultValue={member.schedule[0]?.start ?? "18:00"} className="w-full" />
            </label>
            <label className="kg-label min-w-0 flex-1 basis-32 sm:flex-none sm:basis-auto sm:w-36">
              Fim
              <Input name="schedule_end" type="time" defaultValue={member.schedule[0]?.end ?? "23:00"} className="w-full" />
            </label>
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">Salvar escala</Button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--kg-muted)]">
            O funcionário vê a escala e recebe aviso no app quando o turno está próximo (com o app
            aberto). Desmarque todos os dias para limpar.
          </p>
        </form>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap [&>form]:w-full sm:[&>form]:w-auto">
        {member.status === "active" && !isSelf && canEdit && (
          <form action={setTeamMemberStatusAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <input type="hidden" name="status" value="inactive" />
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--kg-status-late-dot)] bg-[var(--kg-surface)] px-4 py-2 text-center text-base font-bold text-[var(--kg-status-late-fg)] sm:w-auto">
              Desativar acesso
            </button>
          </form>
        )}
        {member.status === "inactive" && canEdit && (
          <form action={setTeamMemberStatusAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <input type="hidden" name="status" value="active" />
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-brand-600 bg-[var(--kg-surface)] px-4 py-2 text-center text-base font-bold text-[var(--kg-on-primary-soft)] sm:w-auto">
              Reativar
            </button>
          </form>
        )}
        {member.status === "pending" && canEdit && (
          <form action={regenerateInviteLinkAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-2 text-center text-base font-bold text-[var(--kg-text)] sm:w-auto">
              Gerar novo link do convite
            </button>
          </form>
        )}
        {member.status === "pending" && canEdit && (
          <form action={removePendingInviteAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--kg-status-late-dot)] bg-[var(--kg-surface)] px-4 py-2 text-center text-base font-bold text-[var(--kg-status-late-fg)] sm:w-auto">
              Remover convite
            </button>
          </form>
        )}
      </div>
    </Card>
  );
}

/**
 * EQUIPE E OPERACAO - cadastro de funcionários (dono/gerente).
 * Cada função tem sua tela: garçom, cozinha, entregador, atendente.
 */
export default async function TeamPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string; invite_member?: string; invite_token?: string; email_status?: string };
}) {
  const manager = await requireManager();
  if (!canManageTeam(manager.role)) redirect("/manager?error=role");
  const client = createSessionClient();
  const host = headers().get("host");
  const origin =
    (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "") ||
    (host ? `https://${host}` : "https://katagrowth.pages.dev");
  let members: TeamMember[] = [];
  let loadError: string | null = null;
  const emailOn = emailConfigured();
  // Último resultado do e-mail automático por funcionário (audit_logs,
  // gravado nas actions). Sem migration nova; erro aqui so esconde a nota.
  const emailNotes = new Map<string, string>();
  try {
    const { data: audits } = await createServiceRoleClient()
      .from("audit_logs")
      .select("entity_id, action, after_data, created_at")
      .eq("tenant_id", manager.tenantId)
      .eq("entity", "tenant_members")
      .in("action", ["team.invite.email_sent", "team.invite.email_failed", "team.invite.email_not_configured"])
      .order("created_at", { ascending: false })
      .limit(100);
    for (const row of (audits ?? []) as {
      entity_id: string | null;
      action: string;
      after_data: { reason?: string } | null;
      created_at: string;
    }[]) {
      if (!row.entity_id || emailNotes.has(row.entity_id)) continue;
      const when = formatDateTime(row.created_at);
      emailNotes.set(
        row.entity_id,
        row.action.endsWith("email_sent")
          ? `E-mail automático: enviado em ${when}.`
          : row.action.endsWith("email_failed")
            ? `E-mail automático: falhou em ${when}. ${row.after_data?.reason ?? ""} Use o link/WhatsApp ou gere um novo link.`
            : "E-mail automático: desligado (Brevo não configurado). Use copiar link ou WhatsApp.",
      );
    }
  } catch {
    /* nota opcional */
  }
  try {
    members = await listTeamMembers(client, manager.tenantId);
  } catch {
    loadError = "Não foi possível carregar a equipe. Se a migration 0020 ainda não foi aplicada, aplique-a no SQL Editor.";
  }

  return (
    <div className={`${pageIdentityClass("people")} flex flex-col gap-5`}>
      <IdentityHeader
        identity="people"
        title="Equipe"
        subtitle="Funcionários e funções. Cada um cria a própria senha."
      >
        <div className="flex max-w-full flex-wrap gap-2">
          <span className="kg-chip max-w-full border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
            {members.filter((m) => m.status === "active").length} ativo(s)
          </span>
          <span className="kg-chip max-w-full border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]">
            {members.filter((m) => m.status === "pending").length} convite(s) pendente(s)
          </span>
        </div>
      </IdentityHeader>

      {searchParams.saved && (
        <p className="kg-alert-ok" role="status">
            {searchParams.saved === "invite" || searchParams.saved === "invite-link"
              ? searchParams.email_status === "sent"
                ? "Convite pronto e e-mail enviado automaticamente para o funcionário. O link abaixo também funciona (copiar ou WhatsApp)."
                : searchParams.email_status === "failed"
                  ? "Convite pronto, mas o e-mail automático falhou (veja a nota no funcionário). Copie o link abaixo ou envie no WhatsApp."
                  : "Convite pronto: copie o link abaixo ou envie no WhatsApp. E-mail automático está desligado (Brevo não configurado)."
              : searchParams.saved === "invite-no-link"
                ? "Funcionário cadastrado, mas o link de convite exige a migration 0021 aplicada. Por enquanto, peça para ele criar a conta com o mesmo e-mail."
                : searchParams.saved === "schedule"
                  ? "Escala salva."
                  : "Equipe atualizada."}
        </p>
      )}
      {searchParams.error && (
        <p className="kg-alert-error" role="alert">{decodeURIComponent(searchParams.error)}</p>
      )}
      {loadError && <p className="kg-alert-warn" role="alert">{loadError}</p>}

      {/* Sprint 3 Parte C: quem já é da equipe vem primeiro; o
          cadastro fica abaixo, recolhível, sem empurrar a lista. */}
      <section aria-label="Funcionários" className="flex flex-col gap-4">
        <h2 className="kg-section-title">Funcionários ({members.length})</h2>
        {members.length === 0 && !loadError && (
          <EmptyState>Nenhum funcionário cadastrado ainda. Cadastre a primeira pessoa no formulário abaixo e ela recebe o convite para criar a própria senha.</EmptyState>
        )}
        {members.map((member) => (
          <MemberCard
            key={member.id}
            member={member}
            actorRole={manager.role}
            actorId={manager.user.id}
            restaurantName={manager.tenant.name}
            emailNote={emailNotes.get(member.id) ?? null}
            inviteLink={
              searchParams.invite_token && searchParams.invite_member === member.id
                ? inviteUrl(origin, searchParams.invite_token)
                : null
            }
          />
        ))}
      </section>

      <p className={emailOn ? "kg-alert-ok" : "kg-alert-warn"} role="status">
          {emailOn
            ? "E-mail automático do convite: LIGADO (Brevo). Link e WhatsApp continuam disponíveis."
            : "E-mail automático do convite: DESLIGADO. Envie pelo link ou WhatsApp."}
      </p>

      <details open={members.length === 0} className="rounded-3xl border border-[var(--kg-border)] bg-[var(--kg-surface)] shadow-soft">
        <summary className="flex min-h-12 cursor-pointer items-center px-5 py-3 text-base font-extrabold text-[var(--kg-text)]">
          + Cadastrar funcionário
        </summary>
        <div className="px-5 pb-5">
        <form action={inviteTeamMemberAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="kg-label">
            Nome
            <Input name="display_name" required maxLength={80} placeholder="Ex.: Maria Garçom" />
          </label>
          <label className="kg-label">
            E-mail (o mesmo que ele vai usar para entrar)
            <Input name="email" type="email" required maxLength={160} placeholder="maria@email.com" />
          </label>
          <label className="kg-label">
            Telefone/WhatsApp (para enviar o convite)
            <Input name="phone" maxLength={30} placeholder="(47) 99999-1234" />
          </label>
          <label className="kg-label">
            Função
            <Select name="role" defaultValue="waiter">
              {MEMBER_ROLES.filter((role) => role !== "owner" || manager.role === "owner").map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex items-end sm:col-span-2">
            <Button type="submit" className="w-full sm:w-auto">Cadastrar e convidar</Button>
          </div>
        </form>
        <p className="mt-4 text-sm leading-relaxed text-[var(--kg-muted)]">O funcionário cria a própria senha — você nunca vê nem define a senha dele.</p>
        <ul className="mt-3 grid gap-x-4 gap-y-1 text-sm leading-relaxed text-[var(--kg-muted)] sm:grid-cols-2 lg:grid-cols-3">
          {MEMBER_ROLES.map((role) => (
            <li key={role} className="border-t border-[var(--kg-border)] py-3 leading-relaxed">
              <strong className="text-base text-[var(--kg-text)]">{MEMBER_ROLE_LABELS[role]}</strong>
              <br />
              {ROLE_HELP[role]}
            </li>
          ))}
        </ul>
              </div>
      </details>
    </div>
  );
}
