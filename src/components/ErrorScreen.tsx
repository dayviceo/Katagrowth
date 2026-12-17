"use client";

/**
 * Tela de erro recuperavel (P0-2, video 2026-12-16): nenhuma falha
 * vira a tela padrão em ingles do Next nem tela branca em operação.
 * Minimalista, pt-BR, sem jargao: explica em uma frase, oferece
 * "Tentar de novo" (reset do trecho que falhou) e um caminho de
 * volta. O erro vai para o console com o código (digest) para
 * diagnostico — a tela mostra o código discreto para o suporte.
 */
import { useEffect, useState } from "react";

export interface ErrorScreenProps {
  /** Ausente na tela de "página não encontrada" (not-found). */
  error?: Error & { digest?: string };
  /** Sem reset, o botão "Tentar de novo" não aparece. */
  reset?: () => void;
  title: string;
  description: string;
  /** Caminho de volta; sem ele, deduz da tela atual. */
  backHref?: string;
  backLabel?: string;
  /** Segundo caminho opcional (ex.: painel, a partir do not-found). */
  extraHref?: string;
  extraLabel?: string;
  /**
   * Acompanhamento do pedido: se houver cardápio salvo neste aparelho
   * (último cardápio aberto), voltar para ele; senao, início.
   */
  savedMenuBack?: boolean;
}

const LAST_MENU_PREFIX = "katagrowth-last-menu-";

function savedMenuPath(): string | null {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(LAST_MENU_PREFIX)) continue;
      const value = window.localStorage.getItem(key);
      if (value && value.startsWith("/menu/") && !value.startsWith("//") && !value.includes("\\")) {
        return value.slice(0, 500);
      }
    }
  } catch {
    /* armazenamento indisponível: volta ao início */
  }
  return null;
}

function defaultBack(pathname: string): { href: string; label: string } {
  if (pathname === "/manager" || pathname.startsWith("/manager/")) {
    return { href: "/manager", label: "Voltar ao painel" };
  }
  if (pathname.startsWith("/menu/")) {
    const domain = pathname.split("/")[2];
    if (domain) return { href: `/menu/${domain}`, label: "Voltar ao cardápio" };
  }
  return { href: "/", label: "Voltar ao início" };
}

export function ErrorScreen({
  error,
  reset,
  title,
  description,
  backHref,
  backLabel,
  extraHref,
  extraLabel,
  savedMenuBack = false,
}: ErrorScreenProps) {
  const [back, setBack] = useState<{ href: string; label: string }>(() => {
    if (backHref) return { href: backHref, label: backLabel ?? "Voltar" };
    if (typeof window !== "undefined") return defaultBack(window.location.pathname);
    return { href: "/", label: "Voltar ao início" };
  });

  useEffect(() => {
    if (!error) return;
    console.error("[KataGrowth] Erro de tela", {
      digest: error.digest ?? null,
      message: error.message,
      name: error.name,
    });
  }, [error]);

  useEffect(() => {
    if (savedMenuBack) {
      const menu = savedMenuPath();
      if (menu) {
        setBack({ href: menu, label: "Voltar ao cardápio" });
        return;
      }
    }
    if (!backHref) setBack(defaultBack(window.location.pathname));
  }, [backHref, savedMenuBack]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--kg-bg)] px-5 py-12 text-[var(--kg-text)]">
      <section
        role="alert"
        className="kg-card kg-rise w-full max-w-md p-6 text-center shadow-[var(--kg-shadow-lg)] sm:p-8"
      >
        <span className="kg-pop mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)] shadow-[var(--kg-shadow)]" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
            <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
          </svg>
        </span>
        <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</p>
        <h1 className="kg-title mt-3">{title}</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">{description}</p>
        <div className="mt-6 flex flex-col gap-3">
          {reset && (
            <button
              type="button"
              onClick={() => reset()}
              className="kg-btn-primary inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-base font-bold active:scale-[0.99]"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" /></svg>
              Tentar de novo
            </button>
          )}
          <a
            href={back.href}
            className="kg-btn-secondary inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-base font-bold active:scale-[0.99]"
          >
            {back.label}
          </a>
          {extraHref && (
            <a
              href={extraHref}
              className="kg-btn-secondary inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-base font-bold active:scale-[0.99]"
            >
              {extraLabel ?? "Continuar"}
            </a>
          )}
        </div>
        {error?.digest && (
          <p className="mt-5 text-sm text-[var(--kg-muted)]">
            Se precisar de ajuda, informe este código:{" "}
            <span className="break-all rounded-md bg-[var(--kg-surface-2)] px-2 py-0.5 font-mono text-sm font-semibold text-[var(--kg-text)]">{error.digest}</span>
          </p>
        )}
      </section>
    </main>
  );
}
