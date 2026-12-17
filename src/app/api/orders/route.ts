// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * FOOD ORDER - criacao de pedido do cliente (sem login).
 * O corpo e validado por Zod (precos enviados sao descartados) e o
 * pedido e precificado/gravado no servidor com service_role.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { createOrderSchema } from "@/modules/orders/schemas";
import { OrderValidationError } from "@/modules/orders/pricing";
import { createOrder } from "@/modules/orders/service";
import { guardRateLimit } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  // 60 pedidos/10min por IP: generoso para o NAT de um restaurante
  // cheio (mesas + delivery no mesmo Wi-Fi), barreira contra flood.
  // Não quebra a idempotência: o cliente mantém a mesma
  // idempotencyKey no rascunho e, ao tentar de novo depois do
  // Retry-After, recebe o mesmo pedido em vez de duplicar.
  const guard = guardRateLimit("orders", RATE_LIMITS.orders, request.headers);
  if (!guard.ok) {
    return NextResponse.json(
      { error: "Muitos pedidos seguidos deste aparelho/rede. Aguarde alguns instantes e tente de novo." },
      { status: 429, headers: { "Retry-After": String(guard.retryAfterSeconds ?? 60) } },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Confira os dados do pedido." },
      { status: 400 },
    );
  }
  try {
    const order = await createOrder(createServiceRoleClient(), parsed.data);
    return NextResponse.json({
      publicToken: order.public_token,
      shortCode: order.short_code,
      status: order.status,
      totalCents: order.total_cents,
    });
  } catch (e) {
    if (e instanceof OrderValidationError) {
      return NextResponse.json({ error: e.message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Não foi possível registrar o pedido agora. Tente de novo em instantes." },
      { status: 500 },
    );
  }
}
