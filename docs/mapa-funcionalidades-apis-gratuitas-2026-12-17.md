# Mapa de funcionalidades e APIs gratuitas — KataGrowth (2026-12-17)

Síntese de 4 frentes: auditoria do código (Engineering + UX/UI engines), dashboards/financeiro, mapas/imagens, integrações. Regra: número sem fonte = não verificado. Nada construído; aguardando gate do Dayvidson.

## Diagnóstico honesto (código v0.32.0)
- Dashboard é a tela mais útil; Financeiro tem base boa (margem honesta).
- **Estatísticas é tela morta**: conta categorias/produtos/imagens — nenhuma decisão.
- **Truncamento silencioso**: Financeiro 40 dias/2.000 pedidos; Dashboard 5.000 pedidos até no "ano". Restaurante movimentado vê faturamento menor que o real, sem aviso. Agregação em código, não SQL.
- Sem custo por produto/estoque → CMV e margem por prato impossíveis.
- Pagamento registrado mas nunca analisado (sem quebra Pix/dinheiro/cartão, sem fechamento de caixa).
- Delivery taxa fixa única, endereço texto livre, zero mapa/geocoding; entregador sem rota.
- Imagens sem compressão: foto de 4 MB vai inteira ao cardápio.
- Financeiro sem vencimento/recorrência/contas a pagar-receber/DRE/fluxo projetado.
- Zero exportação CSV/XLSX/PDF. Sem comparação de período. Tempo de preparo/entrega gravado e nunca lido. Cliente invisível (sem recorrência). Sem cupom/fidelidade. FOOD STUDIO sem tela. `domain_events` quase nunca escrito (seção nasce vazia).

## Ferramentas gratuitas verificadas (resumo)
- Gráficos: Recharts (MIT) padrão + TanStack Table; ECharts só heatmap hora×dia. Tremor = referência visual, não dependência (Vercel, Tailwind 4).
- BI embutido gratuito multi-tenant: não existe viável. Dashboard próprio sobre agregação SQL.
- Exportação: CSV já; ExcelJS .xlsx; SheetJS importar planilha; @react-pdf/renderer relatório/DRE PDF.
- BrasilAPI/BCB: feriados, IPCA/Selic sem chave (cachear; sem SLA).
- Conciliação: Open Finance/Pluggy (R$2.500/mês) fora; caminho grátis = importar OFX/CSV + sugestão; Pix real via Asaas Fase 8.
- Previsão: modelo próprio (dia da semana × tendência × feriado × clima) + simple-statistics, incerteza explícita.
- Mapas: MapLibre + OpenFreeMap (sem chave/quota, atribuição; sem SLA, estilo trocável). Tiles OSM oficiais = risco p/ SaaS pago.
- Geo: Geoapify 3.000 créditos/dia grátis c/ cache forte; ORS rotas 2.000/dia, isócrona 500/dia; Turf.js zonas/raio sem API. Nominatim/OSRM demo inviáveis em produção.
- Imagens: compressão no upload (canvas WebP) + Cloudflare Images free 5.000 transformações/mês. Unsplash só com selo "imagem ilustrativa" (50 req/h demo). Pexels chaves pausadas. remove.bg encerrou 01/12/2026; @imgly é AGPL — adiar remoção de fundo.
- WhatsApp oficial Meta BR: utilidade R$0,035/msg, 1.000 serviço grátis/mês. Não oficial = banimento; nunca no número do cliente.
- Google Business Profile API: grátis, exige perfil 60+ dias + aprovação — começar cedo. Reviews no painel = argumento de venda.
- iFood: sandbox grátis, produção exige homologação loja a loja — maior diferencial futuro, começar sem prometer.
- Fiscal NFC-e: sem emissor grátis SEFAZ; Notaas afirma 20 notas/mês free (verificar); Focus ~R$62,90/mês. Só fase paga c/ contador.
- IA: Groq free 1.000 req/dia p/ descrição de prato c/ cache; nunca dado pessoal em free tier.
- Cupom/fidelidade: construir próprio no Supabase (motores prontos são enterprise).
- Backup: Supabase Free sem backup; GitHub Actions pg_dump semanal → R2 10 GB grátis + restore testado. Antes do 1º pagante.
- PostHog flags/experiments já inclusos no free — usar p/ rollout por plano.
- VLibras grátis; status page UptimeRobot básica grátis.

## Ordem recomendada (impacto × esforço)
P0 confiança: agregação SQL sem truncamento; fechamento de caixa por pagamento + exportação.
P1 dinheiro: custo/ficha técnica → margem por prato/CMV; Estatísticas inteligente (pico, tempos, avaliação, comparação); contas a pagar/receber + fluxo 30d; delivery por zona/mapa.
P2 crescimento: CRM leve + cupom; estoque c/ baixa; compressão de imagem.
P3: FOOD STUDIO real ou tirar promessa; unificar telas; performance equipe.
Paralelo sem código: backup+restore; processo Google reviews; sandbox iFood.
