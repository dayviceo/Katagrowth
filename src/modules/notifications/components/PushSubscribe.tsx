"use client";

/**
 * Assinatura Web Push do aparelho (PWA). Sem chave publica VAPID
 * configurada, mostra o estado honesto "pendente de configuracao" —
 * nada de prometer aviso com o app fechado antes da hora.
 */
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushSubscribe({ memberId, tenantId }: { memberId: string; tenantId: string }) {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const [state, setState] = useState<"idle" | "working" | "on" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }
  }, []);

  if (!vapidKey) {
    return (
      <p className="text-base leading-relaxed text-ink-700">
        Avisos com o app fechado (push) estao <strong>pendentes de configuracao</strong> das chaves
        VAPID pelo dono da plataforma. Com o app aberto, os avisos e o alerta de pedido funcionam
        normalmente.
      </p>
    );
  }

  async function subscribe() {
    setState("working");
    setMessage(null);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error("Este navegador nao suporta push. Instale o KataGrowth como aplicativo (PWA) e tente de novo.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Permissao de notificacao negada no aparelho. Libere nas configuracoes do navegador.");
      }
      const registration = await navigator.serviceWorker.ready;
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
        throw new Error("Nao foi possivel registrar este aparelho. Entre de novo e tente outra vez.");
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
      setMessage(e instanceof Error ? e.message : "Nao foi possivel ativar o push.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={subscribe}
        disabled={state === "working" || state === "on"}
        className="min-h-11 self-start rounded-full bg-brand-600 px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
      >
        {state === "on" ? "Push ativado neste aparelho" : state === "working" ? "Ativando..." : "Ativar avisos neste aparelho"}
      </button>
      {message && (
        <p role={state === "error" ? "alert" : "status"} className={`text-base leading-relaxed ${state === "error" ? "font-semibold text-red-800" : "text-ink-800"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
