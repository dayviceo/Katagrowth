/**
 * team - serviço de EQUIPE E OPERACAO.
 *
 * Escrita de equipe/disponibilidade/atribuição passa pelo service_role
 * no servidor, DEPOIS de validar a função do ator nas actions: a RLS
 * de tenant_members (0008) só permite leitura para membros, e liberar
 * update de membro por policy permitiria um garçom promover a própria
 * função via API direta. Mesmo padrão do Master (service_role após
 * revalidar quem pede). Leitura de listagem usa o cliente de sessão
 * (RLS do tenant). Tenant SEMPRE da sessão, nunca do cliente.
 *
 * Convite: dono/gerente cadastra nome+e-mail+função (status pending,
 * sem user_id). O funcionário cria a conta em /manager/signup (ou já
 * tem conta) com o MESMO e-mail; ao entrar, activatePendingInvites
 * vincula user_id e ativa. Ninguem ve nem define a senha do outro.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { canManageTeam, isMemberRole, type MemberRole } from "@/lib/auth/roles";
import { OrderValidationError } from "@/modules/orders/pricing";
import type { Fulfillment } from "@/modules/orders/types";
import { assignmentExpired, canTakeAnother, pickAssignee, type AssignmentCandidate } from "@/modules/team/assignment";
import { generateInviteToken, hashInviteToken, inviteExpiryFrom, inviteState, type InviteState } from "@/modules/team/invite";
import { parseSchedule, type ScheduleEntry } from "@/modules/team/schedule";
import { createNotification, notifyManagers, notifyRoles } from "@/modules/notifications/service";
import { buildInviteAcceptedEmail, emailConfigured, sendEmailViaBrevo } from "@/modules/email/brevo";
import { MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { normalizeEmail } from "@/modules/team/schemas";
import {
  DEFAULT_OPERATION_SETTINGS,
  deliveryRoleFor,
  type MemberAvailability,
  type OperationSettings,
  type TeamMember,
} from "@/modules/team/types";

const TEAM_COLUMNS =
  "id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, phone, schedule, invite_expires_at, invite_used_at, created_at, updated_at";
const TEAM_COLUMNS_0020 =
  "id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, created_at, updated_at";
const LEGACY_TEAM_COLUMNS = "id, tenant_id, user_id, role, created_at";

function withTeamDefaults(row: Record<string, unknown>): TeamMember {
  const member = {
    display_name: null,
    invited_email: null,
    status: "active",
    availability: "offline",
    last_assigned_at: null,
    phone: null,
    schedule: [],
    ...row,
  } as unknown as TeamMember;
  member.schedule = parseSchedule((row as { schedule?: unknown }).schedule);
  return member;
}

function isMissingTeamColumn(error: { message?: string } | null): boolean {
  return (
    !!error &&
    /display_name|invited_email|availability|last_assigned_at|operation_settings|assigned_member_id|assigned_at|delivery_started_at|table_selection|phone|schedule|invite_token_hash|invite_expires_at|invite_used_at|accept_timeout_seconds|assignment_state|assignment_deadline_at|assignment_declined_member_ids/.test(
      error.message ?? "",
    )
  );
}

async function recordTeamAudit(
  service: SupabaseClient,
  input: {
    actorId: string | null;
    tenantId: string;
    action: string;
    entity: string;
    entityId?: string | null;
    after?: Record<string, unknown> | null;
  },
): Promise<void> {
  const { error } = await service.from("audit_logs").insert({
    actor_id: input.actorId,
    tenant_id: input.tenantId,
    action: input.action,
    entity: input.entity,
    entity_id: input.entityId ?? null,
    before_data: null,
    after_data: input.after ?? null,
  });
  if (error) throw new Error(`Falha ao gravar auditoria: ${error.message}`);
}

/* ---------------- leitura (sessão, RLS do tenant) ---------------- */

export async function listTeamMembers(client: SupabaseClient, tenantId: string): Promise<TeamMember[]> {
  let { data, error }: { data: unknown; error: { message: string } | null } = await client
    .from("tenant_members")
    .select(TEAM_COLUMNS)
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });
  if (isMissingTeamColumn(error)) {
    ({ data, error } = await client
      .from("tenant_members")
      .select(TEAM_COLUMNS_0020)
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: true }));
  }
  if (isMissingTeamColumn(error)) {
    ({ data, error } = await client
      .from("tenant_members")
      .select(LEGACY_TEAM_COLUMNS)
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: true }));
  }
  if (error) throw new Error(`Falha ao listar equipe: ${error.message}`);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(withTeamDefaults);
}

export async function getOperationSettings(
  client: SupabaseClient,
  tenantId: string,
): Promise<OperationSettings> {
  let { data, error }: { data: unknown; error: { message: string } | null } = await client
    .from("operation_settings")
    .select("auto_assign, kitchen_flow, max_simultaneous, accept_timeout_seconds")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  if (isMissingTeamColumn(error)) {
    ({ data, error } = await client
      .from("operation_settings")
      .select("auto_assign, kitchen_flow, max_simultaneous")
      .eq("tenant_id", tenantId)
      .limit(1)
      .maybeSingle());
  }
  if (error || !data) return { ...DEFAULT_OPERATION_SETTINGS };
  const row = data as {
    auto_assign: boolean;
    kitchen_flow: string;
    max_simultaneous: number;
    accept_timeout_seconds?: number;
  };
  return {
    autoAssign: row.auto_assign !== false,
    kitchenFlow: row.kitchen_flow === "auto" ? "auto" : "manual",
    maxSimultaneous: row.max_simultaneous === 2 ? 2 : 1,
    acceptTimeoutSeconds:
      typeof row.accept_timeout_seconds === "number" &&
      row.accept_timeout_seconds >= 15 &&
      row.accept_timeout_seconds <= 600
        ? row.accept_timeout_seconds
        : 60,
  };
}

