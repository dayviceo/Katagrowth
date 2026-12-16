// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * VERSAO LEVE DOS PEDIDOS ABERTOS (Sprint Estabilidade P0-1).
 * As telas Pedidos/Cozinha/Garcom/Entregas pollam ISTO a cada ~8s e so
 * fazem router.refresh() (SSR inteiro) quando a assinatura muda — antes
 * era refresh total a cada ciclo, estourando o Worker (Erro 1102).
 *
 * Custo por poll: sessao enxuta (auth + 1 consulta de membro) + UMA
 * consulta enxuta de pedidos abertos (colunas da assinatura, limite
 * OPEN_ORDERS_LIMIT, mesmo conjunto que listOrders lista). Sem itens,
 * sem render, sem escrita — EXCETO expirar atribuicao vencida quando a
 * propria consulta mostra uma vencida (ai expira/reatribui e rele uma
 * vez, para a assinatura ja refletir o estado novo).
 */
import { NextResponse } from "next/server";
import { getPollingMember } from "@/lib/auth/polling-session";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  hasExpiredAssignment,
  OPEN_ORDERS_LIMIT,
  OPEN_ORDER_STATUSES,
  ordersSignature,
  type OrderVersionRow,
} from "@/modules/orders/polling";
import { expireAssignments } from "@/modules/team/service";

const COLUMNS =
  "id, status, updated_at, assigned_member_id, assignment_state, assignment_deadline_at, delivery_started_at";
const LEGACY_COLUMNS = "id, status, updated_at, assigned_member_id, delivery_started_at";

export async function GET() {
  const member = await getPollingMember();
  if (!member) return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });

  const client = createSessionClient();
  const fetchOpen = async (): Promise<OrderVersionRow[] | null> => {
    const run = (columns: string) =>
      client
        .from("orders")
        .select(columns)
        .eq("tenant_id", member.tenantId)
        .in("status", [...OPEN_ORDER_STATUSES])
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(OPEN_ORDERS_LIMIT);
    let { data, error } = await run(COLUMNS);
    if (error && /assignment_state|assignment_deadline_at/.test(error.message)) {
      ({ data, error } = await run(LEGACY_COLUMNS));
    }
    if (error) return null;
    return (data ?? []) as unknown as OrderVersionRow[];
  };

  let rows = await fetchOpen();
  if (rows === null) {
    // Falha transitória: 503 faz o cliente aplicar backoff em vez de
    // tratar assinatura vazia como "mudou" e recarregar a pagina.
    return NextResponse.json({ error: "Indisponivel." }, { status: 503 });
  }

  if (hasExpiredAssignment(rows, Date.now())) {
    try {
      await expireAssignments(createServiceRoleClient(), member.tenantId, member.userId);
      rows = (await fetchOpen()) ?? rows;
    } catch {
      /* sem servico: assinatura com flag expired ainda dispara refresh */
    }
  }

  return NextResponse.json({
    signature: ordersSignature(rows, Date.now()),
    openCount: rows.length,
  });
}
