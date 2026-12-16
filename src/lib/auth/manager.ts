import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { User } from "@supabase/supabase-js";
import { isMemberRole, type MemberRole } from "@/lib/auth/roles";
import type { Tenant, TenantMember, TenantStatus } from "@/modules/tenancy/types";
import { activatePendingInvites } from "@/modules/team/service";
import type { TeamMember } from "@/modules/team/types";
import { parseSchedule } from "@/modules/team/schedule";

/**
 * Status do tenant que BLOQUEIAM o acesso ao Manager (auditoria gap 2):
 * 'suspended' e 'cancelled' (enum tenant_status da 0001). Quem esta
 * nessas situacoes ve apenas a pagina /manager/suspended — nao edita
 * catalogo nem configuracoes, mesmo com o vinculo ativo em
 * tenant_members.
 *
 * 'trial' e 'active' entram normalmente. Decisao: 'trial' e o padrao
 * atual de criacao de tenant (0002) e bloquear esse estado trancaria
 * o primeiro uso legitimo de um restaurante recem-criado. Inadimplencia
 * e periodo de graca sao da assinatura (Fase 8), nao do tenant — nada
 * de logica de cobranca aqui.
 */
export const BLOCKED_TENANT_STATUSES: TenantStatus[] = ["suspended", "cancelled"];

/** O tenant esta impedido de usar o Manager neste momento? (puro, testavel) */
export function isTenantBlocked(status: TenantStatus): boolean {
  return BLOCKED_TENANT_STATUSES.includes(status);
}

export interface ManagerSession {
  user: User;
  /** Nome do usuario (profiles.name), quando existir. */
  name: string;
  tenant: Tenant;
  tenantId: string;
  member: TenantMember;
  role: MemberRole;
  /** Membro completo (equipe/operacao); campos novos tem padrao seguro. */
  teamMember: TeamMember;
}

/**
 * Estado diagnosticavel da sessao do Manager (P0-3, video 2026-12-16).
 * Antes tudo virava null e o portao expulsava para "error=notenant",
 * mesmo quando a causa era sessao expirada ou falha temporaria de
 * consulta — a pessoa no meio do servico nao sabia se tinha trocado
 * de conta Google ou se o sistema tinha falhado. Agora cada causa
 * tem nome proprio e mensagem propria no login:
 * - ok: sessao + vinculo ativo + tenant liberado.
 * - no-session: nao ha login valido (nunca entrou ou sessao expirou).
 * - no-tenant: login valido, mas NENHUM vinculo ativo de verdade
 *   (consulta respondeu e nao achou membro/tenant).
 * - transient: alguma consulta falhou (rede/servidor); NAO prova
 *   ausencia de vinculo — tentar de novo, nunca acusar "sem vinculo".
 * - config: Supabase nao configurado neste ambiente.
 * - blocked: vinculo existe, tenant suspenso/cancelado.
 */
export type ManagerSessionState =
  | { kind: "ok"; manager: ManagerSession }
  | { kind: "no-session" }
  | { kind: "no-tenant"; email: string }
  | { kind: "transient"; email?: string }
  | { kind: "config" }
  | { kind: "blocked"; manager: ManagerSession };

/** Fatos crus da resolucao da sessao, para classificacao pura/testavel. */
export type ManagerSessionFacts =
  | { configured: false }
  | { configured: true; auth: "error"; email?: string }
  | { configured: true; auth: "no-session" }
  | { configured: true; auth: "ok"; email: string; queryError: true }
  | { configured: true; auth: "ok"; email: string; queryError: false; manager: ManagerSession | null };

/**
 * Classificacao pura dos fatos em estado da sessao. Regra central:
 * erro de consulta e SEMPRE transient, nunca no-tenant; no-tenant so
 * quando a consulta respondeu e a ausencia e real.
 */
export function classifyManagerSessionState(facts: ManagerSessionFacts): ManagerSessionState {
  if (!facts.configured) return { kind: "config" };
  if (facts.auth === "error") return { kind: "transient", email: facts.email };
  if (facts.auth === "no-session") return { kind: "no-session" };
  if (facts.queryError) return { kind: "transient", email: facts.email || undefined };
  if (!facts.manager) return { kind: "no-tenant", email: facts.email };
  if (isTenantBlocked(facts.manager.tenant.status)) return { kind: "blocked", manager: facts.manager };
  return { kind: "ok", manager: facts.manager };
}

