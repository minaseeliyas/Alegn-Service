-- ALEGN Food QR table ordering extension.
-- Run this once in Supabase SQL Editor after supabase/food-marketplace.sql.
create table if not exists public.food_tables (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.food_restaurants(id) on delete cascade,
 table_number text not null,
 qr_token uuid not null default gen_random_uuid() unique,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(restaurant_id,table_number)
);
alter table public.food_orders add column if not exists table_id uuid references public.food_tables(id) on delete set null;
alter table public.food_orders add column if not exists table_number text;
alter table public.food_orders add column if not exists order_channel text not null default 'Online';
create index if not exists food_tables_restaurant_idx on public.food_tables(restaurant_id,created_at);
create index if not exists food_orders_table_idx on public.food_orders(table_id,created_at desc);
alter table public.food_tables enable row level security;
revoke all on public.food_tables from anon,authenticated;
