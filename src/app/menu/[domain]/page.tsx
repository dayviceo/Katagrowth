import { headers } from "next/headers";

/**
 * FOOD MENU - placeholder da Fase 2.
 * Conteudo real (identidade, categorias, produtos) chega na Fase 5 e le
 * apenas a visao publica public_menu_* - nunca a consulta do Manager.
 * Sem projeto Supabase ao vivo, esta pagina nao carrega nenhum cardapio.
 */
export default function MenuPage({ params }: { params: { domain: string } }) {
  const slug = headers().get("x-tenant-slug") ?? params.domain;
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold">Cardapio</h1>
      <p className="mt-4 text-neutral-600">
        Restaurante: <span className="font-mono">{slug}</span>
      </p>
      <p className="mt-2 text-sm text-neutral-500">
        O cardapio deste restaurante ainda nao esta publicado. O Menu publico
        (Fase 5) carregara apenas dados publicos deste tenant.
      </p>
    </main>
  );
}
