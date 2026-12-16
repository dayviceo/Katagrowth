/**
 * team - servico de EQUIPE E OPERACAO.
 *
 * Escrita de equipe/disponibilidade/atribuicao passa pelo service_role
 * no servidor, DEPOIS de validar a funcao do ator nas actions: a RLS
 * de tenant_members (0008) so permite leitura para membros, e liberar
 * update de membro por policy permitiria um garcom promover a propria
 * funcao via API direta. Mesmo padrao do Master (service_role apos
 * revalidar quem pede). Leitura de listagem usa o cliente de sessao
 * (RLS do tenant). Tenant SEMPRE da sessao, nunca do cliente.
 *
 * Convite: dono/gerente cadastra nome+e-mail+funcao (status pending,
 * sem user_id). O funcionario cria a conta em /manager/signup (ou ja
 * tem conta) com o MESMO e-mail; ao entrar, activatePendingInvites
 * vincula user_id e ativa. Ninguem ve nem define a senha do outro.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { canManageTeam, isMemberRole, type MemberRole } from "@/lib/auth/roles";
import { OrderValidationError } from "@/modules/orders/pricing";
import type { Fulfillment } from "@/modules/orders/types";
import { canTakeAnother, pickAssignee, type AssignmentCandidate } from "@/modules/team/assignment";
import { normalizeEmail } from "@/modules/team/schemas";
import {
  DEFAULT_OPERATION_SETTINGS,
  deliveryRoleFor,
  type MemberAvailability,
  type OperationSettings,
  type TeamMember,
} from "@/modules/team/types";

const TEAM_COLUMNS =
  "id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, created_at, updated_at";
const LEGACY_TEAM_COLUMNS = "id, tenant_id, user_id, role, created_at";

function withTeamDefaults(row: Record<string, unknown>): TeamMember {
  return {
    display_name: null,
    invited_email: null,
    status: "active",
    availability: "offline",
    last_assigned_at: null,
    ...row,
  } as TeamMember;
}

function isMissingTeamColumn(error: { message?: string } | null): boolean {
  return (
    !!error &&
    /display_name|invited_email|availability|last_assigned_at|operation_settings|assigned_member_id|assigned_at|delivery_started_at|table_selection/.test(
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

/* ---------------- leitura (sessao, RLS do tenant) ---------------- */

export async function listTeamMembers(client: SupabaseClient, tenantId: string): Promise<TeamMember[]> {
  let { data, error }: { data: unknown; error: { message: string } | null } = await client
    .from("tenant_members")
    .select(TEAM_COLUMNS)
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });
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
  const { data, error } = await client
    .from("operation_settings")
    .select("auto_assign, kitchen_flow, max_simultaneous")
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  if (error || !data) return { ...DEFAULT_OPERATION_SETTINGS };
  const row = data as { auto_assign: boolean; kitchen_flow: string; max_simultaneous: number };
  return {
    autoAssign: row.auto_assign !== false,
    kitchenFlow: row.kitchen_flow === "auto" ? "auto" : "manual",
    maxSimultaneous: row.max_simultaneous === 2 ? 2 : 1,
  };
}

export async function saveOperationSettings(
  service: SupabaseClient,
  tenantId: string,
  actorId: string,
  settings: OperationSettings,
): Promise<void> {
  const { error } = await service.from("operation_settings").upsert(
    {
      tenant_id: tenantId,
      auto_assign: settings.autoAssign,
      kitchen_flow: settings.kitchenFlow,
      max_simultaneous: settings.maxSimultaneous,
    },
    { onConflict: "tenant_id" },
  );
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Configuracao de operacao exige a migration 0020 aplicada."
        : `Falha ao salvar operacao: ${error.message}`,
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
  const { data, error } = await service
    .from("tenant_members")
    .select(TEAM_COLUMNS)
    .eq("id", memberId)
    .eq("tenant_id", tenantId)
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error(
      isMissingTeamColumn(error)
        ? "Equipe exige a migration 0020 aplicada."
        : `Falha ao buscar funcionario: ${error.message}`,
    );
  }
  if (!data) throw new OrderValidationError("Funcionario nao encontrado neste restaurante.");
  return withTeamDefaults(data as unknown as Record<string, unknown>);
}

