// Edge Runtime (Cloudflare Pages / next-on-pages): a server action
// do formulário de lead roda no servidor, como nas demais áreas.
export const runtime = "edge";

/**
 * Página inicial da plataforma — vitrine KataGrowth (Etapa 3, Frente B).
 * Home que vende com honestidade: planos e preços reais (D2), limites
 * de lançamento marcados como confirmados na implantação, demonstração
 * real (/menu/cantina-teste) e contratação por lead gravado na tabela
 * `leads` do Master. Pagamento online/assinatura automática ainda NÃO
 * existe (Fase 8 pendente) — a página diz como funciona hoje, sem
 * prova social inventada. Visual minimalista preto/branco nos tokens
 * --kg-*; verde só na ação primária e na marca.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { HomeLeadForm } from "./HomeLeadForm";
import { calDemoUrl, siteOrigin } from "@/lib/site";

const HOME_TITLE = "KataGrowth — Cardápio digital e gestão para restaurantes";
const HOME_DESCRIPTION =
  "Cardápio digital com pedidos na mesa pelo QR Code, delivery e retirada, com cozinha, equipe e financeiro num lugar só. Planos a partir de R$ 49/mês.";

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: `${siteOrigin()}/` },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "KataGrowth",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: `${siteOrigin()}/`,
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "KataGrowth" }],
  },
  twitter: {
    card: "summary",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ["/icons/icon-512.png"],
  },
};

const MODES = ["Mesa pelo QR Code", "Delivery", "Retirada no balcão"];

const FEATURES = [
  {
    title: "Cardápio que vende",
    text: "Templates profissionais com a identidade do restaurante, QR Code por mesa e pedidos sem baixar aplicativo.",
    icon: "M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z",
  },
  {
    title: "Operação inteira",
    text: "Cozinha, garçons e entregadores com telas próprias, alerta de pedido em qualquer aba e atribuição justa.",
    icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm6.5.5a3 3 0 1 0-2.2-5M3 20c.5-3.2 2.9-5 6-5s5.5 1.8 6 5M16.8 15.4c2.3.5 3.8 2.1 4.2 4.6",
  },
  {
    title: "Financeiro claro",
    text: "Receita dos pedidos concluídos, despesas, meta mensal e resultado — sem planilha paralela.",
    icon: "M4 20V10m6 10V4m6 16v-8m4 8H2",
  },
];

/**
 * Planos D2 (Start R$ 49, Grow R$ 99, Pro R$ 199/mês). Limites são os
 * propostos de lançamento (src/lib/plans/limits.ts): templates
 * Minimal em qualquer plano e Premium/Fast Food/Natural no Grow/Pro;
 * mesas QR 0/20/100; domínios personalizados 0/1/3; produtos
 * 30/100/500. A página marca que são confirmados na implantação.
 */
const PLANS = [
  {
    slug: "start",
    name: "Start",
    price: "R$ 49",
    tagline: "Para começar a vender pelo cardápio digital.",
    recommended: false,
    features: [
      "Template Minimal",
      "QR geral do cardápio",
      "Sem QR por mesa",
      "Sem domínio personalizado",
      "Até 30 produtos",
      "Pedidos por delivery e retirada",
    ],
  },
  {
    slug: "grow",
    name: "Grow",
    price: "R$ 99",
    tagline: "Para operar o salão com QR por mesa e a sua cara.",
    recommended: true,
    features: [
      "Todos os templates: Minimal, Premium, Fast Food e Natural",
      "QR por mesa: até 20 mesas",
      "1 domínio personalizado",
      "Até 100 produtos",
      "Pedidos na mesa, por delivery e retirada",
    ],
  },
  {
    slug: "pro",
    name: "Pro",
    price: "R$ 199",
    tagline: "Para casas maiores, com muitas mesas e domínios.",
    recommended: false,
    features: [
      "Todos os templates: Minimal, Premium, Fast Food e Natural",
      "QR por mesa: até 100 mesas",
      "3 domínios personalizados",
      "Até 500 produtos",
      "Pedidos na mesa, por delivery e retirada",
    ],
  },
];

