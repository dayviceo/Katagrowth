"use client";

// Recuperação de senha — passo 1 de 2: pedir o e-mail.
// Indicador de progresso igual no passo 2 (reset-password),
// para a pessoa saber onde está. Visual neutro e legível.
// O pedido vai para POST /api/auth/forgot-password (rate limit +
// Turnstile quando configurado + envio do link no servidor,
// resposta sempre genérica). O link do e-mail volta para
// /auth/reset-password, então o Site URL + Redirect URLs do painel
// do Supabase precisam listar
// https://katagrowth.pages.dev/auth/reset-password (ver checklist).
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { sanitizePostResetPath } from "@/lib/auth/password-reset";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  // Token do Turnstile é de uso único: após recusa, gera um novo.
  const [turnstileReset, setTurnstileReset] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setMessage("");
    const next = sanitizePostResetPath(
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null,
    );
    const turnstileToken = new FormData(event.currentTarget).get("cf-turnstile-response");
    let response: Response;
    try {
      response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          next,
          turnstileToken: typeof turnstileToken === "string" ? turnstileToken : "",
        }),
      });
    } catch {
      setStatus("error");
      setTurnstileReset((n) => n + 1);
      setMessage("Não foi possível enviar o e-mail agora. Confira sua conexão e tente de novo.");
      return;
    }
    if (!response.ok) {
      // 429 (rate limit) / 400 (Turnstile): mensagem clara do servidor.
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setStatus("error");
      setTurnstileReset((n) => n + 1);
      setMessage(data?.error ?? "Não foi possível enviar o e-mail agora. Confira o e-mail e tente de novo.");
      return;
    }
    // Resposta genérica de propósito: não revela se o e-mail existe.
    setStatus("sent");
    setMessage("Se esse e-mail tiver conta, um link de recuperação foi enviado. Abra o link neste aparelho para definir a senha nova.");
  }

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

        <div className="mt-6 sm:mt-9" aria-label="Passo 1 de 2">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2 flex-1 rounded-full bg-[var(--kg-primary)]" />
            <span className="h-2 flex-1 rounded-full bg-[var(--kg-border)]" />
          </div>
          <p className="mt-2 text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">
            Passo 1 de 2 · pedir o link
          </p>
        </div>

        <span className="mt-6 hidden h-14 w-14 items-center justify-center rounded-2xl kg-active kg-pop shadow-[var(--kg-shadow)] sm:flex" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5Zm2 2v.4l7 4.4 7-4.4V7H5Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-5 sm:mt-4">Esqueci minha senha</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Digite seu e-mail e a gente envia um link seguro para definir uma senha nova.
        </p>

        {status === "sent" ? (
          <Card className="mt-6 border-[var(--kg-status-ready-dot)] bg-[var(--kg-primary-soft)]">
            <p className="flex items-start gap-3 text-base leading-relaxed text-[var(--kg-on-primary-soft)]" role="status">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {message}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--kg-on-primary-soft)]">
              Não chegou em alguns minutos? Confira a caixa de spam antes de pedir outro link.
            </p>
          </Card>
        ) : (
          <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
            <form onSubmit={onSubmit} className="flex flex-col gap-4">
              <label className="kg-label">
                E-mail da sua conta
                <Input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="você@restaurante.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {status === "error" && (
                <p className="kg-alert-error" role="alert">{message}</p>
              )}
              <TurnstileWidget resetKey={turnstileReset} />
              <Button
                type="submit"
                disabled={status === "sending" || !email.trim()}
                className="min-h-12 w-full text-base"
              >
                {status === "sending" ? "Enviando…" : "Enviar link de recuperação"}
              </Button>
              <p className="text-center text-sm leading-relaxed text-[var(--kg-muted)]">
                O link vale por tempo limitado e só funciona uma vez.
              </p>
            </form>
          </Card>
        )}

        <p className="mt-6 text-center text-base text-[var(--kg-muted)]">
          Lembrou a senha?{" "}
          <Link href="/manager/login" className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
            Voltar para o login do Manager
          </Link>
          <span className="mx-2 text-[var(--kg-muted)]" aria-hidden="true">·</span>
          <Link href="/master/login" className="inline-flex min-h-11 items-center font-semibold text-[var(--kg-text)] underline underline-offset-4">
            Login do Master
          </Link>
          <span className="mx-2 text-[var(--kg-muted)]" aria-hidden="true">·</span>
          <Link href="/cliente/login" className="inline-flex min-h-11 items-center font-semibold text-[var(--kg-text)] underline underline-offset-4">
            Login do cliente
          </Link>
        </p>
      </div>
    </main>
  );
}
