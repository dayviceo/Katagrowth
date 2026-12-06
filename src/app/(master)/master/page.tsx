/**
 * DAYVI MASTER - placeholder da Fase 2.
 * Conteudo real (dashboard, CRM, clientes) chega na Fase 3.
 * Nao ha botoes sem funcao nem dados ficticios aqui.
 */
export default function MasterPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold">DAYVI MASTER</h1>
      <p className="mt-4 text-neutral-600">
        Painel do operador da plataforma. Fase 3.
      </p>
      <p className="mt-2 text-sm text-neutral-500">
        Autenticacao e autorizacao (perfil platform_admin) serao ligadas com o
        projeto Supabase. Sem login ativo nesta fase.
      </p>
    </main>
  );
}
