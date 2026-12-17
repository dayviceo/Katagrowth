/**
 * PUSH COM APP FECHADO - parte B: link seguro, estados do aparelho,
 * assinatura por aparelho/membro via servidor, teste so para o proprio
 * aparelho e service worker (push/clique/reassinatura) executado em VM
 * com mocks. Sem rede, sem banco, sem chaves reais.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  classifyPushDevice,
  describePushTestOutcome,
  isIosUserAgent,
  parseBrowserPushSubscription,
  safePushLink,
  type PushDeviceFacts,
} from "@/modules/notifications/push-shared";
import {
  registerPushSubscription,
  removePushSubscription,
  sendTestPushToOwnDevice,
} from "@/modules/notifications/push";
import { base64UrlEncode } from "@/modules/notifications/webpush";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const subtle = globalThis.crypto.subtle;

async function makeVapidEnv() {
  const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const publicRaw = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const jwk = await subtle.exportKey("jwk", pair.privateKey);
  return {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: base64UrlEncode(publicRaw),
    VAPID_PRIVATE_KEY: jwk.d as string,
    VAPID_SUBJECT: "mailto:contato@katagrowth.com.br",
  };
}

async function makeDeviceKeys() {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const publicRaw = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  return {
    p256dh: base64UrlEncode(publicRaw),
    auth: base64UrlEncode(new Uint8Array(16).map((_, i) => i + 1)),
  };
}

describe("push - link seguro da notificacao", () => {
  it("aceita somente caminho interno do painel", () => {
    expect(safePushLink("/manager/orders")).toBe("/manager/orders");
    expect(safePushLink("/manager")).toBe("/manager");
    expect(safePushLink("/manager/notifications?x=1")).toBe("/manager/notifications?x=1");
  });

  it("externo, protocol-relative, javascript e truques caem no fallback", () => {
    for (const bad of [
      "https://evil.example/manager",
      "//evil.example/manager",
      "javascript:alert(1)",
      "/\\evil.example",
      "/manager\\@evil.example",
      "/menu/abc",
      "/manager-evil",
      "%2f%2fevil.example",
      "/manager/%0ahttps://evil.example",
      "",
      null,
      42,
    ]) {
      expect(safePushLink(bad)).toBe("/manager/notifications");
    }
  });
});

describe("push - validacao da assinatura do navegador", () => {
  it("aceita formato toJSON valido e recusa endpoint/chave fora do protocolo", async () => {
    const keys = await makeDeviceKeys();
    const ok = parseBrowserPushSubscription({
      endpoint: "https://push.example.com/send/abc",
      keys,
    });
    expect(ok).toEqual({
      endpoint: "https://push.example.com/send/abc",
      p256dh: keys.p256dh,
      authKey: keys.auth,
    });
    expect(parseBrowserPushSubscription({ endpoint: "http://push.example.com/x", keys })).toBeNull();
    expect(
      parseBrowserPushSubscription({
        endpoint: "https://push.example.com/x",
        keys: { p256dh: "curta", auth: keys.auth },
      }),
    ).toBeNull();
    expect(
      parseBrowserPushSubscription({
        endpoint: "https://push.example.com/x",
        keys: { p256dh: keys.p256dh, auth: "curta" },
      }),
    ).toBeNull();
    expect(parseBrowserPushSubscription(null)).toBeNull();
  });
});

describe("push - estados honestos do aparelho", () => {
  const base: PushDeviceFacts = {
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    isIos: false,
    isStandalone: false,
    permission: "default",
    hasSubscription: false,
    subscriptionUsesCurrentKey: false,
  };

  it("iOS sem instalar tem estado proprio, mesmo sem PushManager", () => {
    expect(
      classifyPushDevice({ ...base, isIos: true, isStandalone: false, hasPushManager: false }),
    ).toBe("ios-install-required");
    expect(classifyPushDevice({ ...base, isIos: true, isStandalone: true })).toBe(
      "needs-permission",
    );
  });

  it("unsupported, denied, stale-key, subscribed e pronto para assinar", () => {
    expect(classifyPushDevice({ ...base, hasPushManager: false })).toBe("unsupported");
    expect(classifyPushDevice({ ...base, permission: "denied" })).toBe("denied");
    expect(
      classifyPushDevice({
        ...base,
        permission: "granted",
        hasSubscription: true,
        subscriptionUsesCurrentKey: false,
      }),
    ).toBe("stale-key");
    expect(
      classifyPushDevice({
        ...base,
        permission: "granted",
        hasSubscription: true,
        subscriptionUsesCurrentKey: true,
      }),
    ).toBe("subscribed");
    expect(classifyPushDevice({ ...base, permission: "granted" })).toBe("ready-to-subscribe");
  });

  it("detecta iPhone e iPad disfarcado de Mac com toque", () => {
    expect(isIosUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", 5)).toBe(true);
    expect(isIosUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe(true);
    expect(isIosUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0)).toBe(false);
    expect(isIosUserAgent("Mozilla/5.0 (Linux; Android 14)", 5)).toBe(false);
  });
});

describe("push - mensagem do teste nao inventa entrega", () => {
  it("aceito pelo servico != exibido; sem assinatura e expirada tem caminho", () => {
    const accepted = describePushTestOutcome({
      sent: true,
      subscriptions: 1,
      delivered: 1,
      removed: 0,
      reason: "ok",
    });
    expect(accepted).toMatch(/aceitou/);
    expect(accepted).toMatch(/não prova/);
    expect(
      describePushTestOutcome({ sent: false, subscriptions: 0, delivered: 0, removed: 0, reason: "" }),
    ).toMatch(/Ative os avisos de novo/);
    expect(
      describePushTestOutcome({ sent: false, subscriptions: 1, delivered: 0, removed: 1, reason: "" }),
    ).toMatch(/expirada/);
  });
});

/** Fake Supabase com filtros eq encadeaveis e registro de upsert/delete. */
function fakePushDb(rows: Record<string, unknown>[]) {
  const upserts: Record<string, unknown>[] = [];
  const deletes: [string, string][] = [];
  const client = {
    from: () => ({
      upsert: async (row: Record<string, unknown>) => {
        upserts.push(row);
        return { error: null };
      },
      select: () => {
        const filters: [string, string][] = [];
        const chain = {
          eq: (col: string, value: string) => {
            filters.push([col, value]);
            return chain;
          },
          limit: async () => ({
            data: rows.filter((row) => filters.every(([col, v]) => row[col] === v)),
            error: null,
          }),
        };
        return chain;
      },
      delete: () => {
        const filters: [string, string][] = [];
        const chain = {
          eq: (col: string, value: string) => {
            filters.push([col, value]);
            if (filters.length >= 2) deletes.push(...filters);
            return chain;
          },
        };
        // delete().eq().eq() e aguardado direto (thenable do supabase-js)
        return Object.assign(chain, {
          then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
        });
      },
    }),
  };
  return { client: client as unknown as SupabaseClient, upserts, deletes };
}

