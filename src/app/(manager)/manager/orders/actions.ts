"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canAdvanceKitchen, canCancelOrders } from "@/lib/auth/roles";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { updateOrderStatus } from "@/modules/orders/service";
import type { OrderStatus } from "@/modules/orders/types";
import { assignReadyOrders, getOperationSettings, reassignOrder } from "@/modules/team/service";

const STATUSES: OrderStatus[] = ["received", "accepted", "preparing", "ready", "completed", "cancelled"];

/**
 * Avanca ou cancela um pedido. Backend valida a funcao: avancar e de
 * dono/gerente/atendente/cozinha; cancelar, dono/gerente/atendente.
 * Garcom/entregador so operam as proprias entregas nas telas deles.
 * Fluxo automatico da cozinha: aceitar ja entra preparando. Marcar
 * pronto dispara a atribuicao automatica. Historico + auditoria.
 */
export async function updateOrderStatusAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  const toStatus = formText(formData, "to_status") as OrderStatus;
  if (!orderId || !STATUSES.includes(toStatus)) redirect("/manager/orders?error=invalid");
  if (toStatus === "cancelled" ? !canCancelOrders(manager.role) : !canAdvanceKitchen(manager.role)) {
    redirect("/manager/orders?error=role");
  }
  const cancelReason = toStatus === "cancelled" ? formText(formData, "cancel_reason") || null : null;
  try {
    const settings = await getOperationSettings(client, manager.tenantId);
    if (toStatus === "accepted" && settings.kitchenFlow === "auto") {
      await updateOrderStatus(client, manager.tenantId, orderId, "accepted", manager.user.id);
      const updated = await updateOrderStatus(client, manager.tenantId, orderId, "preparing", manager.user.id);
      await recordManagerAudit(client, {
        actorId: manager.user.id,
        tenantId: manager.tenantId,
        action: "order.preparing",
        entity: "orders",
        entityId: updated.id,
        after: { status: "preparing", short_code: updated.short_code, via: "kitchen_auto" },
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
        after: { status: toStatus, short_code: updated.short_code, cancel_reason: cancelReason },
      });
      if (toStatus === "ready") {
        try {
          await assignReadyOrders(createServiceRoleClient(), manager.tenantId, manager.user.id);
        } catch {
          /* pronto gravado; atribuicao refeita quando alguem ficar disponivel */
        }
      }
    }
  } catch (e) {
    redirect(`/manager/orders?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  revalidatePath("/manager/waiter");
  revalidatePath("/manager/courier");
  revalidatePath("/manager");
  redirect("/manager/orders?saved=1");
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