export async function saveOperationSettings(
  service: SupabaseClient,
  tenantId: string,
  actorId: string,
  settings: OperationSettings,
): Promise<void> {
  let { error } = await service.from("operation_settings").upsert(
    {
      tenant_id: tenantId,
      auto_assign: settings.autoAssign,
      kitchen_flow: settings.kitchenFlow,
      max_simultaneous: settings.maxSimultaneous,
      accept_timeout_seconds: settings.acceptTimeoutSeconds,
    },
    { onConflict: "tenant_id" },
  );
  if (isMissingTeamColumn(error)) {
    ({ error } = await service.from("operation_settings").upsert(
      {
        tenant_id: tenantId,
        auto_assign: settings.autoAssign,
        kitchen_flow: settings.kitchenFlow,
        max_simultaneous: settings.maxSimultaneous,
      },
      { onConflict: "tenant_id" },
    ));
  }
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Configuração de operação ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao salvar operação: ${error.message}`,
    );
  }
  await recordTeamAudit(service, {
    actorId,
    tenantId,
    action: "operation.settings.update",
    entity: "operation_settings",
    entityId: tenantId,
    after: { ...settings },
  });
  if (settings.autoAssign) await assignReadyOrders(service, tenantId, actorId);
}

/* ---------------- equipe (dono/gerente, via service_role) ---------------- */

function assertCanManageTarget(actorRole: MemberRole, targetRole: MemberRole): void {
  if (!canManageTeam(actorRole)) {
    throw new OrderValidationError("Somente o dono ou o gerente gerenciam a equipe.");
  }
  if (targetRole === "owner" && actorRole !== "owner") {
    throw new OrderValidationError("Somente o dono gerencia outro dono.");
  }
}

async function loadMember(service: SupabaseClient, tenantId: string, memberId: string): Promise<TeamMember> {
  let { data, error }: { data: unknown; error: { message: string } | null } = await service
    .from("tenant_members")
    .select(TEAM_COLUMNS)
    .eq("id", memberId)
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  if (isMissingTeamColumn(error)) {
    ({ data, error } = await service
      .from("tenant_members")
      .select(TEAM_COLUMNS_0020)
      .eq("id", memberId)
      .eq("tenant_id", tenantId)
      .limit(1)
      .maybeSingle());
  }
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Equipe ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao buscar funcionário: ${error.message}`,
    );
  }
  if (!data) throw new OrderValidationError("Funcionário não encontrado neste restaurante.");
  return withTeamDefaults(data as unknown as Record<string, unknown>);
}

export interface InviteResult {
  member: TeamMember;
  /** Token puro do link /convite/[token]; null sem a migration 0021. */
  inviteToken: string | null;
}

/** Cadastra funcionário como convite pendente com link (0021). */
export async function inviteTeamMember(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  input: { displayName: string; email: string; role: MemberRole; phone?: string },
): Promise<InviteResult> {
  assertCanManageTarget(actor.role, input.role);
  const email = normalizeEmail(input.email);
  const { data: existing, error: readError } = await service
    .from("tenant_members")
    .select("id, status")
    .eq("tenant_id", tenantId)
    .ilike("invited_email", email)
    .limit(1)
    .maybeSingle();
  if (readError) {
    throw new Error(
      isMissingTeamColumn(readError)
        ? "Equipe ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao conferir convite: ${readError.message}`,
    );
  }
  if (existing) {
    throw new OrderValidationError(
      "Já existe um funcionário com esse e-mail neste restaurante. Edite ou reative o cadastro dele.",
    );
  }
  const inviteToken = generateInviteToken();
  const baseRow = {
    tenant_id: tenantId,
    user_id: null,
    role: input.role,
    display_name: input.displayName,
    invited_email: email,
    status: "pending",
    availability: "offline",
  };
  let { data, error }: { data: unknown; error: { message: string } | null } = await service
    .from("tenant_members")
    .insert({
      ...baseRow,
      phone: input.phone?.trim() || null,
      invite_token_hash: await hashInviteToken(inviteToken),
      invite_expires_at: inviteExpiryFrom(),
    })
    .select(TEAM_COLUMNS)
    .single();
  let token: string | null = inviteToken;
  if (isMissingTeamColumn(error)) {
    // Sem a 0021: convite por e-mail continua; link entra após aplicar.
    token = null;
    ({ data, error } = await service
      .from("tenant_members")
      .insert(baseRow)
      .select(TEAM_COLUMNS_0020)
      .single());
  }
  if (error || !data) throw new Error(`Falha ao cadastrar funcionário: ${error?.message ?? "sem retorno"}`);
  const member = withTeamDefaults(data as unknown as Record<string, unknown>);
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.invite",
    entity: "tenant_members",
    entityId: member.id,
    after: { display_name: input.displayName, invited_email: email, role: input.role },
  });
  return { member, inviteToken: token };
}

