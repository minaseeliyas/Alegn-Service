-- ALEGN mobile marketplace foundation.
-- Run this migration in the existing Supabase project SQL Editor before launching the app.

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  price numeric(14,2),
  currency text not null default 'ETB',
  category text not null,
  city text,
  image_url text,
  status text not null default 'pending' check (status in ('pending','published','rejected','sold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listings_public_feed_idx on public.listings(status, created_at desc);
create index if not exists listings_seller_idx on public.listings(seller_id, created_at desc);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists favorites_listing_idx on public.favorites(listing_id);

alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.profiles enable row level security;
alter table public.applications enable row level security;

drop policy if exists "Public reads published listings" on public.listings;
create policy "Public reads published listings" on public.listings
  for select using (status = 'published' or auth.uid() = seller_id);
drop policy if exists "Signed-in sellers submit listings for review" on public.listings;
create policy "Signed-in sellers submit listings for review" on public.listings
  for insert to authenticated with check (auth.uid() = seller_id and status = 'pending');
drop policy if exists "Sellers update own pending listings" on public.listings;
create policy "Sellers update own pending listings" on public.listings
  for update to authenticated using (auth.uid() = seller_id and status in ('pending','published'))
  with check (auth.uid() = seller_id and status = 'pending');

drop policy if exists "Users read own favorites" on public.favorites;
create policy "Users read own favorites" on public.favorites
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users save own favorites" on public.favorites;
create policy "Users save own favorites" on public.favorites
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users remove own favorites" on public.favorites;
create policy "Users remove own favorites" on public.favorites
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated using (auth.uid() = id);
drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Applicants read own applications" on public.applications;
create policy "Applicants read own applications" on public.applications
  for select to authenticated using (auth.uid() = applicant_id);
drop policy if exists "Applicants submit own applications" on public.applications;
create policy "Applicants submit own applications" on public.applications
  for insert to authenticated with check (
    auth.uid() = applicant_id and exists (
      select 1 from public.jobs j where j.id = job_id and j.status = 'published'
    )
  );

grant select on public.listings to anon, authenticated;
grant insert, update on public.listings to authenticated;
grant select, insert, delete on public.favorites to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.applications to authenticated;