describe("push - assinatura por aparelho/membro no servidor", () => {
  it("registra com tenant/membro/usuario da sessao, nao do cliente", async () => {
    const keys = await makeDeviceKeys();
    const { client, upserts } = fakePushDb([]);
    const result = await registerPushSubscription(
      client,
      { tenantId: "t1", memberId: "m1", userId: "u1" },
      {
        endpoint: "https://push.example.com/send/abc",
        keys,
        // Campos maliciosos no corpo sao ignorados:
        tenant_id: "outro-tenant",
        member_id: "outro-membro",
      },
    );
    expect(result.ok).toBe(true);
    expect(upserts).toEqual([
      {
        tenant_id: "t1",
        member_id: "m1",
        user_id: "u1",
        endpoint: "https://push.example.com/send/abc",
        p256dh: keys.p256dh,
        auth_key: keys.auth,
      },
    ]);
  });

  it("assinatura invalida nao grava nada", async () => {
    const { client, upserts } = fakePushDb([]);
    const result = await registerPushSubscription(
      client,
      { tenantId: "t1", memberId: "m1", userId: "u1" },
      { endpoint: "https://evil.example/x", keys: { p256dh: "x", auth: "y" } },
    );
    expect(result.ok).toBe(false);
    expect(upserts).toHaveLength(0);
  });

  it("remover exige endpoint E membro da sessao", async () => {
    const { client, deletes } = fakePushDb([]);
    const result = await removePushSubscription(
      client,
      { memberId: "m1" },
      "https://push.example.com/send/abc",
    );
    expect(result.ok).toBe(true);
    expect(deletes).toEqual([
      ["endpoint", "https://push.example.com/send/abc"],
      ["member_id", "m1"],
    ]);
  });
});

