import Link from "next/link";
import { headers } from "next/headers";
import { requirePlatformAdmin } from "@/lib/auth/master";
import { signOut } from "@/app/master/login/actions";

/** Rotas do Master nunca sao pre-renderizadas: dependem da sessão do admin. */
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/master", label: "Visão geral", icon: "M4 5a1 1 0 0 1 1-1h5v7H4V5Zm10-1h5a1 1 0 0 1 1 1v5h-6V4ZM4 14h6v6H5a1 1 0 0 1-1-1v-5Zm10 0h6v5a1 1 0 0 1-1 1h-5v-6Z" },
  { href: "/master/leads", label: "Interessados", icon: "M12 21s-7.5-4.6-9.7-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.7 12C19.5 16.4 12 21 12 21Z" },
  { href: "/master/tenants", label: "Clientes", icon: "M4 20V8l8-5 8 5v12M2 20h20M10 20v-5h4v5" },
  { href: "/master/subscriptions", label: "Assinaturas", icon: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm0 3h16" },
  { href: "/master/templates", label: "Modelos e domínios", icon: "M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5" },
];

function NavIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** Layout do DAYVI MASTER — mesma casca visual do Manager. */
export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  const pathname = headers().get("x-pathname") ?? "/master";
  const isActive = (href: string) => pathname === href || (href !== "/master" && pathname.startsWith(`${href}/`));
  return (
    <div className="min-h-dvh bg-[var(--kg-bg)] text-[var(--kg-text)]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)] lg:flex">
        <div className="px-5 pb-4 pt-6">
          <p className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current"><path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" /></svg>
            </span>
            <span className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</span>
          </p>
          <Link href="/master" className="mt-1 flex min-h-11 items-center text-xl font-extrabold tracking-tight">DAYVI MASTER</Link>
          <p className="mt-0.5 truncate text-sm text-[var(--kg-muted)]">{admin.name} · Plataforma</p>
        </div>
        <nav className="flex-1 space-y-1 px-3 pb-4" aria-label="Plataforma">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-nav-link ${isActive(item.href) ? "font-extrabold" : ""}`}>
              <NavIcon d={item.icon} />
              <span className="min-w-0 truncate">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="border-t border-[var(--kg-border)] p-3">
          <form action={signOut}>
            <button type="submit" className="kg-nav-link w-full text-left">
              <NavIcon d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
              Sair
            </button>
          </form>
        </div>
      </aside>
      <header className="kg-glass sticky top-0 z-40 border-b border-[var(--kg-border)] lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</p>
            <Link href="/master" className="flex min-h-11 items-center text-lg font-extrabold tracking-tight text-[var(--kg-text)]">DAYVI MASTER</Link>
          </div>
          <form action={signOut}>
            <button type="submit" className="kg-btn-secondary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-bold">Sair</button>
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
        <main className="kg-rise mx-auto w-full max-w-6xl px-4 py-5 pb-10 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
