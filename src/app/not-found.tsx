/**
 * Página não encontrada (P1-8): rota desconhecida mostra tela
 * pt-BR nos tokens com caminho de volta, em vez da tela padrão
 * do Next em inglês. Reusa o ErrorScreen sem erro/reset.
 */
import { ErrorScreen } from "@/components/ErrorScreen";

export default function NotFound() {
  return (
    <ErrorScreen
      title="Página não encontrada"
      description="Este endereço não existe ou mudou de lugar. Confira o link ou volte por um destes caminhos."
      backHref="/"
      backLabel="Voltar ao início"
      extraHref="/manager"
      extraLabel="Ir para o painel"
    />
  );
}
