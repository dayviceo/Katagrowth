# Auditoria UX comercial — Etapa 3: Polimento final (2026-12-16)

Liberada pelo Dayvidson em 2026-12-16 22:43 -03. Base:
`docs/auditoria-ux-comercial-2026-12-16.md` (diagnóstico) e
`docs/auditoria-etapa2-relatorio.md`. Construído localmente, **sem
push/deploy/migration** — aguardando aprovação e reteste no aparelho
dele. Sem regra de negócio alterada, nenhuma função removida, dado
real apenas. Versão 0.27.0.

## Achado → correção

### 1. Equilíbrio preto/branco × verde (norte dele)
- Tokens novos `--kg-active-bg`/`--kg-active-fg`: claro preto
  `#17211c` com branco (**16,53:1**), escuro branco `#f2f5f0` com
  `#101613` (**16,66:1**) + utilitário `.kg-active`.
- Ativo em preto/branco: segmento de período (Dashboard/Financeiro),
  abas e chips de Pedidos, item ativo de sidebar/barra inferior/
  folha Mais/ação rápida/Avisos, chips do Master, selecionados
  (dias da Equipe, modelo/configurações, plano atual), painéis de
  login e crachá do convite. Sidebars saíram do preto fixo para
  superfície tokenizada.
- Verde reservado à **ação primária, status pronto/disponível e
  marca/logo**. `brand-*` fixo eliminado de Manager/Master/entrada/
  home; exceções documentadas: cardápio público/modelos do
  restaurante (marca dele), QR/cupom de impressão, placeholder de
  foto do produto. No escuro, todo verde do painel vem dos mesmos
  tokens — sem segundo verde fixo.

### 2. Home que vende
- Planos **Start R$ 49/mês, Grow R$ 99/mês, Pro R$ 199/mês** com o
  que cada um libera, só limites com portão real no código: modelos
  (Minimal no Start; +Premium/Fast Food/Natural no Grow/Pro), mesas
  QR (sem QR por mesa / até 20 / até 100), domínios (0/1/3),
  produtos (30/100/500). Nota explícita: "Limites de lançamento,
  confirmados na implantação." Grow com selo "Recomendado para a
  maioria", sem prova social inventada.
- **Lead real sem migration:** formulário (restaurante, responsável,
  WhatsApp com DDD, cidade, plano de interesse) gravando na tabela
  `leads` existente via service_role no servidor, reusando o caminho
  do Master > Interessados. Honeypot + limite de tentativas,
  validação com erro por campo, sucesso **só após insert
  confirmado** — nunca sucesso fingido.
- Honestidade: home diz que **ainda não há pagamento online nem
  assinatura automática**; caminho hoje é demonstração → contato →
  conversa/implantação acompanhada com cobrança combinada.
  Demonstração `/menu/cantina-teste`, painel e entrada da equipe
  (convite do dono, depois o mesmo login) claros.

### 3. Jargão fora
- Nenhuma tela do dono/equipe/cliente/Master falando migration, SQL
  Editor, bucket, webhook, Asaas, Brevo, Supabase, Fase N, template/
  slug/DNS/Leads/Dashboard/MRR — linguagem de restaurante pt-BR
  ("modelo do cardápio", "Interessados", "Início", "receita mensal
  contratada"), incluindo mensagens de erro que sobem à tela.
- Cargo/status crus corrigidos com rótulos pt-BR (dono/garçom/
  cozinha/entregador, aguardando pagamento, período de teste, fora
  de serviço etc.). Chaves internas intactas.

### 4. Microestados e diálogos do cliente
- Casca única de diálogo (`ui/dialog.tsx`) também no cliente:
  modal do produto, carrinho/checkout e cancelar pedido com portal,
  camada acima das barras, foco preso/devolvido, Escape, fundo
  opaco sem fantasma. Cancelar foca "Não, manter pedido".
- Checkout/acompanhamento tokenizados seguindo tema; ação primária
  na **cor da marca do restaurante** com contraste recalculado por
  tema (texto ≥4,7:1 mesmo com marca clara extrema); sem cor
  válida, fallback nos tokens.
- Confirmações destrutivas que faltavam: remover item (incl. zerar
  quantidade) e apagar dados salvos, foco no "manter". Erro de
  acompanhamento com alerta + "Tentar de novo", nunca disfarçado
  de vazio. Hover/active/focus/disabled consistentes.
- Formulários: mostrar/ocultar senha acessível (44px, aria-label/
  pressed, não submete) nas 7 portas; erro `config` em linguagem
  clara; `aria-invalid` ligado à mensagem.

### 5. Detalhes P2/P3
- Contraste não-textual: `--kg-border-strong` (também borda de
  input) claro 3,58–4,11:1, escuro 3,70–4,65:1 — tudo ≥3:1 medido.
- Financeiro sem "Resultado do período" duplicado; rótulo único
  "Marcar todos como lidos"; folha Mais enxuta com alvos ≥44px;
  texto mínimo 12px no painel.
- Erro ≠ vazio em Avisos/Suporte/Assinatura; sucesso ao enviar
  chamado no Suporte.
- PWA/offline nos tokens: manifest e `themeColor` por esquema,
  offline seguindo `prefers-color-scheme`, SW `katagrowth-v4`.

## O que fica como decisão de produto (não inventado)
- Pagamento online/assinatura automática (Fase 8 Asaas, D5): home
  vende com lead e implantação acompanhada até lá.
- Limites numéricos dos planos seguem propostos — marcados como de
  lançamento na home; confirmar antes de vender em escala.
- Vínculo pedido↔conta do cliente no banco (histórico hoje é do
  aparelho), comandas/caixa/estoque/fiados/desconto, integração
  direta de impressora, Estatísticas fundir ou trocar conteúdo.

## Testes
- typecheck limpo; build limpo.
- `test:isolation`: **531 passaram, 3 pulados** — novos
  `auditoria-etapa3-tokens.test.ts` (11), `-home.test.ts` (18) e
  `-cliente.test.ts` (11): tokens preto/branco AA dos hex reais,
  home planos/lead real sem promessa de pagamento online, sem
  jargão visível, diálogo do cliente na casca, contraste claro/
  escuro e marca clara, senha acessível, bordas ≥3:1. Asserções
  antigas atualizadas só onde a mudança foi intencional.
- Adaptador Cloudflare em cópia `scratch-etapa3`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, `/manager/login`, `/menu/cantina-teste` 200;
  home exibindo R$ 49/99/199 e o aviso de pagamento online.
- `decisoes.md` e histórico da skill UX/UI atualizados.

## Critérios de pronto para o reteste dele
Navegar no claro e no escuro: ativo preto/branco, verde só onde
comunica; home com planos e formulário de interesse (enviar um lead
de teste e ver cair em Interessados); nenhuma tela falando jargão;
pedir pelo cardápio com checkout na marca da loja, cancelar sem
foco no destrutivo, mostrar/ocultar senha no login. Nada declarado
aprovado antes do aparelho dele.
