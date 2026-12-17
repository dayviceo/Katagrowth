"use client";

/**
 * Avisos com o app fechado (Web Push/PWA) neste aparelho.
 *
 * Estados honestos, um por situacao real do aparelho: sem chave VAPID
 * (pendente de configuração), navegador sem suporte, iPhone/iPad sem o
 * PWA instalado (push so existe instalado, iOS 16.4+), permissao
 * negada, permissao ainda nao pedida (guiada: so pede no toque),
 * assinatura de chave antiga (rotacao: reativar) e ativo.
 *
 * Assinar/desativar/testar passa pela rota autenticada
 * /api/manager/push: tenant/membro/papel vem da sessao no servidor,
 * nunca daqui. Ao abrir a tela com assinatura valida, ela e
 * sincronizada com o servidor (cobre rotacao do navegador e troca de
 * conta no mesmo aparelho). O teste e envio real server-side so para
 * este aparelho; "aceito pelo serviço de push" não é exibido como
 * "entregue na tela" — quem confirma e a pessoa, com o app fechado.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  classifyPushDevice,
  describePushTestOutcome,
  isIosUserAgent,
  type PushDeviceState,
  type PushTestOutcome,
} from "@/modules/notifications/push-shared";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Assinatura feita com outra chave VAPID (rotação) não recebe push. */
function subscriptionUsesKey(subscription: PushSubscription, vapidKey: string): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const expected = urlBase64ToUint8Array(vapidKey);
  const actual = new Uint8Array(current);
  return actual.length === expected.length && actual.every((byte, i) => byte === expected[i]);
}

const ROLE_LABELS: Record<string, string> = {
  owner: "Dono",
  manager: "Gerente",
  staff: "Atendente / equipe",
  waiter: "Garçom",
  kitchen: "Cozinha",
  courier: "Entregador",
};

type UiState = "checking" | PushDeviceState;

