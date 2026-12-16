// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { getCurrentManager } from "@/lib/auth/manager";
import { signOutManager } from "@/app/manager/login/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * FOOD MANAGER - acesso suspenso (auditoria gap 2).
 * Pagina FORA do grupo (manager) de proposito: o layout desse grupo
 * exige a sessao do membro e redireciona tenants suspensos/cancelados
 * para ca — dentro do grupo isso viraria loop de redirect.
 * Le a sessao sem exigir acesso (getCurrentManager nao redireciona)
 * apenas para mostrar o nome do restaurante, quando houver sessao.
 */
export const dynamic = "force-dynamic";

export default async function ManagerSuspendedPage() {
  const manager = await getCurrentManager();
  const tenantName = manager?.tenant.name ?? null;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">FOOD MANAGER</h1>
      <p className="mt-2 text-sm text-ink-600">Acesso do restaurante temporariamente suspenso.</p>

      <Card className="mt-6 border-red-200 bg-red-50">
        <p className="text-sm text-red-900">
          {tenantName ? (
            <>
              O acesso de <strong>{tenantName}</strong> ao painel esta suspenso ou cancelado no
              momento, por isso o cardapio e as configuracoes nao podem ser alterados.
            </>
          ) : (
            <>
              O acesso deste restaurante ao painel esta suspenso ou cancelado no momento, por
              isso o cardapio e as configuracoes nao podem ser alterados.
            </>
          )}
        </p>
        <p className="mt-3 text-sm text-red-900">
          Se voce acredita que isso e um engano, fale com o suporte da plataforma (KataGrowth)
          informando o nome do restaurante. Assim que a situacao for regularizada, o acesso volta
          automaticamente — nenhum dado e apagado.
        </p>
      </Card>

      <div className="mt-6 flex flex-col gap-3">
        {manager && (
          <form action={signOutManager}>
            <Button type="submit" variant="secondary" className="w-full">
              Sair desta conta
            </Button>
          </form>
        )}
        <Link
          href="/manager/login"
          className="text-center text-sm text-ink-700 underline-offset-4 hover:underline"
        >
          Voltar para o login
        </Link>
      </div>
    </main>
  );
}
