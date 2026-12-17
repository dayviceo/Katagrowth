import Link from "next/link";
import { headers } from "next/headers";
import { requirePlatformAdmin } from "@/lib/auth/master";
import { signOut } from "@/app/master/login/actions";

/** Rotas do Master nunca sao pre-renderizadas: dependem da sessão do admin. */
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/master", label: "Visão geral" },
  { href: "/master/leads", label: "Interessados" },
  { href: "/master/tenants", label: "Clientes" },
  { href: "/master/subscriptions", label: "Assinaturas" },
  { href: "/master/templates", label: "Modelos e domínios" },
];

/** Layout do DAYVI MASTER — mesma casca visual do Manager. */
export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  const pathname = headers().get("x-pathname") ?? "/master";
  const isActive = (href: string) => pathname === href || (href !== "/master" && pathname.startsWith(`${href}/`));
  return (
    <div className="min-h-screen bg-[var(--kg-surface-2)]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)] lg:flex">
        <div className="px-5 pb-4 pt-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</p>
          <Link href="/master" className="mt-1 flex min-h-11 items-center text-xl font-extrabold tracking-tight">DAYVI MASTER</Link>
          <p className="mt-0.5 truncate text-sm text-[var(--kg-muted)]">{admin.name} · Plataforma</p>
        </div>
        <nav className="flex-1 space-y-1 px-3 pb-4" aria-label="Plataforma">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-nav-link ${isActive(item.href) ? "kg-active font-extrabold hover:bg-[var(--kg-active-bg)] hover:text-[var(--kg-active-fg)]" : ""}`}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-[var(--kg-border)] p-3">
          <form action={signOut}>
            <button type="submit" className="kg-nav-link w-full text-left">Sair</button>
          </form>
        </div>
      </aside>
      <header className="sticky top-0 z-40 border-b border-[var(--kg-border)] bg-[var(--kg-surface-2)]/95 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</p>
            <Link href="/master" className="flex min-h-11 items-center text-lg font-extrabold tracking-tight text-[var(--kg-text)]">DAYVI MASTER</Link>
          </div>
          <form action={signOut}>
            <button type="submit" className="inline-flex min-h-11 items-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 text-base font-bold text-[var(--kg-text)] shadow-soft">Sair</button>
          </form>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-4 pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Plataforma">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-chip shrink-0 ${isActive(item.href) ? "kg-active" : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-muted)]"}`}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="lg:pl-64">
        <main className="mx-auto max-w-6xl animate-fade-up px-4 py-5 pb-10 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