/**
 * Erro do auth.getUser(): sessao ausente/invalida (entrar de novo
 * resolve) ou falha temporaria de rede/servidor (tentar de novo
 * resolve)? Puro/testavel. Sem erro nao deve ser chamado.
 */
export function classifyAuthError(
  error: { name?: string; message?: string; status?: number } | null | undefined,
): "no-session" | "transient" {
  if (!error) return "transient";
  const name = (error.name ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  if (name.includes("authsessionmissing") || message.includes("auth session missing")) {
    return "no-session";
  }
  // Token invalido/expirado ou refresh recusado pelo servidor de auth:
  // a sessao nao vale mais, o caminho e logar de novo.
  if (
    message.includes("invalid jwt") ||
    message.includes("jwt expired") ||
    message.includes("refresh token") ||
    message.includes("invalid claim") ||
    error.status === 400 ||
    error.status === 401 ||
    error.status === 403
  ) {
    return "no-session";
  }
  // Rede (fetch failed), 429, 5xx e qualquer outra coisa: temporario.
  return "transient";
}

/**
 * returnTo pos-login: SOMENTE caminho interno do painel (/manager ou
 * /manager/...), nunca URL externa, protocol-relative, barra invertida
 * ou a propria tela de login/cadastro (loop). Puro/testavel.
 * Retorna o caminho validado ou null.
 */
export function validateManagerReturnTo(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let value = raw.trim();
  if (!value || value.length > 500) return null;
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\u0000-\u0020\u007f]/.test(value)) return null;
  const pathname = value.split(/[?#]/)[0];
  if (pathname !== "/manager" && !pathname.startsWith("/manager/")) return null;
  if (
    pathname === "/manager/login" ||
    pathname.startsWith("/manager/login/") ||
    pathname === "/manager/signup" ||
    pathname.startsWith("/manager/signup/") ||
    pathname === "/manager/suspended"
  ) {
    return null;
  }
  return value;
}

/**
 * Para onde o portao manda cada estado que nao entra no painel
 * (null = entra). Puro/testavel. O returnTo validado viaja junto
 * para a pessoa voltar a tela de onde caiu (ex.: Cozinha) apos logar.
 */
export function managerLoginRedirectPath(
  state: ManagerSessionState,
  returnTo?: string | null,
): string | null {
  if (state.kind === "ok") return null;
  if (state.kind === "blocked") return "/manager/suspended";
  const params = new URLSearchParams();
  if (state.kind === "config") params.set("error", "config");
  if (state.kind === "no-session") params.set("error", "session");
  if (state.kind === "transient") params.set("error", "transient");
  if (state.kind === "no-tenant") {
    params.set("error", "notenant");
    if (state.email) params.set("email", state.email);
  }
  const safeReturnTo = validateManagerReturnTo(returnTo);
  if (safeReturnTo) params.set("returnTo", safeReturnTo);
  return `/manager/login?${params.toString()}`;
}

/**
 * FOOD MANAGER - guarda de acesso (Fase 4).
 * O usuario precisa ter uma linha em tenant_members: o tenant_id vem
 * dessa linha (a mais antiga, se houver mais de uma), NUNCA de dado
 * enviado pelo cliente. O operador da plataforma sem vinculo de membro
 * NAO entra no Manager (o ambiente dele e o Master).
 * O perfil e o membro sao lidos do banco a cada chamada.
 * Erro de qualquer consulta vira 'transient' (ver ManagerSessionState).
 */
export async function getManagerSessionState(): Promise<ManagerSessionState> {
  if (!isSupabaseConfigured()) return classifyManagerSessionState({ configured: false });

  let email: string | undefined;
  try {
    const supabase = createSessionClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) {
      return classifyAuthError(authError) === "no-session"
        ? classifyManagerSessionState({ configured: true, auth: "no-session" })
        : classifyManagerSessionState({ configured: true, auth: "error" });
    }
    if (!user) return classifyManagerSessionState({ configured: true, auth: "no-session" });
    email = user.email ?? "";
    const transient = (): ManagerSessionState =>
      classifyManagerSessionState({ configured: true, auth: "ok", email: email ?? "", queryError: true });

    const MEMBER_COLUMNS =
      "id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, phone, schedule, created_at";
    const loadMembers = async (): Promise<{ members: TenantMember[]; error: boolean }> => {
      let { data, error }: { data: unknown; error: { message: string } | null } = await supabase
        .from("tenant_members")
        .select(MEMBER_COLUMNS)
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      if (error && /phone|schedule/.test(error.message)) {
        ({ data, error } = await supabase
          .from("tenant_members")
          .select("id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }));
      }
      if (error && /display_name|invited_email|availability|last_assigned_at/.test(error.message)) {
        // Deploy antes da 0020: colunas de equipe ainda nao existem.
        ({ data, error } = await supabase
          .from("tenant_members")
          .select("id, tenant_id, user_id, role, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }));
      }
      // Erro que sobrou nao prova ausencia de vinculo: e transient.
      if (error) return { members: [], error: true };
      return { members: (data ?? []) as unknown as TenantMember[], error: false };
    };

    let loaded = await loadMembers();
    if (loaded.error) return transient();
    let members = loaded.members;
    if (members.length === 0 && user.email) {
      // Primeiro acesso do funcionario: convite pendente com este e-mail
      // ativa sozinho (service_role no servidor, apos o login provar o
      // e-mail). Se a ativacao FALHA, nao da para afirmar "sem vinculo"
      // (o convite pode existir) — e transient, com tentar de novo.
      let activated: number;
      try {
        activated = await activatePendingInvites(createServiceRoleClient(), user);
      } catch {
        return transient();
      }
      if (activated > 0) {
        loaded = await loadMembers();
        if (loaded.error) return transient();
        members = loaded.members;
      }
    }
    const activeMembers = members.filter((m) => (m.status ?? "active") === "active");
    if (activeMembers.length === 0) {
      return classifyManagerSessionState({
        configured: true,
        auth: "ok",
        email,
        queryError: false,
        manager: null,
      });
    }
    const member = activeMembers[0];

    const { data: tenant, error: tenantError } = await supabase
      .from("tenants")
      .select("id, name, slug, status, current_plan_id, created_at, updated_at")
      .eq("id", member.tenant_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (tenantError) return transient();
    if (!tenant) {
      // Vinculo aponta para restaurante que nao existe mais: ausencia real.
      return classifyManagerSessionState({
        configured: true,
        auth: "ok",
        email,
        queryError: false,
        manager: null,
      });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("name")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profileError) return transient();

    const role: MemberRole = isMemberRole(member.role) ? member.role : "staff";
    const manager: ManagerSession = {
      user,
      name:
        member.display_name ??
        (profile as { name?: string } | null)?.name ??
        user.email ??
        "Restaurante",
      tenant: tenant as Tenant,
      tenantId: member.tenant_id,
      member,
      role,
      teamMember: {
        id: member.id,
        tenant_id: member.tenant_id,
        user_id: member.user_id,
        role,
        display_name: member.display_name ?? null,
        invited_email: member.invited_email ?? null,
        status: member.status ?? "active",
        availability: member.availability ?? "offline",
        last_assigned_at: member.last_assigned_at ?? null,
        phone: (member as { phone?: string | null }).phone ?? null,
        schedule: parseSchedule((member as { schedule?: unknown }).schedule),
        created_at: member.created_at,
      },
    };
    return classifyManagerSessionState({
      configured: true,
      auth: "ok",
      email,
      queryError: false,
      manager,
    });
  } catch {
    // Excecao inesperada (rede, cliente, parse): temporario, nunca
    // "sem vinculo". O e-mail, se ja conhecido, ajuda a diagnosticar.
    return { kind: "transient", email: email || undefined };
  }
}

/**
 * Compatibilidade: chamadores antigos (alertas, suspenso, cadastro)
 * continuam recebendo manager ou null. Bloqueado devolve o manager,
 * como antes (a tela de suspenso mostra o nome do restaurante).
 */
export async function getCurrentManager(): Promise<ManagerSession | null> {
  const state = await getManagerSessionState();
  return state.kind === "ok" || state.kind === "blocked" ? state.manager : null;
}

/**
 * Usar no topo de layouts/paginas/actions do Manager: redireciona
 * quem nao entra, com o motivo certo e o caminho de volta.
 * Sem returnTo explicito, usa o x-pathname do middleware (a tela
 * atual, ex.: /manager/kitchen) para voltar a ela apos o login.
 */
export async function requireManager(returnTo?: string | null): Promise<ManagerSession> {
  const state = await getManagerSessionState();
  if (state.kind === "ok") return state.manager;
  let fallbackReturnTo: string | null = null;
  if (returnTo === undefined) {
    try {
      fallbackReturnTo = headers().get("x-pathname");
    } catch {
      fallbackReturnTo = null;
    }
  }
  const destination = managerLoginRedirectPath(state, returnTo ?? fallbackReturnTo);
  redirect(destination ?? "/manager/login?error=session");
}
