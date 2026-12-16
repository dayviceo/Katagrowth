// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { MEMBER_ROLE_LABELS, MEMBER_ROLES, canManageTeam } from "@/lib/auth/roles";
import { createSessionClient } from "@/lib/supabase/server";
import { listTeamMembers } from "@/modules/team/service";
import { AVAILABILITY_LABELS, MEMBER_STATUS_LABELS, type TeamMember } from "@/modules/team/types";
import {
  editTeamMemberAction,
  inviteTeamMemberAction,
  removePendingInviteAction,
  setTeamMemberStatusAction,
} from "@/app/(manager)/manager/team/actions";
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

function MemberCard({ member, actorRole, actorId }: { member: TeamMember; actorRole: string; actorId: string | null }) {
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
          {member.status === "pending" && (
            <p className="mt-1 text-xs text-amber-700">
              Aguardando a pessoa criar a conta em /manager/signup com este e-mail e entrar. O acesso ativa sozinho.
            </p>
          )}
        </div>
      </div>

      {canEdit && (
        <form action={editTeamMemberAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <input type="hidden" name="member_id" value={member.id} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nome
            <Input name="display_name" defaultValue={member.display_name ?? ""} required maxLength={80} />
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
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  if (!canManageTeam(manager.role)) redirect("/manager?error=role");
  const client = createSessionClient();
  let members: TeamMember[] = [];
  let loadError: string | null = null;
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
            {searchParams.saved === "invite"
              ? "Funcionario cadastrado. Peca para ele criar a conta em /manager/signup com o mesmo e-mail e entrar — o acesso ativa sozinho."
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
          <MemberCard key={member.id} member={member} actorRole={manager.role} actorId={manager.user.id} />
        ))}
      </section>
    </div>
  );
}
