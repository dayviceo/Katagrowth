/**
 * Pagina neutra da plataforma (Fase 2).
 * Fase 1, fluxo A: dominio inexistente, tenant suspenso ou assinatura
 * expirada retornam pagina neutra - nunca dados de outro restaurante.
 * Nenhum dado ficticio de restaurante/produto/venda e exibido aqui.
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-bold">DAYVI FOOD</h1>
      <p className="mt-4 text-neutral-600">
        Plataforma de cardapio digital e gestao para restaurantes.
      </p>
      <p className="mt-2 text-sm text-neutral-500">
        Fase 3 em andamento: DAYVI MASTER (dashboard, leads, clientes,
        assinaturas). Nenhum restaurante esta publicado ainda. Acesse o
        cardapio pelo subdominio do restaurante em katagrowth.com.br.
      </p>
    </main>
  );
}
