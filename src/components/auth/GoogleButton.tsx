"use client";

/**
 * Entrar com Google (Supabase OAuth). Gratuito, mas o provedor precisa
 * estar LIGADO no Supabase (Authentication > Providers > Google) com
 * as credenciais do Google Cloud — passo do dono, documentado no
 * relatorio. Se estiver desligado, o erro vira mensagem honesta na
 * tela (nada de botao morto silencioso).
 */
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/auth-errors";

export function GoogleButton({
  next,
  label = "Entrar com Google",
}: {
  /** Caminho interno pos-login (ex.: /manager, /convite/TOKEN, /menu/slug). */
  next: string;
  label?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/manager";
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        },
      });
      if (oauthError) {
        setError(mapAuthError(oauthError).message);
        setLoading(false);
      }
      // Sem erro, o navegador redireciona para o Google.
    } catch (e) {
      setError(mapAuthError(e instanceof Error ? e.message : null).message);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={signIn}
        disabled={loading}
        className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border border-ink-200 bg-white px-4 py-3 text-sm font-bold text-ink-950 shadow-soft transition-all hover:border-brand-300 active:scale-[0.99] disabled:opacity-50"
      >
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-cream-100 text-base font-extrabold"><span className="text-[#4285F4]">G</span></span>
        {loading ? "Abrindo o Google..." : label}
      </button>
      {error && (
        <p role="alert" className="kg-alert-error">
          {error}
        </p>
      )}
    </div>
  );
}
