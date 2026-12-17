# KataGrowth — Referências Visuais, Etapa 3: KDS Cozinha com Foto + Modo Montagem (v0.30.0)

Data: 2026-12-17 · Estado: **construído localmente, sem push, sem deploy e
sem migration nova** (usa a 0022 já aplicada). Aguardando aprovação do
Dayvidson. Nada aqui está aprovado até ele testar no aparelho.

## 1. Implementado localmente

### Painel da Cozinha com foto

- Cada item do pedido mostra **miniatura leve da foto real do produto**
  (56px no celular, 64px no lg/TV, `loading="lazy"`, recorte contido)
  ao lado de quantidade + nome. Colunas Novos/Preparando/Prontos,
  tempos, fluxo Aceitar → preparando → pronto, som, polling leve e
  alerta seguem exatamente como estavam.
- Foto escolhida: primeira foto ativa do produto, com preferência para
  a aprovada no cardápio; foto oculta do cliente ainda serve de
  referência interna da cozinha. **Sem foto: placeholder digno**
  (inicial do prato), nunca foto falsa nem imagem quebrada.
- Selo discreto "N etapas" na miniatura quando o prato tem montagem
  cadastrada — a equipe sabe de relance onde há ficha.
- **Adicionais escolhidos em destaque no card**: selos grandes
  "+ Bacon", "+ Calabresa" logo abaixo do item, não mais texto
  apagado escondido. Observação do item continua em destaque.

### Modo Montagem / Ficha Técnica

- Toque na miniatura abre a ficha estilo infográfico (casca única de
  diálogo, foco preso/devolvido, Escape/fundo fecham, volta sem
  perder a posição do painel):
  - **Foto grande** do prato (ou placeholder + aviso honesto de que
    falta cadastrar foto).
  - **"Neste pedido, incluir:"** — adicionais escolhidos naquele
    pedido em caixa de destaque, antes da receita.
  - **Observação do cliente** (do item e do pedido) em alerta.
  - **Ingredientes/descrição** cadastrados no produto.
  - **Montagem numerada** na ordem cadastrada na Etapa 2
    (`product_assembly_steps` por `sort_order`), título + instrução.
  - Produto sem montagem: estado honesto dizendo onde cadastrar
    (Cardápio → editar produto), sem inventar receita.

### Robustez

- Foto/montagem são apoio: se a leitura falhar, a cozinha opera igual,
  só sem miniatura/ficha (buscas com `.catch(() => [])`).
- Permissões por papel intactas: a página continua exigindo
  `canAdvanceKitchen`; nenhum dado novo exposto ao cliente
  (montagem segue sem grant anon, como na 0022).
- Claro/escuro nos tokens `--kg-*` (AA), responsivo celular/tablet/TV
  sem rolagem horizontal, alvos de toque ≥ 56px na miniatura.

## 2. Arquivos

- Novo: `src/modules/orders/kitchen-visual.ts` (agrupamento puro
  foto/descrição/etapas por produto).
- Novo: `src/modules/orders/components/KitchenItemVisual.tsx`
  (miniatura + ficha).
- `src/app/(manager)/manager/kitchen/page.tsx`: busca tolerante de
  produtos/fotos/etapas, item com miniatura e adicionais em selo.
- `src/modules/catalog/service.ts`: `listTenantAssemblySteps`.
- Novo teste: `tests/isolation/cardapio-visual-etapa3.test.ts` (7).
- `package.json` 0.30.0; `docs/architecture/decisoes.md` atualizado.

## 3. Testes

- typecheck limpo; build limpo.
- `test:isolation`: **571 passaram, 3 pulados** (base 564 + 7 novos).
  Um teste antigo pegou selo de 11px na miniatura — corrigido para o
  mínimo de 12px do painel antes de fechar.
- Adaptador Cloudflare em cópia `scratch-visual3`: **exit 0**, cópia
  apagada.
- Smoke local: `/`, `/manager/login`, `/menu/cantina-teste` 200;
  `/manager/kitchen` sem sessão 307 para o login.

## 4. Como ele testa (depois de aprovar + deploy)

1. Cadastrar foto + montagem num produto (Etapa 2) e fazer um pedido
   desse prato com adicionais e observação.
2. Cozinha: conferir miniatura no item, selos de adicionais e selo
   "N etapas"; tocar na foto e conferir a ficha completa.
3. Fechar a ficha (botão, fundo, Escape) — o painel não pode pular
   de posição.
4. Pedido de prato sem foto/montagem: placeholder digno e ficha com
   estado honesto.
5. Repetir no tema escuro e, se der, numa tela maior (tablet/TV):
   leitura de longe preservada.
6. Regressão: aceitar → preparando → pronto com som e atribuição
   automática como antes.

## 5. Limites honestos

- Foto é o arquivo original (até 5 MB); miniatura é só CSS com
  `loading="lazy"` — em conexão fraca pode demorar, sem serviço pago
  de redimensionamento nesta etapa.
- A ficha mostra a montagem **atual** do produto, não um retrato da
  época do pedido (mesmo comportamento da foto). Se a receita mudar
  com pedido aberto, a cozinha vê a nova.
- Garçom com foto dos itens/mesa é a Etapa 4 — não antecipada.
