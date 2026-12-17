// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * FOOD ORDER - avaliação do cliente (1-5 estrelas, uma vez).
 * Token do acompanhamento validado no servidor; pedido precisa estar
 * concluido e ainda sem avaliação.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { rateOrderSchema } from "@/modules/orders/schemas";
import { rateOrderByCustomer } from "@/modules/orders/service";

export async function POST(request: Request, { params }: { params: { token: string } }) {
  const body = await request.json().catch(() => null);
  const parsed = rateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Escolha de 1 a 5 estrelas." },
      { status: 400 },
    );
  }
  try {
    const order = await rateOrderByCustomer(
      createServiceRoleClient(),
      params.token,
      parsed.data.rating,
      parsed.data.comment,
    );
    return NextResponse.json({ rating: order.rating });
  } catch (e) {
    if (e instanceof OrderValidationError) {
      const notFound = e.message.includes("não encontrado");
      return NextResponse.json({ error: e.message }, { status: notFound ? 404 : 422 });
    }
    return NextResponse.json(
      { error: "Não foi possível enviar a avaliação agora. Tente de novo." },
      { status: 500 },
    );
  }
}
