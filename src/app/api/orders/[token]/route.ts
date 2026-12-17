// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/** FOOD ORDER - status do pedido pelo token público (polling). */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { getOrderByPublicToken } from "@/modules/orders/service";

export async function GET(_request: Request, { params }: { params: { token: string } }) {
  try {
    const order = await getOrderByPublicToken(createServiceRoleClient(), params.token);
    if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
    const { public_token: _token, tenant_id: _tenant, ...safe } = order;
    return NextResponse.json(safe);
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar o pedido." }, { status: 500 });
  }
}
