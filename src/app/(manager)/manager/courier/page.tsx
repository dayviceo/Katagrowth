// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { DeliveryScreen } from "@/modules/team/components/DeliveryScreen";

/** EQUIPE E OPERACAO - tela do entregador (pedidos delivery prontos). */
export default async function CourierPage({
  searchParams,
}: {
  searchParams: { error?: string; saved?: string };
}) {
  const manager = await requireManager();
  if (manager.role !== "courier") {
    redirect(manager.role === "owner" || manager.role === "manager" ? "/manager/orders" : roleHomePath(manager.role));
  }
  return <DeliveryScreen manager={manager} kind="courier" searchParams={searchParams} />;
}
