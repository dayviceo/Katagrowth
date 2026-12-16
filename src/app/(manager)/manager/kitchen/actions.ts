"use server";

/**
 * EQUIPE E OPERACAO - acoes da cozinha. Fluxo conforme configuracao
 * do dono: manual (aceitar -> preparando -> pronto) ou automatico
 * (aceitar ja entra preparando). Ao marcar PRONTO, dispara a
 * atribuicao automatica de garcom/entregador. Backend valida funcao:
 * dono, gerente, atendente ou cozinha — garcom/entregador nao mexem
 * no preparo.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canAdvanceKitchen } from "@/lib/auth/roles";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { listOrders, updateOrderStatus } from "@/modules/orders/service";
import type { OrderStatus } from "@/modules/orders/types";
import { assignReadyOrders, getOperationSettings } from "@/modules/team/service";

export async function advanceKitchenAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  if (!canAdvanceKitchen(manager.role)) redirect("/manager?error=role");
  const orderId = formText(formData, "order_id");
  const intent = formText(formData, "intent"); // accept | prepare | ready | pickup_done
  if (!orderId || !["accept", "prepare", "ready", "pickup_done"].includes(intent)) {
    redirect("/manager/kitchen?error=invalid");
  }
  try {
    const settings = await getOperationSettings(client, manager.tenantId);
    const orders = await listOrders(client, manager.tenantId);
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new OrderValidationError("Pedido nao encontrado.");
    let toStatus: OrderStatus;
    if (intent === "accept") {
      if (order.status !== "received") throw new OrderValidationError("Pedido nao esta novo.");
      toStatus = settings.kitchenFlow === "auto" ? "preparing" : "accepted";
      if (toStatus === "preparing") {
        // Fluxo automatico: aceita e ja prepara (dois registros de historico).
        await updateOrderStatus(client, manager.tenantId, orderId, "accepted", manager.user.id);
      }
    } else if (intent === "prepare") {
      toStatus = "preparing";
    } else if (intent === "ready") {
      toStatus = "ready";
    } else {
      if (order.fulfillment !== "pickup" || order.status !== "ready") {
        throw new OrderValidationError("So retirada pronta pode ser entregue no balcao aqui.");
      }
      toStatus = "completed";
    }
    const updated = await updateOrderStatus(client, manager.tenantId, orderId, toStatus, manager.user.id);
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: `order.${toStatus}`,
      entity: "orders",
      entityId: updated.id,
      after: { status: toStatus, short_code: updated.short_code, via: "kitchen" },
    });
    if (toStatus === "ready") {
      try {
        await assignReadyOrders(createServiceRoleClient(), manager.tenantId, manager.user.id);
      } catch {
        // Pronto esta gravado; atribuicao pode ser refeita ao ficar
        // alguem disponivel ou manualmente em Pedidos.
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
