import { createBrowserClient } from "@supabase/ssr";

/**
 * Cliente de navegador: usa APENAS a anon key (NEXT_PUBLIC_*), protegida
 * pela RLS. Nunca importe a service_role aqui.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  );
}