describe("push - teste real so para o proprio aparelho", () => {
  it("endpoint de outro membro nao recebe teste (sem fetch)", async () => {
    const keys = await makeDeviceKeys();
    const env = await makeVapidEnv();
    const { client } = fakePushDb([
      {
        id: "s-outro",
        member_id: "outro",
        endpoint: "https://push.example.com/send/outro",
        p256dh: keys.p256dh,
        auth_key: keys.auth,
      },
    ]);
    const fetchFn = vi.fn(async () => new Response(null, { status: 201 }));
    const result = await sendTestPushToOwnDevice(
      client,
      { memberId: "m1" },
      "https://push.example.com/send/outro",
      { env, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result).toMatchObject({ sent: false, subscriptions: 0, delivered: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("proprio aparelho: envia de verdade e conta aceito (2xx)", async () => {
    const keys = await makeDeviceKeys();
    const env = await makeVapidEnv();
    const { client } = fakePushDb([
      {
        id: "s1",
        member_id: "m1",
        endpoint: "https://push.example.com/send/meu",
        p256dh: keys.p256dh,
        auth_key: keys.auth,
      },
    ]);
    const fetchFn = vi.fn(async () => new Response(null, { status: 201 }));
    const result = await sendTestPushToOwnDevice(
      client,
      { memberId: "m1" },
      "https://push.example.com/send/meu",
      { env, fetchFn: fetchFn as unknown as typeof fetch },
    );
    expect(result).toMatchObject({ sent: true, subscriptions: 1, delivered: 1, removed: 0 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

/* ---- Service worker executado com mocks (push/clique/reassinatura) ---- */

interface SwHarness {
  handlers: Map<string, (event: Record<string, unknown>) => void>;
  notifications: { title: string; options: Record<string, unknown> }[];
  opened: string[];
  fetches: { url: string; init: RequestInit }[];
  setClients: (clients: Record<string, unknown>[]) => void;
  setNextSubscription: (sub: Record<string, unknown>) => void;
}

function loadServiceWorker(): SwHarness {
  const handlers = new Map<string, (event: Record<string, unknown>) => void>();
  const notifications: SwHarness["notifications"] = [];
  const opened: string[] = [];
  const fetches: SwHarness["fetches"] = [];
  let windowClients: Record<string, unknown>[] = [];
  let nextSubscription: Record<string, unknown> = {
    endpoint: "https://push.example.com/send/novo",
    toJSON: () => ({
      endpoint: "https://push.example.com/send/novo",
      keys: { p256dh: "p", auth: "a" },
    }),
  };
  const sandbox: Record<string, unknown> = {
    URL,
    console,
    caches: {
      open: async () => ({ addAll: async () => null, match: async () => null, put: async () => null }),
      keys: async () => [],
      delete: async () => true,
    },
    fetch: async (url: string, init: RequestInit) => {
      fetches.push({ url, init });
      return { ok: true };
    },
    clients: {
      matchAll: async () => windowClients,
      openWindow: async (url: string) => {
        opened.push(url);
        return { url };
      },
      claim: async () => null,
    },
  };
  sandbox.self = {
    location: { origin: "https://katagrowth.com.br" },
    skipWaiting: async () => null,
    addEventListener: (type: string, handler: (event: Record<string, unknown>) => void) => {
      handlers.set(type, handler);
    },
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        notifications.push({ title, options });
      },
      pushManager: { subscribe: async () => nextSubscription },
    },
    clients: sandbox.clients,
  };
  vm.createContext(sandbox);
  vm.runInContext(read("public/sw.js"), sandbox);
  return {
    handlers,
    notifications,
    opened,
    fetches,
    setClients: (clients) => {
      windowClients = clients;
    },
    setNextSubscription: (sub) => {
      nextSubscription = sub;
    },
  };
}

function swEvent(extra: Record<string, unknown> = {}) {
  let waited: Promise<unknown> = Promise.resolve();
  return {
    event: {
      waitUntil: (promise: Promise<unknown>) => {
        waited = promise;
      },
      ...extra,
    },
    done: () => waited,
  };
}

describe("push - service worker", () => {
  it("push mostra notificacao com link interno seguro, mesmo com payload malicioso", async () => {
    const sw = loadServiceWorker();
    const { event, done } = swEvent({
      data: { json: () => ({ title: "Novo pedido", body: "Mesa 1", link: "https://evil.example/x" }) },
    });
    sw.handlers.get("push")!(event);
    await done();
    expect(sw.notifications).toHaveLength(1);
    expect(sw.notifications[0].title).toBe("Novo pedido");
    expect((sw.notifications[0].options.data as { link: string }).link).toBe(
      "/manager/notifications",
    );
    expect(sw.notifications[0].options.tag).toBe("katagrowth:/manager/notifications");
  });

  it("clique sem janela aberta abre a tela do painel", async () => {
    const sw = loadServiceWorker();
    sw.setClients([]);
    const { event, done } = swEvent({
      notification: { close: () => null, data: { link: "/manager/orders" } },
    });
    sw.handlers.get("notificationclick")!(event);
    await done();
    expect(sw.opened).toEqual(["https://katagrowth.com.br/manager/orders"]);
  });

  it("clique com janela aberta navega e foca; link externo nao sai do app", async () => {
    const sw = loadServiceWorker();
    const calls: string[] = [];
    sw.setClients([
      {
        url: "https://katagrowth.com.br/manager/kitchen",
        focused: false,
        visibilityState: "visible",
        navigate: async (url: string) => {
          calls.push(`navigate:${url}`);
        },
        focus: async () => {
          calls.push("focus");
        },
      },
    ]);
    const { event, done } = swEvent({
      notification: { close: () => null, data: { link: "//evil.example/steal" } },
    });
    sw.handlers.get("notificationclick")!(event);
    await done();
    expect(calls).toEqual([
      "navigate:https://katagrowth.com.br/manager/notifications",
      "focus",
    ]);
    expect(sw.opened).toHaveLength(0);
  });

  it("pushsubscriptionchange reassina e registra no servidor com a sessao", async () => {
    const sw = loadServiceWorker();
    const { event, done } = swEvent({
      oldSubscription: { options: { applicationServerKey: new Uint8Array([1, 2, 3]) } },
      newSubscription: null,
    });
    sw.handlers.get("pushsubscriptionchange")!(event);
    await done();
    expect(sw.fetches).toHaveLength(1);
    expect(sw.fetches[0].url).toBe("/api/manager/push");
    expect(sw.fetches[0].init.credentials).toBe("same-origin");
    expect(JSON.parse(sw.fetches[0].init.body as string)).toMatchObject({ action: "subscribe" });
  });
});

describe("push - ligacao rota/componente/migration (leitura estatica)", () => {
  it("rota exige sessao do Manager e deriva dono dela, nunca do corpo", () => {
    const route = read("src/app/api/manager/push/route.ts");
    expect(route).toContain("getManagerSessionState");
    expect(route).toContain("manager.member.id");
    expect(route).toContain("sendTestPushToOwnDevice");
    expect(route).not.toContain("body.memberId");
    expect(route).not.toContain("body.tenantId");
  });

  it("componente tem estados guiados, teste e instrucao de fechar o app", () => {
    const component = read("src/modules/notifications/components/PushSubscribe.tsx");
    for (const expected of [
      "ios-install-required",
      "Adicionar à Tela de Início",
      "bloqueadas",
      "Enviar teste para este aparelho",
      "feche o app",
      "bloqueie a tela",
      "Desativar neste aparelho",
      "Reativar neste aparelho",
      "/api/manager/push",
    ]) {
      expect(component).toContain(expected);
    }
    // Nao grava mais direto no Supabase pelo cliente:
    expect(component).not.toContain('from("push_subscriptions")');
  });

  it("migration 0028 fecha RLS por vinculo proprio e indexa por membro", () => {
    const migration = read("supabase/migrations/0028_push_subscriptions_hardening.sql");
    expect(migration).toContain("push_subscriptions_member_idx");
    expect(migration).toContain("member_id in (select id from public.tenant_members");
  });
});
