import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de servidor. A service_role key so existe aqui (server-only),
 * em tarefas controladas (webhooks/jobs). Nunca use em codigo cliente.
 * Fase 2: sem projeto Supabase ao vivo, estas funcoes lancam erro claro
 * em vez de fingir conexao.
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase nao configurado: crie o projeto e defina as variaveis (ver docs/fase-2-relatorio-abertura.md).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
