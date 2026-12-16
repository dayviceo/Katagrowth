/**
 * Sessao ENXUTA para polling (Sprint Estabilidade P0-1).
 *
 * getCurrentManager() faz 4 idas ao banco (auth + membros completos +
 * tenant + perfil) — certo para renderizar pagina, pesado para um poll
 * a cada 8s em cada aba aberta (contribui para o Erro 1102). Aqui:
 * auth.getUser() + UMA consulta de membro (id, tenant_id, role, status).
 *
 * Seguranca/isolamento preservados:
 * - tenant_id vem SOMENTE da linha de tenant_members do usuario logado,
 *   nunca de parametro do cliente (mesma regra do getCurrentManager);
 * - vinculo precisa estar ativo (status active ou legado sem status);
 * - as consultas de pedidos usam o cliente de sessao (RLS do membro)
 *   com eq(tenant_id) explicito, como antes.
 *
 * O que ela NAO faz (de proposito, a pagina ja fez ao montar o layout):
 * ativar convite pendente, carregar tenant/perfil, checar tenant
 * suspenso (o order-alerts anterior tambem nao checava — quem bloqueia
 * e o requireManager das paginas). Uso: SOMENTE rotas de polling
 * somente-leitura; acao que grava continua exigindo getCurrentManager.
 */
import { isMemberRole, type MemberRole } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";

export interface PollingMember {
  userId: string;
  memberId: string;
  tenantId: string;
  role: MemberRole;
}

export async function getPollingMember(): Promise<PollingMember | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const run = (columns: string) =>
    supabase
      .from("tenant_members")
      .select(columns)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
  let { data, error } = await run("id, tenant_id, role, status");
  if (error && /status/.test(error.message)) {
    // Deploy antes da 0020: sem coluna status, vinculo e o legado ativo.
    ({ data, error } = await run("id, tenant_id, role"));
  }
  if (error || !data) return null;

  const rows = data as unknown as {
    id: string;
    tenant_id: string;
    role: string;
    status?: string | null;
  }[];
  const member = rows.find((m) => (m.status ?? "active") === "active");
  if (!member) return null;
  return {
    userId: user.id,
    memberId: member.id,
    tenantId: member.tenant_id,
    role: isMemberRole(member.role) ? member.role : "staff",
  };
}