/** Gera um novo link de convite (inválida o anterior) para pendente. */
export async function regenerateInviteLink(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  memberId: string,
): Promise<{ token: string; member: TeamMember }> {
  const current = await loadMember(service, tenantId, memberId);
  assertCanManageTarget(actor.role, current.role);
  if (current.status !== "pending" || current.user_id) {
    throw new OrderValidationError("Link de convite só existe para funcionário pendente.");
  }
  const token = generateInviteToken();
  const { error } = await service
    .from("tenant_members")
    .update({
      invite_token_hash: await hashInviteToken(token),
      invite_expires_at: inviteExpiryFrom(),
      invite_used_at: null,
    })
    .eq("id", memberId)
    .eq("tenant_id", tenantId)
    .eq("status", "pending");
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Link de convite ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao gerar link: ${error.message}`,
    );
  }
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.invite.link_regenerated",
    entity: "tenant_members",
    entityId: memberId,
    after: { invited_email: current.invited_email },
  });
  return { token, member: current };
}

export interface InviteLookup {
  state: InviteState;
  member: TeamMember | null;
  tenantName: string | null;
  tenantSlug: string | null;
}

/** Le o convite pelo token do link (hash no servidor, service_role). */
export async function getInviteByToken(service: SupabaseClient, token: string): Promise<InviteLookup> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) {
    return { state: "invalid", member: null, tenantName: null, tenantSlug: null };
  }
  const hash = await hashInviteToken(token);
  const { data, error } = await service
    .from("tenant_members")
    .select(`${TEAM_COLUMNS}, invite_token_hash`)
    .eq("invite_token_hash", hash)
    .limit(1)
    .maybeSingle();
  if (error || !data) return { state: "invalid", member: null, tenantName: null, tenantSlug: null };
  const member = withTeamDefaults(data as unknown as Record<string, unknown>);
  const { data: tenant } = await service
    .from("tenants")
    .select("name, slug")
    .eq("id", member.tenant_id)
    .limit(1)
    .maybeSingle();
  const row = data as unknown as { invite_expires_at: string | null; invite_used_at: string | null };
  return {
    state: inviteState({ status: member.status, invite_expires_at: row.invite_expires_at, invite_used_at: row.invite_used_at }),
    member,
    tenantName: (tenant as { name?: string } | null)?.name ?? null,
    tenantSlug: (tenant as { slug?: string } | null)?.slug ?? null,
  };
}


/**
 * Aviso por e-mail ao(s) dono(s) quando um convite e aceito, pelo mesmo
 * canal Brevo gratuito. Best-effort total: sem configuração, sem e-mail
 * do dono ou com falha, retorna em silencio — nunca derruba a ativacao.
 * O e-mail do dono vem do Auth (admin), nunca de dado do cliente.
 */
async function emailOwnersInviteAccepted(
  service: SupabaseClient,
  tenantId: string,
  input: { employeeName: string; role: MemberRole },
): Promise<void> {
  try {
    if (!emailConfigured()) return;
    const [{ data: owners }, { data: tenant }] = await Promise.all([
      service
        .from("tenant_members")
        .select("user_id")
        .eq("tenant_id", tenantId)
        .eq("role", "owner")
        .eq("status", "active"),
      service.from("tenants").select("name").eq("id", tenantId).limit(1).maybeSingle(),
    ]);
    const restaurantName = (tenant as { name?: string } | null)?.name ?? "seu restaurante";
    const email = buildInviteAcceptedEmail({
      employeeName: input.employeeName,
      restaurantName,
      roleLabel: MEMBER_ROLE_LABELS[input.role],
    });
    for (const owner of (owners ?? []) as { user_id: string | null }[]) {
      if (!owner.user_id) continue;
      const { data } = await service.auth.admin.getUserById(owner.user_id);
      const ownerEmail = data?.user?.email;
      if (!ownerEmail) continue;
      await sendEmailViaBrevo({
        to: { email: ownerEmail },
        ...email,
        tags: ["katagrowth-convite-aceito"],
      });
    }
  } catch {
    /* aviso opcional: ativacao já gravada, nada a desfazer */
  }
}

/**
 * Ativa o convite pelo link após a pessoa provar a conta (login/Google
 * com o mesmo e-mail convidado). Marca usado e avisa dono/gerente.
 */
export async function activateInviteByToken(
  service: SupabaseClient,
  token: string,
  user: User,
): Promise<TeamMember> {
  const lookup = await getInviteByToken(service, token);
  if (lookup.state !== "valid" || !lookup.member) {
    throw new OrderValidationError(
      lookup.state === "used"
        ? "Este convite já foi usado. Entre pelo login."
        : "Este link de convite não está mais válido. Peça um novo ao dono.",
    );
  }
  const member = lookup.member;
  const email = user.email ? normalizeEmail(user.email) : null;
  if (!email || !member.invited_email || normalizeEmail(member.invited_email) !== email) {
    throw new OrderValidationError(
      `Entre com o e-mail convidado (${member.invited_email ?? "o e-mail do cadastro"}) para ativar este acesso.`,
    );
  }
  const { data: updated, error } = await service
    .from("tenant_members")
    .update({
      user_id: user.id,
      status: "active",
      availability: "offline",
      invite_used_at: new Date().toISOString(),
    })
    .eq("id", member.id)
    .eq("status", "pending")
    .select(TEAM_COLUMNS)
    .maybeSingle();
  if (error) {
    if (error.code === "23505") {
      throw new OrderValidationError("Você já tem acesso a este restaurante com outra conta. Entre pelo login.");
    }
    throw new Error(`Falha ao ativar convite: ${error.message}`);
  }
  if (!updated) throw new OrderValidationError("Este convite acabou de ser usado. Entre pelo login.");
  await service
    .from("profiles")
    .upsert(
      { user_id: user.id, name: member.display_name ?? email },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  await recordTeamAudit(service, {
    actorId: user.id,
    tenantId: member.tenant_id,
    action: "team.invite.activated_by_link",
    entity: "tenant_members",
    entityId: member.id,
    after: { invited_email: email, role: member.role },
  });
  await notifyManagers(service, member.tenant_id, {
    type: "invite_accepted",
    title: "Convite aceito",
    body: `${member.display_name ?? email} ativou o acesso como ${MEMBER_ROLE_LABELS[member.role]}.`,
    link: "/manager/team",
  });
  await emailOwnersInviteAccepted(service, member.tenant_id, {
    employeeName: member.display_name ?? email,
    role: member.role,
  });
  return withTeamDefaults(updated as unknown as Record<string, unknown>);
}

/** Salva a escala simples do funcionário (dono/gerente). */
export async function saveMemberSchedule(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  memberId: string,
  schedule: ScheduleEntry[],
): Promise<void> {
  const current = await loadMember(service, tenantId, memberId);
  assertCanManageTarget(actor.role, current.role);
  const { error } = await service
    .from("tenant_members")
    .update({ schedule })
    .eq("id", memberId)
    .eq("tenant_id", tenantId);
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Escala ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao salvar escala: ${error.message}`,
    );
  }
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.schedule.update",
    entity: "tenant_members",
    entityId: memberId,
    after: { schedule },
  });
  if (current.user_id && schedule.length > 0) {
    await createNotification(service, {
      tenantId,
      memberId,
      userId: current.user_id,
      type: "schedule_updated",
      title: "Sua escala foi atualizada",
      body: "Confira seus dias e horários de trabalho.",
      link: "/manager/notifications",
    });
  }
}

