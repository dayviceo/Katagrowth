import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Cliente de servidor. A service_role key so existe aqui (server-only),
 * em tarefas controladas (webhooks/jobs/acoes de admin). Nunca use em
 * codigo cliente.
 *
 * Fase 3: o cliente de sessao (anon key + cookies) e usado para ler dados
 * com o RLS do usuario logado; as escritas de admin usam o service_role
 * APOS revalidar o perfil platform_admin na server action. Com FORCE RLS,
 * o service_role tambem precisa de politica explicita (ver 0008 e 0012).
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase nao configurado: crie o projeto e defina as variaveis (ver docs/fase-2-relatorio-abertura.md).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Cliente de sessao (anon key + cookies): respeita o RLS do usuario logado. */
export function createSessionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase nao configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  const cookieStore = cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      // Em Server Components os cookies so podem ser escritos em Server
      // Actions / Route Handlers; o refresh de sessao acontece no middleware.
      setAll: (all: { name: string; value: string; options: CookieOptions }[]) => {
        try {
          all.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Ignorado de proposito: a sessao sera atualizada no middleware.
        }
      },
    },
  });
}
