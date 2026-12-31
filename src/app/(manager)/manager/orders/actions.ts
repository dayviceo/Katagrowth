"use server";

/**
 * Operacao de pedidos com permissão por função x tipo x status
 * (prioridade global, relato do Dayvidson 2026-12-16 04:36 -03).
 * TODA ação e conferida no servidor via allowedOrderActions():
 * garçom só mesa, entregador só delivery, cozinha não cancela nem
 * conclui mesa/delivery, cancelar e de dono/gerente/atendente.
 * A mesma action serve Pedidos, Cozinha, Garçom, Entregas e o
 * alerta global (qualquer aba) — back_to volta para a tela de origem
 * (lista fechada, nunca URL livre do cliente).
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { allowedOrderActions, type OrderAction } from "@/modules/orders/operation";
import {
  canRegisterPayment,
  coarsePaymentMethod,
  parseExactPaymentMethod,
} from "@/modules/orders/payment";
import { OrderValidationError } from "@/modules/orders/pricing";
import { listOrders, updateOrderStatus } from "@/modules/orders/service";
import type { OrderStatus, OrderWithItems } from "@/modules/orders/types";
import {
  assignReadyOrders,
  completeDelivery,
  declineAssignment,
  getOperationSettings,
  reassignOrder,
  requestOrderAttention,
  startDelivery,
  takeReadyOrder,
} from "@/modules/team/service";

const ACTIONS: OrderAction[] = [
  "accept",
  "prepare",
  "ready",
  "complete",
  "cancel",
  "accept_assignment",
  "decline_assignment",
  "take_ready",
  "nudge",
];

const BACK_PATHS = [
  "/manager",
  "/manager/orders",
  "/manager/kitchen",
  "/manager/waiter",
  "/manager/courier",
  "/manager/notifications",
  "/manager/team",
  "/manager/finance",
  "/manager/catalog",
  "/manager/settings",
  "/preview/manager",
];

function safeBack(raw: string, fallback: string): string {
  const path = raw.split("?")[0].replace(/\/+$/, "") || "/manager";
  return BACK_PATHS.includes(path) ? path : fallback;
}

const STATUS_FOR_ACTION: Partial<Record<OrderAction, OrderStatus>> = {
  accept: "accepted",
  prepare: "preparing",
  ready: "ready",
  complete: "completed",
  cancel: "cancelled",
};

async function performOrderAction(
  formData: FormData,
  action: OrderAction,
  back: string,
): Promise<void> {
  const { manager, client } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  if (!orderId || !ACTIONS.includes(action)) redirect(`${back}?error=invalid`);

  let order: OrderWithItems | undefined;
  try {
    const orders = await listOrders(client, manager.tenantId);
    order = orders.find((o) => o.id === orderId);
  } catch {
    redirect(`${back}?error=save`);
  }
  if (!order) redirect(`${back}?error=transition`);

  // Permissao no servidor: função x tipo x status x atribuição.
  if (!allowedOrderActions(manager.role, order, manager.member.id).includes(action)) {
    redirect(`${back}?error=role`);
  }

  const service = createServiceRoleClient();
  try {
    if (action === "accept_assignment") {
      await startDelivery(service, manager.teamMember, orderId);
    } else if (action === "decline_assignment") {
      await declineAssignment(service, manager.teamMember, orderId);
    } else if (action === "take_ready") {
      await takeReadyOrder(service, manager.teamMember, orderId);
      await startDelivery(service, manager.teamMember, orderId);
    } else if (action === "complete" && (manager.role === "waiter" || manager.role === "courier")) {
      await completeDelivery(service, manager.teamMember, orderId);
    } else if (action === "nudge") {
      await requestOrderAttention(service, manager.teamMember, order);
    } else {
      const toStatus = STATUS_FOR_ACTION[action];
      if (!toStatus) redirect(`${back}?error=invalid`);
      const cancelReason = action === "cancel" ? formText(formData, "cancel_reason") || null : null;
      const settings = await getOperationSettings(client, manager.tenantId);
      // Fluxo automático da cozinha: aceitar PELA COZINHA/atendimento
      // já entra preparando. Garçom/entregador aceitar só confirma o
      // pedido; a cozinha ainda começa o preparo (e e alertada).
      const kitchenSideAccept =
        action === "accept" && manager.role !== "waiter" && manager.role !== "courier";
      if (kitchenSideAccept && settings.kitchenFlow === "auto") {
        await updateOrderStatus(client, manager.tenantId, orderId, "accepted", manager.user.id);
        const updated = await updateOrderStatus(client, manager.tenantId, orderId, "preparing", manager.user.id);
        await recordManagerAudit(client, {
          actorId: manager.user.id,
          tenantId: manager.tenantId,
          action: "order.preparing",
          entity: "orders",
          entityId: updated.id,
          after: { status: "preparing", short_code: updated.short_code, via: "kitchen_auto", role: manager.role },
        });
      } else {
        const updated = await updateOrderStatus(client, manager.tenantId, orderId, toStatus, manager.user.id, {
          cancelReason,
        });
        await recordManagerAudit(client, {
          actorId: manager.user.id,
          tenantId: manager.tenantId,
          action: `order.${toStatus}`,
          entity: "orders",
          entityId: updated.id,
          after: {
            status: toStatus,
            short_code: updated.short_code,
            cancel_reason: cancelReason,
            role: manager.role,
          },
        });
        if (toStatus === "ready") {
          try {
            await assignReadyOrders(service, manager.tenantId, manager.user.id);
          } catch {
            /* pronto gravado; atribuição refeita quando alguem ficar disponível */
          }
        }
      }
    }
  } catch (e) {
    redirect(`${back}?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  revalidatePath("/manager/waiter");
  revalidatePath("/manager/courier");
  revalidatePath("/manager");
  redirect(`${back}?saved=${action === "nudge" ? "nudged" : "1"}`);
}

/** Acao de operação (aceitar, preparar, pronto, levar, chamar atenção...). */
export async function operateOrderAction(formData: FormData): Promise<void> {
  const back = safeBack(formText(formData, "back_to"), "/manager/orders");
  const action = formText(formData, "action") as OrderAction;
  if (!ACTIONS.includes(action)) redirect(`${back}?error=invalid`);
  await performOrderAction(formData, action, back);
}

/**
 * Compatibilidade: modal de cancelamento e botoes antigos mandam
 * to_status. Traduz para a ação e passa pela MESMA trava de permissão.
 */
export async function updateOrderStatusAction(formData: FormData): Promise<void> {
  const toStatus = formText(formData, "to_status") as OrderStatus;
  const action: OrderAction | null =
    toStatus === "accepted"
      ? "accept"
      : toStatus === "preparing"
        ? "prepare"
        : toStatus === "ready"
          ? "ready"
          : toStatus === "completed"
            ? "complete"
            : toStatus === "cancelled"
              ? "cancel"
              : null;
  const back = safeBack(formText(formData, "back_to"), "/manager/orders");
  if (!action) redirect(`${back}?error=invalid`);
  await performOrderAction(formData, action, back);
}

/** Reatribuicao manual de pedido pronto (dono/gerente/atendente). */
export async function reassignOrderAction(formData: FormData): Promise<void> {
  const { manager } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  const memberId = formText(formData, "member_id") || null;
  if (!orderId) redirect("/manager/orders?error=invalid");
  try {
    await reassignOrder(
      createServiceRoleClient(),
      manager.tenantId,
      { userId: manager.user.id, role: manager.role },
      orderId,
      memberId,
    );
  } catch (e) {
    redirect(`/manager/orders?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  revalidatePath("/manager/waiter");
  revalidatePath("/manager/courier");
  redirect("/manager/orders?saved=1");
}


/**
 * Pagamento em um toque (dono/gerente/atendente — canRegisterPayment,
 * mesmos papéis que cancelam; garçom/entregador/cozinha não executam).
 * Só REGISTRA como o cliente pagou: sem cobrança online e sem desconto
 * (não existe regra de desconto no sistema).
 *
 * Restrição real do banco (check 0016, sem migration nesta fase):
 * payment_method aceita só pix/cash/card. Crédito/débito gravam
 * 'card'; 'other' não grava payment_method (mantém o atual/null) —
 * a forma EXATA fica na auditoria (method_exact), nunca uma mentira
 * no pedido. Update pelo cliente de sessão, mesmo caminho de
 * updateOrderStatus (RLS do tenant + filtro id/tenant_id).
 */
export async function registerPaymentAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  const exact = parseExactPaymentMethod(formText(formData, "method_exact"));
  if (!orderId || !exact) redirect("/manager/orders?error=invalid");
  if (!canRegisterPayment(manager.role)) redirect("/manager/orders?error=role");

  let order: OrderWithItems | undefined;
  try {
    const orders = await listOrders(client, manager.tenantId);
    order = orders.find((o) => o.id === orderId);
  } catch {
    redirect("/manager/orders?error=save");
  }
  // Pedido de outro tenant não aparece na lista do tenant da sessão.
  if (!order) redirect("/manager/orders?error=transition");
  if (order.status === "cancelled") redirect("/manager/orders?error=transition");

  const coarse = coarsePaymentMethod(exact);
  let racedCancel = false;
  try {
    if (coarse !== null) {
      const { data: updated, error } = await client
        .from("orders")
        .update({ payment_method: coarse })
        .eq("id", orderId)
        .eq("tenant_id", manager.tenantId)
        .neq("status", "cancelled")
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      // Cancelou entre a leitura e a gravação: nada foi registrado.
      if (!updated) racedCancel = true;
    }
    if (!racedCancel) await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "order.payment_registered",
      entity: "orders",
      entityId: order.id,
      before: { payment_method: order.payment_method },
      after: {
        method_exact: exact,
        // O que foi gravado em orders.payment_method (null = 'other',
        // nada gravado; a forma exata está em method_exact).
        payment_method: coarse,
        total_cents: order.total_cents,
        short_code: order.short_code,
        role: manager.role,
      },
    });
  } catch {
    redirect("/manager/orders?error=save");
  }
  if (racedCancel) redirect("/manager/orders?error=transition");
  revalidatePath("/manager/orders");
  revalidatePath("/manager/finance");
  revalidatePath("/manager");
  redirect("/manager/orders?saved=payment");
}
