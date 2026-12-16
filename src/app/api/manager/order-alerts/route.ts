// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * ALERTA GLOBAL DE PEDIDO - polling leve de qualquer aba do Manager.
 * Sessao obrigatoria; tenant e funcao vem do vinculo do membro
 * (getPollingMember: auth + 1 consulta, sem tenant/perfil), nunca de
 * parametro. Retorna so os pedidos RELEVANTES para a funcao de quem
 * esta logado (isOrderRelevantForAlert) com o minimo para o alerta:
 * destino, codigo, total, acoes possiveis.
 *
 * Sprint Estabilidade P0-1 (Erro 1102): expireAssignments NAO roda mais
 * a cada poll — so quando a propria consulta mostra atribuicao
 * aguardando aceite com prazo vencido; ai expira/reatribui e rele uma
 * vez, para o alerta nao ficar preso em quem nao aceitou.
 */
import { NextResponse } from "next/server";
import { getPollingMember } from "@/lib/auth/polling-session";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  allowedOrderActions,
  isOrderRelevantForAlert,
  nextStepLabel,
  orderDestinationLabel,
  pendingAlertCount,
  type OperableOrder,
} from "@/modules/orders/operation";
import { hasExpiredAssignment } from "@/modules/orders/polling";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";
import { expireAssignments } from "@/modules/team/service";

interface AlertRow extends OperableOrder {
  id: string;
  short_code: string | null;
  table_number: number | null;
  table_selection: "qr" | "manual" | null;
  delivery_address: string | null;
  customer_name: string | null;
  total_cents: number;
  created_at: string;
  updated_at: string;
  assignment_deadline_at: string | null;
}

const COLUMNS =
  "id, short_code, fulfillment, status, table_number, table_selection, delivery_address, customer_name, total_cents, assigned_member_id, assignment_state, assignment_deadline_at, delivery_started_at, created_at, updated_at";
const LEGACY_COLUMNS =
  "id, short_code, fulfillment, status, table_number, delivery_address, customer_name, total_cents, assigned_member_id, delivery_started_at, created_at, updated_at";

export async function GET() {
  const member = await getPollingMember();
  if (!member) return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });

  const client = createSessionClient();
  const fetchRows = async (): Promise<AlertRow[] | null> => {
    const run = (columns: string) =>
      client
        .from("orders")
        .select(columns)
        .eq("tenant_id", member.tenantId)
        .in("status", ["received", "accepted", "ready"])
        .is("deleted_at", null)
        .order("created_at", { ascending: true })
        .limit(50);
    let { data, error } = await run(COLUMNS);
    if (error && /table_selection|assignment_state|assignment_deadline_at/.test(error.message)) {
      ({ data, error } = await run(LEGACY_COLUMNS));
    }
    if (error) return null;
    return ((data ?? []) as unknown as Record<string, unknown>[]).map(
      (row) =>
        ({
          assignment_state: null,
          assignment_deadline_at: null,
          table_selection: null,
          ...row,
        }) as unknown as AlertRow,
    );
  };

  let rows = await fetchRows();
  if (rows === null) {
    // 503 (nao lista vazia): o cliente mantem o alerta atual e aplica
    // backoff, em vez de apagar a pendencia por falha transitória.
    return NextResponse.json({ error: "Indisponivel." }, { status: 503 });
  }

  if (hasExpiredAssignment(rows, Date.now())) {
    try {
      await expireAssignments(createServiceRoleClient(), member.tenantId, member.userId);
      rows = (await fetchRows()) ?? rows;
    } catch {
      /* sem 0021/servico: alerta segue com o estado atual */
    }
  }

  const relevant = rows.filter((o) => isOrderRelevantForAlert(member.role, o, member.memberId));
  return NextResponse.json({
    role: member.role,
    pending: pendingAlertCount(member.role, rows, member.memberId),
    orders: relevant.map((o) => ({
      id: o.id,
      shortCode: o.short_code,
      status: o.status as OrderStatus,
      fulfillment: o.fulfillment as Fulfillment,
      destination: orderDestinationLabel(o),
      customerName: o.customer_name,
      totalCents: o.total_cents,
      createdAt: o.created_at,
      nextStep: nextStepLabel(o),
      actions: allowedOrderActions(member.role, o, member.memberId),
    })),
  });
}
