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
    chip: "bg-brand-100 text-brand-700",
  },
  {
    title: "Operação inteira",
    text: "Cozinha, garçons e entregadores com telas próprias, alerta de pedido em qualquer aba e atribuição justa.",
    icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3.5 3.5 0 1 0-2.6-5.8A5.5 5.5 0 0 1 15 11c.3 0 .7 0 1 .1ZM2 20c.6-3.4 3.4-5 7-5s6.4 1.6 7 5H2Zm15.6-.4c-.3-2.2-1.4-3.8-3.1-4.7 3 .3 5.4 1.8 5.9 4.7h-2.8Z",
    chip: "bg-violet-100 text-violet-700",
  },
  {
    title: "Financeiro claro",
    text: "Receita dos pedidos concluídos, despesas, meta mensal e resultado — sem planilha paralela.",
    icon: "M3 9.5 12 4l9 5.5V11H3V9.5ZM5 13h3v6H5v-6Zm5.5 0h3v6h-3v-6ZM16 13h3v6h-3v-6ZM3 20h18v1.5H3V20Z",
    chip: "bg-teal-100 text-teal-700",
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
      className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow ${className}`}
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
    <main className="min-h-screen bg-cream-50">
      {/* Hero escuro da plataforma */}
      <section className="relative overflow-hidden bg-ink-950 text-white">
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(640px 320px at 88% -10%, rgb(34 163 95 / .35), transparent 65%), radial-gradient(480px 260px at -10% 110%, rgb(245 158 11 / .14), transparent 60%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.13]"
          aria-hidden="true"
          style={{
            backgroundImage: "radial-gradient(rgb(255 255 255 / .55) 1.2px, transparent 1.3px)",
            backgroundSize: "22px 22px",
            maskImage: "linear-gradient(115deg, transparent 55%, black)",
            WebkitMaskImage: "linear-gradient(115deg, transparent 55%, black)",
          }}
        />
        <div className="relative mx-auto max-w-5xl px-5 pb-16 pt-6 sm:pb-20">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2.5">
              <BrandMark />
              <span className="text-base font-extrabold tracking-tight">
                Kata<span className="text-brand-300">Growth</span>
              </span>
            </p>
            <Link
              href="/manager/login"
              className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-5 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              Entrar
            </Link>
          </div>

          <p className="mt-12 text-xs font-extrabold uppercase tracking-[0.24em] text-brand-300">
            Cardápio digital + gestão
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-[56px]">
            O restaurante inteiro, num lugar só.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-100/85 sm:text-lg">
            Cardápio com pedidos na mesa pelo QR Code, delivery e retirada — com cozinha,
            equipe e financeiro operando juntos em tempo real.
          </p>

          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Formas de pedir">
            {MODES.map((mode) => (
              <li
                key={mode}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[13px] font-semibold text-ink-50"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
                {mode}
              </li>
            ))}
          </ul>

          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/manager/login"
              className="inline-flex min-h-12 items-center rounded-full bg-gradient-to-b from-brand-400 to-brand-600 px-6 text-sm font-extrabold text-white shadow-glow transition-transform active:scale-[0.98]"
            >
              Entrar no painel do restaurante
            </Link>
            <Link
              href="/menu/cantina-teste"
              className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-6 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              Ver cardápio de demonstração
            </Link>
          </div>
        </div>
      </section>

      {/* Recursos */}
      <section className="mx-auto max-w-5xl px-5 pt-12" aria-label="Recursos">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <article
              key={f.title}
              className="rounded-[28px] border border-ink-100/80 bg-white p-6 shadow-soft transition-shadow hover:shadow-pop"
            >
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${f.chip}`} aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current">
                  <path d={f.icon} />
                </svg>
              </span>
              <h2 className="mt-4 text-lg font-extrabold tracking-tight text-ink-950">{f.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Como funciona */}
      <section className="mx-auto max-w-5xl px-5 py-14" aria-label="Como funciona">
        <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">Como funciona</p>
        <h2 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight text-ink-950 sm:text-3xl">
          Do cardápio ao caixa, sem trocar de sistema
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative rounded-[28px] bg-cream-100/80 p-6">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-950 text-sm font-extrabold text-white"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 font-extrabold tracking-tight text-ink-950">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="relative mt-10 overflow-hidden rounded-[28px] bg-ink-950 px-6 py-8 text-white sm:px-10">
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                "radial-gradient(420px 200px at 100% 0%, rgb(34 163 95 / .4), transparent 65%)",
            }}
          />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Já tem restaurante na KataGrowth?
              </h2>
              <p className="mt-1 text-sm text-ink-100/80">
                Entre no painel para ver pedidos, cardápio, equipe e financeiro.
              </p>
            </div>
            <Link
              href="/manager/login"
              className="inline-flex min-h-12 shrink-0 items-center rounded-full bg-gradient-to-b from-brand-400 to-brand-600 px-6 text-sm font-extrabold text-white shadow-glow transition-transform active:scale-[0.98]"
            >
              Abrir o painel
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-100">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs text-ink-400">
          <p className="flex items-center gap-2">
            <BrandMark className="h-6 w-6 rounded-lg" />
            <span className="font-bold text-ink-600">KataGrowth</span>
            <span>· cardápio digital e gestão para restaurantes</span>
          </p>
          <p className="flex gap-4 font-semibold">
            <Link href="/manager/login" className="hover:text-brand-700">Painel do restaurante</Link>
            <Link href="/cliente/login" className="hover:text-brand-700">Conta do cliente</Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
