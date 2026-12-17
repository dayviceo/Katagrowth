# Decisoes - DAYVI FOOD (Fase 2)

| ID | Decisao | Valor |
|---|---|---|
| D1 | Hospedagem Next.js | Testar Cloudflare Pages/Workers primeiro; fallback Vercel Pro se houver limitacao real. Vercel Hobby proibido para uso comercial. |
| D2 | Planos | Start R$49, Grow R$99, Pro R$199/mes. Limites numericos PROPOSTOS em `src/lib/plans/limits.ts` e no seed (a validar). |
| D3 | Assinatura | Sem trial gratuito; 5 dias de tolerancia + 10 dias de grace apos o vencimento; depois suspensao/expiracao. |
| D4 | Dominio oficial | katagrowth.com.br - subdominios `restaurante.katagrowth.com.br`. |
| D5 | Asaas | Pendente (Fase 8, sandbox primeiro). |

## Fase 3 — DAYVI MASTER (2026-12-05)

- Portao `platform_admin` em todas as rotas `/master` (perfil lido do
  banco a cada requisicao; login em `/master/login`).
- Migration 0012: politica `leads_service_role` (a 0008 nao permitia
  escrita em `leads` nem para service_role com FORCE RLS) — a aplicar no
  banco ao vivo antes de usar o CRM.
- Status inicial de tenant continua `'trial'` (default de 0002) apesar de
  D3 (sem trial): reconciliar na Fase 8 — criar tenant nao cria assinatura
  nem cobra nada.
- MRR do dashboard = receita contratada (planos ativos), nunca caixa recebido.

## Fase 5 — FOOD MENU (2026-12-05)

- Menu publico sem login: le somente as visoes `public_menu_*` com a anon
  key. Migration 0013: politicas SELECT restritas para `anon` (opcao (a);
  visoes `security_definer` rejeitadas para manter o isolamento no RLS)
  + 3 visoes novas (`public_menu_branding`, `public_menu_settings`,
  `public_menu_product_images`). A 0013 NAO foi aplicada no banco ao vivo.
- Revalidate do Menu: 300 s por tenant; sem revalidacao sob demanda na
  mudanca de catalogo (fase posterior).
- Templates: as 4 variantes compartilham o mesmo layout na Fase 5 e
  diferem em estilo (tipografia, espacamento, cantos); a personalizacao
  completa de template e a Fase 6.

## Fase 6 — Templates e personalizacao (2026-12-07)

- Menu publico com 4 designs distintos (Minimal, Premium, Fast Food,
  Natural): layout, hierarquia, grade e foto diferentes por template,
  todos mobile-first, sem duplicar codigo (pecas comuns em
  `src/modules/menu/components/templates/shared.tsx`, delegacao em
  `MenuBrowser`). Busca, indisponivel esmaecido, selo Destaque e
  botoes de contato valem em todos; sem botao de pedido (Fase 9).
- Identidade no Manager (`/manager/identity`): template, cores
  #rrggbb, tipografia fechada (system/serif/rounded), logo e banner
  (upload para o bucket product-images, pasta `{tenant_id}/branding/`).
  Validacao no backend (Zod + template existente/ativo) e portao de
  plano: Minimal em qualquer plano, os demais exigem
  `features.all_templates` (Grow/Pro, D2). Logo/banner sao 2 arquivos
  fixos por tenant e NAO contam no limite max_images (que conta linhas
  de product_images).
- Nenhuma migration nova: as colunas de tenant_branding (0004), as
  policies de escrita do membro (0008) e a visao public_menu_branding
  (0013) ja existiam. O Menu continua lendo SOMENTE visoes
  public_menu_* com anon key.
- Tipografia e a fonte base do menu; o template controla tamanho,
  peso, espacamento e composicao — nao forca fonte propria.

## Modelo comercial (decidido pelo usuario, 2026-12-05)

Previa demonstrativa antes do pagamento; construcao personalizada completa
(identidade, cardapio, funcionalidades) somente apos pagamento confirmado.
A base e reutilizavel para qualquer negocio. Objetivo de longo prazo: pagar
planos de IA para otimizar a operacao e evoluir para operacao 100% automatica.

## Fase 7 — QR Codes e dominios (2026-12-15)

- QR Codes no Manager (`/manager/qr`): QR geral do menu em qualquer
  plano + QR por mesa com CRUD de mesas (numero + rotulo, exclusao
  logica, numero excluido pode ser reativado). Portao pelos limites
  PROPOSTOS existentes (D2): `max_tables` Start 0 / Grow 20 / Pro 100
  — nenhum preco novo inventado. Staff somente leitura.
