// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { NextResponse } from "next/server";

/** Webhook de retorno do Make - NAO IMPLEMENTADO na Fase 2 (Fase 10). */
export async function POST() {
  return NextResponse.json(
    { error: "not_implemented", message: "Retorno de automacoes (Make) sera ligado na Fase 10." },
    { status: 501 },
  );
}
