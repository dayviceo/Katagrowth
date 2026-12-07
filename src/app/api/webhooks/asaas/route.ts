// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { NextResponse } from "next/server";

/**
 * Webhook Asaas - NAO IMPLEMENTADO na Fase 2 (Fase 8).
 * Regra 17 do prompt mestre: pagamento so existe depois de webhook validado.
 * Este endpoint existe apenas para documentar a rota; ele recusa tudo ate
 * a Fase 8, para nunca simular uma confirmacao de pagamento.
 */
export async function POST() {
  return NextResponse.json(
    { error: "not_implemented", message: "Webhook Asaas sera implementado na Fase 8 (sandbox primeiro)." },
    { status: 501 },
  );
}
