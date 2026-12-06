# Seed - DAYVI FOOD

Aplicar APOS as migracoes, no projeto Supabase (ver docs/fase-2-relatorio-abertura.md):

```bash
supabase db push        # ou aplique as migracoes pelo SQL Editor, em ordem
psql "$DATABASE_URL" -f supabase/seed/001_plans_templates.sql
```

Conteudo: apenas os 3 planos (D2) e os 4 templates (Fase 1, secao 9).
Nada de restaurantes, produtos, vendas ou clientes ficticios.
