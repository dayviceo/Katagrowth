// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { NextResponse } from "next/server";

/**
 * Webhook Asaas - NAO IMPLEMENTADO na Fase 2 (Fase 8).
 * Regra 17 do prompt mestre: pagamento só existe depois de webhook validado.
 * Este endpoint existe apenas para documentar a rota; ele recusa tudo até
 * a Fase 8, para nunca simular uma confirmação de pagamento.
 */
export async function POST() {
  return NextResponse.json(
    { error: "not_implemented", message: "Webhook Asaas será implementado na Fase 8 (sandbox primeiro)." },
    { status: 501 },
  );
}