export async function editTeamMember(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  input: { memberId: string; displayName: string; role: MemberRole; phone?: string },
): Promise<TeamMember> {
  const current = await loadMember(service, tenantId, input.memberId);
  assertCanManageTarget(actor.role, current.role);
  assertCanManageTarget(actor.role, input.role);
  if (current.role === "owner" && input.role !== "owner") {
    const owners = await countActiveOwners(service, tenantId);
    if (owners <= 1) throw new OrderValidationError("O restaurante precisa de pelo menos um dono ativo.");
  }
  let { data, error }: { data: unknown; error: { message: string } | null } = await service
    .from("tenant_members")
    .update({ display_name: input.displayName, role: input.role, phone: input.phone?.trim() || null })
    .eq("id", input.memberId)
    .eq("tenant_id", tenantId)
    .select(TEAM_COLUMNS)
    .single();
  if (isMissingTeamColumn(error)) {
    ({ data, error } = await service
      .from("tenant_members")
      .update({ display_name: input.displayName, role: input.role })
      .eq("id", input.memberId)
      .eq("tenant_id", tenantId)
      .select(TEAM_COLUMNS_0020)
      .single());
  }
  if (error || !data) throw new Error(`Falha ao editar funcionário: ${error?.message ?? "sem retorno"}`);
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.edit",
    entity: "tenant_members",
    entityId: input.memberId,
    after: { display_name: input.displayName, role: input.role },
  });
  return withTeamDefaults(data as unknown as Record<string, unknown>);
}

async function countActiveOwners(service: SupabaseClient, tenantId: string): Promise<number> {
  const { count, error } = await service
    .from("tenant_members")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("role", "owner")
    .eq("status", "active");
  if (error) throw new Error(`Falha ao contar donos: ${error.message}`);
  return count ?? 0;
}

/** Desativa/reativa. Desativar devolve pedidos prontos não iniciados para a fila. */
export async function setTeamMemberStatus(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  memberId: string,
  status: "active" | "inactive",
): Promise<void> {
  const current = await loadMember(service, tenantId, memberId);
  assertCanManageTarget(actor.role, current.role);
  if (current.user_id === actor.userId && status === "inactive") {
    throw new OrderValidationError("Você não pode desativar o próprio acesso.");
  }
  if (current.role === "owner" && status === "inactive" && (await countActiveOwners(service, tenantId)) <= 1) {
    throw new OrderValidationError("O restaurante precisa de pelo menos um dono ativo.");
  }
  const { error } = await service
    .from("tenant_members")
    .update({ status, availability: status === "inactive" ? "offline" : current.availability })
    .eq("id", memberId)
    .eq("tenant_id", tenantId);
  if (error) throw new Error(`Falha ao atualizar funcionário: ${error.message}`);
  if (status === "inactive") {
    await service
      .from("orders")
      .update({ assigned_member_id: null, assigned_at: null, assignment_state: null, assignment_deadline_at: null })
      .eq("tenant_id", tenantId)
      .eq("assigned_member_id", memberId)
      .eq("status", "ready")
      .is("delivery_started_at", null);
    await assignReadyOrders(service, tenantId, actor.userId);
  }
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: status === "inactive" ? "team.deactivate" : "team.reactivate",
    entity: "tenant_members",
    entityId: memberId,
    after: { status },
  });
}

/** Remove convite ainda pendente (quem já entrou e desativado, não apagado). */
export async function removePendingInvite(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  memberId: string,
): Promise<void> {
  const current = await loadMember(service, tenantId, memberId);
  assertCanManageTarget(actor.role, current.role);
  if (current.status !== "pending" || current.user_id) {
    throw new OrderValidationError("So convite pendente pode ser removido. Quem já entrou, desative.");
  }
  const { error } = await service
    .from("tenant_members")
    .delete()
    .eq("id", memberId)
    .eq("tenant_id", tenantId)
    .eq("status", "pending");
  if (error) throw new Error(`Falha ao remover convite: ${error.message}`);
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.invite.remove",
    entity: "tenant_members",
    entityId: memberId,
    after: { invited_email: current.invited_email },
  });
}

/**
 * Ativa convites pendentes do e-mail que acabou de entrar e garante o
 * perfil. Chamado no login/cadastro e no portão do Manager. Retorna
 * quantos vinculos foram ativados.
 */
