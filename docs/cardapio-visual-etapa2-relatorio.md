# KataGrowth — Cardápio Visual, Etapa 2: Cadastro Visual (v0.29.0)

Data: 2026-12-17 · Estado: **construído localmente, sem push, sem deploy e sem
migration aplicada**. Aguardando aprovação do Dayvidson. Nada aqui está
aprovado até ele testar no aparelho.

Ordem de publicação (igual às sprints anteriores):

1. Aplicar `supabase/migrations/0022_cadastro_visual.sql` inteira no SQL
   Editor do Supabase (projeto katagrowth-food) — deve terminar em Success.
2. Só depois, push + deploy da v0.29.0.

## 1. Implementado localmente

### Produto — foto do prato (confirmado e melhorado)

- O upload já existia (bucket público `product-images`, pasta
  `{tenant}/{product}/...`, limite 5 MB por arquivo dentro do
  `bodySizeLimit` de 6mb), mas só na tela de edição — e a foto nascia
  `approved=false` "aguardando aprovação (Studio)", sem nenhuma tela de
  aprovação: **a foto nunca aparecia para o cliente**. Corrigido:
  - Foto opcional **também no formulário de criação** do produto.
  - Foto enviada pelo dono/gerente **entra no cardápio público na hora**.
  - Cada foto é editável: **Ocultar / Mostrar no cardápio** e **Remover**
    (regra: tudo que se cria é editável/removível). Fotos antigas que
    estavam presas como "aguardando" aparecem como "Oculta do cardápio" —
    um toque em "Mostrar no cardápio" publica. Nenhuma foi publicada
    automaticamente por migration.
  - Lista do catálogo (`/manager/catalog`) mostra a **miniatura real** do
    prato (antes era sempre o placeholder de inicial), selo "Foto oculta"
    quando aplicável e selo "Montagem: N etapas".

### Produto — montagem passo a passo

- Editor de etapas **no formulário de criação e no de edição**: título
  curto (ex.: "1º base", "2º proteína", "3º molhos", "4º finalização") +
  instrução curta opcional (molhos, acompanhamentos), **subir/descer**,
  **remover**, adicionar (máx. 20 etapas; título até 80 caracteres,
  instrução até 300). Linha vazia é ignorada; instrução sem título gera
  erro nomeado, nunca descarte silencioso.
- Prévia "Montagem do prato" no detalhe do produto: foto + etapas
  numeradas, no espírito do infográfico de receita.
- A montagem é **interna (cozinha)** e não aparece para o cliente. Fica em
  `product_assembly_steps` ordenada por `sort_order` (= posição), pronta
  para a Etapa 3 (KDS) ler na ordem de preparo.
- Proteção: se a montagem não carregar na tela de edição, o editor não
  aparece e salvar o produto **não apaga** as etapas cadastradas.

### Mesas e áreas de serviço (`/manager/qr`)

- Nova seção **Áreas de serviço** antes das mesas: criar/editar/remover
  área (nome único por restaurante, ordem de exibição) com **foto real do
  local** (enviar/trocar/remover). Ex.: Salão Interno, Varanda, Deck,
  Área VIP.
- Mesa pode pertencer a uma área (**opcional** — mesas existentes não
  mudam; "Sem área" continua válido) e ter **foto própria do local**
  (na criação ou depois, no cartão da mesa; enviar/trocar/remover).
- Cartão da mesa mostra **miniatura** (foto da mesa; sem ela, foto da
  área; sem nenhuma, bloco "Mesa N") e selo com o nome da área. Área
  mostra quantas/quais mesas tem.
- **Excluir área não apaga mesa nenhuma**: as mesas dela voltam para
  "Sem área".
- QR geral continua no fim da página (Etapa 1 preservada); QR por mesa,
  token e URL inalterados.

### Cliente (cardápio público)

- Decisão documentada: na **faixa fixa "Mesa N — pedido para esta mesa"**
  (menu, carrinho e checkout), quando a mesa do QR tem foto/área
  cadastrada, aparecem **miniatura redonda do local (28px)** e **selo com
  o nome da área**. Sem foto/área, a faixa fica exatamente como antes —
  nada de poluir a tela de quem só quer pedir.
- Na **escolha manual de mesa** do checkout, a opção mostra
  "Mesa N — Rótulo" ou, sem rótulo, "Mesa N — Nome da área".
- Carrinho, pedidos, cozinha, garçom/entregador e validação do token do
  QR não foram tocados.

### Upload e miniaturas

- Mesmo bucket público `product-images` (já existe e já é público; bucket
  novo exigiria passo manual no painel sem ganho). Pastas novas:
  `{tenant}/venue/areas/{id}/...` e `{tenant}/venue/tables/{id}/...`.
  Foto de área/mesa não conta no limite `max_images` (que conta linhas de
  `product_images`), igual a logo/banner.
- Validação compartilhada: JPG/PNG/WebP até 5 MB, mensagens sem jargão.
- Miniaturas leves no celular: tamanhos contidos via CSS (`h-24`/`h-28`,
  `object-cover`, `loading="lazy"`), sem serviço pago de imagem.

## 2. Migration 0022 — pendente de aplicação (só arquivo local)

Arquivo: `supabase/migrations/0022_cadastro_visual.sql` — idempotente
(`if not exists`, `drop policy/trigger if exists` + create), no padrão das
anteriores. O que faz:

