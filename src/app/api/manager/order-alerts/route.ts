// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * ALERTA GLOBAL DE PEDIDO - polling leve de qualquer aba do Manager.
 * Sessao obrigatoria; tenant e funcao vem do vinculo do membro
 * (getCurrentManager), nunca de parametro. Retorna so os pedidos
 * RELEVANTES para a funcao de quem esta logado (isOrderRelevantForAlert)
 * com o minimo para o alerta: destino, codigo, total, acoes possiveis.
 * Atribuicoes vencidas sao expiradas/reatribuidas aqui tambem, para o
 * alerta nao ficar preso em quem nao aceitou.
 */
import { NextResponse } from "next/server";
import { getCurrentManager } from "@/lib/auth/manager";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import {
  allowedOrderActions,
  isOrderRelevantForAlert,
  nextStepLabel,
  orderDestinationLabel,
  pendingAlertCount,
  type OperableOrder,
} from "@/modules/orders/operation";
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
}

const COLUMNS =
  "id, short_code, fulfillment, status, table_number, table_selection, delivery_address, customer_name, total_cents, assigned_member_id, assignment_state, delivery_started_at, created_at";
const LEGACY_COLUMNS =
  "id, short_code, fulfillment, status, table_number, delivery_address, customer_name, total_cents, assigned_member_id, delivery_started_at, created_at";

export async function GET() {
  const manager = await getCurrentManager();
  if (!manager) return NextResponse.json({ error: "Nao autenticado." }, { status: 401 });

  try {
    await expireAssignments(createServiceRoleClient(), manager.tenantId, manager.user.id);
  } catch {
    /* sem 0021/servico: alerta segue com o estado atual */
  }

  const client = createSessionClient();
  const run = (columns: string) =>
    client
      .from("orders")
      .select(columns)
      .eq("tenant_id", manager.tenantId)
      .in("status", ["received", "accepted", "ready"])
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .limit(50);
  let { data, error } = await run(COLUMNS);
  if (error && /table_selection|assignment_state/.test(error.message)) {
    ({ data, error } = await run(LEGACY_COLUMNS));
  }
  if (error) {
    return NextResponse.json({ orders: [], pending: 0, role: manager.role });
  }
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map(
    (row) =>
      ({
        assignment_state: null,
        table_selection: null,
        ...row,
      }) as unknown as AlertRow,
  );
  const relevant = rows.filter((o) => isOrderRelevantForAlert(manager.role, o, manager.member.id));
  return NextResponse.json({
    role: manager.role,
    pending: pendingAlertCount(manager.role, rows, manager.member.id),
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
      actions: allowedOrderActions(manager.role, o, manager.member.id),
    })),
  });
}