export async function activatePendingInvites(service: SupabaseClient, user: User): Promise<number> {
  const email = user.email ? normalizeEmail(user.email) : null;
  if (!email) return 0;
  const { data: pending, error } = await service
    .from("tenant_members")
    .select("id, tenant_id, display_name, role")
    .eq("status", "pending")
    .ilike("invited_email", email);
  if (error) {
    if (isMissingTeamColumn(error)) return 0;
    throw new Error(`Falha ao ativar convite: ${error.message}`);
  }
  let activated = 0;
  for (const invite of (pending ?? []) as { id: string; tenant_id: string; display_name: string | null; role: MemberRole }[]) {
    let { data: updated, error: updateError }: { data: unknown; error: { message: string; code?: string } | null } =
      await service
        .from("tenant_members")
        .update({
          user_id: user.id,
          status: "active",
          availability: "offline",
          invite_used_at: new Date().toISOString(),
        })
        .eq("id", invite.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
    if (isMissingTeamColumn(updateError)) {
      ({ data: updated, error: updateError } = await service
        .from("tenant_members")
        .update({ user_id: user.id, status: "active", availability: "offline" })
      .eq("id", invite.id)
      .eq("status", "pending")
        .select("id")
        .maybeSingle());
    }
    if (updateError) {
      // Já e membro deste tenant com outra linha: convite vira redundante.
      if (updateError.code === "23505") {
        await service.from("tenant_members").delete().eq("id", invite.id).eq("status", "pending");
        continue;
      }
      throw new Error(`Falha ao ativar convite: ${updateError.message}`);
    }
    if (updated) {
      activated++;
      await recordTeamAudit(service, {
        actorId: user.id,
        tenantId: invite.tenant_id,
        action: "team.invite.activated",
        entity: "tenant_members",
        entityId: invite.id,
        after: { invited_email: email },
      });
      await notifyManagers(service, invite.tenant_id, {
        type: "invite_accepted",
        title: "Convite aceito",
        body: `${invite.display_name ?? email} ativou o acesso à equipe.`,
        link: "/manager/team",
      });
      await emailOwnersInviteAccepted(service, invite.tenant_id, {
        employeeName: invite.display_name ?? email,
        role: invite.role,
      });
    }
  }
  if (activated > 0) {
    const name =
      ((pending ?? [])[0] as { display_name?: string | null } | undefined)?.display_name ??
      (user.user_metadata?.name as string | undefined) ??
      email;
    await service
      .from("profiles")
      .upsert({ user_id: user.id, name }, { onConflict: "user_id", ignoreDuplicates: true });
  }
  return activated;
}

/* ---------------- atribuição automática ---------------- */

interface ReadyOrderRow {
  id: string;
  fulfillment: Fulfillment;
  assigned_member_id: string | null;
  assignment_declined_member_ids?: string[] | null;
  created_at: string;
}

/**
 * Vence atribuicoes aguardando aceite além do tempo limite: devolve
 * para a fila, registra quem deixou vencer (não recebe de novo) e
 * reatribui. Chamado ao atribuir e ao abrir a tela da função.
 */
export async function expireAssignments(
  service: SupabaseClient,
  tenantId: string,
  actorId: string | null,
): Promise<number> {
  const { data, error } = await service
    .from("orders")
    .select("id, assigned_member_id, assignment_state, assignment_deadline_at, assignment_declined_member_ids, delivery_started_at")
    .eq("tenant_id", tenantId)
    .eq("status", "ready")
    .eq("assignment_state", "awaiting_accept")
    .is("deleted_at", null);
  if (error) return 0;
  let expired = 0;
  for (const row of (data ?? []) as {
    id: string;
    assigned_member_id: string | null;
    assignment_state: string | null;
    assignment_deadline_at: string | null;
    assignment_declined_member_ids: string[] | null;
    delivery_started_at: string | null;
  }[]) {
    if (!assignmentExpired(row) || !row.assigned_member_id) continue;
    const declined = [...new Set([...(row.assignment_declined_member_ids ?? []), row.assigned_member_id])];
    const { data: updated } = await service
      .from("orders")
      .update({
        assigned_member_id: null,
        assigned_at: null,
        assignment_state: null,
        assignment_deadline_at: null,
        assignment_declined_member_ids: declined,
      })
      .eq("id", row.id)
      .eq("tenant_id", tenantId)
      .eq("status", "ready")
      .eq("assigned_member_id", row.assigned_member_id)
      .select("id")
      .maybeSingle();
    if (!updated) continue;
    expired++;
    await recordTeamAudit(service, {
      actorId,
      tenantId,
      action: "order.assignment_expired",
      entity: "orders",
      entityId: row.id,
      after: { member_id: row.assigned_member_id },
    });
    await notifyManagers(service, tenantId, {
      type: "assignment_expired",
      title: "Pedido sem aceite no tempo limite",
      body: "A atribuição venceu e o pedido foi devolvido para a fila.",
      link: "/manager/orders",
    });
  }
  if (expired > 0) await assignReadyOrders(service, tenantId, actorId, true);
  return expired;
}

async function loadCandidates(
  service: SupabaseClient,
  tenantId: string,
): Promise<{ candidates: AssignmentCandidate[]; members: TeamMember[] }> {
  let { data: membersData, error: membersError }: { data: unknown; error: { message: string } | null } =
    await service.from("tenant_members").select(TEAM_COLUMNS).eq("tenant_id", tenantId);
  if (isMissingTeamColumn(membersError)) {
    ({ data: membersData, error: membersError } = await service
      .from("tenant_members")
      .select(TEAM_COLUMNS_0020)
      .eq("tenant_id", tenantId));
  }
  if (membersError) throw membersError;
  const members = ((membersData ?? []) as unknown as Record<string, unknown>[]).map(withTeamDefaults);
  const { data: activeData, error: activeError } = await service
    .from("orders")
    .select("assigned_member_id")
    .eq("tenant_id", tenantId)
    .eq("status", "ready")
    .not("assigned_member_id", "is", null);
  if (activeError) throw activeError;
  const counts = new Map<string, number>();
  for (const row of (activeData ?? []) as { assigned_member_id: string }[]) {
    counts.set(row.assigned_member_id, (counts.get(row.assigned_member_id) ?? 0) + 1);
  }
  return {
    members,
    candidates: members.map((m) => ({ ...m, activeDeliveries: counts.get(m.id) ?? 0 })),
  };
}

/**
 * Atribui pedidos PRONTOS sem responsável (mesa->garçom,
 * delivery->entregador) a quem esta disponível, na fila justa.
 * Sem ninguem disponível, o pedido fica aguardando (visível no painel)
 * e e atribuído quando alguem ficar disponível/concluir uma entrega.
 * Retorna as atribuicoes feitas. Sem a 0020, não faz nada.
 */
export async function assignReadyOrders(
  service: SupabaseClient,
  tenantId: string,
  actorId: string | null,
  skipExpire = false,
): Promise<{ orderId: string; memberId: string }[]> {
  if (!skipExpire) await expireAssignments(service, tenantId, actorId).catch(() => 0);
  const settings = await getOperationSettings(service, tenantId);
  if (!settings.autoAssign) return [];
  let { data: waiting, error }: { data: unknown; error: { message: string } | null } = await service
    .from("orders")
    .select("id, fulfillment, assigned_member_id, assignment_declined_member_ids, created_at")
    .eq("tenant_id", tenantId)
    .eq("status", "ready")
    .is("assigned_member_id", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(50);
  if (isMissingTeamColumn(error)) {
    ({ data: waiting, error } = await service
      .from("orders")
      .select("id, fulfillment, assigned_member_id, created_at")
    .eq("tenant_id", tenantId)
    .eq("status", "ready")
    .is("assigned_member_id", null)
    .is("deleted_at", null)
      .eq("tenant_id", tenantId)
      .eq("status", "ready")
      .is("assigned_member_id", null)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(50));
  }
  if (error) {
    if (isMissingTeamColumn(error)) return [];
    throw new Error(`Falha ao buscar pedidos prontos: ${error.message}`);
  }
  const orders = ((waiting ?? []) as ReadyOrderRow[]).filter((o) => deliveryRoleFor(o.fulfillment) !== null);
  if (orders.length === 0) return [];

  let loaded: Awaited<ReturnType<typeof loadCandidates>>;
  try {
    loaded = await loadCandidates(service, tenantId);
  } catch (e) {
    if (isMissingTeamColumn(e as { message?: string })) return [];
    throw e;
  }
  const candidates = loaded.candidates;
  const assignments: { orderId: string; memberId: string }[] = [];
  for (const order of orders) {
    const pick = pickAssignee(candidates, tenantId, order.fulfillment, settings.maxSimultaneous, order.assignment_declined_member_ids ?? []);
    if (!pick) continue;
    const now = new Date().toISOString();
    const deadline = new Date(Date.now() + settings.acceptTimeoutSeconds * 1000).toISOString();
    let { data: updated, error: updateError }: { data: unknown; error: { message: string } | null } =
      await service
        .from("orders")
        .update({
          assigned_member_id: pick.id,
          assigned_at: now,
          assignment_state: "awaiting_accept",
          assignment_deadline_at: deadline,
        })
        .eq("id", order.id)
        .eq("tenant_id", tenantId)
        .eq("status", "ready")
        .is("assigned_member_id", null)
        .select("id")
        .maybeSingle();
    if (isMissingTeamColumn(updateError)) {
      ({ data: updated, error: updateError } = await service
        .from("orders")
        .update({ assigned_member_id: pick.id, assigned_at: now })
        .eq("id", order.id)
        .eq("tenant_id", tenantId)
        .eq("status", "ready")
        .is("assigned_member_id", null)
        .select("id")
        .maybeSingle());
    }
    if (updateError) throw new Error(`Falha ao atribuir pedido: ${updateError.message}`);
    if (!updated) continue;
    pick.activeDeliveries += 1;
    pick.last_assigned_at = now;
    await service.from("tenant_members").update({ last_assigned_at: now }).eq("id", pick.id).eq("tenant_id", tenantId);
    await recordTeamAudit(service, {
      actorId,
      tenantId,
      action: "order.assigned",
      entity: "orders",
      entityId: order.id,
      after: { assigned_member_id: pick.id, fulfillment: order.fulfillment },
    });
    await createNotification(service, {
      tenantId,
      memberId: pick.id,
      userId: loaded.members.find((m) => m.id === pick.id)?.user_id ?? null,
      type: "order_assigned",
      title: order.fulfillment === "table" ? "Pedido pronto para levar à mesa" : "Entrega pronta para você",
      body: `Aceite em até ${settings.acceptTimeoutSeconds} segundos na sua tela de trabalho.`,
      link: order.fulfillment === "table" ? "/manager/waiter" : "/manager/courier",
    });
    // O push da atribuição aguardando aceite sai do createNotification
    // acima (best-effort, sem duplicar apito).
    assignments.push({ orderId: order.id, memberId: pick.id });
  }
  return assignments;
}

/** Dono/gerente reatribui (ou desatribui) manualmente um pedido pronto. */
export async function reassignOrder(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  orderId: string,
  memberId: string | null,
): Promise<void> {
  if (!canManageTeam(actor.role) && actor.role !== "staff") {
    throw new OrderValidationError("Somente dono, gerente ou atendente reatribuem pedidos.");
  }
  const { data: order, error } = await service
    .from("orders")
    .select("id, fulfillment, status, delivery_started_at")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  if (!order) throw new OrderValidationError("Pedido não encontrado neste restaurante.");
  const row = order as { fulfillment: Fulfillment; status: string; delivery_started_at: string | null };
  if (row.status !== "ready") throw new OrderValidationError("Só pedido pronto pode ser (re)atribuído.");
  if (row.delivery_started_at) {
    throw new OrderValidationError("Este pedido já saiu para entrega; não dá para trocar o responsável.");
  }
  if (memberId) {
    const member = await loadMember(service, tenantId, memberId);
    const needed = deliveryRoleFor(row.fulfillment);
    if (!needed || member.role !== needed || member.status !== "active") {
      throw new OrderValidationError(
        needed === "waiter"
          ? "Escolha um garçom ativo para levar à mesa."
          : "Escolha um entregador ativo para o delivery.",
      );
    }
  }
  const now = new Date().toISOString();
  const settings = await getOperationSettings(service, tenantId);
  let { error: updateError }: { error: { message: string } | null } = await service
    .from("orders")
    .update({
      assigned_member_id: memberId,
      assigned_at: memberId ? now : null,
      assignment_state: memberId ? "awaiting_accept" : null,
      assignment_deadline_at: memberId
        ? new Date(Date.now() + settings.acceptTimeoutSeconds * 1000).toISOString()
        : null,
    })
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .eq("status", "ready");
  if (isMissingTeamColumn(updateError)) {
    ({ error: updateError } = await service
      .from("orders")
      .update({ assigned_member_id: memberId, assigned_at: memberId ? now : null })
      .eq("id", orderId)
      .eq("tenant_id", tenantId)
      .eq("status", "ready"));
  }
  if (updateError) throw new Error(`Falha ao reatribuir pedido: ${updateError.message}`);
  if (memberId) {
    await service.from("tenant_members").update({ last_assigned_at: now }).eq("id", memberId).eq("tenant_id", tenantId);
    const target = await loadMember(service, tenantId, memberId).catch(() => null);
    await createNotification(service, {
      tenantId,
      memberId,
      userId: target?.user_id ?? null,
      type: "order_assigned",
      title: "Pedido atribuído a você",
      body: "Abra sua tela de trabalho para aceitar.",
      link: row.fulfillment === "table" ? "/manager/waiter" : "/manager/courier",
    });
  }
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "order.reassigned",
    entity: "orders",
    entityId: orderId,
    after: { assigned_member_id: memberId },
  });
}

