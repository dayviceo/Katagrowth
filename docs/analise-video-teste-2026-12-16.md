# Análise do vídeo de teste — KataGrowth v0.16.0 ao vivo (2026-12-16)

Método: skill UX/UI Evolution Engine (auditoria, severidade P0–P3, pontuação por
dimensão) + Engineering/Architecture + Live Deployment Verification +
Database Migration Verification. Evidência primária: vídeo de ~296s do
Dayvidson navegando no site ao vivo. Causas conferidas no código local
(~/workspace/dayvi-food, já em v0.17.0 não publicada — diferenças anotadas).
**Nada foi implementado nesta análise.** Fato, hipótese e recomendação estão
separados em cada item.

## Resumo executivo

O produto funciona de ponta a ponta — pedido entra, alerta fura a aba,
cozinha prepara, garçom é chamado, cliente acompanha e avalia. O que o
vídeo expõe não é falta de função: é **estabilidade sob uso real**
(erro 1102 da Cloudflare, exceção sem tela de recuperação, sessão caindo
para login no meio da operação) e **confiança nos detalhes** (horário 3h
adiantado, menu marcando a tela errada, cozinha ilegível nos frames).
Para vender a um restaurante, esses três pontos valem mais que qualquer
função nova: dono nenhum confia num painel que cai na hora do almoço.

Pontuação UX (skill), relida a partir do vídeo — não de teste verde:

| Dimensão | Nota | Evidência |
|---|---|---|
| Identidade visual | 7 | Minimalista coerente; banner da plataforma confunde a loja |
| Hierarquia visual | 6 | Dashboard centrado em cadastro, não no dia |
| Usabilidade | 6 | Fluxos completam; checkout valida tarde |
| Navegação | 5 | Item ativo errado, transição sem feedback, navegação duplicada |
| Responsividade | 6 | Funciona estreito, mas chips + barra inferior comem espaço |
| Acessibilidade | 5 | Cozinha ilegível nos frames; alerta com texto pequeno |
| Performance | 4 | 1102, exceção client-side, navegação lenta com fantasma |
| Consistência | 7 | Status/próximo passo bons; "available" em inglês escapa |
| Qualidade funcional | 7 | Operação completa provada; sessão instável derruba |
| Maturidade do design system | 7 | Tokens bons; sem error boundary, sem padrão de data/fuso |
| **Média** | **6,0** | A estimativa de 8,2 do sprint minimalista não se sustenta ao vivo |

## P0 — Críticos (comprometem funcionamento essencial)

### P0-1. Cloudflare Error 1102 "Worker exceeded resource limits" (~252s, ~268s)
- **Fato (vídeo):** abrir acompanhamento do pedido e Pedidos retornou a
  página de erro da Cloudflare. O pedido KG-PEMD foi criado mesmo com erro
  na tela do cliente. Recarregar resolveu.
- **Fato (código):** o polling é pesado e multiplicado por aba:
  - Alerta global a cada **8s** (`ALERT_POLL_MS`) em qualquer aba do
    Manager; cada chamada roda `getCurrentManager()` (auth + membros +
    tenant + perfil = 4 consultas), `expireAssignments()` (escrita/
    verificação) e a consulta de pedidos.
  - Pedidos: `router.refresh()` a cada 10s — re-renderiza a página
    inteira no servidor, com `listOrders` de até **100 pedidos + itens**.
  - Cozinha: refresh a cada 8s, idem. Acompanhamento do cliente: 8s.
  - Layout: `requireManager()` + contagem de avisos a cada navegação.
  - Ações da cozinha carregam **todos** os pedidos para achar um.
- **Hipótese forte:** o plano gratuito da Cloudflare dá ~10ms de CPU por
  requisição ao Worker; SSR do Next + várias consultas ao Supabase por
  polling, com várias abas/janelas abertas ao mesmo tempo (o vídeo usa
  janela dividida), estoura o limite de forma intermitente — por isso
  recarregar "resolve".
- **Impacto:** em operação real, é o painel caindo no pico. Para venda, é
  o pior defeito possível: aparece na demonstração.