const CONTRACT_STEPS = [
  {
    title: "Veja a demonstração",
    text: "Abra o cardápio modelo e peça como se fosse seu cliente — na mesa pelo QR, por delivery ou para retirar.",
  },
  {
    title: "Deixe seu contato",
    text: "Preencha o formulário abaixo com o plano de interesse. Seu contato fica registrado e a gente te chama no WhatsApp.",
  },
  {
    title: "Conversa e implantação acompanhada",
    text: "A gente conversa, monta o restaurante com você e combina a cobrança. Ainda não há pagamento online nem assinatura automática no site.",
  },
];

function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
        <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
      </svg>
    </span>
  );
}

const primaryCta =
  "kg-btn-primary inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-center text-base font-bold active:scale-[0.98] sm:w-auto";
const secondaryCta =
  "kg-btn-secondary inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-center text-base font-bold active:scale-[0.98] sm:w-auto";
const eyebrow =
  "flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-on-primary-soft)]";

/** Ilustração da operação (sem números/dados): os três canais reais
 * do produto nos status reais da cozinha. Decorativa p/ leitor de tela. */
const OPERATION_ROWS = [
  { status: "Novo", dot: "bg-[var(--kg-status-new-dot)]", chip: "kg-status-new", title: "Pedido na mesa pelo QR Code", text: "Chega na cozinha e no painel na hora." },
  { status: "Preparando", dot: "bg-[var(--kg-status-prep-dot)]", chip: "kg-status-prep", title: "Pedido de delivery", text: "Equipe e entregador veem a mesma fila." },
  { status: "Pronto", dot: "bg-[var(--kg-status-ready-dot)]", chip: "kg-status-ready", title: "Retirada no balcão", text: "Alerta de pedido pronto em qualquer aba." },
];

