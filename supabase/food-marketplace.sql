-- ALEGN Food marketplace: restaurants, menu approvals and orders.
-- Run once in Supabase SQL Editor after supabase/admin-system.sql.
create table if not exists public.food_restaurants (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 business_name text not null,
 business_type text not null,
 description text not null default '',
 city text not null,
 area text not null,
 address text not null,
 contact_person text not null,
 phone text not null,
 email text not null,
 services text not null default '',
 logo_url text,
 cover_url text,
 sample_food_url text,
 status text not null default 'pending' check(status in ('pending','approved','rejected','hidden')),
 review_note text,
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id)
);
create table if not exists public.food_listings (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.food_restaurants(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 item_name text not null,
 price numeric(12,2) not null check(price>0),
 category text not null default 'Other',
 description text not null default '',
 photo_url text,
 status text not null default 'pending' check(status in ('pending','approved','rejected','hidden')),
 review_note text,
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.food_orders (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.food_restaurants(id) on delete restrict,
 customer_name text not null,
 customer_phone text not null,
 items jsonb not null default '[]'::jsonb,
 total numeric(12,2) not null check(total>=0),
 fulfillment text not null check(fulfillment in ('Restaurant delivery','Takeaway','Dine-in')),
 delivery_address text,
 status text not null default 'New order' check(status in ('New order','Accepted','Preparing','Ready','Completed','Rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists food_restaurants_status_idx on public.food_restaurants(status,created_at desc);
create index if not exists food_listings_status_idx on public.food_listings(status,created_at desc);
create index if not exists food_orders_restaurant_idx on public.food_orders(restaurant_id,created_at desc);
alter table public.food_restaurants enable row level security;
alter table public.food_listings enable row level security;
alter table public.food_orders enable row level security;
revoke all on public.food_restaurants,public.food_listings,public.food_orders from anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('food-media','food-media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