/* ---------------- disponibilidade e entregas (a própria pessoa) ---------------- */

export async function setAvailability(
  service: SupabaseClient,
  member: TeamMember,
  availability: MemberAvailability,
): Promise<void> {
  const { error } = await service
    .from("tenant_members")
    .update({ availability })
    .eq("id", member.id)
    .eq("tenant_id", member.tenant_id);
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Disponibilidade ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao atualizar disponibilidade: ${error.message}`,
    );
  }
  if (availability === "available") {
    await assignReadyOrders(service, member.tenant_id, member.user_id);
  }
}

async function loadAssignedOrder(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<{ id: string; fulfillment: Fulfillment; status: string; delivery_started_at: string | null }> {
  const { data, error } = await service
    .from("orders")
    .select("id, fulfillment, status, assigned_member_id, delivery_started_at")
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  if (!data) throw new OrderValidationError("Pedido não encontrado neste restaurante.");
  const row = data as {
    id: string;
    fulfillment: Fulfillment;
    status: string;
    assigned_member_id: string | null;
    delivery_started_at: string | null;
  };
  if (row.assigned_member_id !== member.id) {
    throw new OrderValidationError("Este pedido não está atribuído a você.");
  }
  // Garçom só leva mesa, entregador só leva delivery — mesmo se uma
  // reatribuicao manual antiga tiver cruzado os tipos.
  if (deliveryRoleFor(row.fulfillment) !== member.role) {
    throw new OrderValidationError(
      member.role === "waiter"
        ? "Garçom só opera pedidos de mesa."
        : "Entregador só opera pedidos delivery.",
    );
  }
  return row;
}

/** "Indo levar/entregar": marca saida e fica OCUPADO (não apita outro). */
export async function startDelivery(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const order = await loadAssignedOrder(service, member, orderId);
  if (order.status !== "ready") throw new OrderValidationError("Este pedido não está pronto para sair.");
  if (!order.delivery_started_at) {
    let { error }: { error: { message: string } | null } = await service
      .from("orders")
      .update({
        delivery_started_at: new Date().toISOString(),
        assignment_state: "accepted",
        assignment_deadline_at: null,
      })
      .eq("id", orderId)
      .eq("tenant_id", member.tenant_id)
      .eq("status", "ready")
      .eq("assigned_member_id", member.id);
    if (isMissingTeamColumn(error)) {
      ({ error } = await service
        .from("orders")
        .update({ delivery_started_at: new Date().toISOString() })
      .eq("id", orderId)
      .eq("tenant_id", member.tenant_id)
      .eq("status", "ready")
        .eq("assigned_member_id", member.id));
    }
    if (error) throw new Error(`Falha ao marcar saida: ${error.message}`);
  }
  await service
    .from("tenant_members")
    .update({ availability: "busy" })
    .eq("id", member.id)
    .eq("tenant_id", member.tenant_id);
  await recordTeamAudit(service, {
    actorId: member.user_id,
    tenantId: member.tenant_id,
    action: "order.delivery_started",
    entity: "orders",
    entityId: orderId,
    after: { member_id: member.id, role: member.role },
  });
}

/** "Entregue": conclui o pedido e volta a ficar disponível (se livre). */
export async function completeDelivery(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const order = await loadAssignedOrder(service, member, orderId);
  if (order.status !== "ready") throw new OrderValidationError("Este pedido não está pronto para concluir.");
  const { data: updated, error } = await service
    .from("orders")
    .update({ status: "completed" })
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .eq("status", "ready")
    .eq("assigned_member_id", member.id)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Falha ao concluir entrega: ${error.message}`);
  if (!updated) throw new OrderValidationError("Pedido mudou de estado. Atualize a página.");
  const { error: historyError } = await service.from("order_status_history").insert({
    tenant_id: member.tenant_id,
    order_id: orderId,
    from_status: "ready",
    to_status: "completed",
    actor_id: member.user_id,
  });
  if (historyError) throw new Error(`Falha ao gravar histórico: ${historyError.message}`);

  const { count } = await service
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", member.tenant_id)
    .eq("status", "ready")
    .eq("assigned_member_id", member.id);
  const current = await loadMember(service, member.tenant_id, member.id).catch(() => member);
  if ((count ?? 0) === 0 && current.availability === "busy") {
    await service
      .from("tenant_members")
      .update({ availability: "available" })
      .eq("id", member.id)
      .eq("tenant_id", member.tenant_id);
  }
  await recordTeamAudit(service, {
    actorId: member.user_id,
    tenantId: member.tenant_id,
    action: "order.delivered",
    entity: "orders",
    entityId: orderId,
    after: { member_id: member.id, role: member.role },
  });
  await assignReadyOrders(service, member.tenant_id, member.user_id);
}

