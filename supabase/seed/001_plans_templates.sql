-- DAYVI FOOD - Seed honesto (Fase 1, secao 5)
-- SOMENTE planos e templates. Nenhum restaurante, produto, venda ou
-- cliente ficticio. Precos: D2 (Start R$49, Grow R$99, Pro R$199).
-- Limites: PROPOSTOS para validar (ver src/lib/plans/limits.ts).

insert into public.plans (slug, name, price_cents, limits) values
  ('start', 'Food Start', 4900,
   '{"max_products":30,"max_images":60,"max_categories":10,"max_tables":0,"max_addon_groups":10,"max_members":1,"max_custom_domains":0,"features":{"orders":false,"statistics":false,"all_templates":false,"priority_support":false}}'::jsonb),
  ('grow', 'Food Grow', 9900,
   '{"max_products":100,"max_images":200,"max_categories":25,"max_tables":20,"max_addon_groups":20,"max_members":3,"max_custom_domains":1,"features":{"orders":false,"statistics":true,"all_templates":true,"priority_support":false}}'::jsonb),
  ('pro', 'Food Pro', 19900,
   '{"max_products":500,"max_images":1000,"max_categories":100,"max_tables":100,"max_addon_groups":100,"max_members":10,"max_custom_domains":3,"features":{"orders":true,"statistics":true,"all_templates":true,"priority_support":true}}'::jsonb)
on conflict (slug) do update set
  name = excluded.name, price_cents = excluded.price_cents, limits = excluded.limits;

insert into public.templates (slug, name, base_config) values
  ('minimal', 'Minimal', '{"description":"Limpo, tipografia grande, foco no produto."}'::jsonb),
  ('premium', 'Premium', '{"description":"Elegante, espacamento generoso, destaque para fotos."}'::jsonb),
  ('fast_food', 'Fast Food', '{"description":"Direto, cores fortes, pedido rapido em destaque."}'::jsonb),
  ('natural', 'Natural', '{"description":"Organico, tons terrosos, foco em ingredientes."}'::jsonb)
on conflict (slug) do update set name = excluded.name, base_config = excluded.base_config;