| Objeto | O quê |
|---|---|
| `product_assembly_steps` | Tabela nova: `tenant_id`, `product_id` (FK cascade), `title` (1–80), `instruction` (≤300, opcional), `sort_order`, `deleted_at`, timestamps + trigger `set_updated_at`. Índices por tenant e por produto/ordem. |
| `service_areas` | Tabela nova: `tenant_id`, `name` (1–60), `photo_path` (opcional), `sort_order`, `deleted_at`, timestamps + trigger. Nome único por restaurante entre áreas ativas (índice parcial, sem caixa). |
| `tables.area_id` | Coluna nova, FK para `service_areas` com `on delete set null`, **opcional** (mesas existentes ficam sem área). |
| `tables.photo_path` | Coluna nova opcional (foto própria da mesa). |
| `public_menu_tables` | Visão recriada com colunas novas **no fim**: `area_name`, `photo_path`, `area_photo_path` (join com área ativa do mesmo tenant), `security_invoker = true`. |

Grants e por quê:

- `product_assembly_steps`: `authenticated` CRUD + `service_role` CRUD
  (RLS forçado, policies de tenant/admin/service_role no padrão da 0008).
  **Sem grant `anon`** — montagem é receita interna da cozinha; o cliente
  não vê. O `service_role` prepara a leitura do KDS na Etapa 3.
- `service_areas`: `authenticated` CRUD + `service_role` CRUD + **`anon`
  somente SELECT**, com policy restrita a área não removida de tenant
  ativo (mesmo padrão de `tables_menu_anon_read`, 0020). Motivo: nome e
  foto da área aparecem no fluxo público do cliente (faixa da mesa e
  escolha manual). Nenhuma escrita anônima.
- `tables`: nenhum grant novo (colunas novas herdam os grants de
  0015/0020). `public_menu_tables`: `grant select` para
  `anon, authenticated` repetido (idempotente).
- Nenhum dado existente é apagado ou alterado; rodar duas vezes é no-op.

Tolerância antes da 0022 (embora a ordem oficial seja aplicar antes do
deploy): cardápio público cai para as colunas antigas de mesa (faixa sem
miniatura), lista de mesas/QR abre sem área/foto com aviso, catálogo abre
sem selo de etapas. Criar área/montagem/foto de mesa exige a migration.

## 3. Como ele testa (depois de aplicar a 0022 + deploy)

1. **Áreas**: Manager → QR Codes e mesas → criar área "Varanda" com uma
   foto real do local; criar "Salão Interno" sem foto. Editar o nome de
   uma, trocar a foto, remover a foto.
2. **Mesas existentes** (Cantina Teste: Mesa 1 Entrada do Restaurante,
   Mesa 2 Varanda, Mesa 3 Centro): ligar a Mesa 2 à área Varanda e salvar;
   conferir miniatura + selo "Varanda" no cartão. Mesa 1 e 3 seguem "Sem
   área" até ele ligar. Enviar foto própria numa mesa e remover.
3. **Excluir área de teste** (criar uma descartável, ligar uma mesa,
   excluir): a mesa continua existindo, "Sem área", QR intacto.
4. **Cliente na mesa**: abrir o QR/link da Mesa 2 — faixa fixa mostra
   miniatura + "Mesa 2 — pedido para esta mesa" + selo "Varanda" no menu,
   no carrinho e no checkout. Fazer um pedido de teste e conferir que
   chega em Pedidos/cozinha como antes.
5. **Escolha manual**: abrir o cardápio sem QR, montar carrinho, checkout
   "Na mesa" — opção "Mesa 2 — Varanda" (ou o rótulo, se houver).
6. **Produto novo com foto + montagem**: Cardápio → Novo produto com foto
   do prato e 4 etapas (base/proteína/molhos/finalização), reordenar uma
   com subir/descer, remover uma, salvar. Conferir: miniatura e selo
   "Montagem: N etapas" na lista; foto visível no cardápio público.
7. **Editar produto existente**: abrir um produto, cadastrar/ajustar a
   montagem, salvar, reabrir — ordem e textos preservados. Prévia
   "Montagem do prato" numerada ao lado da foto.
8. **Foto antiga presa**: produto com foto "Oculta do cardápio" → tocar
   "Mostrar no cardápio" → conferir no cardápio público; "Ocultar" tira
   de novo sem apagar.
9. **Regressão rápida**: pedido delivery e retirada, cozinha marcando
   pronto, garçom recebendo — nada pode ter mudado.
10. **Tema escuro + celular**: repetir 2, 6 e 7 no tema escuro, leitura
    no sol (contraste AA nos tokens `--kg-*`, alvos ≥ 44px).

## 4. Limites honestos

- **Nada foi aplicado, pushado ou deployado.** Sem a 0022 no banco, as
  telas novas não salvam área/montagem/foto de mesa (o resto segue).
- Salvar a montagem não é transacional: uma falha no meio pode deixar
  parte das etapas salvas (reabrir e salvar de novo corrige; a ordem é
  sempre a da tela). Mesmo padrão das outras telas do Manager.
- Foto de área/mesa/produto é o arquivo original (até 5 MB); a miniatura
  é só CSS. Em conexão fraca, foto grande demora — sem serviço pago de
  redimensionamento nesta etapa.
- Remover foto apaga o vínculo no banco, não o arquivo no bucket (mesmo
  comportamento das fotos de produto hoje).
- A montagem ainda não aparece na cozinha — isso é a Etapa 3 (KDS), que
  vai ler `product_assembly_steps` ordenado.
- Sem limite de plano para áreas/etapas nesta etapa (mesas seguem no
  `max_tables` atual). Se virar portão de plano, é decisão dele.
- Testes locais: 564 passando / 3 skipped (base 541 + 23 novos em
  `tests/isolation/cardapio-visual-etapa2.test.ts`), typecheck e build
  ok. Teste de verdade é o dele, no aparelho, depois de aplicar+deploy.
