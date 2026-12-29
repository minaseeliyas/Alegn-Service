-- ALEGN marketplace listings shared by the public website and web app.
-- Apply once in the Supabase SQL Editor before using /api/marketplace.
create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('Devices','Jobs','Foods','Hotels','Fashion','Rent','Groceries')),
  title text not null,
  description text not null default '',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists marketplace_listings_public_idx
  on public.marketplace_listings(category,status,created_at desc);
create index if not exists marketplace_listings_owner_idx
  on public.marketplace_listings(owner_id,created_at desc);
alter table public.marketplace_listings enable row level security;