async function postPush(body: Record<string, unknown>): Promise<Response> {
  return fetch("/api/manager/push", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function PushSubscribe({
  role,
}: {
  /** Só para o texto "você recebe como X"; autorização é no servidor. */
  role?: string;
  memberId?: string;
  tenantId?: string;
}) {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const [state, setState] = useState<UiState>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testCooldownUntil, setTestCooldownUntil] = useState(0);
  const syncedEndpoint = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const isIos = isIosUserAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0);
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true;
    const hasServiceWorker = "serviceWorker" in navigator;
    const hasPushManager = "PushManager" in window;
    const hasNotification = "Notification" in window;
    let subscription: PushSubscription | null = null;
    if (hasServiceWorker && hasPushManager) {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => null);
        const registration = await navigator.serviceWorker.ready;
        subscription = await registration.pushManager.getSubscription();
      } catch {
        subscription = null;
      }
    }
    const next = classifyPushDevice({
      hasServiceWorker,
      hasPushManager,
      hasNotification,
      isIos,
      isStandalone,
      permission: hasNotification ? Notification.permission : null,
      hasSubscription: subscription !== null,
      subscriptionUsesCurrentKey: subscription ? subscriptionUsesKey(subscription, vapidKey) : false,
    });
    setEndpoint(subscription?.endpoint ?? null);
    setState(next);

    // Reassinatura/sincronização: assinatura válida neste aparelho é
    // registrada para o membro da sessão (rotação do navegador, troca
    // de conta, linha apagada por expiração). Uma vez por endpoint.
    if (next === "subscribed" && subscription && syncedEndpoint.current !== subscription.endpoint) {
      syncedEndpoint.current = subscription.endpoint;
      try {
        const response = await postPush({ action: "subscribe", subscription: subscription.toJSON() });
        if (!response.ok) throw new Error("sync");
      } catch {
        syncedEndpoint.current = null;
        setMessageIsError(true);
        setMessage(
          "Este aparelho está assinado, mas o servidor não confirmou o registro. Toque em “Reativar neste aparelho” para registrar de novo.",
        );
      }
    }
    return subscription;
  }, [vapidKey]);

  useEffect(() => {
    if (!vapidKey) return;
    void refresh().catch(() => setState("unsupported"));
  }, [refresh, vapidKey]);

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
    setMessageIsError(false);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        await refresh();
        return;
      }
      // Permissão guiada: só é pedida neste toque, depois da explicação
      // na tela. Negada aqui vira o estado "denied" com o caminho para
      // liberar nas configurações — o navegador não pergunta de novo.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        await refresh();
        setMessageIsError(true);
        setMessage(
          permission === "denied"
            ? "Permissão negada neste aparelho. Libere as notificações nas configurações (veja abaixo) e volte aqui."
            : "Permissão não concedida. Toque em ativar de novo e escolha “Permitir” quando o aparelho perguntar.",
        );
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      // Rotação de chave VAPID: assinatura antiga impede assinar de
      // novo (InvalidStateError); revoga antes e cria outra.
      const existing = await registration.pushManager.getSubscription();
      if (existing && !subscriptionUsesKey(existing, vapidKey)) {
        await existing.unsubscribe();
      }
      const subscription =
        existing && subscriptionUsesKey(existing, vapidKey)
          ? existing
          : await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
            });
      const response = await postPush({ action: "subscribe", subscription: subscription.toJSON() });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Não foi possível registrar este aparelho no servidor.");
      }
      syncedEndpoint.current = subscription.endpoint;
      setEndpoint(subscription.endpoint);
      setState("subscribed");
      setMessage("Push ativado neste aparelho. Envie o teste abaixo para conferir com o app fechado.");
    } catch (e) {
      setMessageIsError(true);
      setMessage(e instanceof Error ? e.message : "Não foi possível ativar o push neste aparelho.");
      await refresh().catch(() => null);
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    setMessage(null);
    setMessageIsError(false);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      const currentEndpoint = subscription?.endpoint ?? endpoint;
      if (subscription) await subscription.unsubscribe();
      let serverRemoved = true;
      if (currentEndpoint) {
        const response = await postPush({ action: "unsubscribe", endpoint: currentEndpoint }).catch(() => null);
        serverRemoved = Boolean(response?.ok);
      }
      syncedEndpoint.current = null;
      setEndpoint(null);
      setState(Notification.permission === "granted" ? "ready-to-subscribe" : "needs-permission");
      setMessage(
        serverRemoved
          ? "Push desativado neste aparelho."
          : "Push desativado neste aparelho. O registro no servidor será limpo automaticamente no próximo envio.",
      );
    } catch (e) {
      setMessageIsError(true);
      setMessage(e instanceof Error ? e.message : "Não foi possível desativar o push neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    if (!endpoint || Date.now() < testCooldownUntil) return;
    setBusy(true);
    setMessage(null);
    setMessageIsError(false);
    try {
      const response = await postPush({ action: "test", endpoint });
      const data = (await response.json().catch(() => null)) as
        | (PushTestOutcome & { error?: string })
        | null;
      if (!data || typeof data.delivered !== "number") {
        throw new Error(data?.error ?? "O servidor não respondeu ao teste. Tente de novo.");
      }
      setTestCooldownUntil(Date.now() + 20_000);
      window.setTimeout(() => setTestCooldownUntil(0), 20_000);
      setMessageIsError(data.delivered === 0);
      setMessage(describePushTestOutcome(data));
      if (data.removed > 0 && data.delivered === 0) await refresh().catch(() => null);
    } catch (e) {
      setMessageIsError(true);
      setMessage(e instanceof Error ? e.message : "Não foi possível enviar o teste.");
    } finally {
      setBusy(false);
    }
  }

  const primaryButtonClass =
    "min-h-11 max-w-full self-start break-words rounded-full bg-[var(--kg-primary)] px-5 py-2.5 text-base font-bold text-[var(--kg-on-primary)] transition-colors hover:bg-[var(--kg-primary-hover)] disabled:opacity-60";
  const secondaryButtonClass =
    "min-h-11 max-w-full self-start break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-2.5 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] disabled:opacity-60";
  const textClass = "break-words text-base leading-relaxed text-[var(--kg-text)]";
  const mutedClass = "break-words text-base leading-relaxed text-[var(--kg-muted)]";
  const roleLabel = role ? ROLE_LABELS[role] : null;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="break-words text-base font-bold text-[var(--kg-text)]">
        Avisos com o app fechado neste aparelho
      </h3>
      {roleLabel && (
        <p className={mutedClass}>
          Você recebe conforme sua função atual ({roleLabel}). Cada aparelho precisa ativar por
          conta própria — ativar aqui não ativa outro celular.
        </p>
      )}

      {state === "checking" && <p className={mutedClass}>Verificando este aparelho…</p>}

      {state === "unsupported" && (
        <p className={textClass} role="status">
          Este navegador não suporta avisos com o app fechado. No Android, abra o KataGrowth no
          Chrome e instale como aplicativo; no iPhone, instale pela tela de início (passos abaixo
          quando abrir no Safari). Com o app aberto, os avisos continuam funcionando.
        </p>
      )}

      {state === "ios-install-required" && (
        <div className="flex min-w-0 flex-col gap-1" role="status">
          <p className={textClass}>
            No iPhone/iPad, aviso com o app fechado só funciona com o KataGrowth{" "}
            <strong>instalado na tela de início</strong> (iOS 16.4 ou mais novo):
          </p>
          <ol className="list-decimal break-words pl-5 text-base leading-relaxed text-[var(--kg-text)]">
            <li>Toque em Compartilhar no Safari.</li>
            <li>Escolha “Adicionar à Tela de Início”.</li>
            <li>Abra o KataGrowth pelo ícone novo, entre e volte a Avisos para ativar.</li>
          </ol>
        </div>
      )}

      {state === "denied" && (
        <div className="flex min-w-0 flex-col gap-2" role="alert">
          <p className={textClass}>
            As notificações estão <strong>bloqueadas</strong> para o KataGrowth neste aparelho, e o
            navegador não pergunta de novo sozinho. Libere nas configurações do aparelho (Android:
            Ajustes → Apps → KataGrowth/Chrome → Notificações; iPhone: Ajustes → Notificações →
            KataGrowth) e depois toque em verificar.
          </p>
          <button type="button" onClick={() => void refresh()} disabled={busy} className={secondaryButtonClass}>
            Já liberei — verificar de novo
          </button>
        </div>
      )}

      {(state === "needs-permission" || state === "ready-to-subscribe") && (
        <>
          <p className={mutedClass}>
            Ao tocar em ativar, o aparelho vai pedir permissão de notificação — escolha{" "}
            <strong>“Permitir”</strong>. Sem permissão, nenhum aviso chega com o app fechado.
          </p>
          <button type="button" onClick={subscribe} disabled={busy} className={primaryButtonClass}>
            {busy ? "Ativando…" : "Ativar avisos neste aparelho"}
          </button>
        </>
      )}

      {state === "stale-key" && (
        <>
          <p className={textClass} role="status">
            A assinatura deste aparelho é de uma chave antiga e não recebe mais avisos. Reative para
            criar uma assinatura nova neste mesmo aparelho.
          </p>
          <button type="button" onClick={subscribe} disabled={busy} className={primaryButtonClass}>
            {busy ? "Reativando…" : "Reativar neste aparelho"}
          </button>
        </>
      )}

      {state === "subscribed" && (
        <>
          <p className={textClass} role="status">
            Push ativado neste aparelho.
          </p>
          <div className="flex min-w-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={sendTest}
              disabled={busy || !endpoint || Date.now() < testCooldownUntil}
              className={primaryButtonClass}
            >
              {busy ? "Enviando teste…" : "Enviar teste para este aparelho"}
            </button>
            <button type="button" onClick={unsubscribe} disabled={busy} className={secondaryButtonClass}>
              Desativar neste aparelho
            </button>
            <button type="button" onClick={subscribe} disabled={busy} className={secondaryButtonClass}>
              Reativar neste aparelho
            </button>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className={mutedClass}>
              Para provar com o app fechado: toque em enviar teste e, em seguida, feche o app
              (remova dos recentes) e bloqueie a tela. Se a notificação aparecer e abrir o
              KataGrowth ao tocar, este aparelho está provado. O teste também pode chegar com o
              app ainda aberto — nesse caso, repita fechando mais rápido ou faça um pedido de teste
              de outro aparelho com este fechado.
            </p>
            <p className={mutedClass}>
              Limites do aparelho: modo Não Perturbe, economia de bateria agressiva e notificações
              desligadas no sistema podem atrasar ou segurar o aviso, mesmo com o servidor
              enviando. Isso vale aparelho por aparelho.
            </p>
          </div>
        </>
      )}

      {message && (
        <p
          role={messageIsError ? "alert" : "status"}
          className={`break-words text-base leading-relaxed ${messageIsError ? "font-semibold text-[var(--kg-status-late-fg)]" : "text-[var(--kg-text)]"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
