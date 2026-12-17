# Auditoria UX comercial — Etapa 2: Estrutura/Responsividade (2026-12-16)

Diagnóstico aprovado pelo Dayvidson em 2026-12-16 22:16 -03
(`docs/auditoria-ux-comercial-2026-12-16.md`). Construído localmente,
**sem push/deploy/migration** — aguardando aprovação e reteste no
aparelho dele. Sem regra de negócio alterada, nenhuma função removida.
Versão 0.26.0.

## Achado → correção

### 1. Transições fantasma (P1 [vídeo]) + loading/not-found (P1)
- Causa tratada na raiz: skeleton translúcido/sem fundo deixava a tela
  anterior aparecer; folha com `animate-fade-up` (opacidade) misturava
  com o fundo. Skeleton agora tem **fundo opaco `--kg-bg` cobrindo a
  área**, texto visível só "Carregando…" (rótulo específico só no
  aria-label), sem barra imitando título, spinner/texto nos tokens;
  variante da Cozinha segue o tema (fim do flash preto no claro).
- `loading.tsx` novo por área: Master, entrada do Manager
  (login/signup/suspended), cliente (login/cadastro), auth
  (forgot/reset), convite, acompanhamento e login do Master.
  Manager e cardápio já tinham e herdaram o padrão; loading do
  cardápio tokenizado (era `text-ink-700` fixo, 1,73:1 no escuro).
- `not-found.tsx` próprio em pt-BR nos tokens (ErrorScreen), com volta
  para início e painel — fim da tela padrão do Next em inglês.
- Resíduo conhecido: páginas de entrada/menu ainda usam
  `animate-fade-up` no conteúdo; se o reteste mostrar mistura, o
  próximo passo é tirar o fade dessas páginas.

### 2. Casca única de diálogo (P1)
- `src/components/ui/dialog.tsx`: portal, fundo opaco, foco preso
  (Tab/Shift+Tab), Escape fecha quando permitido, foco inicial seguro,
  **foco devolvido a quem abriu**, trava de rolagem, pilha (só o topo
  responde). Escala de camadas: z-30 instalar · z-40 barras fixas ·
  z-[60] barra de pendência · **z-[70] folhas/diálogos** ·
  **z-[80] alerta global** · **z-[90] anti-distração**. Sheets não
  nascem mais sob a barra inferior.
- Aplicada em Pagamento, Ações rápidas, Cancelar, Cupom, menu
  Mais/Ações, alerta global e anti-distração. **Cancelar foca "Não,
  manter pedido"** (antes focava o destrutivo) e virou `alertdialog`;
  alertas movem foco ao painel sem armar botão para Enter acidental e
  só saem pelas ações reais.
- Fora desta etapa: diálogos do cliente em OrderCart/OrderTracking
  ainda sem a casca — candidatos naturais à etapa 3.

### 3. Contraste P0/P1 (AA medido claro/escuro, travado em teste)
- **P0 título invisível (1,03:1):** cardápio não-encontrado/
  indisponível e acompanhamento loading/erro agora token inteiro
  coerente — título `--kg-text`/`--kg-bg` 15,04:1 claro, 16,66:1
  escuro; corpo 7,32/11,31:1.
- **QR no escuro:** cartão de impressão branco inteiro com texto
  escuro fixo (título 18,52:1, URL 10,60:1, módulos 21:1) nos dois
  temas; QR segue escaneável.
- **Aba ativa de Pedidos:** canal e filtro de status ativos em
  `--kg-primary`/`--kg-on-primary` (6,47:1 claro, 8,41:1 escuro) —
  fim do verde-sobre-verde.
- **Gráfico Financeiro:** barras `--kg-chart`, hoje `--kg-chart-alt`
  com contorno; token claro `--kg-chart-alt #f2a65a → #b45309`
  (1,76:1 → 4,37:1 sobre surface-2; escuro mantido 7,20:1). Chip de
  período e barra da meta no mesmo padrão.
- **CTA das 6 telas de entrada:** removido override `bg-brand-600`
  sobre Button de token (2,86:1 no escuro → 8,41:1): convite, cliente
  login/cadastro, forgot/reset, login do Master.

### 4. Becos sem saída (P1)
- **Suspended:** próximos passos numerados e botões clicáveis (voltar
  ao login, sair da conta). Não há contato público da plataforma
  configurado no código — nenhum contato foi inventado; o Suporte
  interno viraria loop para a própria tela.
- **Reset de senha:** erro do provedor, code recusado, ausência de
  code/token/sessão ou timeout de 8s caem em erro claro com "Pedir um
  link novo" — fim do spinner infinito.
- **Cliente "Esqueci minha senha"** ligando ao fluxo existente, com
  retorno preservado; rodapé do forgot oferece os três logins.
- **Login a partir do cardápio preserva mesa/QR** em senha, cadastro,
  Google e esqueci-senha (`next` interno validado, sem redirect
  externo; `//evil` descartado).
- **Erro do acompanhamento:** "Tentar de novo" + voltar ao cardápio
  salvo (com mesa/QR) ou início, texto honesto.
- **Master confirma antes de suspender/cancelar** com consequência
  explicada, foco no "Voltar, não suspender/cancelar", Escape volta;
  mesma server action, regra intacta.

### 5. Larguras tablet/desktop
- Cardápio: teto 672px → 768 md / 1024 lg / 1152 xl; grade 2 → 3 md →
  4 xl; lista 2 colunas desde md; título/busca/endereço com teto de
  leitura. Celular inalterado, marca do restaurante intacta.
- Manager: teto 1152 → 1280 no xl. Cozinha: 3 colunas desde md
  (~230px) → 2 largas em md/lg, 3 só no xl (~400px em TV 1920).
- Sem rolagem horizontal por construção em 320–1920 (overflow-x clip
  + min-w-0 mantidos); validação visual é gate do aparelho dele.

## Fora desta etapa (etapa 3, como combinado)
Equilíbrio preto/branco × verde, home com planos/lead, jargão fino,
micro-polimento, diálogos do cliente na casca única, fade das páginas
de entrada se o reteste pedir.

## Testes
- typecheck limpo; build limpo.
- `test:isolation`: **491 passaram, 3 pulados** — 16 novos
  (`auditoria-etapa2.test.ts`: loading/not-found nos tokens, casca de
  diálogo camada/foco, contraste calculado dos tokens reais claro/
  escuro, becos, larguras, retorno mesa/QR sem redirect externo).
  Asserções antigas atualizadas só onde a correção foi intencional
  (skeleton segue tema, aria-modal na casca, cozinha md 2 colunas,
  barras do Financeiro nos tokens).
- Adaptador Cloudflare em cópia `scratch-etapa2`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, `/manager/login`, `/menu/cantina-teste` 200;
  rota desconhecida 404 com "não encontrada" em pt-BR.

## Critérios de pronto para o reteste dele
Navegar entre abas sem fantasma nem título duplicado; abrir
Pagamento/Cancelar/Mais acima da barra inferior; QR legível no escuro;
gráfico do Financeiro visível nos dois temas; rota errada em pt-BR;
esqueci-senha do cliente voltando à mesa; cardápio e Cozinha
aproveitando tablet/desktop. Nada declarado aprovado antes do
aparelho dele.
