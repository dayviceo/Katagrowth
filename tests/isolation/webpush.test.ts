/**
 * WEB PUSH REAL - testes isolados (sem rede, sem banco, sem chaves reais).
 * Chaves sao geradas na hora com WebCrypto e descartadas; fetch e
 * Supabase sao mocks. Cobre: sem chaves nao quebra, JWT VAPID
 * (estrutura/claims/assinatura), criptografia aes128gcm (cabecalho,
 * tamanho e volta completa de decriptacao do lado do aparelho),
 * 404/410 apaga assinatura e relevancia por funcao do pedido novo.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  base64UrlDecode,
  base64UrlEncode,
  buildVapidAuthorization,
  buildVapidJwt,
  encryptPayload,
  sendPushNotification,
  type VapidConfig,
} from "@/modules/notifications/webpush";
import {
  getVapidConfig,
  isPushConfigured,
  sendWebPushToMember,
  sendWebPushToMembers,
} from "@/modules/notifications/push";
import { newOrderPushRoles } from "@/modules/orders/operation";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const subtle = globalThis.crypto.subtle;

/** Par VAPID de teste no formato do `web-push generateVAPIDKeys`. */
async function makeVapid(): Promise<VapidConfig & { publicRaw: Uint8Array }> {
  const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const publicRaw = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const jwk = await subtle.exportKey("jwk", pair.privateKey);
  return {
    publicKey: base64UrlEncode(publicRaw),
    privateKey: jwk.d as string,
    subject: "mailto:contato@katagrowth.com.br",
    publicRaw,
  };
}

/** Assinatura de aparelho de teste: par ECDH + auth de 16 bytes. */
async function makeSubscription(endpoint = "https://push.example.com/send/abc") {
  const pair = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const publicRaw = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const auth = new Uint8Array(16).map((_, i) => i + 1);
  return {
    pair,
    publicRaw,
    auth,
    target: {
      endpoint,
      p256dh: base64UrlEncode(publicRaw),
      authKey: base64UrlEncode(auth),
    },
  };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource },
      key,
      bytes * 8,
    ),
  );
}

/** Decriptacao como o navegador faz (RFC 8291/8188), lado do aparelho. */
async function decryptAsDevice(
  body: Uint8Array,
  devicePrivate: CryptoKey,
  uaPublic: Uint8Array,
  auth: Uint8Array,
): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const asKey = await subtle.importKey(
    "raw",
    asPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const secret = new Uint8Array(
    await subtle.deriveBits({ name: "ECDH", public: asKey }, devicePrivate, 256),
  );
  const info = concat([
    new TextEncoder().encode("WebPush: info"),
    new Uint8Array([0]),
    uaPublic,
    asPublic,
  ]);
  const ikm = await hkdf(secret, auth, info, 32);
  const cek = await hkdf(
    ikm,
    salt,
    concat([new TextEncoder().encode("Content-Encoding: aes128gcm"), new Uint8Array([0])]),
    16,
  );
  const nonce = await hkdf(
    ikm,
    salt,
    concat([new TextEncoder().encode("Content-Encoding: nonce"), new Uint8Array([0])]),
    12,
  );
  const aes = await subtle.importKey("raw", cek as BufferSource, { name: "AES-GCM" }, false, [
    "decrypt",
  ]);
  const plain = new Uint8Array(
    await subtle.decrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, tagLength: 128 },
      aes,
      ciphertext as BufferSource,
    ),
  );
  expect(plain[plain.length - 1]).toBe(0x02); // delimitador do registro final
  return new TextDecoder().decode(plain.slice(0, -1));
}

