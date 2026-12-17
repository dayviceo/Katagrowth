// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * FOOD ORDER - relato de problema do cliente no acompanhamento
 * ("faltou um item", "veio errado", "chegou frio", outro + texto).
 * Token validado no servidor; registro na auditoria e aviso para
 * dono/gerente/atendente. Sem login e sem migration.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { reportIssueSchema } from "@/modules/orders/schemas";
import { reportOrderIssueByCustomer } from "@/modules/orders/service";

export async function POST(request: Request, { params }: { params: { token: string } }) {
  const body = await request.json().catch(() => null);
  const parsed = reportIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Escolha o que aconteceu: faltou item, veio errado, chegou frio ou outro problema.",
      },
      { status: 400 },
    );
  }
  try {
    const issue = await reportOrderIssueByCustomer(
      createServiceRoleClient(),
      params.token,
      parsed.data.category,
      parsed.data.message,
    );
    return NextResponse.json({ issue });
  } catch (e) {
    if (e instanceof OrderValidationError) {
      const notFound = e.message.includes("não encontrado");
      return NextResponse.json({ error: e.message }, { status: notFound ? 404 : 422 });
    }
    return NextResponse.json(
      { error: "Não foi possível enviar o relato agora. Tente de novo em instantes." },
      { status: 500 },
    );
  }
}
