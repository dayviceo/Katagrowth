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
import { MEMBER_ROLE_LABELS as ROLE_LABELS } from "@/lib/auth/roles";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const ROLE_HELP: Record<string, string> = {
  owner: "Acesso total, incluindo equipe e financeiro.",
  manager: "Gerencia catalogo, pedidos e equipe (menos o dono).",
  staff: "Atendente: opera pedidos e ve o painel, sem editar configuracoes.",
  waiter: "Garcom: tela propria, recebe pedidos de mesa prontos.",
  kitchen: "Cozinha: painel de preparo (TV/notebook/celular).",
  courier: "Entregador: tela propria, recebe delivery pronto.",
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
  return (
    <Card className={member.status === "inactive" ? "opacity-60" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold">
            {member.display_name ?? member.invited_email ?? "Funcionario"}
            {isSelf ? " (voce)" : ""}
          </p>
          <p className="text-sm text-neutral-600">
            {MEMBER_ROLE_LABELS[member.role]} · {MEMBER_STATUS_LABELS[member.status]}
            {member.status === "active" && (member.role === "waiter" || member.role === "courier")
              ? ` · ${AVAILABILITY_LABELS[member.availability]}`
              : ""}
          </p>
          {member.invited_email && <p className="text-sm text-neutral-500">{member.invited_email}</p>}
          {member.phone && <p className="text-sm text-neutral-500">WhatsApp: {member.phone}</p>}
          <p className="mt-1 text-xs text-neutral-500">Escala: {describeSchedule(member.schedule)}</p>
          {member.status === "pending" && (
            <p className="mt-1 text-xs text-amber-700">
              Aguardando a pessoa abrir o link do convite, confirmar os dados e criar a senha (ou
              entrar com Google). Sem o link, ela tambem pode criar a conta com este e-mail.
            </p>
          )}
          {member.status === "pending" && emailNote && (
            <p className="mt-1 text-xs text-neutral-600">{emailNote}</p>
          )}
          {member.status === "pending" && inviteLink && (
            <InviteLinkActions
              url={inviteLink}
              whatsAppUrl={inviteWhatsAppUrl({
                phone: member.phone,
                employeeName: member.display_name ?? "funcionario",
                restaurantName,
                roleLabel: ROLE_LABELS[member.role],
                url: inviteLink,
              })}
            />
          )}
        </div>
      </div>

      {canEdit && (
        <form action={editTeamMemberAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <input type="hidden" name="member_id" value={member.id} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nome
            <Input name="display_name" defaultValue={member.display_name ?? ""} required maxLength={80} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Telefone/WhatsApp
            <Input name="phone" defaultValue={member.phone ?? ""} maxLength={30} placeholder="(47) 99999-1234" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Funcao
            <Select name="role" defaultValue={member.role}>
              {MEMBER_ROLES.filter((role) => role !== "owner" || actorRole === "owner").map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary">
            Salvar
          </Button>
        </form>
      )}

      {canEdit && member.status !== "inactive" && (
        <form action={saveMemberScheduleAction} className="mt-4 rounded-lg border border-neutral-200 p-3">
          <input type="hidden" name="member_id" value={member.id} />
          <p className="text-sm font-semibold">Escala de trabalho</p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            {WEEKDAY_LABELS.map((label, weekday) => (
              <label key={label} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  name="schedule_day"
                  value={weekday}
                  defaultChecked={member.schedule.some((e) => e.weekday === weekday)}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Inicio
              <Input name="schedule_start" type="time" defaultValue={member.schedule[0]?.start ?? "18:00"} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Fim
              <Input name="schedule_end" type="time" defaultValue={member.schedule[0]?.end ?? "23:00"} />
            </label>
            <Button type="submit" variant="secondary">Salvar escala</Button>
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            O funcionario ve a escala e recebe aviso no app quando o turno esta proximo (com o app
            aberto). Desmarque todos os dias para limpar.
          </p>
        </form>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {member.status === "active" && !isSelf && canEdit && (
          <form action={setTeamMemberStatusAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <input type="hidden" name="status" value="inactive" />
            <button type="submit" className="rounded-full border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700">
              Desativar acesso
            </button>
          </form>
        )}
        {member.status === "inactive" && canEdit && (
          <form action={setTeamMemberStatusAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <input type="hidden" name="status" value="active" />
            <button type="submit" className="rounded-full border border-green-300 px-3 py-1.5 text-sm font-medium text-green-700">
              Reativar
            </button>
          </form>
        )}
        {member.status === "pending" && canEdit && (
          <form action={regenerateInviteLinkAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <button type="submit" className="rounded-full border border-neutral-300 px-3 py-1.5 text-sm font-medium">
              Gerar novo link do convite
            </button>
          </form>
        )}
        {member.status === "pending" && canEdit && (
          <form action={removePendingInviteAction}>
            <input type="hidden" name="member_id" value={member.id} />
            <button type="submit" className="rounded-full border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700">
              Remover convite
            </button>
          </form>
        )}
      </div>
    </Card>
  );
}

/**
 * EQUIPE E OPERACAO - cadastro de funcionarios (dono/gerente).
 * Cada funcao tem sua tela: garcom, cozinha, entregador, atendente.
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
  // Ultimo resultado do e-mail automatico por funcionario (audit_logs,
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
      const when = new Date(row.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
      emailNotes.set(
        row.entity_id,
        row.action.endsWith("email_sent")
          ? `E-mail automatico: enviado em ${when}.`
          : row.action.endsWith("email_failed")
            ? `E-mail automatico: falhou em ${when}. ${row.after_data?.reason ?? ""} Use o link/WhatsApp ou gere um novo link.`
            : "E-mail automatico: desligado (Brevo nao configurado). Use copiar link ou WhatsApp.",
      );
    }
  } catch {
    /* nota opcional */
  }
  try {
    members = await listTeamMembers(client, manager.tenantId);
  } catch {
    loadError = "Nao foi possivel carregar a equipe. Se a migration 0020 ainda nao foi aplicada, aplique-a no SQL Editor.";
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Equipe</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Cadastre cada funcionario com a funcao dele. Garcom, cozinha e entregador tem telas proprias de operacao;
          voce continua vendo tudo. O funcionario cria a propria senha — voce nunca ve nem define a senha dele.
        </p>
      </div>

      {searchParams.saved && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">
            {searchParams.saved === "invite" || searchParams.saved === "invite-link"
              ? searchParams.email_status === "sent"
                ? "Convite pronto e e-mail enviado automaticamente para o funcionario. O link abaixo tambem funciona (copiar ou WhatsApp)."
                : searchParams.email_status === "failed"
                  ? "Convite pronto, mas o e-mail automatico falhou (veja a nota no funcionario). Copie o link abaixo ou envie no WhatsApp."
                  : "Convite pronto: copie o link abaixo ou envie no WhatsApp. E-mail automatico esta desligado (Brevo nao configurado)."
              : searchParams.saved === "invite-no-link"
                ? "Funcionario cadastrado, mas o link de convite exige a migration 0021 aplicada. Por enquanto, peca para ele criar a conta com o mesmo e-mail."
                : searchParams.saved === "schedule"
                  ? "Escala salva."
                  : "Equipe atualizada."}
          </p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{decodeURIComponent(searchParams.error)}</p>
        </Card>
      )}
      {loadError && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">{loadError}</p>
        </Card>
      )}

      <Card className={emailOn ? "border-green-300 bg-green-50" : "border-amber-300 bg-amber-50"}>
        <p className="text-sm text-neutral-800">
          {emailOn
            ? "E-mail automatico do convite: LIGADO (Brevo). Ao cadastrar ou gerar novo link, o funcionario recebe o convite por e-mail; o link e o WhatsApp continuam disponiveis."
            : "E-mail automatico do convite: DESLIGADO. Para ligar gratis: crie a conta no Brevo, verifique o remetente e configure BREVO_API_KEY e EMAIL_FROM nas variaveis do Cloudflare Pages (passo a passo no relatorio de e-mail automatico). Ate la, envie pelo link/WhatsApp."}
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Cadastrar funcionario</h2>
        <form action={inviteTeamMemberAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nome
            <Input name="display_name" required maxLength={80} placeholder="Ex.: Maria Garcom" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            E-mail (o mesmo que ele vai usar para entrar)
            <Input name="email" type="email" required maxLength={160} placeholder="maria@email.com" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Telefone/WhatsApp (para enviar o convite)
            <Input name="phone" maxLength={30} placeholder="(47) 99999-1234" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Funcao
            <Select name="role" defaultValue="waiter">
              {MEMBER_ROLES.filter((role) => role !== "owner" || manager.role === "owner").map((role) => (
                <option key={role} value={role}>
                  {MEMBER_ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex items-end">
            <Button type="submit">Cadastrar e convidar</Button>
          </div>
        </form>
        <ul className="mt-4 space-y-1 text-xs text-neutral-500">
          {MEMBER_ROLES.map((role) => (
            <li key={role}>
              <strong>{MEMBER_ROLE_LABELS[role]}:</strong> {ROLE_HELP[role]}
            </li>
          ))}
        </ul>
      </Card>

      <section aria-label="Funcionarios" className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">Funcionarios ({members.length})</h2>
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
    </div>
  );
}
