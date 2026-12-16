"use server";

/**
 * EQUIPE E OPERACAO - acoes do garcom e do entregador (a propria
 * pessoa): disponibilidade com um toque, "indo levar/entregar"
 * (fica ocupado), "entregue" (conclui e volta a disponivel) e pegar
 * manualmente um pedido pronto sem dono (segundo simultaneo).
 * Backend valida funcao e que o pedido e da pessoa — nao e so menu.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formText, getManagerContext } from "@/lib/manager/forms";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { OrderValidationError } from "@/modules/orders/pricing";
import { availabilitySchema } from "@/modules/team/schemas";
import { completeDelivery, declineAssignment, setAvailability, startDelivery, takeReadyOrder } from "@/modules/team/service";

function backPath(role: string): string {
  return role === "courier" ? "/manager/courier" : "/manager/waiter";
}

async function deliveryContext() {
  const { manager } = await getManagerContext();
  if (manager.role !== "waiter" && manager.role !== "courier") {
    redirect("/manager?error=role");
  }
  return { manager, service: createServiceRoleClient(), back: backPath(manager.role) };
}

export async function setAvailabilityAction(formData: FormData): Promise<void> {
  const { manager, service, back } = await deliveryContext();
  const parsed = availabilitySchema.safeParse(formText(formData, "availability"));
  if (!parsed.success) redirect(`${back}?error=invalid`);
  try {
    await setAvailability(service, manager.teamMember, parsed.data);
  } catch {
    redirect(`${back}?error=save`);
  }
  revalidatePath(back);
  revalidatePath("/manager/orders");
  redirect(`${back}?saved=1`);
}

export async function startDeliveryAction(formData: FormData): Promise<void> {
  const { manager, service, back } = await deliveryContext();
  const orderId = formText(formData, "order_id");
  if (!orderId) redirect(`${back}?error=invalid`);
  try {
    await startDelivery(service, manager.teamMember, orderId);
  } catch (e) {
    redirect(`${back}?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath(back);
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  redirect(`${back}?saved=1`);
}

export async function completeDeliveryAction(formData: FormData): Promise<void> {
  const { manager, service, back } = await deliveryContext();
  const orderId = formText(formData, "order_id");
  if (!orderId) redirect(`${back}?error=invalid`);
  try {
    await completeDelivery(service, manager.teamMember, orderId);
  } catch (e) {
    redirect(`${back}?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath(back);
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  redirect(`${back}?saved=1`);
}

export async function takeReadyOrderAction(formData: FormData): Promise<void> {
  const { manager, service, back } = await deliveryContext();
  const orderId = formText(formData, "order_id");
  if (!orderId) redirect(`${back}?error=invalid`);
  try {
    await takeReadyOrder(service, manager.teamMember, orderId);
  } catch (e) {
    redirect(`${back}?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath(back);
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  redirect(`${back}?saved=1`);
}

export async function declineAssignmentAction(formData: FormData): Promise<void> {
  const { manager, service, back } = await deliveryContext();
  const orderId = formText(formData, "order_id");
  if (!orderId) redirect(`${back}?error=invalid`);
  try {
    await declineAssignment(service, manager.teamMember, orderId);
  } catch (e) {
    redirect(`${back}?error=${e instanceof OrderValidationError ? "transition" : "save"}`);
  }
  revalidatePath(back);
  revalidatePath("/manager/orders");
  revalidatePath("/manager/kitchen");
  redirect(`${back}?saved=declined`);
}
