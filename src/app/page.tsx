/**
 * Pagina inicial da plataforma.
 * Nenhum dado ficticio de restaurante/produto/venda e exibido aqui.
 */
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-bold">KataGrowth</h1>
      <p className="mt-4 text-neutral-600">
        Cardápio digital com pedidos para mesa, delivery e retirada — e a operação do
        restaurante inteira num lugar só: cozinha, garçons, entregadores e financeiro.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/manager/login"
          className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Entrar no painel do restaurante
        </Link>
        <Link
          href="/menu/cantina-teste"
          className="rounded-full border border-neutral-300 px-5 py-2.5 text-sm font-semibold"
        >
          Ver cardápio de demonstração
        </Link>
      </div>
    </main>
  );
}
