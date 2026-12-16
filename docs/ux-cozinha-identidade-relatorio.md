# Correção UX — Cozinha + Identidade no celular (2026-12-16)

Pedido do Dayvidson às 18:04 -03, com 8 screenshots do teste no celular
após o sprint UX mobile (v0.21.0): "Faça a mesma melhoria nessas telas."
Skill UX/UI Evolution Engine. Versão 0.22.0, construído localmente,
**sem push, deploy ou migration** — aguardando aprovação dele.
Funções, permissões, operação, alerta global e polling preservados;
minimalista legível, contraste AA medido, pt-BR com acentos, sem
overflow horizontal, phone-first.

## 1. Cozinha ilegível no celular (P0 visual) — causa raiz provada

Título "Cozinha", descrição "Aceitar → preparando → pronto" e títulos
Novos/Preparando/Prontos apareciam em branco sobre fundo claro.

Causa provada no CSS gerado: as classes do fundo escuro eram montadas
por template em `page-identity.tsx`, e o Tailwind poda de
`@layer components` qualquer classe que não aparece escrita por
inteiro no código-fonte. `.kg-id-tv` e `.kg-page-tv` (fundo ink-950)
**não existiam no CSS gerado**, mas as regras filhas de texto branco
existiam. Os cartões vazios apareciam escuros porque usam utilitários
escritos por inteiro.

Correção na causa — painel escuro inteiro no celular e na TV:

- Classes de identidade como literais completos em mapas tipados;
  o Tailwind não poda mais.
- Especificidade dupla no CSS da cozinha para o fundo escuro vencer
  sempre o cabeçalho claro genérico, em qualquer ordem de cascata.
  CSS recompilado confirmando o fundo presente.
- Ícone da cozinha: silhueta ambígua → cloche (tampa de servir).
- Estado vazio compacto no celular, sem cartão escuro gigante;
  TV mantém tamanho de leitura de longe.
- Som discreto dentro do painel escuro; saiu a faixa branca com
  texto marrom. Padrão claro de garçom/entregador intacto.
- Contadores legíveis e tabulares.

Contrastes medidos (WCAG, pares reais do código, celular e TV):
título/descrição/colunas branco sobre ink-950 **18,52:1**; rótulo
12,00:1; resumo de contadores 11,09:1; vazio/itens 16,53:1;
secundário 13,45:1; som 16,53:1 / 11,46:1 / 7,51:1; próximo passo
11,09:1; espera crítica branco sobre red-600 4,83:1. Todos AA;
principais em AAA.

## 2. Identidade — prévia da marca recomposta

Causa: nome, logo e cores dividiam uma linha flexível com o nome de
base zero — no celular ele era espremido até quebrar por sílaba
(Ca/nti/na/Te/st/e). Agora são linhas próprias: logo + nome inteiro
ao lado sem quebra por sílaba; selo do template atual alinhado com a
tipografia; cores com código sem sobreposição nem corte.

## 3. Templates compactos no celular

Cada prévia ocupava uma tela inteira. Agora: radio + nome + selo
**Atual** + descrição juntos no topo e miniatura menor logo abaixo,
fiel e diferenciada (Minimal numerado/branco, Premium escuro
centralizado, Fast Food faixa colorida em caixa alta, Natural
folha/creme); desktop mantém tamanho maior. Gate de plano, selo
Atual, seleção e salvamento preservados.

Acentos: descrições legadas do banco corrigidas na exibição
(espaçamento, rápido, Orgânico, Padrão, amigável) sem migration, e
seed acentuado para bancos futuros. "Padrão do sistema" e
"Arredondada (amigável)" acentuados.

## 4. Logo e banner sem jargão, upload claro

- Novo controle de upload: botão "Escolher imagem" com alvo de 44px
  e foco visível, nome do arquivo escolhido inteiro abaixo, sem o
  input nativo truncado ("Nenhuma imagem escolhida ainda." quando
  vazio). Sem JS o toque abre o seletor e o envio funciona igual;
  contrato do formulário, limite de 5 MB e validação do servidor
  intactos.
- "Ficam no bucket product-images" saiu da tela: "A logo e o banner
  aparecem no topo do seu cardápio público. Envie imagens em JPG,
  PNG ou WebP, até 5 MB cada." Erro de envio em linguagem do dono.
- Logo e banner atuais compactos no celular, visíveis sem dominar
  a tela. Botões de envio primários, largura total no celular.
- Mesmo controle e mesma linguagem aplicados à foto do produto no
  Catálogo, que tinha o mesmo defeito.

## 5. Cores e tipografia

Rótulo em cima, campo e amostra de cor alinhados numa linha sem
espremer no celular; "Salvar identidade" largura total com estado
"Salvando…".

## 6. Varredura do menu "Mais"

Equipe, Financeiro, Catálogo, Adicionais, QR, Domínios,
Configurações, Assinatura, Suporte e Estatísticas: **nenhum outro
texto branco em fundo claro** encontrado. Acentos de dias da semana
corrigidos (Terça, Sábado). Barra inferior e cabeçalho novos
preservados como estavam.

## Testes

- typecheck limpo; build limpo.
- `test:isolation`: 439 passaram, 3 pulados — novos testes travando
  contraste da cozinha (celular e TV, hex reais), literais de
  classe sem template, prévia sem quebra de nome, templates
  compactos e diferenciados, acentos e ausência de jargão de
  bucket na tela.
- Adaptador Cloudflare em cópia scratch: exit 0, cópia apagada.
- Smoke local: home, login e cardápio respondendo.

## Critérios de pronto — teste no celular do Dayvidson

1. Cozinha: painel escuro inteiro, título/colunas/contadores
   legíveis de longe e de perto, sem texto branco em fundo claro.
2. Identidade: nome da loja inteiro na prévia, templates cabendo
   sem rolar uma tela por template, selo Atual visível.
3. Escolher imagem mostra o nome inteiro do arquivo; enviar logo e
   banner funciona; nenhum jargão técnico na tela.
4. Nenhuma tela rola para o lado; barra inferior e cabeçalho como
   no teste anterior.

Visual aprovado só depois do teste no aparelho dele.
