// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { listSubscriptions } from "@/modules/billing/service";
import { listTenants } from "@/modules/tenancy/service";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/format";

/**
 * DAYVI MASTER - contratos e assinaturas (Fase 3): somente leitura.
 * Nenhuma acao de pagamento aqui: pagamento so e confirmado por webhook
 * Asaas validado no backend (Fase 8).
 */
export default async function SubscriptionsPage() {
  const supabase = createSessionClient();
  const [subscriptions, tenants] = await Promise.all([listSubscriptions(supabase), listTenants(supabase)]);
  const tenantNameById = new Map(tenants.map((t) => [t.id, t.name]));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Assinaturas</h1>
        <p className="mt-1 text-sm text-neutral-600">Contratos e assinaturas dos clientes. Somente leitura nesta fase.</p>
      </div>

      <Card>
        {subscriptions.length === 0 ? (
          <p className="text-sm text-neutral-500">Nenhuma assinatura registrada ainda.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                <Link href={`/master/subscriptions/${sub.id}`} className="font-medium underline-offset-4 hover:underline">
                  {tenantNameById.get(sub.tenant_id) ?? "Cliente removido"}
                </Link>
                <span>{sub.plan_name ?? "—"}</span>
                <span>{sub.status}</span>
                <span className="text-neutral-600">proximo vencimento: {formatDate(sub.next_billing_at)}</span>
                <span className="text-neutral-600">Asaas: {sub.external_id ?? "sem id externo"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
