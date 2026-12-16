/**
 * Página inicial da plataforma — vitrine KataGrowth.
 * Nenhum dado fictício de restaurante/produto/venda/preço é exibido:
 * só capacidades reais do sistema (cardápio, pedidos mesa/delivery/
 * retirada, operação de equipe e financeiro).
 */
import Link from "next/link";

const MODES = ["Mesa pelo QR Code", "Delivery", "Retirada no balcão"];

const FEATURES = [
  {
    title: "Cardápio que vende",
    text: "Templates profissionais com a identidade do restaurante, QR Code por mesa e pedidos sem baixar aplicativo.",
    icon: "M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z",
    chip: "bg-[var(--kg-surface-2)] text-[var(--kg-text)]",
  },
  {
    title: "Operação inteira",
    text: "Cozinha, garçons e entregadores com telas próprias, alerta de pedido em qualquer aba e atribuição justa.",
    icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3.5 3.5 0 1 0-2.6-5.8A5.5 5.5 0 0 1 15 11c.3 0 .7 0 1 .1ZM2 20c.6-3.4 3.4-5 7-5s6.4 1.6 7 5H2Zm15.6-.4c-.3-2.2-1.4-3.8-3.1-4.7 3 .3 5.4 1.8 5.9 4.7h-2.8Z",
    chip: "bg-[var(--kg-surface-2)] text-[var(--kg-text)]",
  },
  {
    title: "Financeiro claro",
    text: "Receita dos pedidos concluídos, despesas, meta mensal e resultado — sem planilha paralela.",
    icon: "M3 9.5 12 4l9 5.5V11H3V9.5ZM5 13h3v6H5v-6Zm5.5 0h3v6h-3v-6ZM16 13h3v6h-3v-6ZM3 20h18v1.5H3V20Z",
    chip: "bg-[var(--kg-surface-2)] text-[var(--kg-text)]",
  },
];

const STEPS = [
  {
    title: "Monte o cardápio",
    text: "Categorias, produtos, fotos, adicionais e a identidade do restaurante — cor, logo e template.",
  },
  {
    title: "Compartilhe o link e o QR",
    text: "O cliente abre o cardápio no celular, pede na mesa pelo QR Code, por delivery ou para retirar.",
  },
  {
    title: "Opere e acompanhe",
    text: "O pedido cai na cozinha e na equipe em tempo real, e o financeiro fecha o dia sem retrabalho.",
  },
];

function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
        <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
      </svg>
    </span>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[var(--kg-surface-2)]">
      {/* Hero claro e simples da plataforma */}
      <section className="border-b border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
        <div className="mx-auto max-w-5xl px-5 pb-10 pt-5 sm:pb-16 sm:pt-6">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2.5">
              <BrandMark />
              <span className="text-base font-extrabold tracking-tight">
                Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
              </span>
            </p>
            <Link
              href="/manager/login"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
            >
              Entrar
            </Link>
          </div>

          <p className="mt-8 text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-on-primary-soft)] sm:mt-12">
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
                className="inline-flex items-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3.5 py-1.5 text-sm font-semibold text-[var(--kg-text)]"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-700" aria-hidden="true" />
                {mode}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap">
            <Link
              href="/manager/login"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand-600 px-6 text-center text-base font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] sm:w-auto"
            >
              Entrar no painel do restaurante
            </Link>
            <Link
              href="/menu/cantina-teste"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-6 text-center text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)] active:scale-[0.98] sm:w-auto"
            >
              Ver cardápio de demonstração
            </Link>
          </div>
        </div>
      </section>

      {/* Recursos */}
      <section className="mx-auto max-w-5xl px-5 pt-8 sm:pt-12" aria-label="Recursos">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <article
              key={f.title}
              className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-5 shadow-soft sm:p-6"
            >
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${f.chip}`} aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current">
                  <path d={f.icon} />
                </svg>
              </span>
              <h2 className="mt-4 text-lg font-extrabold tracking-tight text-[var(--kg-text)]">{f.title}</h2>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Como funciona */}
      <section className="mx-auto max-w-5xl px-5 py-10 sm:py-14" aria-label="Como funciona">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--kg-on-primary-soft)]">Como funciona</p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight text-[var(--kg-text)] sm:text-3xl">
          Do cardápio ao caixa, sem trocar de sistema
        </h2>
        <ol className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-5 shadow-soft sm:p-6">
              <span
                className="flex h-11 w-11 items-center justify-center rounded-full bg-ink-950 text-sm font-extrabold text-white"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 font-extrabold tracking-tight text-[var(--kg-text)]">{step.title}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 rounded-2xl bg-ink-950 px-5 py-6 text-white sm:mt-10 sm:px-10 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Já tem restaurante na KataGrowth?
              </h2>
              <p className="mt-1 text-base text-ink-100">
                Entre no painel para ver pedidos, cardápio, equipe e financeiro.
              </p>
            </div>
            <Link
              href="/manager/login"
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-full bg-brand-600 px-6 text-center text-base font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] sm:w-auto"
            >
              Abrir o painel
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
          <p className="flex gap-4 font-semibold">
            <Link href="/manager/login" className="inline-flex min-h-11 items-center hover:text-[var(--kg-on-primary-soft)]">Painel do restaurante</Link>
            <Link href="/cliente/login" className="inline-flex min-h-11 items-center hover:text-[var(--kg-on-primary-soft)]">Conta do cliente</Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
