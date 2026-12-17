// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * CUPOM - preview no checkout (sem login, sem reservar uso).
 * O servidor valida código/validade/mínimo/limites e devolve o
 * desconto sobre o subtotal informado; ao fechar, createOrder
 * precifica do banco e reserva o uso na RPC claim_coupon — o
 * preview nunca é a palavra final nem grava nada.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { couponPreviewSchema } from "@/modules/crm/schemas";
import { previewCoupon } from "@/modules/crm/service";
import { guardRateLimit } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const guard = guardRateLimit("coupon", RATE_LIMITS.coupon, request.headers);
  if (!guard.ok) {
    return NextResponse.json(
      { error: "Muitas tentativas de cupom seguidas. Aguarde alguns instantes e tente de novo." },
      { status: 429, headers: { "Retry-After": String(guard.retryAfterSeconds ?? 60) } },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cupom inválido." }, { status: 400 });
  }
  const parsed = couponPreviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Confira o código do cupom." }, { status: 400 });
  }
  try {
    const preview = await previewCoupon(
      createServiceRoleClient(),
      parsed.data.tenantSlug,
      parsed.data.code,
      parsed.data.subtotalCents,
      parsed.data.customerName ?? null,
      parsed.data.customerPhone ?? null,
    );
    return NextResponse.json({
      ok: preview.ok,
      code: preview.code,
      discountCents: preview.discountCents,
      error: preview.error,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível validar o cupom agora. Tente de novo em instantes." },
      { status: 500 },
    );
  }
}