- **Correção recomendada (esforço médio):** (a) polling do alerta sem
  `expireAssignments` a cada chamada (só quando houver atribuição vencida
  na própria consulta) e com sessão enxuta; (b) Pedidos/Cozinha sem
  `router.refresh` total — buscar só pedidos ativos (status aberto,
  limite menor, sem itens de concluídos) via rota leve; (c) pausar polling
  com aba oculta; (d) médio prazo, Supabase Realtime no lugar de polling
  (já mapeado na análise de ferramentas) e/ou sair do next-on-pages
  arquivado. Medir CPU por rota antes/depois; não declarar resolvido sem
  teste ao vivo com várias abas.

### P0-2. "Application error: a client-side exception" em Pedidos (~242s, ~267s)
- **Fato (código):** não existe **nenhum** `error.tsx`/`global-error.tsx`
  no app. Qualquer exceção de cliente ou falha de RSC vira a tela padrão
  do Next, sem recuperação, sem mensagem útil, sem botão de tentar de novo.
- **Hipótese:** exceção ao processar resposta parcial/falha do Worker
  (mesma raiz do P0-1) ou dado inesperado num pedido. Sem log de cliente,
  não dá para afirmar a linha exata — e isso é parte do problema.
- **Correção (esforço pequeno):** error boundary por área (Manager, menu,
  acompanhamento) com "tentar de novo" que recarrega só o trecho, registro
  do erro (console/servidor) e nunca tela branca em operação. É a rede de
  segurança enquanto o P0-1 é atacado.

### P0-3. Sessão cai para login `error=notenant` ao agir na Cozinha (~277s, ~292s)
- **Fato (vídeo):** clicar "Começar preparo" levou ao login com "Este
  e-mail ainda não está vinculado a nenhum restaurante"; login Google com
  várias contas; entrou como dono; voltou e caiu de novo.
- **Fato (código):** toda ação chama `requireManager()`, que redireciona
  para `error=notenant` quando `getCurrentManager()` retorna null — e null
  mistura três causas diferentes: sem sessão, sem vínculo **ou falha
  transitória** (consulta de membros/tenant/perfil sem tratamento de erro
  distinto). A tela de login não diz **qual e-mail** está logado, então com
  várias contas Google a pessoa não sabe se entrou com a conta errada.
  Não há retorno para a tela de origem após o login.
- **Hipótese:** troca de conta Google entre janelas/abas (conta sem vínculo
  assumindo a sessão) e/ou refresh de token concorrente entre abas +
  polling. O código não distingue, então o usuário recebe a mensagem mais
  assustadora ("não vinculado") para o que pode ser só conta trocada.
- **Impacto:** funcionário no meio do serviço perde a tela e não sabe por
  quê. Em restaurante real, isso vira "o sistema me expulsou".
- **Correção (esforço pequeno/médio):** separar os três casos com mensagens
  próprias; mostrar o e-mail da sessão na tela de erro e no painel;
  preservar `returnTo` para voltar à Cozinha após login; em falha
  transitória, tentar de novo antes de expulsar; botão "trocar de conta"
  explícito. Testar ao vivo com duas contas, como no vídeo.

## P1 — Altos (usabilidade/responsividade graves)

### P1-1. Horário dos pedidos 3h adiantado (11:43 no painel, ~08:45 no PC)
- **Fato (código, causa confirmada):** `formatDateTime`/`formatDate` em
  `src/lib/format.ts` formatam **sem `timeZone`**; no servidor da
  Cloudflare o fuso é UTC, então tudo que é renderizado no servidor sai
  +3h. Financeiro e Equipe já usam `America/Sao_Paulo` — o resto não.
- **Correção (pequeno):** fuso explícito `America/Sao_Paulo` em todo
  formatador de data/hora do produto (ideal: fuso do restaurante quando
  houver; hoje, o do Brasil). Teste unitário com data conhecida.

### P1-2. Menu lateral marca "Cozinha" como ativo em quase todas as telas
- **Fato (código, causa confirmada):** o estado ativo vem de
  `headers().get("x-pathname")` lido no **layout** (Server Component).
  Layout do App Router **não re-renderiza** em navegação de cliente — o
  `pathname` congela na primeira tela carregada. Por isso o destaque fica
  preso (Cozinha) e só muda em janela nova/recarregamento.
