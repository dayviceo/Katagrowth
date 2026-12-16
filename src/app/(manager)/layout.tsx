import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { signOutManager } from "@/app/manager/login/actions";
import { Button } from "@/components/ui/button";

/** Rotas do Manager nunca sao pre-renderizadas: dependem da sessao do membro. */
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/manager", label: "Dashboard" },
  { href: "/manager/orders", label: "Pedidos" },
  { href: "/manager/finance", label: "Financeiro" },
  { href: "/manager/catalog", label: "Cardapio" },
  { href: "/manager/addons", label: "Adicionais" },
  { href: "/manager/identity", label: "Identidade" },
  { href: "/manager/qr", label: "QR Codes" },
  { href: "/manager/domains", label: "Dominios" },
  { href: "/manager/settings", label: "Configuracoes" },
  { href: "/manager/subscription", label: "Assinatura" },
  { href: "/manager/support", label: "Suporte" },
  { href: "/manager/stats", label: "Estatisticas" },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "Dono",
  manager: "Gerente",
  staff: "Equipe",
};

/**
 * Layout do FOOD MANAGER (Fase 4): o portao de membro vale para TODAS
 * as paginas deste grupo, exceto /manager/login (que fica fora do
 * grupo, em src/app/manager/login). O tenant exibido vem do vinculo
 * em tenant_members, nunca de parametro da URL.
 */
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const manager = await requireManager();
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/manager" className="text-lg font-bold">
            {manager.tenant.name}
          </Link>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="text-neutral-700 underline-offset-4 hover:underline">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-neutral-500 sm:inline">
              {manager.name} · {ROLE_LABELS[manager.role] ?? manager.role}
            </span>
            <form action={signOutManager}>
              <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                Sair
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