/**
 * Recusar a atribuição no alerta tela cheia: devolve para a fila,
 * registra quem recusou (não recebe este pedido de novo), avisa o
 * dono e reatribui ao próximo disponível.
 */
export async function declineAssignment(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const order = await loadAssignedOrder(service, member, orderId);
  if (order.status !== "ready" || order.delivery_started_at) {
    throw new OrderValidationError("Este pedido não pode mais ser recusado.");
  }
  const { data: row } = await service
    .from("orders")
    .select("assignment_declined_member_ids")
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .limit(1)
    .maybeSingle();
  const declined = [
    ...new Set([
      ...(((row as { assignment_declined_member_ids?: string[] } | null)?.assignment_declined_member_ids) ?? []),
      member.id,
    ]),
  ];
  const { data: updated, error } = await service
    .from("orders")
    .update({
      assigned_member_id: null,
      assigned_at: null,
      assignment_state: null,
      assignment_deadline_at: null,
      assignment_declined_member_ids: declined,
    })
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .eq("status", "ready")
    .eq("assigned_member_id", member.id)
    .is("delivery_started_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Recusar atribuição ainda não está liberado neste ambiente. Tente de novo mais tarde."
        : `Falha ao recusar pedido: ${error.message}`,
    );
  }
  if (!updated) throw new OrderValidationError("Pedido mudou de estado. Atualize a página.");
  await recordTeamAudit(service, {
    actorId: member.user_id,
    tenantId: member.tenant_id,
    action: "order.assignment_declined",
    entity: "orders",
    entityId: orderId,
    after: { member_id: member.id, role: member.role },
  });
  await notifyManagers(service, member.tenant_id, {
    type: "assignment_declined",
    title: "Atribuicao recusada",
    body: `${member.display_name ?? "Funcionário"} recusou um pedido pronto; ele voltou para a fila.`,
    link: "/manager/orders",
  });
  await assignReadyOrders(service, member.tenant_id, member.user_id, true);
}