export default function HomePage() {
  // Botão de demonstração agendada só existe com NEXT_PUBLIC_CAL_URL
  // válida (https cal.com/subdomínio); sem env, nenhum botão quebrado.
  const calUrl = calDemoUrl();
  return (
    <main className="min-h-dvh bg-[var(--kg-bg)] text-[var(--kg-text)]">
      <header className="kg-glass sticky top-0 z-40 border-b border-[var(--kg-border)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <p className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            <span className="truncate text-base font-extrabold tracking-tight">KataGrowth</span>
          </p>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Seções da página">
            <a href="#recursos" className="kg-nav-link">Recursos</a>
            <a href="#planos" className="kg-nav-link">Planos</a>
            <a href="#como-contratar" className="kg-nav-link">Como contratar</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/manager/login" className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-5 text-base font-bold">
              Entrar
            </Link>
            <a href="#contratar" className="kg-btn-primary hidden min-h-11 items-center rounded-full px-5 text-base font-bold sm:inline-flex">
              Contratar
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-[var(--kg-border)] bg-[var(--kg-surface)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-10 pt-8 sm:pb-16 sm:pt-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center">
          <div className="min-w-0">

          <p className={`${eyebrow} kg-rise`}>
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />
            Cardápio digital + gestão
          </p>
          <h1 className="kg-rise kg-rise-1 mt-3 max-w-2xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:mt-4 sm:text-[56px]">
            O restaurante inteiro, num lugar só.
          </h1>
          <p className="kg-rise kg-rise-2 mt-4 max-w-xl text-base leading-relaxed text-[var(--kg-muted)] sm:text-lg">
            Cardápio com pedidos na mesa pelo QR Code, delivery e retirada — com cozinha,
            equipe e financeiro operando juntos em tempo real.
          </p>

          <ul className="kg-rise kg-rise-2 mt-5 flex flex-wrap gap-2" aria-label="Formas de pedir">
            {MODES.map((mode) => (
              <li
                key={mode}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3.5 py-1.5 text-sm font-semibold"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />
                {mode}
              </li>
            ))}
          </ul>

          <div className="kg-rise kg-rise-3 mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap">
            <a href="#contratar" className={primaryCta}>
              Contratar para meu restaurante
            </a>
            <Link href="/menu/cantina-teste" className={secondaryCta}>
              Ver cardápio de demonstração
            </Link>
            {calUrl && (
              <a href={calUrl} target="_blank" rel="noopener noreferrer" className={secondaryCta}>
                Agendar demonstração de 15 min
              </a>
            )}
          </div>
          <p className="kg-rise kg-rise-3 mt-4 max-w-xl text-sm leading-relaxed text-[var(--kg-muted)]">
            Planos a partir de R$ 49/mês. Hoje a contratação é por conversa: você deixa o
            contato, a gente implanta com você e combina a cobrança — sem pagamento online
            por enquanto.
          </p>
          </div>

          <div className="kg-card kg-rise kg-rise-2 min-w-0 shadow-[var(--kg-shadow-lg)] sm:p-6" aria-hidden="true">
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2.5 font-extrabold tracking-tight">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--kg-status-ready-dot)]" />
                <span className="truncate">Operação em tempo real</span>
              </p>
              <span className="shrink-0 rounded-full border border-[var(--kg-border-strong)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-muted)]">
                Ilustração
              </span>
            </div>
            <ul className="mt-5 flex flex-col gap-3">
              {OPERATION_ROWS.map((row) => (
                <li key={row.title} className="flex min-w-0 items-start gap-3 rounded-[var(--kg-radius-lg)] border border-[var(--kg-border)] bg-[var(--kg-surface-2)] p-4">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${row.dot}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-bold leading-snug">{row.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-[var(--kg-muted)]">{row.text}</span>
                  </span>
                  <span className={`kg-badge shrink-0 ${row.chip}`}>{row.status}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex flex-wrap gap-2">
              {["Cozinha", "Equipe", "Financeiro"].map((area) => (
                <span key={area} className="rounded-full bg-[var(--kg-surface-2)] px-3.5 py-1.5 text-sm font-bold text-[var(--kg-text)]">
                  {area}
                </span>
              ))}
            </p>
          </div>
        </div>
      </section>

      {/* Recursos */}
      <section id="recursos" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-10 sm:pt-14" aria-label="Recursos">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f, i) => (
            <article key={f.title} className={`kg-card kg-rise kg-rise-${i + 1} sm:p-6`}>
              <span
                className="kg-active flex h-12 w-12 items-center justify-center rounded-2xl shadow-[var(--kg-shadow)]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
                  <path d={f.icon} />
                </svg>
              </span>
              <h2 className="mt-4 text-lg font-extrabold tracking-tight">{f.title}</h2>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Planos */}
      <section id="planos" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-12 sm:pt-16" aria-label="Planos">
        <p className={eyebrow}><span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />Planos</p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
          Preço claro, sem letra miúda
        </h2>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--kg-muted)]">
          Todos os planos incluem cardápio digital, painel do restaurante, operação de
          cozinha e equipe e financeiro. Os limites abaixo são os de lançamento e são
          confirmados com você na implantação.
        </p>

        <div className="mt-6 grid items-stretch gap-4 sm:mt-8 lg:grid-cols-3">
          {PLANS.map((plan, i) => (
            <article
              key={plan.slug}
              className={`kg-rise kg-rise-${i + 1} flex min-w-0 flex-col rounded-[var(--kg-radius-lg)] bg-[var(--kg-surface)] p-5 sm:p-6 ${
                plan.recommended
                  ? "border-2 border-[var(--kg-text)] shadow-[var(--kg-shadow-lg)]"
                  : "border border-[var(--kg-border)] shadow-[var(--kg-shadow)]"
              }`}
            >
              {plan.recommended && (
                <p className="mb-3 inline-flex w-fit items-center rounded-full bg-[var(--kg-text)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-bg)]">
                  Recomendado para a maioria
                </p>
              )}
              <h3 className="text-lg font-extrabold tracking-tight">{plan.name}</h3>
              <p className="mt-2">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums">{plan.price}</span>
                <span className="text-base font-semibold text-[var(--kg-muted)]">/mês</span>
              </p>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{plan.tagline}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex min-w-0 items-start gap-2.5 text-base leading-snug">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--kg-on-primary-soft)]" aria-hidden="true">
                      <path d="m5 13 4 4L19 7" />
                    </svg>
                    <span className="min-w-0">{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                <a
                  href={`/?plano=${plan.slug}#contratar`}
                  className={`${plan.recommended ? primaryCta : secondaryCta} w-full sm:w-full`}
                >
                  Tenho interesse no {plan.name}
                </a>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--kg-muted)]">
          Limites de lançamento, confirmados na implantação. Ainda não há pagamento online
          nem assinatura automática no site: a cobrança do plano é combinada na conversa de
          implantação.
        </p>
      </section>

      {/* Como contratar hoje */}
      <section id="como-contratar" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-12 sm:pt-16" aria-label="Como contratar">
        <p className={eyebrow}>
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />
          Como contratar hoje
        </p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
          Demonstração, conversa e implantação acompanhada
        </h2>
        <ol className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-3">
          {CONTRACT_STEPS.map((step, i) => (
            <li key={step.title} className={`kg-card kg-rise kg-rise-${i + 1} sm:p-6`}>
              <span
                className="kg-active flex h-11 w-11 items-center justify-center rounded-full text-sm font-extrabold shadow-[var(--kg-shadow)]"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 font-extrabold tracking-tight">{step.title}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6">
          <Link href="/menu/cantina-teste" className={secondaryCta}>
            Abrir o cardápio de demonstração
          </Link>
        </div>
      </section>

      {/* Lead */}
      <section id="contratar" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-12 sm:py-16" aria-label="Contratar">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
          <div className="min-w-0">
            <p className={eyebrow}>
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />
              Contratar
            </p>
            <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
              Deixe seu contato e a gente conversa
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">
              Conte qual é o restaurante e o plano de interesse. A gente chama no WhatsApp
              para entender sua operação, confirmar os limites do plano e combinar a
              implantação acompanhada e a cobrança.
            </p>
            <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">
              Sem compromisso de fechar na hora: primeiro você vê a demonstração e tira as
              dúvidas na conversa.
            </p>
            <ul className="mt-5 flex flex-col gap-2.5">
              {["Implantação acompanhada, com você", "Limites do plano confirmados na conversa", "Cobrança combinada sem pagamento online"].map((item) => (
                <li key={item} className="flex min-w-0 items-start gap-2.5 text-base font-medium">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><path d="m5 13 4 4L19 7" /></svg>
                  </span>
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
            {calUrl && (
              <p className="mt-5">
                <a href={calUrl} target="_blank" rel="noopener noreferrer" className={secondaryCta}>
                  Agendar demonstração de 15 min
                </a>
              </p>
            )}
          </div>
          <div className="kg-card kg-rise kg-rise-1 min-w-0 shadow-[var(--kg-shadow-lg)] sm:p-6">
            <HomeLeadForm />
          </div>
        </div>

        {/* Já é cliente / equipe — bloco invertido nos tokens */}
        <div className="kg-rise mt-10 rounded-[var(--kg-radius-lg)] bg-[var(--kg-text)] px-5 py-6 text-[var(--kg-bg)] shadow-[var(--kg-shadow-lg)] sm:mt-12 sm:px-10 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 max-w-xl">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Já tem restaurante na KataGrowth?
              </h2>
              <p className="mt-1 text-base leading-relaxed">
                O dono entra no painel para ver pedidos, cardápio, equipe e financeiro. A
                equipe (garçom, cozinha e entregador) entra pelo convite que o dono envia
                e, depois de ativar a conta, pelo mesmo login.
              </p>
            </div>
            <Link
              href="/manager/login"
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-full bg-[var(--kg-bg)] px-6 text-center text-base font-bold text-[var(--kg-text)] transition-transform hover:scale-[1.02] active:scale-[0.98] sm:w-auto"
            >
              Entrar no painel
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--kg-border)] bg-[var(--kg-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-[var(--kg-muted)]">
          <p className="flex items-center gap-2">
            <BrandMark className="h-6 w-6 rounded-lg" />
            <span className="font-bold text-[var(--kg-text)]">KataGrowth</span>
            <span>· cardápio digital e gestão para restaurantes</span>
          </p>
          <p className="flex flex-wrap gap-x-4 font-semibold">
            <a href="#planos" className="inline-flex min-h-11 items-center hover:text-[var(--kg-text)]">Planos</a>
            <a href="#contratar" className="inline-flex min-h-11 items-center hover:text-[var(--kg-text)]">Contratar</a>
            <Link href="/menu/cantina-teste" className="inline-flex min-h-11 items-center hover:text-[var(--kg-text)]">Demonstração</Link>
            <Link href="/manager/login" className="inline-flex min-h-11 items-center hover:text-[var(--kg-text)]">Painel do restaurante</Link>
            <Link href="/cliente/login" className="inline-flex min-h-11 items-center hover:text-[var(--kg-text)]">Conta do cliente</Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
