/**
 * FOOD MANAGER - placeholder da Fase 2.
 * Conteudo real (cardapio, produtos, identidade) chega na Fase 4.
 */
export default function ManagerPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold">FOOD MANAGER</h1>
      <p className="mt-4 text-neutral-600">
        Painel do restaurante. Fase 4.
      </p>
      <p className="mt-2 text-sm text-neutral-500">
        Autenticacao e vinculo a um unico tenant (tenant_members) serao ligados
        com o projeto Supabase. Sem login ativo nesta fase.
      </p>
    </main>
  );
}
