-- ALEGN shared marketplace moderation workflow.
-- Jobs and Foods keep their existing dedicated workflows; Hotels also supports the existing room_listings table.
create table if not exists public.marketplace_listings (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 category text not null check(category in ('Devices','Jobs','Foods','Hotels','Fashion','Rent','Groceries')),
 title text not null,
 description text not null default '',
 payload jsonb not null default '{}'::jsonb,
 status text not null default 'pending' check(status in ('pending','approved','rejected','hidden')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.marketplace_listings
 add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
 add column if not exists reviewed_at timestamptz,
 add column if not exists review_note text;
create index if not exists marketplace_listings_review_queue_idx on public.marketplace_listings(category,status,created_at desc);
alter table public.marketplace_listings enable row level security;
revoke all on public.marketplace_listings from anon,authenticated;
-- Private server APIs verify the user's Supabase session. The service-role key is never exposed to browsers.
