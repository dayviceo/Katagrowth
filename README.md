# DAYVI FOOD

SaaS multi-tenant para restaurantes: DAYVI MASTER, FOOD MANAGER e FOOD MENU
num unico nucleo Next.js + TypeScript + Supabase.

## Status

**Fase 3 — DAYVI MASTER (operador da plataforma).** Banco ao vivo
katagrowth-food com 28 tabelas + 3 visoes e RLS aplicado; login Master
(platform_admin) e telas de dashboard, leads, clientes, assinaturas,
templates e dominios. Nenhum deploy foi feito, nenhuma integracao
(Asaas/Make) esta ligada. Ver `docs/fase-3-relatorio-abertura.md`.

## Decisoes (D1-D4)

- **D1:** Cloudflare Pages/Workers primeiro; fallback Vercel Pro. Hobby proibido.
- **D2:** Start R$49 / Grow R$99 / Pro R$199 por mes (limites propostos, a validar).
- **D3:** Sem trial; 5 dias de tolerancia + 10 de grace.
- **D4:** Dominio oficial `katagrowth.com.br`.

## Desenvolvimento local

```bash
cp .env.example .env   # preencher APOS criar o projeto Supabase (ainda nao existe)
npm install
npm run dev            # http://localhost:3000
npm run typecheck
npm run build
npm run test:isolation # suite local; live.test.ts fica skipped sem Supabase
```

## Estrutura

- `src/app/` — rotas: `(master)/master`, `(manager)/manager`, `menu/[domain]`, webhooks (501 ate as Fases 8/10)
- `src/modules/` — tenancy, billing, catalog, branding, orders, studio, support, analytics
- `src/lib/` — supabase (client/server), auth, plans, events, tenancy
- `src/components/ui/` — componentes reutilizaveis
- `supabase/migrations/` — 0001-0008 (SQL versionado)
- `supabase/policies/` — documentacao RLS
- `supabase/seed/` — apenas planos + templates
- `tests/isolation/` — suite de isolamento (local + ao vivo)
- `docs/` — relatorio da Fase 2, decisoes, integracoes

## Regras

- Todo dado privado tem `tenant_id`; RLS forcado em todas as tabelas privadas.
- Pagamento so existe apos webhook validado (Fase 8). Retorno de checkout nao confirma nada.
- Seed honesto: so planos e templates. Nenhum dado ficticio como real.
