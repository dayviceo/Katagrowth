-- DAYVI FOOD - 0010: alinha colunas do menu (sort_order / is_featured)
-- Diagnostico 2026-12-05 no projeto Supabase "katagrowth-food"
-- (ref qktujtlbbrzovkqmoytv): a 0009 rodou com sucesso, mas a 0007 falhou com
-- ERROR 42703 column c.sort_order does not exist.
-- Causa: no banco ao vivo, public.categories tem `position` (sem sort_order)
-- e public.products tem `image_path` / `is_active` (sem sort_order e sem
-- is_featured). O repo (0005) define categories.sort_order,
-- products.sort_order e products.is_featured, e as visoes de 0007 usam as
-- tres colunas. Esta migracao adiciona as colunas que faltam e copia
-- position -> sort_order, para o Menu ordenar como o repo preve.
-- IDEMPOTENTE e segura: ADD COLUMN IF NOT EXISTS; o UPDATE so roda se a
-- coluna `position` existir (bloco DO com information_schema + SQL
-- dinamico), por isso o ficheiro tambem funciona num banco novo construido
-- a partir do repo, onde `position` nao existe. Rodar duas vezes e no-op
-- (na segunda vez sort_order ja vale position, ou nao ha position para copiar).
-- Nao remove nem renomeia nenhuma coluna; nao altera nenhuma outra tabela;
-- mantem `position`, `image_path` e `is_active` como estao no banco ao vivo.

alter table public.categories add column if not exists sort_order integer not null default 0;
alter table public.products add column if not exists sort_order integer not null default 0;
alter table public.products add column if not exists is_featured boolean not null default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'categories'
      and column_name = 'position'
  ) then
    execute 'update public.categories set sort_order = position where sort_order = 0';
  end if;
end $$;
