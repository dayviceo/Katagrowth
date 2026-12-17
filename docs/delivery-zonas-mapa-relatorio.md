# Delivery por zona + mapa — relatório (v0.36.0, local)

Construído localmente em 2026-12-17. **Sem push/deploy e sem migration
aplicada** — gate do Dayvidson. Origem: `docs/mapa-funcionalidades-apis-gratuitas-2026-12-17.md`.

## O que entrou

1. **Zonas editáveis** (migration `0026_delivery_zonas_mapa.sql`):
   `delivery_zones` por tenant — nome, bairros (lista), raio km opcional,
   taxa, pedido mínimo, tempo estimado, ativa/inativa, ordem; exclusão
   suave (pedido antigo mantém snapshot do nome). CRUD completo em
   Configurações → Zonas de entrega, com mapa dos raios.
   Fallback editável em Configurações → Pedidos: bairro fora das zonas
   usa a **taxa padrão** ou **bloqueia** com mensagem clara. Coordenada
   do restaurante (lat/lng) editável ali também.
2. **Checkout estruturado**: CEP (ViaCEP) preenche rua/bairro/cidade/UF;
   campos rua, número, bairro, complemento, cidade, UF com erro junto
   do campo; rascunho/perfil do aparelho guardam os campos novos
   (antigos continuam válidos). Prévia da zona/taxa/tempo antes de
   confirmar com a mesma regra pura do servidor; **o servidor resolve
   e cobra** — cliente nunca manda taxa. Mínimo efetivo = maior entre
   geral e zona (zona nunca afrouxa o geral).
3. **Mapa**: MapLibre GL + OpenFreeMap (sem chave, atribuição visível,
   estilo por `NEXT_PUBLIC_MAP_STYLE_URL` com padrão liberty). Import
   dinâmico — chunk separado (~788 kB bruto) só carrega onde o mapa
   aparece (Manager com coordenada cadastrada; checkout com
   coordenada do destino). Tile/estilo falhando degrada para mensagem
   honesta, nunca quebra checkout. Geocoding: cache no banco por
   endereço normalizado (`geocode_cache`, por tenant) → BrasilAPI CEP
   v2 → Geoapify **só se `NEXT_PUBLIC_GEOAPIFY_KEY` existir** (sem
   chave funciona sem, declarado na tela). Lat/lng do destino gravados
   no pedido, **só equipe vê** (acompanhamento público zera no servidor).
4. **Entregador**: botões Google Maps/Waze no pedido atribuído
   (coordenada preferida, endereço como reserva) + zona/tempo estimado.
   Painel de pedidos mostra a zona.

## Testes reais

- 13 novos em `tests/isolation/delivery-zonas-mapa.test.ts` (bairro sem
  acento/caixa, raio com/sem coordenada, fallback/bloqueio, ordem,
  taxa/mínimo no `priceCart`, geocoding sem chave e com falha, links,
  schema, RLS/privacidade estáticos).
- Suíte completa: **663 passed / 3 skipped** (51 arquivos).
- Typecheck limpo. Build OK (`/menu/[domain]` 195 kB first load;
  MapLibre fora do first load, chunk lazy).

## Limites honestos

- Raio é distância em **linha reta** (estimativa declarada na tela),
  não distância de rua; isócrona/rota real ficam para depois.
- Coordenada da BrasilAPI é do CEP, não da porta da casa; Geoapify
  (opcional, chave gratuita) refina por endereço completo.
- Sem coordenada do restaurante, zona só de raio não casa (cai no
  fallback) — zona por bairro funciona sem nada disso.
- OpenFreeMap sem SLA: estilo trocável por env sem código; mapa
  falhando não trava pedido.
- Endereço antigo salvo no aparelho (texto livre) não migra sozinho
  para os campos estruturados: cliente confirma rua/número/bairro no
  primeiro checkout novo (ViaCEP ajuda).
- Heatmap de pedidos e desenho de polígono de zona: fora deste sprint.

## Publicação (gate do Dayvidson)

1. Aplicar a **0026 antes do deploy** no SQL Editor (query "0026") —
   o código lê tabelas/colunas novas (leituras têm fallback tolerante,
   mas zona só funciona com a migration).
2. Opcional: criar chave Geoapify gratuita e colar
   `NEXT_PUBLIC_GEOAPIFY_KEY` no Cloudflare Pages + redeploy.
3. Push snapshot + deploy; teste no aparelho: criar zona por bairro,
   checkout mostrando zona/taxa, pedido com zona no painel, botão de
   navegação do entregador, mapa no checkout/Manager.