/** Cadastra funcionario como convite pendente (ativa ao entrar com o e-mail). */
export async function inviteTeamMember(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  input: { displayName: string; email: string; role: MemberRole },
): Promise<TeamMember> {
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
        ? "Equipe exige a migration 0020 aplicada."
        : `Falha ao conferir convite: ${readError.message}`,
    );
  }
  if (existing) {
    throw new OrderValidationError(
      "Ja existe um funcionario com esse e-mail neste restaurante. Edite ou reative o cadastro dele.",
    );
  }
  const { data, error } = await service
    .from("tenant_members")
    .insert({
      tenant_id: tenantId,
      user_id: null,
      role: input.role,
      display_name: input.displayName,
      invited_email: email,
      status: "pending",
      availability: "offline",
    })
    .select(TEAM_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao cadastrar funcionario: ${error.message}`);
  const member = withTeamDefaults(data as unknown as Record<string, unknown>);
  await recordTeamAudit(service, {
    actorId: actor.userId,
    tenantId,
    action: "team.invite",
    entity: "tenant_members",
    entityId: member.id,
    after: { display_name: input.displayName, invited_email: email, role: input.role },
  });
  return member;
}

export async function editTeamMember(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  input: { memberId: string; displayName: string; role: MemberRole },
): Promise<TeamMember> {
  const current = await loadMember(service, tenantId, input.memberId);
  assertCanManageTarget(actor.role, current.role);
  assertCanManageTarget(actor.role, input.role);
  if (current.role === "owner" && input.role !== "owner") {
    const owners = await countActiveOwners(service, tenantId);
    if (owners <= 1) throw new OrderValidationError("O restaurante precisa de pelo menos um dono ativo.");
  }
  const { data, error } = await service
    .from("tenant_members")
    .update({ display_name: input.displayName, role: input.role })
    .eq("id", input.memberId)
    .eq("tenant_id", tenantId)
    .select(TEAM_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao editar funcionario: ${error.message}`);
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

