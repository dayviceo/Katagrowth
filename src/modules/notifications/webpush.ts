/**
 * notifications/webpush - Web Push REAL, compativel com Edge runtime
 * (Cloudflare next-on-pages): somente WebCrypto + fetch, sem SDK
 * Node-only e sem dependencia nova.
 *
 * - VAPID (RFC 8292): JWT ES256 assinado com a chave privada do
 *   servidor; header `Authorization: vapid t=<jwt>, k=<publica>`.
 * - Payload (RFC 8291, content-encoding aes128gcm): ECDH P-256 com a
 *   chave publica da assinatura (p256dh), HKDF com o segredo auth da
 *   assinatura e AES-128-GCM. Um único registro (payloads de aviso sao
 *   pequenos; acima do record size a função recusa em vez de truncar).
 *
 * Funcoes puras/testaveis: fetch, sal e par de chaves efemero sao
 * injetaveis. Nada aqui le process.env nem banco — isso fica em push.ts.
 */

export interface VapidConfig {
  /** Chave publica VAPID: ponto P-256 não comprimido (65 bytes) em base64url. */
  publicKey: string;
  /**
   * Chave privada VAPID: 32 bytes raw em base64url (formato do
   * `web-push generateVAPIDKeys`) ou PKCS8 em base64url/base64/PEM.
   */
  privateKey: string;
  /** Contato do remetente: `mailto:...` ou URL `https://...` (RFC 8292). */
  subject: string;
}

export interface PushSubscriptionTarget {
  endpoint: string;
  /** Chave publica P-256 do aparelho (65 bytes) em base64url. */
  p256dh: string;
  /** Segredo auth da assinatura (16 bytes) em base64url. */
  authKey: string;
}

export interface SendPushResult {
  /** Status HTTP do serviço de push; 0 = nem chegou (rede/cripto). */
  status: number;
  ok: boolean;
  /** 404/410: assinatura morta — quem chama deve apagar a linha. */
  expired: boolean;
  error?: string;
}

const B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** base64url sem padding (formato de chaves VAPID/p256dh/auth). */
export function base64UrlEncode(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64URL_ALPHABET[a >> 2];
    out += B64URL_ALPHABET[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += B64URL_ALPHABET[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += B64URL_ALPHABET[c & 63];
  }
  return out;
}

/** Aceita base64url (com/sem padding) e base64 padrão. */
export function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(normalized) || normalized.length % 4 === 1) {
    throw new Error("Valor base64url inválido.");
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of normalized) {
    buffer = (buffer << 6) | alphabet.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function subtle(): SubtleCrypto {
  const crypto = globalThis.crypto;
  if (!crypto?.subtle) throw new Error("WebCrypto indisponível neste runtime.");
  return crypto.subtle;
}

/** Valida a chave publica VAPID/p256dh: ponto não comprimido de 65 bytes. */
export function parseP256PublicKey(value: string, label: string): Uint8Array {
  const raw = base64UrlDecode(value);
  if (raw.length !== 65 || raw[0] !== 0x04) {
    throw new Error(`${label} inválida: esperado ponto P-256 não comprimido (65 bytes) em base64url.`);
  }
  return raw;
}

/**
 * Importa a chave privada VAPID para assinar (ECDSA P-256).
 * Raw de 32 bytes (web-push) entra via JWK usando x/y da chave publica;
 * qualquer outro tamanho e tentado como PKCS8 (base64url/base64/PEM).
 */
export async function importVapidPrivateKey(
  privateKey: string,
  publicKey: string,
): Promise<CryptoKey> {
  const trimmed = privateKey.trim();
  const isPem = trimmed.includes("BEGIN");
  const bytes = isPem
    ? base64UrlDecode(trimmed.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""))
    : base64UrlDecode(trimmed);
  if (!isPem && bytes.length === 32) {
    const publicRaw = parseP256PublicKey(publicKey, "NEXT_PUBLIC_VAPID_PUBLIC_KEY");
    return subtle().importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        d: base64UrlEncode(bytes),
        x: base64UrlEncode(publicRaw.slice(1, 33)),
        y: base64UrlEncode(publicRaw.slice(33, 65)),
        ext: false,
      },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  }
  try {
    return await subtle().importKey(
      "pkcs8",
      bytes as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  } catch {
    throw new Error(
      "VAPID_PRIVATE_KEY inválida: esperado 32 bytes raw em base64url (web-push generateVAPIDKeys) ou PKCS8.",
    );
  }
}

