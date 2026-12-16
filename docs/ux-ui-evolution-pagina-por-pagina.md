# UX/UI Evolution Engine — Redesign página por página (KataGrowth v0.15.0)

- Data: 2026-12-16
- Projeto / versão: KataGrowth, de 0.14.0 (no ar) para 0.15.0 (local, aguardando aprovação)
- Autorização: pedido do Dayvidson em 2026-12-16 05:32 -03 — "Utilize a skill de UX/UI e refaça o design página por página, aba por aba, função por função, quero uma estética e layout único pra cada uma."
- Skill: `~/workspace/custom-skills/ux-ui-evolution-engine/SKILL.md` (auditoria → direção → implementação segura → testes → relatório)

## 1. Auditoria do estado anterior (v0.14.0)

Evidência: 41 rotas mapeadas; todas as telas do Manager/Master compartilhavam o mesmo
cabeçalho (`kg-title` + subtítulo) e o mesmo card (`kg-card`), mudando só o conteúdo.
Os 4 templates do cardápio já eram distintos, mas com distância visual pequena.
Textos sem acento em rótulos compartilhados. Nenhuma falha funcional encontrada.

| Dimensão | Antes (0-10) | Evidência |
|---|---|---|
| Identidade visual | 7 | Marca coerente, mas telas indistinguíveis de relance |
| Hierarquia visual | 7 | Boa, porém igual em todo contexto |
| Usabilidade | 8 | Fluxos provados ao vivo pelo dono |
| Navegação | 8 | Sidebar/bottom bar do retrabalho anterior |
| Responsividade | 8 | Phone-first, alvos ≥44px |
| Acessibilidade | 7 | Foco visível, contraste ok; cozinha clara demais p/ TV |
| Performance | 8 | Sem peso novo relevante |
| Consistência | 9 | Sistema único — até demais, virou uniformidade |
| Qualidade funcional | 9 | 213 testes, operação provada |
| Maturidade do design system | 7 | Tokens e componentes, sem camada de identidade |
| **Média** | **7,8** | |

Achados: **P0** nenhum. **P1** nenhum funcional. **P2** uniformidade visual entre
contextos diferentes (cozinha igual ao financeiro; garçom igual ao dono); cozinha
sem tratamento de painel TV; templates do cliente próximos demais. **P3** acentos
faltando em rótulos; estados vazios genéricos.

## 2. Direção: identidade própria por página, sistema comum por baixo

Novo componente `IdentityHeader` + classes `kg-id-*`/`kg-page-*`
(`src/components/ui/page-identity.tsx`, `src/app/globals.css`): cada tela tem
conceito, acento, padrão de fundo, ícone, densidade e tratamento de card próprios,
dentro dos mesmos tokens (creme/tinta/verde KataGrowth). Único sem ser aleatório:
quem aprende uma tela reconhece a família em todas, mas sabe onde está de relance.

