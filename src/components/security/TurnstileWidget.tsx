"use client";

/**
 * Widget Cloudflare Turnstile — OPCIONAL e honesto:
 * sem NEXT_PUBLIC_TURNSTILE_SITE_KEY, renderiza NADA e nenhum script
 * externo é carregado (comportamento atual dos formulários).
 * Com a chave, carrega o script oficial da Cloudflare uma única vez,
 * renderiza explicitamente e mantém o token no campo oculto
 * `cf-turnstile-response` dentro do <form> (a verificação é do
 * servidor, em src/lib/security/turnstile.ts; token de uso único).
 *
 * `resetKey`: mude o valor depois de um envio recusado sem recarregar
 * a página (ex.: lead/forgot) para gerar um token novo — o anterior já
 * foi consumido pela verificação no servidor.
 */
import { useEffect, useRef, useState } from "react";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "auto" | "light" | "dark";
      language?: string;
      "response-field"?: boolean;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error("turnstile indisponível"));
      };
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("falha ao carregar o Turnstile"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export function TurnstileWidget({ resetKey = 0 }: { resetKey?: number }) {
  const siteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;
    setToken("");
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        if (widgetIdRef.current) {
          // Mesmo widget, token novo (resetKey mudou após recusa).
          turnstile.reset(widgetIdRef.current);
          return;
        }
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: "auto",
          language: "pt-BR",
          // O campo oculto é nosso (abaixo); sem duplicar o da Cloudflare.
          "response-field": false,
          callback: (value) => setToken(value),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [siteKey, resetKey]);

  // Remove o widget ao desmontar de verdade (troca de tela).
  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* widget já removido pela navegação */
        }
        widgetIdRef.current = null;
      }
    };
  }, []);

  if (!siteKey) return null;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div ref={containerRef} />
      <input type="hidden" name="cf-turnstile-response" value={token} readOnly />
      {loadError && (
        <p className="text-sm font-semibold text-[var(--kg-danger)]" role="alert">
          Não foi possível carregar a verificação anti-robô. Confira sua conexão e recarregue a
          página.
        </p>
      )}
    </div>
  );
}