- URL do QR: origem publica configuravel (`NEXT_PUBLIC_SITE_URL`,
  producao https://katagrowth.pages.dev) ou origem da requisicao,
  nunca o subdominio que ainda nao resolve. Formato p/ Fase 9:
  menu `{origem}/menu/{slug}`; mesa
  `{origem}/menu/{slug}?mesa={numero}&qr={token}` (token unico de
  qr_codes; menu publico so exibe "Mesa N" nesta fase).
- Renderizacao: `qrcode-generator` 1.4.4 (MIT, JS puro, sem
  dependencias, compativel com Edge Runtime). SVG gerado da matriz
  de modulos; baixar SVG e copiar link funcionam de verdade.
- Dominios (`/manager/domains`): link que funciona hoje
  (pages.dev/menu/<slug>), subdominio registrado com status honesto
  "ainda nao ativo" (DNS futuro, D4) e solicitacao de dominio
  personalizado preparada (type=custom, nao verificado, portao
  `max_custom_domains` Start 0 / Grow 1 / Pro 3). Nada e ativado
  automaticamente; DNS/Cloudflare nao sao tocados nesta fase.
- Migration 0015 (idempotente): registra os GRANTs `authenticated`
  aplicados manualmente ao vivo em 2026-12-15 e adiciona
  tables/qr_codes/audit_logs (a aplicar ao vivo antes do teste da
  Fase 7). Duplicidade dos dois arquivos 0014 documentada na
  propria migration; nenhum arquivo apagado/renomeado.

## Pedidos antes do Asaas — FOOD ORDER (2026-12-15)

- Decisao do Dayvidson: pedidos puxados para ANTES da Fase 8/Asaas.
  Visao dele: menu interativo real estilo iFood para o restaurante,
  delivery E presencial — QR por mesa, pedido enviado ao restaurante
  sabendo o pedido exato e em qual mesa entregar.
- Carrinho nos 4 templates (adicionais, quantidade, observacao,
  persistente no aparelho), checkout mesa/delivery/retirada, taxa e
  pedido minimo configuraveis, acompanhamento por token publico.
- Pagamento apenas REGISTRADO (Pix, dinheiro, cartao na entrega ou
  mesa): nenhum gateway, nenhuma cobranca online nesta entrega.
  Assinatura do restaurante segue manual ate a Fase 8.
- Preco SEMPRE do banco: cliente envia ids; servidor (service_role)
  valida tenant ativo, catalogo do tenant, grupos de adicionais e
  token da mesa, recalcula total e grava snapshot de nome/preco.
  Anon nao acessa tabelas de pedidos. Idempotencia por chave do
  cliente contra duplo toque.
- Status segue o enum real da 0001: received -> accepted ->
  preparing -> completed (+ cancelled com confirmacao). Historico em
  order_status_history + auditoria. Equipe (staff) opera pedidos;
  configuracao continua owner/manager.
- Configuracao em tenant_settings.menu_options.orders (aceitar, taxa,
  minimo, tempo estimado), ja exposta ao Menu pela visao da 0013.
- Migration 0016: colunas de pedido, snapshots, visoes publicas de
  adicionais, politicas service_role que faltavam (FORCE RLS) e
  GRANTs authenticated. Aplicar ao vivo antes do teste de pedidos.

## Correcoes do video + Financeiro (2026-12-15 20:54)

- Causa dos erros de Editar produto e Estatisticas: grants
  `authenticated` faltando (product_addon_groups, domain_events) —
  existiam so no 0014 nao aplicado. Auditoria completa achou tambem
  billing_events, leads e studio_assets sem grant, e service_role sem
  grant em leads/domain_events/audit_logs/tenants(insert,update).
  Migration 0018 corrige tudo, idempotente.
- Paginas do Manager defensivas: consulta que falha vira aviso na
  tela (Promise.allSettled), nunca Application error.
- Som de pedido novo persistente por restaurante no localStorage do
  aparelho; recarregar nao desliga. Limite honesto: navegador exige
  um gesto para liberar audio apos reload; aba fechada nao toca.
- Adicionais: validacao minimo<=maximo no cliente e no servidor com
  mensagem especifica; tela explica grupo de adicionais com exemplo
  e que combo e produto/categoria de preco fechado, nao adicional.
- Financeiro (/manager/finance): receita so de pedidos concluidos,
  ticket medio, por tipo/status, mais vendidos, grafico diario CSS,
  lancamentos manuais de despesas/outras receitas (finance_entries),
  resultado e margem do periodo, meta mensal com progresso em
  finance_settings (dado interno; NAO em menu_options, que e publico
  no Menu). Estimativa operacional, nao contabilidade. Estatisticas
  linka para o Financeiro sem duplicar numeros.

## Editabilidade e polimento (2026-12-15, reteste do Dayvidson)

- Regra do dono: tudo que se cria no Manager precisa ser editavel sem
  remover e recriar. Adicionais ganharam edicao de grupo (nome,
  min/max, obrigatorio) e de opcao (nome, preco extra, disponibilidade)
  na propria tela, com tenant da sessao, auditoria e remocao somente
  com confirmacao marcada. Preco extra zero continua legitimo
  (adicional gratis); a edicao corrige engano (ex.: Bacon R$ 0 -> R$ 5).
- Auditoria de editabilidade: categorias, produtos, mesas (numero e
  rotulo, token/QR nao muda), identidade, configuracoes de pedidos,
  lancamentos financeiros e meta ja editavam. Nao editam de proposito:
  dominio customizado (cancelar e solicitar outro), ticket de suporte
  ja enviado (historico), assinatura (somente leitura ate a Fase 8),
  pedido ja feito (status avanca; itens/precos sao snapshot).
- Formularios de criacao (opcao de adicional, grupo, lancamento
  financeiro) limpam apos salvar: a action redireciona com token novo
  em ?saved= e o cliente reseta o form; em erro de validacao o token
  anterior e preservado e nada e apagado. Financeiro tambem preserva
  o periodo selecionado apos salvar/excluir.
- Tela de Adicionais mostra onde cada grupo esta vinculado e o proximo
  passo (Cardapio > Editar produto) quando ainda nao esta vinculado.
- Grafico diario do Financeiro: area fixa, barra proporcional ao maior
  dia com minimo visual de 10% quando ha receita, valor no topo
  (periodos curtos ou maior dia) e title com data/valor exatos.

## UX do cliente (2026-12-15 22:12, video delivery/retirada)

- Provado ao vivo antes do sprint: delivery KG-F2CW concluido,
  retirada KG-STBD cancelada pelo restaurante, som persiste apos F5.
- Menu sem rolagem desorganizada: barra fixa (busca + chips de
  categoria com destaque da secao visivel + lista/grade do cliente,
  preferencia salva por restaurante no aparelho). Categoria sem
  produto visivel nao aparece como secao vazia no menu publico.
  "Sem foto" compacto em lista e grade. Premium: nome/subtitulo
  abaixo do banner, logo sobrepoe so a borda (sem sobrepor texto).
- Dados do cliente SOMENTE no aparelho: perfil global
  (nome/telefone/endereco/referencia) pre-preenche o checkout e pode
  ser apagado pelo cliente; rascunho do checkout por restaurante
  (modo, pagamento, observacao, chave de idempotencia) sobrevive a
  voltar/recarregar/sair e voltar pelo link. Voltar do navegador
  fecha o modal em vez de sair do site; "Continuar comprando" sempre
  visivel. Telefone com mascara/validacao BR e erros inline por campo.
- Mesa sempre visivel: faixa fixa "Mesa N — pedido para esta mesa"
  no menu, carrinho e checkout; modo delivery/retirada tambem fixo
  no checkout. Ultimo cardapio (com mesa/QR) salvo no aparelho para
  o acompanhamento voltar ao lugar certo.
- Acompanhamento completo: mensagem/visual por status; concluido =
  tela de conclusao (agradecimento, resumo, avaliacao 1-5 uma vez,
  voltar ao cardapio, pedir de novo com precos atuais do banco e
  itens indisponiveis pulados/avisados); cancelado com tela propria.
- Cancelamento dos dois lados com modal de confirmacao (motivo
  opcional), sem checkbox ao lado do botao. Cliente cancela sozinho
  apenas em received (token validado no servidor, guarda de status,
  historico + auditoria); depois do aceite, texto honesto. Migration
  0019: rating/rating_comment/rated_at/cancel_reason/cancelled_by/
  cancelled_at, sem grant anon. Leitura/avanco toleram deploy antes
  da 0019; avaliar/cancelar com registro exigem a migration.

## Equipe e operacao (2026-12-16 01:52, ideia do Dayvidson)

- Dono/gerente cadastra funcionario (nome, e-mail, funcao) em Equipe;
  convite pendente ativa quando a pessoa cria conta em
  /manager/signup (ou entra) com o mesmo e-mail. Ninguem define nem
  ve a senha do outro. Gerente nao gerencia dono; ultimo dono ativo
  nao pode ser desativado/rebaixado.
- Funcoes novas waiter/kitchen/courier (migration 0020, alter type em
  parte separada) + status ready. Cada funcao tem sua tela (Garcom,
  Cozinha, Entregas) e acesso validado no layout E nas actions;
  owner/manager veem tudo, staff mantem o comportamento anterior.
- Cozinha: painel grande Novos/Preparando/Prontos, tipo em destaque,
  som persistente. Fluxo manual ou automatico e configuracao do dono
  (operation_settings, junto de auto-atribuicao e simultaneas 1/2).
- Atribuicao automatica justa ao ficar pronto: mesa->garcom,
  delivery->entregador, retirada avisa o cliente no balcao. So quem
  esta ativo e DISPONIVEL; menos entregas ativas, depois quem espera
  ha mais tempo. Sem ninguem, fica aguardando visivel e atribui
  quando alguem ficar disponivel/concluir. "Indo levar" = ocupado
  (nao apita outro); segundo simultaneo so com config 2, automatico
  se ainda disponivel ou aceite manual na tela. Reatribuicao manual
  em Pedidos. Presenca e manual e aviso so com a tela aberta (sem
  push com aba fechada).
- Escrita de equipe/disponibilidade/atribuicao via service_role no
  servidor apos validar a funcao: RLS de tenant_members continua
  so-leitura para membros (policy de update permitiria promover a
  propria funcao via API).
- Cliente troca delivery/retirada/mesa no checkout sem perder
  carrinho/dados; mesa manual escolhida da lista (public_menu_tables)
  fica marcada table_selection=manual para conferir; QR continua
  validando token. Taxa so no delivery, total sempre do servidor.
- Acompanhamento mostra pronto por modo (balcao/mesa a caminho/saiu
  para entrega). Financeiro continua contando so completed.

## Convite, contas e alerta de operacao (2026-12-16 02:28, relato do Dayvidson)

- Diagnostico confirmado: conta do funcionario criada, Confirm email
  ligado sem confirmar, 429 over_email_send_rate_limit nas
  retentativas, Google desligado, nenhum e-mail de convite existia.
  Erros de auth agora sao especificos (auth-errors.ts) com fluxo
  guiado de confirmacao + reenvio. Recomendacao: desligar Confirm
  email para convidado por link (o link ja prova o convite) ou SMTP
  proprio — decisao do Dayvidson, pros/contras no relatorio.
- Convite com link /convite/[token] (hash SHA-256 no banco, 7 dias):
  copiar link e WhatsApp manual (wa.me) sao o caminho gratuito;
  e-mail/SMS automaticos ficam plugaveis e DESLIGADOS sem provedor
  configurado (SMTP/Resend, SMS pago) — nunca fingir envio.
- Login com Google (gratuito) no funcionario, convite e cliente, com
  /auth/callback ativando convite pelo e-mail; provedor precisa ser
  ligado no Supabase/Google pelo Dayvidson. Desligado = erro honesto.
- Cliente: convidado e o padrao e nunca bloqueia; conta opcional
  pre-preenche checkout (customer_profiles). Sem historico ainda.
- Escala simples por funcionario + central de avisos no app (sino,
  banner de turno). Web Push preparado (SW, manifesto, assinatura,
  interface de envio) pendente de chaves VAPID; WhatsApp/SMS
  automaticos sao fase paga.
- Alerta anti-distracao: overlay tela cheia com som repetido e
  vibracao ate aceitar/recusar; recusa e timeout (configuravel,
  padrao 60s) devolvem para a fila excluindo quem recusou/venceu e
  reatribuem ao proximo. Site nao bloqueia outros apps nem fura
  ligacao — isso exigiria app nativo.
- Migration 0021 idempotente, sem grant anon; codigo tolera ausencia
  onde razoavel. Versao 0.12.0.

## E-mail automatico gratuito (2026-12-16, pedido do Dayvidson)

- Pedido: envio automatico de e-mail/WhatsApp/SMS ignorando opcao
  paga. Escolhido: Brevo plano free (API transacional, remetente
  verificado, limite diario do plano free - conferir pagina oficial)
  para o convite de funcionario + aviso de convite aceito ao dono.
  Sem BREVO_API_KEY/EMAIL_FROM: desligado e honesto, link/WhatsApp
  manual seguem; falha de e-mail nunca bloqueia o convite.
- Resultado registrado em audit_logs (team.invite.email_*), sem
  migration nova; tela Equipe mostra ligado/desligado, banner com o
  resultado e ultima tentativa por funcionario.
- WhatsApp automatico NAO ligado: oficial (Meta Business/template)
  e pago; nao oficial (Baileys/whatsapp-web.js) viola termos, risco
  de banimento e servidor sempre ligado. SMS automatico NAO ligado:
  gratuito confiavel nao existe. Resend fica para quando houver
  dominio verificado; Gmail SMTP documentado como nao recomendado.
- Mesmo Brevo pode virar SMTP customizado do Supabase Auth (resolve
  o 429 de e-mail) - passo a passo so no relatorio
  docs/email-automatico-relatorio.md. Versao 0.12.1.

## Prioridade global e operacao por funcao (2026-12-16 04:36, relato do Dayvidson)

- Relato: pedido de mesa novo apareceu so na tela Pedidos do garcom,
  sem acao possivel (canAdvanceKitchen excluia garcom/entregador;
  atribuicao so no "pronto"; alerta so na tela da funcao). Pedido e
  prioridade independente da aba, tambem para o dono.
- Matriz unica de permissao (modules/orders/operation.ts, pura):
  funcao x tipo x status x atribuicao, conferida no servidor em toda
  action (operateOrderAction + cozinha), nao so escondendo botao.
  Garcom so mesa (aceitar novo, chamar atencao, aceitar/recusar
  atribuicao, pegar pronto sem dono, indo levar, entregue);
  entregador so delivery (aceitar novo, chamar atencao, retirar no
  balcao/saiu, entregue); cozinha aceita/prepara/pronto e entrega
  retirada no balcao, sem cancelar nem concluir mesa/delivery;
  dono/gerente/atendente tudo, cancelar so eles (modal).
- Aceitar pelo garcom/entregador confirma o pedido (accepted); quem
  comeca o preparo continua sendo a cozinha (fluxo automatico so
  quando a cozinha/atendimento aceita).
- Alerta global no layout do Manager (GlobalOrderAlert + polling
  leve /api/manager/order-alerts a cada 8s, sessao/tenant/funcao do
  vinculo): relevancia por funcao, som repetido respeitando a
  preferencia existente, vibracao, acoes reais no alerta, badge em
  Pedidos + titulo da aba. Dispensar nao apaga: badge continua e o
  alerta volta em 60s se continuar pendente. Sem duplicar: Pedidos/
  Cozinha nao abrem overlay (ja sao prioridade, som proprio) e a
  atribuicao aguardando aceite na tela da funcao segue com o alerta
  tela cheia proprio. Aba fechada nao apita (push e outra camada).
- Chamar atencao da cozinha: aviso interno (notifications, dedupe
  5 min) para cozinha/atendente/dono/gerente + auditoria. Sem
  migration nova: notifications/audit/status existentes bastam.
- Texto do proximo passo (nextStepLabel) em Pedidos, Cozinha e
  filas do garcom/entregador. Versao 0.13.0.

## Retrabalho UX/UI completo (2026-12-16, pedido do Dayvidson com 4 referencias)

- Direcao: cliente claro e apetitoso com a cor do restaurante
  mandando (--menu-primary); Manager/Master com sidebar escura
  verde-tinta no desktop, barra inferior + chips no celular, fundo
  creme quente, cards brancos arredondados e verde KataGrowth como
  acento da plataforma. Referencias adaptadas, nunca copiadas
  (nenhuma marca/layout de terceiro).
- Sistema de design em um lugar: tokens em tailwind.config.ts
  (brand/ink/cream/accent, sombras, animacoes) e componentes em
  globals.css (kg-card/kg-input/kg-label/kg-title/kg-badge/kg-chip/
  kg-empty/alertas) + Button/Card/Input/Select/Badge/PageHeader/
  EmptyState. Alvo de toque >= 44px, foco visivel, contraste,
  prefers-reduced-motion, fonte >= 16px nos campos (sem zoom iOS).
- Nenhuma regra de negocio alterada: permissoes, alerta global
  (badge agora em todos os lugares de navegacao via
  data-orders-badge), convite, Google, e-mail, operacao por funcao
  e fluxo de pedido intactos. Sem migration. Versao 0.14.0.

## Redesign pagina por pagina (UX/UI Evolution Engine, 2026-12-16)

- Pedido do Dayvidson apos aprovar o retrabalho 0.14.0: cada pagina/aba/
  funcao com estetica e layout proprios. Auditoria da skill: media 7,8/10,
  sem P0/P1; P2 principal era uniformidade visual entre contextos.
- Sistema de identidade: IdentityHeader + kg-id-*/kg-page-* (18 identidades:
  command, queue, tv, action, route, bank, people, catalog, extras, studio,
  print, technical, settings, plan, chat, analysis, inbox, platform), cada
  uma com conceito, acento, padrao, densidade e cards proprios dentro dos
  tokens comuns. Cozinha vira painel TV escuro; garcom alvos enormes;
  entregas endereco protagonista; financeiro grafico protagonista.
- Portas de entrada cada uma reconhecivel (dono, equipe, cliente, Master,
  convite-cracha, recuperacao em passos); 4 templates do cliente bem mais
  distintos (Minimal editorial numerado, Premium escuro dourado, Fast Food
  vibrante denso, Natural organico folha).
- Nenhuma regra alterada; sem migration. Versao 0.15.0, local aguardando
  aprovacao visual dele. Relatorio: docs/ux-ui-evolution-pagina-por-pagina.md.

## Simplificacao minimalista + contraste (2026-12-16)

- Feedback do Dayvidson apos ver a v0.15.0 no ar: simples e minimalista,
  responsivo, cores sem contraste e textos ilegiveis. O redesign pagina
  por pagina exagerou; a estimativa 8,4 estava errada (leitura dele: 6,9).
- Base neutra unica: fundo claro limpo, tinta escura, um acento verde
  contido; cor so onde comunica (status, acao principal, erro/sucesso/
  alerta). Arco-iris de identidades, degradês, fundos pastel decorativos
  e sombras pesadas removidos em todas as telas. Diferenciacao entre
  paginas = layout e conteudo. Cozinha escura TV e alvos grandes de
  operacao mantidos por funcao.
- Contraste WCAG AA medido nos tokens (texto principal 15,4:1; apoio
  8,1:1; secundario 6,3:1; branco sobre brand-600 6,5:1). Cor do
  restaurante no cardapio escurecida/clareada por calculo ate >=4,7:1
  (menuColorVars); nenhum texto sobre foto/banner. Zero texto 10-11px;
  informacao importante text-base+; indisponivel legivel (foto cinza +
  selo, sem opacity).
- Nenhuma regra alterada; sem migration. Versao 0.16.0, local aguardando
  aprovacao visual dele. Relatorio: docs/ux-minimalista-contraste-relatorio.md.

## ViaCEP + Web Push + PWA instalavel (2026-12-16)

- Aprovado pelo Dayvidson a partir da analise de ferramentas
  (docs/ferramentas-analise-2026-12-16.md). Versao 0.17.0, local
  aguardando aprovacao para subir. Sem migration (push_subscriptions
  da 0021 reaproveitada), sem dependencia nova, tudo gratuito.
- ViaCEP no checkout delivery: mascara, busca ao completar 8
  digitos, compoe o endereco existente com cursor no numero, nunca
  trava o pedido nem sobrescreve edicao manual; CEP so no aparelho
  (perfil/rascunho). BrasilAPI CNPJ fica para quando houver tela de
  onboarding com CNPJ (hoje nao ha).
- Web Push real sem SDK: VAPID ES256 + aes128gcm (RFC 8291/8292) com
  WebCrypto/fetch, Edge-safe. Apita em pedido novo por funcao
  relevante, atribuicao aguardando aceite, convite aceito e chamar
  atencao, a partir do aviso existente sem duplicar; best-effort com
  timeout, checkout nunca falha por push; 404/410 apaga assinatura;
  revogar no aparelho funciona. Sem as 3 envs VAPID, nada quebra e a
  tela diz pendente de configuracao. Chave privada so como secret na
  Cloudflare, nunca no repositorio/chat.
- PWA instalavel: icones PNG da marca (192/512/maskable/apple),
  manifest do painel standalone, manifest dinamico por restaurante
  no cardapio (visoes publicas, 404 para desconhecido), service
  worker com cache so de estatico imutavel e offline honesto — nunca
  cacheia rota autenticada/pedido/API. Convite de instalacao
  dispensavel no painel; iOS com instrucao manual.
- Relatorio: docs/viacep-push-pwa-relatorio.md (ativacao VAPID passo
  a passo, roteiro de teste no celular, limites honestos).

## Estabilidade P0 (2026-12-16)

- Aprovado pelo Dayvidson a partir da analise do video de teste
  (docs/analise-video-teste-2026-12-16.md). Versao 0.18.0, local
  aguardando aprovacao para subir. Sem migration, sem dependencia
  nova, sem Realtime (fica para depois do primeiro cliente).
- Error boundaries pt-BR por area (global, painel, cardapio, pedido)
  com tentar de novo e voltar; nunca tela padrao do Next em ingles.
- Sessao diagnosticavel: sem sessao, logado sem vinculo (mostra o
  e-mail), falha transitoria (nunca vira "sem vinculo") e bloqueado
  sao estados distintos; retorno a tela de origem apos login; e-mail
  da conta visivel discreto no painel; trocar de conta explicito.
- Polling leve contra o Erro 1102: sessao enxuta (auth + 1 consulta),
  endpoint de versao com 1 consulta, refresh de pagina so quando a
  assinatura muda, aba oculta pausa, backoff em erro, expiracao de
  atribuicao so com vencida na consulta, lista focada em abertos +
  fechados recentes. Numeros antes/depois no relatorio.
- Relatorio: docs/estabilidade-p0-relatorio.md.

## Confianca P1 (2026-12-16)

- Aprovado pelo Dayvidson (Sprint 2 da analise do video). Versao
  0.19.0, local aguardando aprovacao para subir. Sem migration.
- Fuso unico America/Sao_Paulo em src/lib/format.ts
  (APP_TIME_ZONE); data pura YYYY-MM-DD exibida como calendario sem
  deslocar o dia. Escala da equipe, horario de hoje do cardapio,
  dedupe de aviso e janela financeira tambem pelo dia de Sao Paulo.
- Menu do painel marca a tela atual no cliente (usePathname,
  sub-rotas marcam a dona, /manager so exato); permissao continua
  no servidor.
- Cozinha legivel de longe (fontes maiores, contraste medido) e
  service worker v3 com update forcado: aba de operacao pega CSS
  novo sem cache velho; nunca cacheia rota autenticada/API.
- Carregamento visivel: esqueleto nas 16 areas do painel,
  indicador imediato de navegacao e botao de envio com estado
  pendente anti clique-duplo.
- Checkout valida no campo (mesa, nome, telefone, CEP, endereco)
  ao sair do campo e ao enviar, com foco/rolagem ao primeiro
  problema e botao comunicando o que falta. CEP incompleto avisa
  mas nao bloqueia endereco manual completo (CEP e conveniencia).
- Relatorio: docs/confianca-p1-relatorio.md.

## Sprint 3 — Operacao que vende P2 (2026-12-16)
- Aprovado pelo Dayvidson (Sprint 3 da analise do video). Versao
  0.20.0, local aguardando aprovacao para subir. Sem migration.
- Dashboard do dia: receita/ticket/mais vendidos so de concluidos
  de hoje (fuso America/Sao_Paulo), abertos agora com proximo
  passo, pendencias reais com link direto; falha de consulta mostra
  aviso e "—", nunca zero inventado. Card "Em breve" fora da tela
  principal; cadastro e assinatura discretos.
- Financeiro honesto: sem despesa lancada a margem e nula com
  aviso (nunca 100% enganoso); meta com quanto falta e R$/dia
  restante; grafico com barra contrastante e valor/dia legiveis.
- Previa de templates com dados reais do restaurante (produto real
  ou sem-foto compacto, nunca foto falsa); cardapio do cliente com
  marca do restaurante em destaque e "Cardapio por KataGrowth" so
  discreto no rodape; sem-foto compacto nos 4 templates.
- Pedidos abrem nos abertos; fechados em aba separada; busca por
  codigo/nome/telefone e filtro por tipo via searchParams sobre o
  conjunto ja carregado (zero consulta extra; limite dito na tela);
  telefone so no detalhe, fora da estrutura da lista.
- Equipe: lista antes do formulario recolhivel. Placeholder de
  produto sem foto digno e deterministico na gestao.
- Relatorio: docs/operacao-que-vende-relatorio.md.

## Sprint UX/UI Mobile — Operacao primeiro (2026-12-16)
- Pedido do Dayvidson 17:29 -03 com screenshots do garcom; skill
  UX/UI Evolution Engine. Versao 0.21.0, local aguardando aprovacao
  para subir. Sem migration.
- Overflow horizontal eliminado por construcao (overflow-x clip +
  min-w-0/break-words; selo da barra inferior dentro da borda).
- Cabecalho mobile de uma linha, sem marca/e-mail truncado e sem
  chips duplicando a barra inferior; dono usa folha "Mais" com
  todas as telas da funcao, funcoes enxutas vao direto na barra.
- IdentityHeader sem cartao-heroi no mobile (titulo compacto,
  subtitulo curto); cozinha TV mantem leitura de longe.
- Garcom/entregador: disponibilidade unificada, som discreto, fila
  na primeira tela. Pedidos: filtros compactos com rolagem contida.
- Avisos acentuados; aviso de atribuicao vencido rebaixado com selo
  Expirado, sem urgencia falsa. InstallPrompt discreto com atraso.
- Varredura nas demais telas e no cardapio/checkout: so classes e
  textos, nenhuma logica/permissao mudou.
- Relatorio: docs/ux-mobile-operacao-relatorio.md.

## Correcao UX Cozinha + Identidade mobile (2026-12-16)
- Teste do Dayvidson 18:04 -03 (8 screenshots) apos o UX mobile.
  Versao 0.22.0, local aguardando aprovacao. Sem migration.
- Cozinha ilegivel: causa raiz provada — classes de fundo escuro
  montadas por template eram podadas pelo Tailwind; texto branco
  sobre fundo claro. Classes viraram literais completos com
  especificidade dupla; painel escuro inteiro no celular e na TV,
  contraste medido AA/AAA travado em teste. Icone cloche, estado
  vazio compacto no celular, som em tom escuro.
- Identidade: previa da marca recomposta (nome inteiro, sem quebra
  por silaba), templates compactos no celular com selecao no topo,
  acentos corrigidos inclusive descricoes legadas do banco na
  exibicao e seed acentuado.
- Upload de logo/banner (e foto do produto): controle proprio com
  botao Escolher imagem e nome do arquivo inteiro; jargao de
  bucket fora da tela, linguagem do dono, limite 5 MB mantido.
- Varredura do menu Mais: nenhum outro texto branco em fundo
  claro; acentos de dias da semana corrigidos.
- Relatorio: docs/ux-cozinha-identidade-relatorio.md.

## Rebrand fase 1 (2026-12-16)
- Design system com tokens semanticos claro/escuro (creme, branco,
  verde folha, status Novo/Preparando/Pronto/Atrasado), contraste
  AA medido nos dois temas; tema persistente no aparelho, sistema
  na primeira vez, aplicado antes da pintura.
- Cozinha e Dashboard redesenhados sobre os tokens; demais telas
  (Pedidos/pagamento/Mais/Avisos/cupom) so na fase 2 apos aprovacao
  dele. Comandas/caixa/estoque/fiados/desconto/impressao termica
  nao existem no modelo: decisao de produto, sem botao morto.
- Dashboard por periodo (Hoje/Semana/Mes/Ano) so com dado real;
  canais Mesa/Delivery/Retirada; lucro so com despesa lancada.
- Relatorios: docs/design-system-katagrowth.md e
  docs/rebrand-fase1-relatorio.md.

## Varredura modo escuro (2026-12-16, v0.23.1)
- Causa: telas nao migradas usavam cor fixa de tema claro
  (text-ink-700/800/900/950, bg-white, bg-cream, amber/red claros)
  sobre o fundo escuro novo — ilegivel no tema escuro.
- Correcao na raiz: ~900 ocorrencias em 48 arquivos do painel,
  Master e telas de entrada migradas para tokens semanticos --kg-*
  (texto/apoio/faint/superficie/borda/status). Novo token
  --kg-status-info-* (pedido aceito). Tabela e selecao tokenizadas.
- Excecoes intencionais documentadas: blocos escuros com texto
  claro, botoes saturados com branco, cartao de QR branco para
  impressao, cardapio do cliente e previa de template (marca do
  restaurante). Teste trava a varredura e o contraste AA.
- Relatorio: docs/rebrand-dark-varredura-relatorio.md.

## Rebrand fase 2 (2026-12-16, v0.24.0)
- Liberada por ele 20:23 -03. Pedidos Ativos: abas por canal real
  (Mesas/Delivery/Retirada/Fechados, sem Comandas inventada),
  filtros incl. Atrasados (limiar etaMinutes ou 30min), grade de
  mesas com tempo, acoes rapidas honestas (sem pedido manual falso).
- Pagamento em um toque (Pix/Credito/Debito/Dinheiro/Outros) so
  dono/gerente/atendente, com auditoria da forma exata; banco segue
  pix/cash/card sem migration (credito/debito=card, Outros so na
  auditoria). Sem desconto/cobranca online.
- Menu Mais e sidebar agrupados (Operacao/Financeiro/Administracao,
  so telas existentes); botao central de acao rapida so para quem
  tem muitas telas, garcom/entregador/cozinha com barra direta.
- Avisos nos tokens com urgencia honesta; cupom termico 58/80mm via
  impressao do navegador, so pedido real, telefone nunca no cupom,
  sem prometer integracao Bluetooth/USB/rede.
- Relatorio: docs/rebrand-fase2-relatorio.md. Aguardando aprovacao
  e reteste no aparelho; sem push/deploy/migration nesta entrega.

## Sprint cliente + ortografia (2026-12-16, v0.25.0)
- Feedback real da Fábia Vitória: cliente não achava onde
  acompanhar o pedido; faltava relatar problema; ortografia de
  tudo, até e-mails.
- Acompanhamento visível sem login e sem migration: pedido salvo
  no aparelho (token é a chave), faixa persistente "Acompanhar
  pedido" no cardápio enquanto ativo (concluído/cancelado até 24h
  com fechar), "Meus pedidos" com recentes deste aparelho e etapa,
  etapas em linguagem simples por modo + "há X min". Histórico é
  do aparelho: vínculo pedido↔conta no banco não existe e não foi
  inventado (decisão/migration futura).