- **Correção (pequeno):** navegação como Client Component com
  `usePathname()` (o GlobalOrderAlert já faz assim). O header do
  middleware continua útil para o portão de função, não para visual.

### P1-3. Cozinha ilegível nos frames (~142s, ~161s)
- **Fato (vídeo):** descrição do painel e títulos Novos/Preparando/Prontos
  em cinza claríssimo sobre branco. Cards escuros legíveis.
- **Fato (código):** o CSS atual manda o contrário — `.kg-page-tv` fundo
  `ink-950`, títulos `text-white`, subtítulo `ink-100` sobre escuro.
  **Divergência código × tela** que precisa ser explicada antes de
  "corrigir": hipóteses são CSS antigo em cache (service worker servindo
  estático de versão anterior com HTML novo), deploy parcial, ou frame
  capturado durante a animação `animate-fade-up` (opacity 0→1 a cada
  navegação/refresh, que também explica o "fantasma" da tela anterior).
- **Correção (pequeno, após diagnóstico ao vivo):** verificar no site o CSS
  servido (contém `.kg-page-tv`?), versionar o cache do service worker por
  deploy, e remover/encurtar o fade do `main` em telas de operação —
  painel de TV não pode piscar a cada refresh de 8s.

### P1-4. Navegação lenta, fantasma da tela anterior, sem feedback
- **Fato:** transições demoram e a tela anterior sobrepõe a nova;
  `loading.tsx` existe só no grupo Manager e no menu.
- **Hipótese:** cada navegação refaz layout (sessão + avisos) + página
  pesada (listOrders 100) no Worker gratuito; o fade-up reforça a sensação
  de fantasma.
- **Correção (médio, junto do P0-1):** esqueleto de carregamento imediato
  por área, prefetch consciente, páginas de operação buscando só o
  necessário. Performance aqui é função, não enfeite.

### P1-5. Checkout valida "Escolha a mesa" só no envio
- **Fato (código):** a checagem de mesa está dentro de `submit()` em
  OrderCart; o botão enviar fica ativo com formulário incompleto e o erro
  aparece no fim de um formulário longo, longe do campo.
- **Correção (pequeno):** validar ao tocar no campo/modo, destacar a mesa
  faltante no lugar dela com rolagem até o erro, e botão com estado
  honesto (desabilitado com o motivo visível, nunca morto sem explicação).

## P2 — Médios (organização e experiência)

- **Dashboard de cadastro, não de operação:** categorias/produtos/imagens/
  adicionais + "Assinatura" + "Em breve (fases seguintes)" no centro.
  Recomendação: primeira dobra = pedidos de hoje/pendentes, receita de
  hoje, pedidos aguardando aceite, atalhos de operação. "Em breve" não
  pode ocupar a tela de quem opera — e numa demonstração de venda, entrega
  a sensação de produto inacabado.
- **Financeiro que engana sem querer:** gráfico com trilha branca sobre
  creme (barras de dias fracos somem; fato no código: trilha `bg-white`
  sobre `bg-cream-100`), meta de R$20.000 a 0,7% sem contexto do período,
  "margem de 100%" com despesa zero (verdade aritmética, leitura falsa).
  Correção: trilha com contraste, margem só com despesa lançada ou rótulo
  "sem despesas lançadas no período", meta com dias restantes/ritmo.
- **Identidade sem prévia:** os 4 templates são barras da cor primária
  idênticas (fato no código: `span` com `backgroundColor` da cor, sem
  miniatura do layout). Dono escolhe no escuro. Correção: miniatura
  esquemática de cada template + link "ver como fica" no próprio cardápio.
- **Banner da plataforma no cardápio do cliente:** o banner atual é da
  marca KataGrowth e domina a tela, com o nome do restaurante pequeno
  embaixo — cliente não sabe de quem está comprando. Correção: nome/logo
  do restaurante protagonistas; aviso no Identidade quando o banner não é
  do restaurante; nunca sugerir marca da plataforma como se fosse a loja.
- **"Sem foto" dominando o Premium:** áreas vazias grandes e cards altos;
  na gestão, letra-placeholder (R/X/B/P) sem orientação. Correção: card
  compacto sem foto (como já feito em lista/grade), chamada para o dono
  subir foto real — foto real melhorada vale mais que qualquer template.