/** Mock minimo do Supabase: select de assinaturas + delete por id. */
function fakeSupabase(rows: Record<string, unknown>[]) {
  const deletedIds: string[] = [];
  const client = {
    from: () => ({
      select: () => ({
        in: async () => ({ data: rows, error: null }),
        eq: async () => ({ data: rows, error: null }),
      }),
      delete: () => ({
        eq: async (_col: string, id: string) => {
          deletedIds.push(id);
          return { error: null };
        },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient, deletedIds };
}

const PAYLOAD = { title: "Novo pedido", body: "Mesa 1", link: "/manager/orders" };

describe("webpush - base64url", () => {
  it("ida e volta, inclusive bytes que viram +/ no base64 padrao", () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xfe, 0x00, 0x01, 0x02, 0x03]);
    const encoded = base64UrlEncode(bytes);
    expect(encoded).not.toMatch(/[+/=]/);
    expect([...base64UrlDecode(encoded)]).toEqual([...bytes]);
    expect([...base64UrlDecode(encoded + "==")]).toEqual([...bytes]);
  });
});

describe("webpush - sem chaves nao quebra", () => {
  it("config ausente/parcial = nao configurado", () => {
    expect(isPushConfigured({})).toBe(false);
    expect(isPushConfigured({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "x" })).toBe(false);
    expect(getVapidConfig({})).toBeNull();
  });

  it("sendWebPushToMember sem chaves: sent=false com motivo, fetch nao chamado", async () => {
    const sub = await makeSubscription();
    const { client } = fakeSupabase([
      { id: "s1", endpoint: sub.target.endpoint, p256dh: sub.target.p256dh, auth_key: sub.target.authKey },
    ]);
    const fetchFn = vi.fn(async () => new Response(null, { status: 201 }));
    const result = await sendWebPushToMember(client, "m1", PAYLOAD, {
      env: {},
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result.sent).toBe(false);
    expect(result.delivered).toBe(0);
    expect(result.subscriptions).toBe(1);
    expect(result.reason).toMatch(/VAPID/);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("webpush - JWT VAPID (RFC 8292)", () => {
  it("estrutura, claims e assinatura ES256 verificavel", async () => {
    const vapid = await makeVapid();
    const now = 1_800_000_000;
    const jwt = await buildVapidJwt({
      endpoint: "https://fcm.googleapis.com/fcm/send/xyz",
      subject: vapid.subject,
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
      nowSeconds: now,
    });
    const [headerB64, claimsB64, signatureB64] = jwt.split(".");
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(headerB64)))).toEqual({
      typ: "JWT",
      alg: "ES256",
    });
    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(claimsB64)));
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.sub).toBe("mailto:contato@katagrowth.com.br");
    expect(claims.exp).toBe(now + 12 * 60 * 60);
    expect(claims.exp - now).toBeLessThanOrEqual(24 * 60 * 60);
    const signature = base64UrlDecode(signatureB64);
    expect(signature.length).toBe(64); // r||s cru, formato JOSE

    const verifyKey = await subtle.importKey(
      "raw",
      vapid.publicRaw as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      signature as BufferSource,
      new TextEncoder().encode(`${headerB64}.${claimsB64}`) as BufferSource,
    );
    expect(valid).toBe(true);
  });

  it("header Authorization no formato vapid t=..., k=...", async () => {
    const vapid = await makeVapid();
    const header = await buildVapidAuthorization(vapid, "https://push.example.com/send/abc");
    expect(header).toMatch(new RegExp(`^vapid t=[^,]+, k=${vapid.publicKey}$`));
  });

  it("chave privada tambem entra em PKCS8", async () => {
    const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const publicRaw = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
    const jwt = await buildVapidJwt({
      endpoint: "https://push.example.com/send/abc",
      subject: "https://katagrowth.com.br",
      publicKey: base64UrlEncode(publicRaw),
      privateKey: base64UrlEncode(pkcs8),
    });
    expect(jwt.split(".")).toHaveLength(3);
  });

  it("subject invalido e recusado", async () => {
    const vapid = await makeVapid();
    await expect(
      buildVapidJwt({
        endpoint: "https://push.example.com/send/abc",
        subject: "contato@katagrowth.com.br",
        publicKey: vapid.publicKey,
        privateKey: vapid.privateKey,
      }),
    ).rejects.toThrow(/VAPID_SUBJECT/);
  });
});

describe("webpush - criptografia aes128gcm (RFC 8291)", () => {
  it("cabecalho valido, tamanho esperado e decriptacao do aparelho", async () => {
    const sub = await makeSubscription();
    const salt = new Uint8Array(16).map((_, i) => 100 + i);
    const ephemeral = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]);
    const ephemeralPublic = new Uint8Array(await subtle.exportKey("raw", ephemeral.publicKey));
    const plaintext = JSON.stringify(PAYLOAD);
    const body = await encryptPayload(sub.target, plaintext, {
      salt,
      ephemeralKeyPair: ephemeral,
    });

    // salt(16) || rs uint32 BE || idlen(1)=65 || chave efemera(65) || cifra
    expect([...body.slice(0, 16)]).toEqual([...salt]);
    expect(new DataView(body.buffer, body.byteOffset).getUint32(16, false)).toBe(4096);
    expect(body[20]).toBe(65);
    expect([...body.slice(21, 86)]).toEqual([...ephemeralPublic]);
    const plainBytes = new TextEncoder().encode(plaintext).length;
    expect(body.length).toBe(86 + plainBytes + 1 + 16); // + delimitador + tag GCM

    const decrypted = await decryptAsDevice(body, sub.pair.privateKey, sub.publicRaw, sub.auth);
    expect(JSON.parse(decrypted)).toEqual(PAYLOAD);
  });

  it("payload grande demais e recusado, nao truncado", async () => {
    const sub = await makeSubscription();
    await expect(encryptPayload(sub.target, "x".repeat(5000))).rejects.toThrow(/grande demais/);
  });
});