export interface BuildVapidJwtInput {
  endpoint: string;
  subject: string;
  publicKey: string;
  privateKey: string;
  /** Padrao 12h; RFC 8292 limita a 24h. */
  expiresInSeconds?: number;
  /** Injetavel para teste deterministico. */
  nowSeconds?: number;
}

/** JWT VAPID (ES256): aud = origem do endpoint, exp <= 24h, sub = contato. */
export async function buildVapidJwt(input: BuildVapidJwtInput): Promise<string> {
  const subject = input.subject.trim();
  if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
    throw new Error("VAPID_SUBJECT inválido: use mailto:contato@exemplo.com ou https://...");
  }
  const url = new URL(input.endpoint);
  if (url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new Error("Endpoint de push inválido: esperado URL https.");
  }
  const expiresIn = input.expiresInSeconds ?? 12 * 60 * 60;
  if (expiresIn <= 0 || expiresIn > 24 * 60 * 60) {
    throw new Error("Validade do JWT VAPID fora do limite da RFC 8292 (máximo 24h).");
  }
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const encoder = new TextEncoder();
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = base64UrlEncode(
    encoder.encode(JSON.stringify({ aud: url.origin, exp: now + expiresIn, sub: subject })),
  );
  const signingInput = `${header}.${claims}`;
  const key = await importVapidPrivateKey(input.privateKey, input.publicKey);
  // WebCrypto ECDSA devolve a assinatura crua r||s (64 bytes), que e
  // exatamente o formato JOSE do JWT — sem conversao DER.
  const signature = await subtle().sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    encoder.encode(signingInput) as BufferSource,
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/** Header Authorization da RFC 8292: `vapid t=<jwt>, k=<chave publica>`. */
export async function buildVapidAuthorization(
  vapid: VapidConfig,
  endpoint: string,
  options?: { expiresInSeconds?: number; nowSeconds?: number },
): Promise<string> {
  parseP256PublicKey(vapid.publicKey, "NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  const jwt = await buildVapidJwt({ endpoint, ...vapid, ...options });
  return `vapid t=${jwt}, k=${vapid.publicKey.trim()}`;
}

async function hkdf(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  lengthBytes: number,
): Promise<Uint8Array> {
  const key = await subtle().importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await subtle().deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource },
    key,
    lengthBytes * 8,
  );
  return new Uint8Array(bits);
}

export interface EncryptPayloadOptions {
  /** Sal de 16 bytes do cabecalho aes128gcm (injetavel p/ teste). */
  salt?: Uint8Array;
  /** Par efemero do servidor (injetavel p/ teste deterministico). */
  ephemeralKeyPair?: CryptoKeyPair;
  /** Record size do cabecalho (padrão 4096, RFC 8188). */
  recordSize?: number;
}

/**
 * Criptografa o payload para uma assinatura (RFC 8291 aes128gcm).
 * Saida: salt(16) || rs(uint32 BE) || idlen(1) || chave publica
 * efemera(65) || AES-128-GCM(plaintext || 0x02) com tag de 16 bytes.
 */