/** Desativa/reativa. Desativar devolve pedidos prontos nao iniciados para a fila. */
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
    throw new OrderValidationError("Voce nao pode desativar o proprio acesso.");
  }
  if (current.role === "owner" && status === "inactive" && (await countActiveOwners(service, tenantId)) <= 1) {
    throw new OrderValidationError("O restaurante precisa de pelo menos um dono ativo.");
  }
  const { error } = await service
    .from("tenant_members")
    .update({ status, availability: status === "inactive" ? "offline" : current.availability })
    .eq("id", memberId)
    .eq("tenant_id", tenantId);
  if (error) throw new Error(`Falha ao atualizar funcionario: ${error.message}`);
  if (status === "inactive") {
    await service
      .from("orders")
      .update({ assigned_member_id: null, assigned_at: null })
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

/** Remove convite ainda pendente (quem ja entrou e desativado, nao apagado). */
export async function removePendingInvite(
  service: SupabaseClient,
  tenantId: string,
  actor: { userId: string; role: MemberRole },
  memberId: string,
): Promise<void> {
  const current = await loadMember(service, tenantId, memberId);
  assertCanManageTarget(actor.role, current.role);
  if (current.status !== "pending" || current.user_id) {
    throw new OrderValidationError("So convite pendente pode ser removido. Quem ja entrou, desative.");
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
 * perfil. Chamado no login/cadastro e no portao do Manager. Retorna
 * quantos vinculos foram ativados.
 */
export async function activatePendingInvites(service: SupabaseClient, user: User): Promise<number> {
  const email = user.email ? normalizeEmail(user.email) : null;
  if (!email) return 0;
  const { data: pending, error } = await service
    .from("tenant_members")
    .select("id, tenant_id, display_name")
    .eq("status", "pending")
    .ilike("invited_email", email);
  if (error) {
    if (isMissingTeamColumn(error)) return 0;
    throw new Error(`Falha ao ativar convite: ${error.message}`);
  }
  let activated = 0;
  for (const invite of (pending ?? []) as { id: string; tenant_id: string; display_name: string | null }[]) {
    const { data: updated, error: updateError } = await service
      .from("tenant_members")
      .update({ user_id: user.id, status: "active", availability: "offline" })
      .eq("id", invite.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (updateError) {
      // Ja e membro deste tenant com outra linha: convite vira redundante.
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

/* ---------------- atribuicao automatica ---------------- */

interface ReadyOrderRow {
  id: string;
  fulfillment: Fulfillment;
  assigned_member_id: string | null;
  created_at: string;
}

async function loadCandidates(
  service: SupabaseClient,
  tenantId: string,
): Promise<{ candidates: AssignmentCandidate[]; members: TeamMember[] }> {
  const { data: membersData, error: membersError } = await service
    .from("tenant_members")
    .select(TEAM_COLUMNS)
    .eq("tenant_id", tenantId);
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
 * Atribui pedidos PRONTOS sem responsavel (mesa->garcom,
 * delivery->entregador) a quem esta disponivel, na fila justa.
 * Sem ninguem disponivel, o pedido fica aguardando (visivel no painel)
 * e e atribuido quando alguem ficar disponivel/concluir uma entrega.
 * Retorna as atribuicoes feitas. Sem a 0020, nao faz nada.
 */
export async function assignReadyOrders(
  service: SupabaseClient,
  tenantId: string,
  actorId: string | null,
): Promise<{ orderId: string; memberId: string }[]> {
  const settings = await getOperationSettings(service, tenantId);
  if (!settings.autoAssign) return [];
  const { data: waiting, error } = await service
    .from("orders")
    .select("id, fulfillment, assigned_member_id, created_at")
    .eq("tenant_id", tenantId)
    .eq("status", "ready")
    .is("assigned_member_id", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(50);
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
    const pick = pickAssignee(candidates, tenantId, order.fulfillment, settings.maxSimultaneous);
    if (!pick) continue;
    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await service
      .from("orders")
      .update({ assigned_member_id: pick.id, assigned_at: now })
      .eq("id", order.id)
      .eq("tenant_id", tenantId)
      .eq("status", "ready")
      .is("assigned_member_id", null)
      .select("id")
      .maybeSingle();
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
  if (!order) throw new OrderValidationError("Pedido nao encontrado neste restaurante.");
  const row = order as { fulfillment: Fulfillment; status: string; delivery_started_at: string | null };
  if (row.status !== "ready") throw new OrderValidationError("So pedido pronto pode ser (re)atribuido.");
  if (row.delivery_started_at) {
    throw new OrderValidationError("Este pedido ja saiu para entrega; nao da para trocar o responsavel.");
  }
  if (memberId) {
    const member = await loadMember(service, tenantId, memberId);
    const needed = deliveryRoleFor(row.fulfillment);
    if (!needed || member.role !== needed || member.status !== "active") {
      throw new OrderValidationError(
        needed === "waiter"
          ? "Escolha um garcom ativo para levar a mesa."
          : "Escolha um entregador ativo para o delivery.",
      );
    }
  }
  const now = new Date().toISOString();
  const { error: updateError } = await service
    .from("orders")
    .update({ assigned_member_id: memberId, assigned_at: memberId ? now : null })
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .eq("status", "ready");
  if (updateError) throw new Error(`Falha ao reatribuir pedido: ${updateError.message}`);
  if (memberId) {
    await service.from("tenant_members").update({ last_assigned_at: now }).eq("id", memberId).eq("tenant_id", tenantId);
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

/* ---------------- disponibilidade e entregas (a propria pessoa) ---------------- */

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
        ? "Disponibilidade exige a migration 0020 aplicada."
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
  if (!data) throw new OrderValidationError("Pedido nao encontrado neste restaurante.");
  const row = data as {
    id: string;
    fulfillment: Fulfillment;
    status: string;
    assigned_member_id: string | null;
    delivery_started_at: string | null;
  };
  if (row.assigned_member_id !== member.id) {
    throw new OrderValidationError("Este pedido nao esta atribuido a voce.");
  }
  return row;
}

/** "Indo levar/entregar": marca saida e fica OCUPADO (nao apita outro). */
export async function startDelivery(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const order = await loadAssignedOrder(service, member, orderId);
  if (order.status !== "ready") throw new OrderValidationError("Este pedido nao esta pronto para sair.");
  if (!order.delivery_started_at) {
    const { error } = await service
      .from("orders")
      .update({ delivery_started_at: new Date().toISOString() })
      .eq("id", orderId)
      .eq("tenant_id", member.tenant_id)
      .eq("status", "ready")
      .eq("assigned_member_id", member.id);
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

/** "Entregue": conclui o pedido e volta a ficar disponivel (se livre). */
export async function completeDelivery(
  service: SupabaseClient,
  member: TeamMember,
  orderId: string,
): Promise<void> {
  const order = await loadAssignedOrder(service, member, orderId);
  if (order.status !== "ready") throw new OrderValidationError("Este pedido nao esta pronto para concluir.");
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
  if (!updated) throw new OrderValidationError("Pedido mudou de estado. Atualize a pagina.");
  const { error: historyError } = await service.from("order_status_history").insert({
    tenant_id: member.tenant_id,
    order_id: orderId,
    from_status: "ready",
    to_status: "completed",
    actor_id: member.user_id,
  });
  if (historyError) throw new Error(`Falha ao gravar historico: ${historyError.message}`);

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
  if (!order) throw new OrderValidationError("Pedido nao encontrado neste restaurante.");
  const row = order as { fulfillment: Fulfillment; status: string; assigned_member_id: string | null };
  if (row.status !== "ready" || row.assigned_member_id) {
    throw new OrderValidationError("Este pedido nao esta mais aguardando responsavel.");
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
        ? "Voce ja esta com uma entrega. Conclua ela ou peca ao dono para permitir 2 simultaneas."
        : "Voce ja esta no limite de entregas simultaneas.",
    );
  }
  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await service
    .from("orders")
    .update({ assigned_member_id: member.id, assigned_at: now })
    .eq("id", orderId)
    .eq("tenant_id", member.tenant_id)
    .eq("status", "ready")
    .is("assigned_member_id", null)
    .select("id")
    .maybeSingle();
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
  if (!isMemberRole(role)) throw new OrderValidationError("Funcao invalida.");
  return role;
}
