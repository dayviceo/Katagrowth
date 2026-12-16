"use client";

// Recuperação de senha — passo 2 de 2: definir a senha nova.
// Mesma identidade azul do passo 1 (forgot-password), com o progresso
// completo e uma conferência visual do que foi digitado (a validação
// de verdade continua em validateNewPassword).
// O link do e-mail chega aqui com a sessão de recuperação (fluxo PKCE
// via ?code= ou hash #access_token). Trocamos o code quando presente,
// ouvimos o evento PASSWORD_RECOVERY e só então liberamos o formulário.
// Nunca mostramos a senha digitada em lugar nenhum.
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { sanitizePostResetPath, validateNewPassword } from "@/lib/auth/password-reset";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function CheckItem({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={`flex items-center gap-2 text-sm ${ok ? "font-semibold text-brand-800" : "text-ink-500"}`}>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? "bg-brand-600 text-white" : "border border-ink-200 bg-white text-transparent"}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
          <path d="m5 13 4 4L19 7" />
        </svg>
      </span>
      {children}
    </li>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizePostResetPath(searchParams.get("next"));
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });

    (async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (!exchangeError) setReady(true);
        else setError("Esse link de recuperação não vale mais. Peça um novo em Esqueci minha senha.");
        return;
      }
      // Fluxo por hash (#access_token=...): a sessão já vem montada.
      const { data } = await supabase.auth.getSession();
      if (active && data.session) setReady(true);
    })();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateNewPassword(password, confirmation);
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    setSaving(true);
    setError("");
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setSaving(false);
      setError("Não foi possível salvar a senha nova. O link pode ter expirado — peça um novo.");
      return;
    }
    await supabase.auth.signOut();
    router.replace(`${nextPath}?message=password-updated`);
  }

  if (!ready) {
    return (
      <Card className="mt-6 border-sky-100">
        <p className="flex items-center gap-3 text-sm leading-relaxed text-ink-700" role="status">
          {!error && (
            <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600" aria-hidden="true" />
          )}
          {error || "Conferindo o link de recuperação…"}
        </p>
        {error && (
          <p className="mt-4">
            <a
              href="/auth/forgot-password"
              className="inline-flex min-h-11 items-center rounded-full bg-sky-600 px-5 text-sm font-bold text-white transition-transform active:scale-[0.98]"
            >
              Pedir um link novo
            </a>
          </p>
        )}
      </Card>
    );
  }

  return (
    <Card className="mt-6 border-sky-100">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="kg-label">
          Senha nova
          <Input
            name="password"
            type="password"
            required
            autoComplete="new-password"
            placeholder="Pelo menos 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="kg-label">
          Confirmar senha nova
          <Input
            name="confirmation"
            type="password"
            required
            autoComplete="new-password"
            placeholder="Repita a senha nova"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        <ul className="flex flex-col gap-1.5 rounded-2xl bg-sky-50 px-4 py-3" aria-label="Conferência da senha">
          <CheckItem ok={password.length >= 8}>Pelo menos 8 caracteres</CheckItem>
          <CheckItem ok={confirmation.length > 0 && confirmation === password}>
            As duas senhas são iguais
          </CheckItem>
        </ul>
        {error && <p className="kg-alert-error" role="alert">{error}</p>}
        <Button
          type="submit"
          disabled={saving}
          className="min-h-12 w-full bg-gradient-to-b from-sky-500 to-sky-700 text-base shadow-soft hover:from-sky-400 hover:to-sky-700"
        >
          {saving ? "Salvando…" : "Salvar senha nova"}
        </Button>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f2f8fd]">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(520px 280px at 100% -10%, rgb(2 132 199 / .16), transparent 65%), radial-gradient(420px 240px at -10% 105%, rgb(34 163 95 / .10), transparent 60%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink-950">
            Kata<span className="text-brand-600">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-sky-800">
            Recuperação
          </span>
        </p>

        <div className="mt-9" aria-label="Passo 2 de 2">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2 flex-1 rounded-full bg-sky-600" />
            <span className="h-2 flex-1 rounded-full bg-sky-600" />
          </div>
          <p className="mt-2 text-xs font-bold uppercase tracking-wide text-sky-700">
            Passo 2 de 2 · senha nova
          </p>
        </div>

        <span className="mt-6 flex h-14 w-14 items-center justify-center rounded-[20px] bg-sky-600 text-white shadow-soft" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-4">Definir senha nova</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Escolha uma senha que você vai lembrar e salve ela no gerenciador do celular.
        </p>
        <Suspense
          fallback={
            <Card className="mt-6 border-sky-100">
              <p className="text-sm text-ink-700">Carregando…</p>
            </Card>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
