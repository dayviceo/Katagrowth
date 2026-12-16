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
  regenerateInviteLink,
  removePendingInvite,
  saveMemberSchedule,
  setTeamMemberStatus,
} from "@/modules/team/service";
import { isValidScheduleEntry, type ScheduleEntry } from "@/modules/team/schedule";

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
    phone: formText(formData, "phone"),
    role,
  });
  if (!parsed.success || !isMemberRole(role)) {
    redirect(`/manager/team?error=${encodeURIComponent(parsed.success ? "Funcao invalida." : parsed.error.issues[0]?.message ?? "Confira os campos.")}`);
  }
  let inviteToken: string | null = null;
  let memberId = "";
  try {
    const result = await inviteTeamMember(
      service,
      manager.tenantId,
      { userId: manager.user.id, role: manager.role },
      { displayName: parsed.data.displayName, email: parsed.data.email, phone: parsed.data.phone, role },
    );
    inviteToken = result.inviteToken;
    memberId = result.member.id;
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect(
    inviteToken
      ? `/manager/team?saved=invite&invite_member=${memberId}&invite_token=${inviteToken}`
      : "/manager/team?saved=invite-no-link",
  );
}

export async function editTeamMemberAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const role = formText(formData, "role");
  const parsed = teamMemberEditSchema.safeParse({
    memberId: formText(formData, "member_id"),
    displayName: formText(formData, "display_name"),
    phone: formText(formData, "phone"),
    role,
  });
  if (!parsed.success || !isMemberRole(role)) {
    redirect(`/manager/team?error=${encodeURIComponent(parsed.success ? "Funcao invalida." : parsed.error.issues[0]?.message ?? "Confira os campos.")}`);
  }
  try {
    await editTeamMember(service, manager.tenantId, { userId: manager.user.id, role: manager.role }, {
      memberId: parsed.data.memberId,
      displayName: parsed.data.displayName,
      phone: parsed.data.phone,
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

export async function regenerateInviteLinkAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const memberId = formText(formData, "member_id");
  if (!memberId) redirect("/manager/team?error=invalid");
  let token = "";
  try {
    token = await regenerateInviteLink(
      service,
      manager.tenantId,
      { userId: manager.user.id, role: manager.role },
      memberId,
    );
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect(`/manager/team?saved=invite-link&invite_member=${memberId}&invite_token=${token}`);
}

/** Escala simples: dias marcados + inicio/fim iguais para os dias. */
export async function saveMemberScheduleAction(formData: FormData): Promise<void> {
  const { manager, service } = await teamContext();
  const memberId = formText(formData, "member_id");
  const start = formText(formData, "schedule_start");
  const end = formText(formData, "schedule_end");
  const days = formData.getAll("schedule_day").map((d) => Number.parseInt(String(d), 10));
  const schedule: ScheduleEntry[] = days
    .map((weekday) => ({ weekday, start, end }))
    .filter(isValidScheduleEntry);
  if (!memberId || (days.length > 0 && schedule.length !== days.length)) {
    redirect(
      `/manager/team?error=${encodeURIComponent("Escala invalida: confira os dias e os horarios (inicio antes do fim).")}`,
    );
  }
  try {
    await saveMemberSchedule(
      service,
      manager.tenantId,
      { userId: manager.user.id, role: manager.role },
      memberId,
      schedule,
    );
  } catch (e) {
    fail(e);
  }
  revalidatePath("/manager/team");
  redirect("/manager/team?saved=schedule");
}
