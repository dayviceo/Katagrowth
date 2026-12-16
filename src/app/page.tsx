/**
 * Pagina inicial da plataforma.
 * Nenhum dado ficticio de restaurante/produto/venda e exibido aqui.
 */
import Link from "next/link";

const FEATURES = [
  { title: "Cardápio que vende", text: "Templates profissionais com a identidade do restaurante, QR Code por mesa e pedidos sem aplicativo." },
  { title: "Operação inteira", text: "Cozinha, garçons e entregadores com telas próprias, alerta de pedido em qualquer aba e atribuição justa." },
  { title: "Financeiro claro", text: "Receita dos pedidos concluídos, despesas, meta mensal e resultado — sem planilha paralela." },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-cream-50">
      <section className="bg-ink-950 text-white">
        <div className="mx-auto max-w-5xl px-5 pb-16 pt-14">
          <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-brand-300">KataGrowth</p>
          <h1 className="mt-4 max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
            Cardápio digital com pedidos — e o restaurante inteiro num lugar só.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-100/85">
            Mesa pelo QR Code, delivery e retirada, com cozinha, equipe e financeiro
            operando juntos em tempo real.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/manager/login" className="inline-flex min-h-12 items-center rounded-full bg-gradient-to-b from-brand-400 to-brand-600 px-6 text-sm font-extrabold text-white shadow-glow transition-transform active:scale-[0.98]">
              Entrar no painel do restaurante
            </Link>
            <Link href="/menu/cantina-teste" className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-6 text-sm font-bold text-white transition-colors hover:bg-white/10">
              Ver cardápio de demonstração
            </Link>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-5 py-10 sm:grid-cols-3">
        {FEATURES.map((f) => (
          <article key={f.title} className="kg-card">
            <h2 className="text-base font-extrabold tracking-tight text-ink-950">{f.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{f.text}</p>
          </article>
        ))}
      </section>
      <footer className="mx-auto max-w-5xl px-5 pb-10 text-center text-xs text-ink-400">
        KataGrowth · cardápio digital e gestão para restaurantes
      </footer>
    </main>
  );
}
