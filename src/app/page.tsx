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
    icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3.5 3.5 0 1 0-2.6-5.8A5.5 5.5 0 0 1 15 11c.3 0 .7 0 1 .1ZM2 20c.6-3.4 3.4-5 7-5s6.4 1.6 7 5H2Zm15.6-.4c-.3-2.2-1.4-3.8-3.1-4.7 3 .3 5.4 1.8 5.9 4.7h-2.8Z",
  },
  {
    title: "Financeiro claro",
    text: "Receita dos pedidos concluídos, despesas, meta mensal e resultado — sem planilha paralela.",
    icon: "M3 9.5 12 4l9 5.5V11H3V9.5ZM5 13h3v6H5v-6Zm5.5 0h3v6h-3v-6ZM16 13h3v6h-3v-6ZM3 20h18v1.5H3V20Z",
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
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--kg-primary)] px-6 text-center text-base font-bold text-[var(--kg-on-primary)] transition-colors hover:bg-[var(--kg-primary-hover)] active:scale-[0.98] sm:w-auto";
const secondaryCta =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-6 text-center text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] active:scale-[0.98] sm:w-auto";

export default function HomePage() {
  // Botão de demonstração agendada só existe com NEXT_PUBLIC_CAL_URL
  // válida (https cal.com/subdomínio); sem env, nenhum botão quebrado.
  const calUrl = calDemoUrl();
  return (
    <main className="min-h-screen bg-[var(--kg-bg)] text-[var(--kg-text)]">
      {/* Hero */}
      <section className="border-b border-[var(--kg-border)] bg-[var(--kg-surface)]">
        <div className="mx-auto max-w-5xl px-5 pb-10 pt-5 sm:pb-16 sm:pt-6">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2.5">
              <BrandMark />
              <span className="text-base font-extrabold tracking-tight">KataGrowth</span>
            </p>
            <Link
              href="/manager/login"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-5 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
            >
              Entrar
            </Link>
          </div>

          <p className="mt-8 text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-muted)] sm:mt-12">
            Cardápio digital + gestão
          </p>
          <h1 className="mt-3 max-w-2xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:mt-4 sm:text-[56px]">
            O restaurante inteiro, num lugar só.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--kg-muted)] sm:text-lg">
            Cardápio com pedidos na mesa pelo QR Code, delivery e retirada — com cozinha,
            equipe e financeiro operando juntos em tempo real.
          </p>

          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Formas de pedir">
            {MODES.map((mode) => (
              <li
                key={mode}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3.5 py-1.5 text-sm font-semibold"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-text)]" aria-hidden="true" />
                {mode}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap">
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
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--kg-muted)]">
            Planos a partir de R$ 49/mês. Hoje a contratação é por conversa: você deixa o
            contato, a gente implanta com você e combina a cobrança — sem pagamento online
            por enquanto.
          </p>
        </div>
      </section>

      {/* Recursos */}
      <section className="mx-auto max-w-5xl px-5 pt-8 sm:pt-12" aria-label="Recursos">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="kg-card sm:p-6">
              <span
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--kg-surface-2)] text-[var(--kg-text)]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current">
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
      <section id="planos" className="mx-auto max-w-5xl scroll-mt-6 px-5 pt-10 sm:pt-14" aria-label="Planos">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-muted)]">Planos</p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
          Preço claro, sem letra miúda
        </h2>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--kg-muted)]">
          Todos os planos incluem cardápio digital, painel do restaurante, operação de
          cozinha e equipe e financeiro. Os limites abaixo são os de lançamento e são
          confirmados com você na implantação.
        </p>

        <div className="mt-6 grid items-stretch gap-4 sm:mt-8 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <article
              key={plan.slug}
              className={`flex min-w-0 flex-col rounded-[var(--kg-radius-lg)] bg-[var(--kg-surface)] p-5 shadow-[var(--kg-shadow)] sm:p-6 ${
                plan.recommended
                  ? "border-2 border-[var(--kg-text)]"
                  : "border border-[var(--kg-border)]"
              }`}
            >
              {plan.recommended && (
                <p className="mb-3 inline-flex w-fit items-center rounded-full bg-[var(--kg-text)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-bg)]">
                  Recomendado para a maioria
                </p>
              )}
              <h3 className="text-lg font-extrabold tracking-tight">{plan.name}</h3>
              <p className="mt-2">
                <span className="text-4xl font-extrabold tracking-tight">{plan.price}</span>
                <span className="text-base font-semibold text-[var(--kg-muted)]">/mês</span>
              </p>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{plan.tagline}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex min-w-0 items-start gap-2.5 text-base leading-snug">
                    <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 fill-current" aria-hidden="true">
                      <path d="M9.6 15.6 5.4 11.4 4 12.8l5.6 5.6L20 8l-1.4-1.4z" />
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
      <section className="mx-auto max-w-5xl px-5 pt-10 sm:pt-14" aria-label="Como contratar">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-muted)]">
          Como contratar hoje
        </p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
          Demonstração, conversa e implantação acompanhada
        </h2>
        <ol className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-3">
          {CONTRACT_STEPS.map((step, i) => (
            <li key={step.title} className="kg-card sm:p-6">
              <span
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--kg-text)] text-sm font-extrabold text-[var(--kg-bg)]"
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
      <section id="contratar" className="mx-auto max-w-5xl scroll-mt-6 px-5 py-10 sm:py-14" aria-label="Contratar">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-muted)]">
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
            {calUrl && (
              <p className="mt-5">
                <a href={calUrl} target="_blank" rel="noopener noreferrer" className={secondaryCta}>
                  Agendar demonstração de 15 min
                </a>
              </p>
            )}
          </div>
          <div className="kg-card min-w-0 sm:p-6">
            <HomeLeadForm />
          </div>
        </div>

        {/* Já é cliente / equipe — bloco invertido nos tokens */}
        <div className="mt-10 rounded-[var(--kg-radius-lg)] bg-[var(--kg-text)] px-5 py-6 text-[var(--kg-bg)] sm:mt-12 sm:px-10 sm:py-8">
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
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-full bg-[var(--kg-bg)] px-6 text-center text-base font-bold text-[var(--kg-text)] transition-transform active:scale-[0.98] sm:w-auto"
            >
              Entrar no painel
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--kg-border)] bg-[var(--kg-surface)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-[var(--kg-muted)]">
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