- Relato de problema (faltou item/veio errado/chegou frio/outro +
  texto) durante e depois da entrega, sem migration: registro na
  auditoria order.issue_reported com data/hora, aviso sino+push
  para dono/gerente/atendente, destaque no card do pedido só para
  esses papéis, corrigir substitui o relato que vale, teto de 5
  envios/pedido, reenvio idêntico não apita, avaliação preservada.
- Ortografia pt-BR completa em telas/mensagens/textos gerados/
  WhatsApp/e-mails; convite com botão "Aceitar convite e criar
  senha" + link de reserva. Exceções internas: padrões de correção
  de avisos antigos, chaves de navegação e token interno salvo.
  Teste trava a varredura de strings visíveis.
- Relatório: docs/cliente-ortografia-relatorio.md. Aguardando
  aprovação e reteste no aparelho; sem push/deploy/migration.

## Auditoria UX comercial — etapa 2 estrutura/responsividade (2026-12-16, v0.26.0)
- Diagnóstico aprovado por ele 22:16 -03. Transições fantasma:
  skeleton com fundo opaco nos tokens sem título duplicado, loading
  por área (Master/entrada/cliente/auth/convite/acompanhamento),
  not-found pt-BR próprio, folha sem fade de opacidade.
- Casca única de diálogo (ui/dialog.tsx): portal, foco preso,
  Escape, retorno de foco, escala z-70 folhas / z-80 alerta global /
  z-90 anti-distração acima da barra z-40; Cancelar foca o seguro.
  Diálogos do cliente (OrderCart/OrderTracking) ficam para etapa 3.