/** Aceitar manualmente um pedido pronto sem dono (ex.: segundo simultaneo). */
export async function takeReadyOrder(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const settings = await getOperationSettings(service, member.tenant_id);
  const { data: order, error } = await service
    .from("orders")
    .select("id, fulfillment, status, assigned_member_id")
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao buscar pedido: ${error.message}`);
  if (!order) throw new OrderValidationError("Pedido não encontrado neste restaurante.");
  const row = order as { fulfillment: Fulfillment; status: string; assigned_member_id: string | null };
  if (row.status !== "ready" || row.assigned_member_id) {
    throw new OrderValidationError("Este pedido não está mais aguardando responsável.");
  }
  const { count } = await service
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", member.tenant_id)
    .eq("status", "ready")
    .eq("assigned_member_id", member.id);
  if (
    !canTakeAnother(
      { role: member.role, status: member.status, activeDeliveries: count ?? 0 },
      row.fulfillment,
      settings.maxSimultaneous,
    )
  ) {
    throw new OrderValidationError(
      settings.maxSimultaneous === 1
        ? "Você já está com uma entrega. Conclua-a ou peça ao dono para permitir 2 simultâneas."
        : "Você já está no limite de entregas simultâneas.",
    );
  }
  const now = new Date().toISOString();
  let { data: updated, error: updateError }: { data: unknown; error: { message: string } | null } =
    await service
      .from("orders")
      .update({
        assigned_member_id: member.id,
        assigned_at: now,
        assignment_state: "accepted",
        assignment_deadline_at: null,
      })
      .eq("id", orderId)
      .eq("tenant_id", member.tenant_id)
      .eq("status", "ready")
      .is("assigned_member_id", null)
      .select("id")
      .maybeSingle();
  if (isMissingTeamColumn(updateError)) {
    ({ data: updated, error: updateError } = await service
      .from("orders")
      .update({ assigned_member_id: member.id, assigned_at: now })
      .eq("id", orderId)
      .eq("tenant_id", member.tenant_id)
      .eq("status", "ready")
      .is("assigned_member_id", null)
      .select("id")
      .maybeSingle());
  }
  if (updateError) throw new Error(`Falha ao pegar pedido: ${updateError.message}`);
  if (!updated) throw new OrderValidationError("Outro colega pegou este pedido agora.");
  await service
    .from("tenant_members")
    .update({ last_assigned_at: now })
    .eq("id", member.id)
    .eq("tenant_id", member.tenant_id);
  await recordTeamAudit(service, {
    actorId: member.user_id,
    tenantId: member.tenant_id,
    action: "order.taken",
    entity: "orders",
    entityId: orderId,
    after: { member_id: member.id, role: member.role },
  });
}

export function assertRoleValue(role: string): MemberRole {
  if (!isMemberRole(role)) throw new OrderValidationError("Função inválida.");
  return role;
}

/**
 * Garçom/entregador chama a atenção da cozinha/atendente quando o
 * pedido aceito/preparando demora: aviso interno (sino) para
 * cozinha + atendente + dono/gerente, com dedupe de 5 minutos por
 * pedido/pessoa para não virar spam. Auditoria registrada.
 * Permissao (função x tipo x status) e conferida na action via
 * allowedOrderActions; aqui o tenant e o ator já vem da sessão.
 */
export async function requestOrderAttention(
  service: SupabaseClient,
  member: TeamMember,
  order: { id: string; short_code: string | null; fulfillment: Fulfillment; status: string },
): Promise<number> {
  const bucket = Math.floor(Date.now() / (5 * 60_000));
  const sent = await notifyRoles(
    service,
    member.tenant_id,
    ["kitchen", "staff", "manager", "owner"],
    {
      type: "order_attention",
      title: `Atenção: pedido ${order.short_code ?? ""} esperando`,
      body: `${member.display_name ?? MEMBER_ROLE_LABELS[member.role]} está aguardando este pedido ${order.status === "accepted" ? "entrar em preparo" : "ficar pronto"}.`,
      link: "/manager/kitchen",
      dedupeKey: `attention:${order.id}:${member.id}:${bucket}`,
      excludeMemberId: member.id,
    },
  );
  await recordTeamAudit(service, {
    actorId: member.user_id,
    tenantId: member.tenant_id,
    action: "order.attention_requested",
    entity: "orders",
    entityId: order.id,
    after: { member_id: member.id, role: member.role, notified: sent },
  });
  return sent;
}