- **Pedidos dominado por histórico:** lista de até 100 com concluídos/
  cancelados antigos, sem busca; telefone do cliente exposto na lista
  (privacidade em tela compartilhada/TV); "available" em inglês no
  seletor de garçom (fato: `({m.availability})` cru na página). Correção:
  padrão = abertos de hoje, histórico atrás de filtro, busca por código/
  nome, telefone só no detalhe, rótulos sempre em pt-BR.
- **Equipe e Adicionais com fricção:** formulário de cadastro antes da
  lista de funcionários; Bacon a R$0,00 e grupo "ainda não vinculado"
  persistem sem chamada para resolver. Correção: lista primeiro, cadastro
  recolhível; avisos acionáveis ("vincular ao X-Burger") em vez de estado
  morto.
- **Alerta global agressivo:** eficaz (preservar!), mas fundo vermelho puro
  com texto explicativo pequeno no rodapé cansa no uso diário. Correção:
  manter prioridade/som/vibração, subir o texto essencial, vermelho só na
  faixa de urgência ou tom mais escuro legível.
- **Navegação duplicada no estreito:** chips no topo + barra inferior
  repetem os mesmos destinos e comem altura. Correção: no celular, uma
  navegação só (barra inferior com "Mais" para o restante) ou chips só
  onde a barra não alcança.

## P3 — Refinos

- Eyebrows/rótulos técnicos ("Centro de comando", "Fila operacional")
  gastam altura sem informar o dono; encurtar ou remover no minimalista.
- Meta financeira e percentuais sempre com período explícito.
- Ícones da sidebar sem rótulo de função quando recolhida (se um dia
  recolher) — hoje está ok.
- Consistência de acentos em mensagens de ação ("Comecar preparo" no
  alerta global está sem acento no código).

## O que funcionou e deve ser preservado

Alerta global furando a aba Domínios e aceitando dali; cozinha
preparando/pronto com atribuição automática ao garçom; acompanhamento do
cliente com etapas; conclusão com avaliação e "pedir de novo"; troca
delivery↔mesa sem perder o carrinho; financeiro somando só concluídos;
status e "próximo passo" claros nos cards. Nenhuma correção acima pode
quebrar esses fluxos — são a prova de venda do produto.

## Plano de correção priorizado (sprints, aprovação por sprint)

1. **Sprint Estabilidade (P0):** error boundaries com recuperação; sessão
   que distingue conta errada × sem vínculo × falha transitória, com
   e-mail visível e retorno à tela; aliviar polling/refresh (alerta sem
   escrita a cada 8s, operação só com pedidos abertos, pausa em aba
   oculta). Critério de pronto: teste ao vivo com várias abas e duas
   contas sem 1102, sem exceção, sem expulsão — no aparelho dele.
2. **Sprint Confiança (P1):** fuso America/Sao_Paulo em tudo; menu ativo
   por `usePathname`; diagnóstico e correção do contraste/cache da
   Cozinha; feedback de carregamento; checkout validando no campo.
3. **Sprint Operação que vende (P2):** Dashboard do dia; financeiro sem
   leitura falsa; prévia de templates e banner do restaurante; Pedidos
   abertos primeiro com busca e privacidade; Equipe/Adicionais sem
   fricção; alerta legível; navegação única no celular.
4. **Depois, com cliente pagante:** Realtime no lugar de polling, migração
   Next/OpenNext, impressão térmica, mapa — engenharia que só se paga com
   receita (gargalo continua sendo distribuição, não construção).

## O que NÃO mexer agora

- Nada de redesign visual novo: o minimalista está certo; o problema é
  estabilidade e detalhe, não estética.
- Nada de função nova (Fase 8/Asaas segue esperando a decisão D5; push/PWA
  já construído aguarda deploy e chaves).
- Não trocar de hospedagem no susto por causa do 1102: primeiro aliviar o
  polling e medir; migração é projeto próprio, com aprovação.
- Não esconder os erros com retry silencioso infinito: falha tem que ser
  visível e diagnosticável (skill de verificação ao vivo).
