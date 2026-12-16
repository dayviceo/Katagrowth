"use server";

/**
 * Acoes da cozinha. Permissao conferida no servidor via
 * allowedOrderActions (funcao x tipo x status): cozinha/dono/
 * gerente/atendente aceitam, preparam e marcam pronto; retirada
 * pronta entrega no balcao aqui. Garcom/entregador nao mexem no
 * preparo e cozinha nao cancela nem conclui mesa/delivery.
 * Fluxo automatico: aceitar ja entra preparando. Pronto dispara a
 * atribuicao automatica de garcom/entregador.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { allowedOrderActions, type OrderAction } from "@/modules/orders/operation";
import { OrderValidationError } from "@/modules/orders/pricing";
import { listOrders, updateOrderStatus } from "@/modules/orders/service";
import type { OrderStatus } from "@/modules/orders/types";
import { assignReadyOrders, getOperationSettings } from "@/modules/team/service";

const INTENT_ACTION: Record<string, OrderAction> = {
  accept: "accept",
  prepare: "prepare",
  ready: "ready",
  pickup_done: "complete",
};

export async function advanceKitchenAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  const intent = formText(formData, "intent"); // accept | prepare | ready | pickup_done
  const action = INTENT_ACTION[intent];
  if (!orderId || !action) redirect("/manager/kitchen?error=invalid");
  try {
    const settings = await getOperationSettings(client, manager.tenantId);
    const orders = await listOrders(client, manager.tenantId);
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new OrderValidationError("Pedido nao encontrado.");
    if (!allowedOrderActions(manager.role, order, manager.member.id).includes(action)) {
      redirect("/manager/kitchen?error=role");
    }
    let toStatus: OrderStatus;
    if (action === "accept") {
      toStatus = settings.kitchenFlow === "auto" ? "preparing" : "accepted";
      if (toStatus === "preparing") {
        await updateOrderStatus(client, manager.tenantId, orderId, "accepted", manager.user.id);
      }
    } else if (action === "prepare") {
      toStatus = "preparing";
    } else if (action === "ready") {
      toStatus = "ready";
    } else {
      toStatus = "completed";
    }
    const updated = await updateOrderStatus(client, manager.tenantId, orderId, toStatus, manager.user.id);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: `order.${toStatus}`,
      entity: "orders",
      entityId: updated.id,
      after: { status: toStatus, short_code: updated.short_code, via: "kitchen", role: manager.role },
    });
    if (toStatus === "ready") {
      try {
        await assignReadyOrders(createServiceRoleClient(), manager.tenantId, manager.user.id);
      } catch {
        /* pronto gravado; atribuicao refeita ao ficar alguem disponivel */
      }
    }
  } catch (e) {
    redirect(`/manager/kitchen?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath("/manager/kitchen");
  revalidatePath("/manager/orders");
  revalidatePath("/manager/waiter");
  revalidatePath("/manager/courier");
  redirect("/manager/kitchen?saved=1");
}
