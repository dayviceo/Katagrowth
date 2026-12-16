// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { DeliveryScreen } from "@/modules/team/components/DeliveryScreen";

/** EQUIPE E OPERACAO - tela do garcom (pedidos de mesa prontos). */
export default async function WaiterPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  if (manager.role !== "waiter" && manager.role !== "owner" && manager.role !== "manager") {
    redirect(roleHomePath(manager.role));
  }
  if (manager.role !== "waiter") {
    // Dono/gerente enxergam a tela como leitura da operacao; quem leva
    // e o garcom atribuido. A tela de entregas deles e Pedidos/Equipe.
    redirect("/manager/orders");
  }
  return <DeliveryScreen manager={manager} kind="waiter" searchParams={searchParams} />;
}
