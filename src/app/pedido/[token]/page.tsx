// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import { OrderTracking } from "@/modules/orders/components/OrderTracking";

/** FOOD ORDER - confirmacao/acompanhamento sem login, por token. */
export default function OrderTrackingPage({ params }: { params: { token: string } }) {
  return <OrderTracking token={params.token} />;
}
