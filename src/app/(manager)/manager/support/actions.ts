"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createTicket } from "@/modules/support/service";

/** Abrir chamado de suporte (qualquer cargo do restaurante). */
export async function createTicketAction(formData: FormData): Promise<void> {
  const { manager, client } = await getManagerContext();
  try {
    const ticket = await createTicket(
      client,
      {
        tenant_id: manager.tenantId,
        subject: formText(formData, "subject"),
        message: formText(formData, "message"),
      },
      manager.user.id,
    );
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "ticket.create",
      entity: "support_tickets",
      entityId: ticket.id,
      after: { subject: ticket.subject },
    });
  } catch {
    redirect("/manager/support?error=save");
  }
  revalidatePath("/manager/support");
  redirect("/manager/support?saved=1");
}
