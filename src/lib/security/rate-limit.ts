/**
 * Rate limit por janela deslizante, em memória (puro/testável).
 *
 * Honestidade sobre o alcance: o estado vive na memória de UM isolate
 * edge. Cada isolate (e cada deploy/restart) começa do zero, então isto
 * é uma barreira básica contra abuso/robô simples — NÃO é um limite
 * distribuído nem garantia. O complemento de verdade é uma regra de
 * rate limiting da Cloudflare (WAF > Rate limiting rules) na frente do
 * domínio, que enxerga todo o tráfego antes de chegar ao isolate
 * (ver guia de configuração entregue junto desta frente).
 *
 * Sem dependência nova e sem estado externo: um Map chave -> timestamps
 * das tentativas dentro da janela, com poda a cada chamada.
 */

export interface RateLimitResult {
  allowed: boolean;
  /** Segundos até liberar a próxima tentativa (0 quando permitido). */
  retryAfterSeconds: number;
}

export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

const TEN_MINUTES = 10 * 60 * 1000;

/**
 * Limites escolhidos (por IP, janela de 10 min):
 * - login: 20 — equipe atrás do mesmo NAT do restaurante não trava;
 * - signup/convite: 10 — criar conta é raro, robô não precisa de mais;
 * - forgot: 5 — cada pedido dispara e-mail (custo/limite do provedor);
 * - lead: 8 — limite que já existia na home (mantido);
 * - orders: 60 — generoso para o NAT de um restaurante cheio (mesas +
 *   delivery no mesmo Wi-Fi) sem abrir para flood.
 */
export const RATE_LIMITS = {
  login: { limit: 20, windowMs: TEN_MINUTES },
  signup: { limit: 10, windowMs: TEN_MINUTES },
  forgotPassword: { limit: 5, windowMs: TEN_MINUTES },
  lead: { limit: 8, windowMs: TEN_MINUTES },
  orders: { limit: 60, windowMs: TEN_MINUTES },
  // coupon: 30 — preview de cupom é tentativa de código; teto menor
  // que pedidos p/ não virar enumerador de códigos válidos.
  coupon: { limit: 30, windowMs: TEN_MINUTES },
} as const satisfies Record<string, RateLimitRule>;

export const RATE_LIMIT_MESSAGE = (retryAfterSeconds: number): string =>
  retryAfterSeconds > 60
    ? `Muitas tentativas seguidas. Aguarde cerca de ${Math.ceil(retryAfterSeconds / 60)} minutos e tente de novo.`
    : `Muitas tentativas seguidas. Aguarde ${Math.max(1, retryAfterSeconds)} segundos e tente de novo.`;

const buckets = new Map<string, number[]>();
/** Acima disso, varre chaves expiradas para o Map não crescer sem fim. */
const SWEEP_THRESHOLD = 5_000;

function prune(timestamps: number[], now: number, windowMs: number): number[] {
  return timestamps.filter((t) => now - t < windowMs);
}

function sweep(now: number, windowMs: number): void {
  for (const [key, timestamps] of buckets) {
    const recent = prune(timestamps, now, windowMs);
    if (recent.length === 0) buckets.delete(key);
    else buckets.set(key, recent);
  }
}

/**
 * Registra uma tentativa para `key` e diz se ela pode seguir.
 * Tentativa barrada NÃO entra na janela (senão o bloqueio se
 * auto-prorroga a cada nova tentativa do robô).
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  if (buckets.size > SWEEP_THRESHOLD) sweep(now, windowMs);
  const recent = prune(buckets.get(key) ?? [], now, windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  recent.push(now);
  buckets.set(key, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Atalho por escopo + IP, com a regra nomeada de RATE_LIMITS. */
export function checkRateLimitForIp(
  scope: string,
  ip: string,
  rule: RateLimitRule,
  now: number = Date.now(),
): RateLimitResult {
  return checkRateLimit(`${scope}:${ip}`, rule.limit, rule.windowMs, now);
}

/** Só para testes: zera o estado em memória. */
export function resetRateLimitsForTests(): void {
  buckets.clear();
}

type HeadersLike = { get(name: string): string | null };

const IP_PATTERN = /^[0-9a-fA-F.:]+$/;

/**
 * IP do cliente a partir dos headers. Na Cloudflare, cf-connecting-ip é
 * o IP real (não forjável pelo cliente quando atrás do proxy dela);
 * x-forwarded-for é o reserva (primeiro da lista). Valor estranho vira
 * "sem-ip" — todo mundo sem IP divide o mesmo balde, o que é seguro
 * (mais restritivo), nunca um passe livre.
 */
export function clientIpFromHeaders(headers: HeadersLike): string {
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
    headers.get("x-real-ip"),
  ];
  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (ip && ip.length <= 45 && IP_PATTERN.test(ip)) return ip;
  }
  return "sem-ip";
}
