"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { OrderValidationError } from "@/modules/orders/pricing";
import { updateOrderStatus } from "@/modules/orders/service";
import type { OrderStatus } from "@/modules/orders/types";

const STATUSES: OrderStatus[] = ["received", "accepted", "preparing", "completed", "cancelled"];

/**
 * Avanca ou cancela um pedido. Qualquer membro da equipe opera pedidos
 * (inclusive staff — operacao do salao/cozinha); configuracao continua
 * owner/manager. Tenant sempre da sessao; historico + auditoria.
 */
export async function updateOrderStatusAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  const orderId = formText(formData, "order_id");
  const toStatus = formText(formData, "to_status") as OrderStatus;
  if (!orderId || !STATUSES.includes(toStatus)) redirect("/manager/orders?error=invalid");
  // Cancelamento passa pelo modal de confirmacao (ManagerCancelOrder);
  // motivo opcional vai para o cliente ver no acompanhamento.
  const cancelReason = toStatus === "cancelled" ? formText(formData, "cancel_reason") || null : null;
  try {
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
  } catch (e) {
    redirect(`/manager/orders?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath("/manager/orders");
  revalidatePath("/manager");
  redirect("/manager/orders?saved=1");
}
