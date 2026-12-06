import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/master";
import { signOut } from "@/app/master/login/actions";
import { Button } from "@/components/ui/button";

/** Rotas do Master nunca sao pre-renderizadas: dependem da sessao do admin. */
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/master", label: "Dashboard" },
  { href: "/master/leads", label: "Leads" },
  { href: "/master/tenants", label: "Clientes" },
  { href: "/master/subscriptions", label: "Assinaturas" },
  { href: "/master/templates", label: "Templates e dominios" },
];

/**
 * Layout do DAYVI MASTER (Fase 3): o portao platform_admin vale para
 * TODAS as paginas deste grupo, exceto /master/login (que fica fora do
 * grupo, em src/app/master/login).
 */
export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/master" className="text-lg font-bold">
            DAYVI MASTER
          </Link>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="text-neutral-700 underline-offset-4 hover:underline">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-neutral-500 sm:inline">{admin.name}</span>
            <form action={signOut}>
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
