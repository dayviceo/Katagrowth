// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * FOOD ORDER - cancelamento pelo cliente (token do acompanhamento).
 * So enquanto o pedido esta "received"; o servidor válida token e
 * status, grava histórico e auditoria. Anon não acessa orders.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { cancelOrderSchema } from "@/modules/orders/schemas";
import { cancelOrderByCustomer } from "@/modules/orders/service";

export async function POST(request: Request, { params }: { params: { token: string } }) {
  const body = await request.json().catch(() => ({}));
  const parsed = cancelOrderSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Motivo inválido." }, { status: 400 });
  }
  try {
    const order = await cancelOrderByCustomer(
      createServiceRoleClient(),
      params.token,
      parsed.data.reason,
    );
    return NextResponse.json({ status: order.status, shortCode: order.short_code });
  } catch (e) {
    if (e instanceof OrderValidationError) {
      const notFound = e.message.includes("não encontrado");
      return NextResponse.json({ error: e.message }, { status: notFound ? 404 : 422 });
    }
    return NextResponse.json(
      { error: "Não foi possível cancelar agora. Tente de novo em instantes." },
      { status: 500 },
    );
  }
}
