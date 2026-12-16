"use server";

/**
 * EQUIPE E OPERACAO - cadastro de funcionarios (dono/gerente).
 * Convite por e-mail: o funcionario cria a propria conta em
 * /manager/signup com o mesmo e-mail e o vinculo ativa ao entrar.
 * Ninguem define nem ve a senha do outro.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canManageTeam, isMemberRole } from "@/lib/auth/roles";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { teamMemberEditSchema, teamMemberSchema } from "@/modules/team/schemas";
import {
  editTeamMember,
  inviteTeamMember,
  removePendingInvite,
  setTeamMemberStatus,
} from "@/modules/team/service";

async function teamContext() {
  const { manager } = await getManagerContext();
  if (!canManageTeam(manager.role)) redirect("/manager?error=role");
  return { manager, service: createServiceRoleClient() };
}

function fail(e: unknown): never {
  const message = e instanceof Error ? e.message : "";
  redirect(`/manager/team?error=${encodeURIComponent(message.slice(0, 160) || "save")}`);
}

export async function inviteTeamMemberAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const role = formText(formData, "role");
  const parsed = teamMemberSchema.safeParse({
    displayName: formText(formData, "display_name"),
    email: formText(formData, "email"),
    role,
  });
  if (!parsed.success || !isMemberRole(role)) {
    redirect(`/manager/team?error=${encodeURIComponent(parsed.success ? "Funcao invalida." : parsed.error.issues[0]?.message ?? "Confira os campos.")}`);
  }
  try {
    await inviteTeamMember(service, manager.tenantId, { userId: manager.user.id, role: manager.role }, {
      displayName: parsed.data.displayName,
      email: parsed.data.email,
      role,
    });
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect("/manager/team?saved=invite");
}

export async function editTeamMemberAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const role = formText(formData, "role");
  const parsed = teamMemberEditSchema.safeParse({
    memberId: formText(formData, "member_id"),
    displayName: formText(formData, "display_name"),
    role,
  });
  if (!parsed.success || !isMemberRole(role)) {
    redirect(`/manager/team?error=${encodeURIComponent(parsed.success ? "Funcao invalida." : parsed.error.issues[0]?.message ?? "Confira os campos.")}`);
  }
  try {
    await editTeamMember(service, manager.tenantId, { userId: manager.user.id, role: manager.role }, {
      memberId: parsed.data.memberId,
      displayName: parsed.data.displayName,
      role,
    });
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect("/manager/team?saved=edit");
}

export async function setTeamMemberStatusAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const memberId = formText(formData, "member_id");
  const status = formText(formData, "status");
  if (!memberId || (status !== "active" && status !== "inactive")) redirect("/manager/team?error=invalid");
  try {
    await setTeamMemberStatus(
      service,
      manager.tenantId,
      { userId: manager.user.id, role: manager.role },
      memberId,
      status,
    );
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  revalidatePath("/manager/orders");
  redirect("/manager/team?saved=status");
}

export async function removePendingInviteAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const memberId = formText(formData, "member_id");
  if (!memberId) redirect("/manager/team?error=invalid");
  try {
    await removePendingInvite(service, manager.tenantId, { userId: manager.user.id, role: manager.role }, memberId);
  } catch (e) {
    if (e instanceof OrderValidationError) fail(e);
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect("/manager/team?saved=removed");
}
