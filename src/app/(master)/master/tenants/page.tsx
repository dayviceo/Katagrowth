// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { listTenants } from "@/modules/tenancy/service";
import { listPlans } from "@/modules/billing/service";
import { TENANT_STATUS_LABELS } from "@/modules/tenancy/types";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/format";

/**
 * DAYVI MASTER - gestao de clientes (Fase 3): lista de tenants.
 */
export default async function TenantsPage() {
  const supabase = createSessionClient();
  const [tenants, plans] = await Promise.all([listTenants(supabase), listPlans(supabase)]);
  const planNameById = new Map(plans.map((p) => [p.id, p.name]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Clientes</h1>
          <p className="mt-1 text-sm text-neutral-600">Restaurantes cadastrados na plataforma.</p>
        </div>
        <Link href="/master/tenants/new" className="inline-flex items-center justify-center rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
          Novo cliente
        </Link>
      </div>

      <Card>
        {tenants.length === 0 ? (
          <p className="text-sm text-neutral-500">Nenhum restaurante cadastrado ainda.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {tenants.map((tenant) => (
              <li key={tenant.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <Link href={`/master/tenants/${tenant.id}`} className="font-medium underline-offset-4 hover:underline">
                  {tenant.name}
                </Link>
                <span className="text-sm text-neutral-600">{tenant.slug}.katagrowth.com.br</span>
                <span className="text-sm">{TENANT_STATUS_LABELS[tenant.status]}</span>
                <span className="text-sm text-neutral-600">Plano: {tenant.current_plan_id ? (planNameById.get(tenant.current_plan_id) ?? "—") : "nenhum"}</span>
                <span className="ml-auto text-xs text-neutral-500">desde {formatDate(tenant.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
