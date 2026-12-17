// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * FOOD ORDER - "pedir de novo": devolve as linhas do carrinho com
 * precos ATUAIS do banco (produto/adicional indisponível e pulado e
 * listado em skipped). O cliente grava no carrinho do aparelho e
 * volta ao cardápio para revisar antes de enviar.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { buildReorderLines } from "@/modules/orders/service";

export async function POST(_request: Request, { params }: { params: { token: string } }) {
  try {
    const result = await buildReorderLines(createServiceRoleClient(), params.token);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof OrderValidationError) {
      return NextResponse.json({ error: e.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: "Não foi possível repetir o pedido agora. Tente de novo." },
      { status: 500 },
    );
  }
}
