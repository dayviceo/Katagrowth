"use client";

// Recuperação de senha — passo 2 de 2: definir a senha nova.
// Mesmo visual neutro do passo 1 (forgot-password), com o progresso
// completo e uma conferência visual do que foi digitado (a validação
// de verdade continua em validateNewPassword).
// O link do e-mail chega aqui com a sessão de recuperação (fluxo PKCE
// via ?code= ou hash #access_token). Trocamos o code quando presente,
// ouvimos o evento PASSWORD_RECOVERY e só então liberamos o formulário.
// Nunca mostramos a senha digitada em lugar nenhum.
//
// Sem spinner infinito (auditoria comercial 2026-12-16, P1-10): sem
// code/token e sem sessão, com erro do provedor na URL, com code
// recusado ou após o timeout da conferência, a tela cai num erro
// claro com caminho para pedir um link novo (preservando o retorno)
// e para voltar ao login. "Conferindo…" tem prazo máximo.
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { sanitizePostResetPath, validateNewPassword } from "@/lib/auth/password-reset";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";

function CheckItem({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={`flex items-center gap-2 text-base ${ok ? "font-semibold text-[var(--kg-on-primary-soft)]" : "text-[var(--kg-muted)]"}`}>
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${ok ? "bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" : "border border-[var(--kg-border)] bg-[var(--kg-surface)] text-transparent"}`}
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
  const [phase, setPhase] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    // Prazo máximo da conferência: rede lenta/travada também vira
    // erro com saída, nunca carregando para sempre.
    const timeout = window.setTimeout(() => {
      if (active) setPhase((current) => (current === "checking" ? "invalid" : current));
    }, 8000);

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setPhase("ready");
    });

    (async () => {
      try {
        const search = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        // Link expirado/recusado volta com erro na query ou no hash.
        if (search.get("error") || hash.get("error")) {
          if (active) setPhase("invalid");
          return;
        }
        const code = search.get("code");
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          setPhase(exchangeError ? "invalid" : "ready");
          return;
        }
        // Fluxo por hash (#access_token=...) ou sessão já montada.
        // Sem token nenhum e sem sessão: link inválido na hora,
        // sem esperar o timeout.
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data.session) setPhase("ready");
        else if (!hash.get("access_token")) setPhase("invalid");
        // Com access_token mas sessão ainda montando, o evento
        // PASSWORD_RECOVERY libera — ou o timeout fecha a tela.
      } catch {
        if (active) setPhase((current) => (current === "checking" ? "invalid" : current));
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timeout);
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
    // nextPath do cliente já pode trazer ?next= (cardápio/mesa).
    router.replace(`${nextPath}${nextPath.includes("?") ? "&" : "?"}message=password-updated`);
  }

  if (phase !== "ready") {
    return (
      <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
        {phase === "checking" ? (
          <p className="flex items-center gap-3 text-base leading-relaxed text-[var(--kg-text)]" role="status">
            <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-primary)]" aria-hidden="true" />
            Conferindo o link de recuperação…
          </p>
        ) : (
          <>
            <p className="text-base font-bold leading-relaxed text-[var(--kg-text)]" role="alert">
              Esse link de recuperação não vale mais.
            </p>
            <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">
              Ele pode ter expirado, já ter sido usado ou estar incompleto. Peça um link novo e
              abra ele neste aparelho — sua senha atual continua a mesma até você salvar a nova.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <a
                href={`/auth/forgot-password?next=${encodeURIComponent(nextPath)}`}
                className="kg-btn-primary inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-center text-base font-bold transition-colors active:scale-[0.99]"
              >
                Pedir um link novo
              </a>
              <a
                href={nextPath}
                className="kg-btn-secondary inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-center text-base font-bold transition-colors active:scale-[0.99]"
              >
                Voltar para o login
              </a>
            </div>
          </>
        )}
      </Card>
    );
  }

  return (
    <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="kg-label">
          Senha nova
          <PasswordInput
            name="password"
            required
            autoComplete="new-password"
            placeholder="Pelo menos 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error !== "" && password.length < 8}
            aria-describedby={error ? "reset-erro" : undefined}
          />
        </label>
        <label className="kg-label">
          Confirmar senha nova
          <PasswordInput
            name="confirmation"
            required
            autoComplete="new-password"
            placeholder="Repita a senha nova"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            aria-invalid={error !== "" && confirmation !== password}
            aria-describedby={error ? "reset-erro" : undefined}
          />
        </label>
        <ul className="flex flex-col gap-1.5 rounded-[var(--kg-radius)] border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-4 py-3" aria-label="Conferência da senha">
          <CheckItem ok={password.length >= 8}>Pelo menos 8 caracteres</CheckItem>
          <CheckItem ok={confirmation.length > 0 && confirmation === password}>
            As duas senhas são iguais
          </CheckItem>
        </ul>
        {error && <p id="reset-erro" className="kg-alert-error" role="alert">{error}</p>}
        <Button
          type="submit"
          disabled={saving}
          className="min-h-12 w-full text-base"
        >
          {saving ? "Salvando…" : "Salvar senha nova"}
        </Button>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="min-h-dvh bg-[var(--kg-bg)]">
      <div className="mx-auto flex min-h-screen w-full max-w-md kg-rise flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-[var(--kg-text)]">
            Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-text)]">
            Recuperação
          </span>
        </p>

        <div className="mt-6 sm:mt-9" aria-label="Passo 2 de 2">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2 flex-1 rounded-full bg-[var(--kg-primary)]" />
            <span className="h-2 flex-1 rounded-full bg-[var(--kg-primary)]" />
          </div>
          <p className="mt-2 text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">
            Passo 2 de 2 · senha nova
          </p>
        </div>

        <span className="mt-6 hidden h-14 w-14 items-center justify-center rounded-2xl kg-active kg-pop shadow-[var(--kg-shadow)] sm:flex" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-5 sm:mt-4">Definir senha nova</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Escolha uma senha que você vai lembrar e salve ela no gerenciador do celular.
        </p>
        <Suspense
          fallback={
            <Card className="mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
              <p className="text-base font-semibold text-[var(--kg-text)]" role="status">Carregando…</p>
              <div className="kg-skeleton mt-4 h-11 w-full" aria-hidden="true" />
              <div className="kg-skeleton mt-3 h-11 w-full" aria-hidden="true" />
              <div className="kg-skeleton mt-5 h-12 w-44 max-w-full rounded-full" aria-hidden="true" />
            </Card>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
