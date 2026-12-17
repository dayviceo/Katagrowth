"use client";

/**
 * Assinatura Web Push do aparelho (PWA). Sem chave publica VAPID
 * configurada, mostra o estado honesto "pendente de configuração" —
 * nada de prometer aviso com o app fechado antes da hora.
 * Com a chave: o estado inicial reflete a assinatura que já existe
 * neste aparelho, e quem ativou pode desativar aqui mesmo
 * (unsubscribe no navegador + apaga a linha por endpoint).
 */
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Assinatura feita com outra chave VAPID (rotacao) não recebe push. */
function subscriptionUsesKey(subscription: PushSubscription, vapidKey: string): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const expected = urlBase64ToUint8Array(vapidKey);
  const actual = new Uint8Array(current);
  return actual.length === expected.length && actual.every((byte, i) => byte === expected[i]);
}

type PushState = "checking" | "idle" | "on" | "error";

export function PushSubscribe({ memberId, tenantId }: { memberId: string; tenantId: string }) {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const [state, setState] = useState<PushState>("checking");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function checkExisting() {
      try {
        if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
          if (!cancelled) setState("idle");
          return;
        }
        await navigator.serviceWorker.register("/sw.js").catch(() => null);
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        const active = existing !== null && (!vapidKey || subscriptionUsesKey(existing, vapidKey));
        if (!cancelled) setState(active ? "on" : "idle");
      } catch {
        if (!cancelled) setState("idle");
      }
    }
    void checkExisting();
    return () => {
      cancelled = true;
    };
  }, [vapidKey]);

  if (!vapidKey) {
    return (
      <p className="break-words text-base leading-relaxed text-[var(--kg-muted)]">
        Push com o app fechado está <strong>pendente de configuração</strong> (chaves VAPID). Com o
        app aberto, os avisos funcionam normalmente.
      </p>
    );
  }

  async function subscribe() {
    setBusy(true);
    setMessage(null);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error("Este navegador não suporta push. Instale o KataGrowth como aplicativo (PWA) e tente de novo.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Permissão de notificação negada no aparelho. Libere nas configurações do navegador.");
      }
      const registration = await navigator.serviceWorker.ready;
      // Rotacao de chave VAPID: assinatura antiga impede assinar de
      // novo (InvalidStateError); revoga antes e cria outra. A linha
      // antiga no servidor cai no primeiro 404/410.
      const existing = await registration.pushManager.getSubscription();
      if (existing && !subscriptionUsesKey(existing, vapidKey)) {
        await existing.unsubscribe();
      }
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      const json = subscription.toJSON();
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Não foi possível registrar este aparelho. Entre de novo e tente outra vez.");
      }
      const { error } = await supabase.from("push_subscriptions").upsert(
        {
          tenant_id: tenantId,
          member_id: memberId,
          user_id: user.id,
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth_key: json.keys.auth,
        },
        { onConflict: "endpoint" },
      );
      if (error) throw new Error(error.message);
      setState("on");
      setMessage("Push ativado neste aparelho.");
    } catch (e) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "Não foi possível ativar o push.");
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    setMessage(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      const endpoint = subscription?.endpoint ?? null;
      // Revoga no navegador e apaga a linha do servidor: sem a linha,
      // o servidor nem tenta enviar para este aparelho.
      if (subscription) await subscription.unsubscribe();
      if (endpoint) {
        const supabase = createClient();
        const { error } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("endpoint", endpoint);
        if (error) {
          // Assinatura já revogada no aparelho; a linha orfa será
          // removida pelo servidor no primeiro 404/410. Diz a verdade.
          setState("idle");
          setMessage(
            "Push desativado neste aparelho. O registro no servidor será limpo automaticamente.",
          );
          return;
        }
      }
      setState("idle");
      setMessage("Push desativado neste aparelho.");
    } catch (e) {
      setState("on");
      setMessage(
        e instanceof Error ? e.message : "Não foi possível desativar o push neste aparelho.",
      );
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || state === "checking";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {state === "on" ? (
        <button
          type="button"
          onClick={unsubscribe}
          disabled={disabled}
          className="min-h-11 max-w-full self-start break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-2.5 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] disabled:opacity-60"
        >
          {busy ? "Desativando…" : "Desativar neste aparelho"}
        </button>
      ) : (
        <button
          type="button"
          onClick={subscribe}
          disabled={disabled}
          className="min-h-11 max-w-full self-start break-words rounded-full bg-[var(--kg-primary)] px-5 py-2.5 text-base font-bold text-[var(--kg-on-primary)] transition-colors hover:bg-[var(--kg-primary-hover)] disabled:opacity-60"
        >
          {state === "checking"
            ? "Verificando este aparelho…"
            : busy
              ? "Ativando…"
              : "Ativar avisos neste aparelho"}
        </button>
      )}
      {state === "on" && (
        <p role="status" className="break-words text-base leading-relaxed text-[var(--kg-text)]">
          Push ativado neste aparelho.
        </p>
      )}
      {message && state !== "on" && (
        <p
          role={state === "error" ? "alert" : "status"}
          className={`break-words text-base leading-relaxed ${state === "error" ? "font-semibold text-[var(--kg-status-late-fg)]" : "text-[var(--kg-text)]"}`}
        >
          {message}
        </p>
      )}
      {message && state === "on" && (
        <p role="alert" className="break-words text-base font-semibold leading-relaxed text-[var(--kg-status-late-fg)]">
          {message}
        </p>
      )}
    </div>
  );
}
