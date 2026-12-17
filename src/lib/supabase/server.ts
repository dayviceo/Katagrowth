import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Cliente de servidor. A service_role key só existe aqui (server-only),
 * em tarefas controladas (webhooks/jobs/acoes de admin). Nunca use em
 * código cliente.
 *
 * Fase 3: o cliente de sessão (anon key + cookies) e usado para ler dados
 * com o RLS do usuário logado; as escritas de admin usam o service_role
 * APOS revalidar o perfil platform_admin na server action. Com FORCE RLS,
 * o service_role também precisa de politica explicita (ver 0008 e 0012).
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase não configurado: crie o projeto e defina as variáveis (ver docs/fase-2-relatório-abertura.md).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Cliente de sessão (anon key + cookies): respeita o RLS do usuário logado. */
export function createSessionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  const cookieStore = cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      // Em Server Components os cookies só podem ser escritos em Server
      // Actions / Route Handlers; o refresh de sessão acontece no middleware.
      setAll: (all: { name: string; value: string; options: CookieOptions }[]) => {
        try {
          all.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Ignorado de proposito: a sessão será atualizada no middleware.
        }
      },
    },
  });
}