| Página/aba/função | Identidade | Conceito e layout próprio |
|---|---|---|
| Dashboard | command (verde) | Centro de comando: métricas-tile com uso do plano, tile escuro de pedidos novos |
| Pedidos | queue (âmbar) | Fila operacional densa, faixa lateral por status, destino em pílula |
| Cozinha | tv (âmbar/escuro) | Painel TV escuro alto contraste, itens enormes, urgência por tempo |
| Garçom | action (rosa) | Ação rápida: MESA gigante, alvos ≥56-64px |
| Entregas | route (azul) | Rota: endereço enorme em caixa de rota, referência junto |
| Financeiro | bank (teal) | Clareza bancária: resultado protagonista, gráfico largo, tabulares |
| Equipe | people (violeta) | Pessoas: avatar de iniciais, selos de função/status, escala em pílulas |
| Cardápio (gestão) | catalog (laranja) | Catálogo visual em grade, preço em destaque |
| Adicionais | extras (rosa) | Combinações: ícone +, opções com preço em pílula |
| Identidade | studio (roxo) | Estúdio de marca: prévia da marca protagonista, swatches |
| QR Codes | print (ardósia) | Grade imprimível com moldura de recorte tracejada |
| Domínios | technical (azul) | Status técnico: mono, selos de verificação, link ativo escuro |
| Configurações | settings (cinza) | Ajustes agrupados em blocos, interruptores destacados |
| Assinatura | plan (âmbar) | Plano protagonista em degradê, limites e eventos em linha do tempo |
| Suporte | chat (ciano) | Conversa: chamados como balões de chat |
| Estatísticas | analysis (índigo) | Análise: KPIs e barras proporcionais |
| Avisos | inbox (rosa) | Caixa de entrada: não lidos com barra/ponto, lidos esmaecidos |
| Master (todas) | platform (verde-escuro) | Controle denso: mono em IDs, selos, MRR em card escuro |
| Início | vitrine escura | Hero da plataforma com modos reais e como funciona |
| Login dono/equipe | porta escura lateral | Painel de marca + formulário |
| Cadastro equipe | lavanda/violeta | 3 passos do primeiro acesso |
| Suspenso | âmbar contido | Pausa explicada, nenhum dado apagado |
| Master login | escuro/dourado | Acesso restrito, grade técnica, escudo |
| Recuperar senha | azul-céu | Passo 1 de 2 / 2 de 2, conferência visual da senha |
| Convite | crachá escuro | Função + restaurante em destaque, validade 7 dias |
| Cliente login/cadastro | laranja quente | Benefícios reais + convidado sempre visível |
| Cardápio Minimal | editorial | Branco, categorias numeradas, divisores finos |
| Cardápio Premium | escuro sofisticado | Quase-preto, creme, filetes dourados |
| Cardápio Fast Food | vibrante denso | Listras, faixa inclinada, sombra dura, selo girado |
| Cardápio Natural | orgânico | Areia, cantos-folha assimétricos, sombra esverdeada |
| Carrinho/checkout | confiança | Etapas numeradas, recibo tracejado, rodapé fixo com total |
| Acompanhamento | progresso | Hero de status, linha de progresso, avaliação âmbar |

## 3. O que foi preservado

Todas as funções, permissões no servidor, alerta global, pedidos
mesa/delivery/retirada com preço do banco, convite, Google, e-mail Brevo,
operação por função, cancelamento dos dois lados, avaliação, financeiro só de
concluídos. Nenhuma regra reescrita; nenhuma migration; sem dado fictício;
sem foto gerada como real (catálogo sem foto usa inicial, não imagem fingida).

## 4. Pontuações depois (estimadas, a confirmar no teste visual dele)

Identidade 9 · Hierarquia 9 · Usabilidade 8 · Navegação 8 · Responsividade 8 ·
Acessibilidade 8 · Performance 8 · Consistência 8 (equilíbrio novo) ·
Qualidade funcional 9 · Design system 9. **Média estimada 8,4.**
Não afirmamos teste visual que não fizemos: contraste no sol, TV real da
cozinha e notebook pequeno dependem do olhar do Dayvidson.

## 5. Testes executados

- typecheck limpo; build limpo.
- `test:isolation`: **213 passaram, 3 pulados** (10 expectativas estáticas
  atualizadas para o novo visual/acentos, justificadas nos testes).
- Adaptador Cloudflare em cópia `scratch-ux2`: **exit 0**, cópia apagada.
- Smoke local: /, logins, cadastro, convite inválido, recuperar senha e
  cardápio 200; Manager/Pedidos 307 sem sessão.

## 6. Riscos e pendências

- Premium escuro: preço usa `color-mix` para clarear a cor do restaurante;
  conferir com cores extremas de restaurantes reais.
- Toggles de som têm texto escuro fixo; na Cozinha vão em caixa clara.
- Rótulos compartilhados acentuados nesta entrega; varredura completa de
  acentos em comentários/strings internas fica como P3 contínuo.

## 7. Roteiro de teste visual (página por página)

Celular: cardápio nos 4 templates (trocar em Identidade), checkout,
acompanhamento, Garçom, Entregas, Avisos, login, convite.
PC: Dashboard, Pedidos, Cozinha (afastar da tela), Financeiro, Equipe,
Catálogo, Identidade, QR, Domínios, Configurações, Assinatura, Suporte,
Estatísticas, Master. Em cada uma: dá pra saber onde está de relance?
O próximo passo está óbvio? Algo ficou feio, apertado ou ilegível?