describe("webpush - envio e limpeza de assinatura expirada", () => {
  it("POST com headers VAPID/aes128gcm e status devolvido", async () => {
    const vapid = await makeVapid();
    const sub = await makeSubscription();
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 201 });
    });
    const result = await sendPushNotification(sub.target, PAYLOAD, vapid, {
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({ status: 201, ok: true, expired: false });
    expect(calls[0].url).toBe(sub.target.endpoint);
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(headers["Content-Encoding"]).toBe("aes128gcm");
    expect(headers.TTL).toBe("3600");
    expect((calls[0].init.body as Uint8Array).length).toBeGreaterThan(86);
  });

  it("410 apaga a assinatura e conta entrega/remocao reais", async () => {
    const vapid = await makeVapid();
    const alive = await makeSubscription("https://push.example.com/send/alive");
    const gone = await makeSubscription("https://push.example.com/send/gone");
    const { client, deletedIds } = fakeSupabase([
      { id: "s-alive", endpoint: alive.target.endpoint, p256dh: alive.target.p256dh, auth_key: alive.target.authKey },
      { id: "s-gone", endpoint: gone.target.endpoint, p256dh: gone.target.p256dh, auth_key: gone.target.authKey },
    ]);
    const fetchFn = vi.fn(async (url: string) =>
      new Response(null, { status: url.endsWith("/gone") ? 410 : 201 }),
    );
    const result = await sendWebPushToMembers(client, ["m1", "m2"], PAYLOAD, {
      env: {
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: vapid.subject,
      },
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result.sent).toBe(true);
    expect(result.subscriptions).toBe(2);
    expect(result.delivered).toBe(1);
    expect(result.removed).toBe(1);
    expect(deletedIds).toEqual(["s-gone"]);
  });

  it("404 tambem e expirada; erro de rede nao lanca", async () => {
    const vapid = await makeVapid();
    const sub = await makeSubscription();
    const notFound = await sendPushNotification(sub.target, PAYLOAD, vapid, {
      fetchFn: (async () => new Response(null, { status: 404 })) as unknown as typeof fetch,
    });
    expect(notFound.expired).toBe(true);
    const network = await sendPushNotification(sub.target, PAYLOAD, vapid, {
      fetchFn: (async () => {
        throw new Error("offline");
      }) as unknown as typeof fetch,
    });
    expect(network).toMatchObject({ status: 0, ok: false, expired: false });
  });
});

describe("webpush - relevancia por funcao do pedido novo", () => {
  it("mesa: dono/gerente/atendente/cozinha + garcom, sem entregador", () => {
    const roles = newOrderPushRoles("table");
    expect(roles).toEqual(
      expect.arrayContaining(["owner", "manager", "staff", "kitchen", "waiter"]),
    );
    expect(roles).not.toContain("courier");
  });

  it("delivery: base + entregador, sem garcom", () => {
    const roles = newOrderPushRoles("delivery");
    expect(roles).toEqual(
      expect.arrayContaining(["owner", "manager", "staff", "kitchen", "courier"]),
    );
    expect(roles).not.toContain("waiter");
  });

  it("retirada: so a base (balcao/cozinha), sem garcom nem entregador", () => {
    const roles = newOrderPushRoles("pickup");
    expect(roles).toEqual(expect.arrayContaining(["owner", "manager", "staff", "kitchen"]));
    expect(roles).not.toContain("waiter");
    expect(roles).not.toContain("courier");
    expect(roles).toHaveLength(4);
  });
});

describe("webpush - ligacao nos eventos (leitura estatica)", () => {
  it("pedido novo dispara push best-effort sem travar o checkout", () => {
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("newOrderPushRoles(orderRecord.fulfillment)");
    expect(service).toContain("sendWebPushToRoles");
    expect(service).toContain("timeoutMs: 2500");
  });

  it("aviso novo dispara push; atribuicao nao duplica o apito", () => {
    const notifications = read("src/modules/notifications/service.ts");
    expect(notifications).toContain("sendWebPushToMembers");
    const team = read("src/modules/team/service.ts");
    expect(team).not.toContain("sendWebPushToMember");
  });

  it("PushSubscribe revoga neste aparelho e le a assinatura existente", () => {
    const component = read("src/modules/notifications/components/PushSubscribe.tsx");
    expect(component).toContain("Desativar neste aparelho");
    expect(component).toContain("getSubscription");
    expect(component).toContain("unsubscribe()");
    // Desativar/testar/assinar passa pela rota autenticada (membro da
    // sessao no servidor), nao mais por escrita direta do cliente:
    expect(component).toContain('"/api/manager/push"');
    expect(component).not.toContain('from("push_subscriptions")');
  });
});