- Contraste P0/P1 AA medido e travado: título público no escuro,
  QR cartão branco inteiro, aba ativa Pedidos nos tokens, gráfico
  Financeiro (token chart-alt claro #b45309), CTA de entrada sem
  override brand-600.
- Becos fechados: suspended com próximo passo sem contato
  inventado, reset sem spinner infinito, esqueci-senha do cliente,
  login do cardápio preserva mesa/QR com next validado, erro do
  acompanhamento com tentar/voltar, Master confirma destrutivo.
- Larguras: cardápio até 1152px/grade 4 no xl, Manager 1280 no xl,
  Cozinha 2 colunas md/lg e 3 no xl. Etapa 3 (preto/branco x verde,
  home planos, jargão) não antecipada.
- Relatório: docs/auditoria-etapa2-relatorio.md. Aguardando
  aprovação e reteste no aparelho; sem push/deploy/migration.

## Auditoria UX comercial — etapa 3 polimento final (2026-12-16, v0.27.0)
- Liberada por ele 22:43 -03. Preto/branco x verde: tokens
  --kg-active-bg/fg (preto no claro 16,53:1, branco no escuro
  16,66:1) em ativo/navegação/abas/filtros/períodos; verde só na
  ação primária, status pronto/disponível e marca; brand-* fixo
  fora do painel (exceções: cardápio do restaurante, QR/cupom de
  impressão, placeholder de foto).
- Home que vende: planos Start R$49/Grow R$99/Pro R$199 com limites
  de lançamento marcados honestamente (só limites com portão real:
  modelos, mesas QR, domínios, produtos), demonstração, painel e
  equipe explicados, lead público gravando na tabela leads existente
  via service_role (honeypot + limite de tentativas, sucesso só após
  insert confirmado). Sem pagamento online/assinatura automática —
  dito na home; Fase 8 segue decisão dele.
- Jargão fora das telas (migration/SQL/bucket/webhook/Asaas/Brevo/
  Supabase/Fase N/status e cargo em inglês viraram linguagem de
  restaurante pt-BR); chaves internas intactas.
- Cliente: casca única de diálogo em produto/carrinho/checkout/
  cancelar com foco seguro, checkout/acompanhamento nos tokens e
  marca do restaurante na ação primária (contraste recalculado por
  tema), confirmações para remover item/apagar dados salvos, erro
  de acompanhamento com tentar de novo.
- Formulários: mostrar/ocultar senha acessível nas 7 portas, erro
  config em linguagem clara, aria-invalid ligado à mensagem.
- Detalhes: border-strong/input >=3:1 nos dois temas, Resultado
  duplicado fora, rótulo único de marcar lidos, folha Mais enxuta,
  texto mínimo 12px no painel, erro != vazio em Avisos/Suporte/
  Assinatura, sucesso no Suporte, PWA/offline nos tokens (SW v4).
- Relatório: docs/auditoria-etapa3-relatorio.md. Aguardando
  aprovação e reteste no aparelho; sem push/deploy/migration.

## Referências Visuais — etapa 3 KDS cozinha (2026-12-17, v0.30.0)
- Construída localmente, sem push/deploy/migration nova (usa a 0022
  já aplicada). Aguardando aprovação e reteste no aparelho.
- Cozinha: miniatura leve da foto real por item (aprovada preferida;
  oculta do cliente serve de referência interna; sem foto =
  placeholder digno, nunca foto falsa), selo "N etapas", adicionais
  escolhidos em selos de destaque no card.
- Modo Montagem: toque na miniatura abre ficha (foto grande,
  "Neste pedido, incluir:", observação do cliente,
  ingredientes/descrição, montagem numerada da Etapa 2); sem
  montagem = estado honesto. Diálogo na casca única, volta sem
  perder posição. Foto/montagem são apoio: leitura tolerante a
  falha, operação/polling/alerta/permissões intactos.
- Relatório: docs/cardapio-visual-etapa3-relatorio.md.

## Referências Visuais — etapa 4 garçom/conferência (2026-12-17, v0.31.0)
- Construída localmente, sem push/deploy/migration nova (usa a 0022).
  Decisão dele: foto da mesa/área direto no card do garçom, toque
  amplia. Aguardando aprovação e reteste no aparelho.
- Garçom: foto do local (mesa > área) + área em destaque em todos os
  cards, itens com miniaturas e adicionais em selo; alerta de
  atribuição com foto e itens resumidos, som/vibração/aceite intactos.
- Entregador: miniaturas de conferência no balcão; retirada pronta em
  Pedidos com faixa compacta; Pedidos (dono/atendente) com seção
  "Conferência visual" só dentro do detalhe, lista sem poluição.
- Base pura order-visual + leitura tolerante a falha: foto é apoio,
  nunca trava operação, nunca foto falsa.
- Relatório: docs/cardapio-visual-etapa4-relatorio.md.

## Pacote venda + segurança barata (2026-12-17, v0.32.0)
- Construído localmente, sem push/deploy/migration e sem criar conta
  externa. Base: docs/ferramentas-apis-gratuitas-2026-12-17.md.
  Tudo opcional por env: sem chave, comportamento atual, nada fingido.
- SEO: sitemap dinâmico (home + cardápios publicados, tolerante a
  falha, nunca token), robots bloqueando áreas privadas, JSON-LD
  Restaurant/Menu só com dado real (sem rating/telefone inventado),
  OG/canonical por restaurante, verificação Search Console por env.
- Cal.com: botão demo 15 min na home só com NEXT_PUBLIC_CAL_URL
  válida (https cal.com/subdomínio).
- PostHog sem SDK, só com chave: home_viewed/lead_submitted (só
  plano) e erros sanitizados sem token/PII; sem autocapture/replay.
- Turnstile opcional (site key + secret juntas): verificação da app
  no servidor em lead/login/cadastro/convite/forgot; NÃO ligar
  captcha nativo do Supabase junto (token de uso único). Forgot virou
  rota server-side com resposta genérica.
- Rate limit em memória por isolate (barreira básica): login 20,
  cadastro 10, forgot 5, lead 8, pedidos 60 por IP/10min (NAT).
- Repo: dependabot + gitleaks + SECURITY.md. Guia dos toques dele:
  docs/pacote-venda-seguranca-guia.md. Relatório:
  docs/pacote-venda-seguranca-relatorio.md.

## P2 — Contas a pagar/receber + Fluxo de caixa 30 dias (2026-12-17, v0.35.0)
- Construído localmente, sem push/deploy. Migration
  `0025_contas_fluxo30d.sql` criada mas NÃO aplicada (aplicar ANTES
  do deploy — o código lê due_date/paid_at).
- Semântica: paid_at null = previsto/aberto; preenchido = realizado;
  due_date = vencimento (padrão = data do lançamento). Backfill da
  0025 marca o histórico como realizado (due_date = entry_date,
  paid_at = entry_date ao meio-dia UTC) para nenhum total mudar;
  backfill só na criação da coluna (reaplicar não toca previsto novo).
- Realizado (cards existentes) só soma pagos/recebidos; previsto
  nunca entra. Legado sem paid_at conta como realizado no código.
- Seção "Fluxo dos próximos 30 dias": previsto a receber/pagar na
  janela (vencidos abertos + hoje..hoje+30), saldo previsto do
  período, lista ordenada por vencimento com selo "Vencido" e saldo
  projetado por item. Definição na tela: saldo projetado = saldo
  realizado atual (pedidos concluídos + lançamentos pagos, todo o
  histórico) + previstos até cada vencimento.
- Formulário: checkbox "Já foi pago/recebido" marcado por padrão
  (preserva o comportamento atual); desmarcado = previsto. Campo
  Vencimento editável. CSV de lançamentos ganha Vencimento/Situação.
- Recorrência (conta mensal automática) NÃO entrou: próximo passo,
  sprint próprio. Relatório: docs/p2-contas-fluxo30d-relatorio.md.
  Aguardando aprovação, aplicação da 0025 e reteste no aparelho.
