/**
 * Erro de formulário vindo da URL (?error=...) em linguagem clara.
 * Códigos internos ("config", slugs sem espaço) nunca aparecem crus
 * para a pessoa: viram explicação em pt-BR com próximo passo.
 * Mensagens já escritas para o usuário passam intactas.
 */
export function friendlyFormError(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    /* mantém o texto original */
  }
  const text = decoded.trim();
  if (!text) return null;
  if (text === "config") {
    return "O serviço ainda não está configurado neste ambiente. Tente mais tarde ou avise o suporte da KataGrowth.";
  }
  // Código interno (slug sem espaços) não é mensagem para o usuário.
  if (/^[a-z][a-z0-9_-]*$/.test(text)) {
    return "Não foi possível concluir agora. Confira os dados e tente de novo.";
  }
  return text;
}