export async function encryptPayload(
  subscription: { p256dh: string; authKey: string },
  plaintext: string | Uint8Array,
  options: EncryptPayloadOptions = {},
): Promise<Uint8Array> {
  const uaPublic = parseP256PublicKey(subscription.p256dh, "p256dh da assinatura");
  const authSecret = base64UrlDecode(subscription.authKey);
  if (authSecret.length !== 16) {
    throw new Error("auth da assinatura inválido: esperado 16 bytes em base64url.");
  }
  const data = typeof plaintext === "string" ? new TextEncoder().encode(plaintext) : plaintext;
  const recordSize = options.recordSize ?? 4096;
  // Registro único: dados + delimitador 0x02 + tag GCM cabem no rs.
  if (data.length + 1 + 16 > recordSize) {
    throw new Error(`Payload de push grande demais (${data.length} bytes; limite ${recordSize - 17}).`);
  }
  const salt = options.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  if (salt.length !== 16) throw new Error("Sal aes128gcm deve ter 16 bytes.");

  const keyPair =
    options.ephemeralKeyPair ??
    (await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const asPublic = new Uint8Array(await subtle().exportKey("raw", keyPair.publicKey));
  const uaKey = await subtle().importKey(
    "raw",
    uaPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await subtle().deriveBits({ name: "ECDH", public: uaKey }, keyPair.privateKey, 256),
  );

  // RFC 8291 secao 3.3: IKM a partir do segredo ECDH + auth da assinatura.
  const keyInfo = concatBytes([
    new TextEncoder().encode("WebPush: info"),
    new Uint8Array([0]),
    uaPublic,
    asPublic,
  ]);
  const ikm = await hkdf(ecdhSecret, authSecret, keyInfo, 32);
  // RFC 8188 secao 2.2: CEK e nonce a partir do IKM e do sal do cabecalho.
  const cek = await hkdf(
    ikm,
    salt,
    concatBytes([new TextEncoder().encode("Content-Encoding: aes128gcm"), new Uint8Array([0])]),
    16,
  );
  const nonce = await hkdf(
    ikm,
    salt,
    concatBytes([new TextEncoder().encode("Content-Encoding: nonce"), new Uint8Array([0])]),
    12,
  );

  const aesKey = await subtle().importKey("raw", cek as BufferSource, { name: "AES-GCM" }, false, [
    "encrypt",
  ]);
  const ciphertext = new Uint8Array(
    await subtle().encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, tagLength: 128 },
      aesKey,
      concatBytes([data, new Uint8Array([0x02])]) as BufferSource,
    ),
  );

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, recordSize, false);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concatBytes([header, ciphertext]);
}

export interface SendPushOptions {
  fetchFn?: typeof fetch;
  /** Tempo que o serviço de push guarda a mensagem (padrão 1h). */
  ttlSeconds?: number;
  urgency?: "very-low" | "low" | "normal" | "high";
  /** Push nunca trava o fluxo: aborta a requisicao após o limite. */
  timeoutMs?: number;
}

/**
 * POST criptografado para o endpoint da assinatura. Nunca lanca por
 * status HTTP/rede/cripto: devolve o status (0 = não chegou) para quem
 * chama contar entregas e apagar assinaturas expiradas (404/410).
 */
export async function sendPushNotification(
  subscription: PushSubscriptionTarget,
  payload: string | object,
  vapid: VapidConfig,
  options: SendPushOptions = {},
): Promise<SendPushResult> {
  try {
    const body = await encryptPayload(
      subscription,
      typeof payload === "string" ? payload : JSON.stringify(payload),
    );
    const authorization = await buildVapidAuthorization(vapid, subscription.endpoint);
    const fetchFn = options.fetchFn ?? globalThis.fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 4000);
    try {
      const response = await fetchFn(subscription.endpoint, {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(options.ttlSeconds ?? 3600),
          Urgency: options.urgency ?? "high",
        },
        body: body as BodyInit,
        signal: controller.signal,
      });
      return {
        status: response.status,
        ok: response.status >= 200 && response.status < 300,
        expired: response.status === 404 || response.status === 410,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    return {
      status: 0,
      ok: false,
      expired: false,
      error: e instanceof Error ? e.message : "Falha desconhecida ao enviar push.",
    };
  }
}
