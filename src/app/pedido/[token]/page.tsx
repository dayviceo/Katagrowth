// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import type { Metadata } from "next";
import { OrderTracking } from "@/modules/orders/components/OrderTracking";

export const metadata: Metadata = {
  title: "Acompanhar pedido | KataGrowth",
  description: "Acompanhe o status do seu pedido em tempo real, sem precisar de conta.",
};

/** FOOD ORDER — confirmação/acompanhamento sem login, por token. */
export default function OrderTrackingPage({ params }: { params: { token: string } }) {
  return <OrderTracking token={params.token} />;
}
