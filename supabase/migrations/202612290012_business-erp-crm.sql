-- ALEGN Integrated Business ERP + CRM foundation
-- Existing prerequisites: supabase/admin-system.sql and supabase/food-marketplace.sql
-- Run once in Supabase SQL Editor. Safe to re-run.

begin;

create table if not exists public.business_accounts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 business_type text not null check (business_type in ('restaurant','hotel')),
 business_name text not null,
 source_restaurant_id uuid unique references public.food_restaurants(id) on delete set null,
 status text not null default 'active' check (status in ('active','suspended')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id,business_type)
);

insert into public.business_accounts(owner_id,business_type,business_name,source_restaurant_id)
select owner_id,'restaurant',business_name,id
from public.food_restaurants
on conflict (source_restaurant_id) do update
set business_name=excluded.business_name, owner_id=excluded.owner_id;

create table if not exists public.business_customers (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 full_name text not null,
 phone text not null,
 email text,
 notes text not null default '',
 tags text[] not null default '{}',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(business_id,phone)
);

create table if not exists public.business_inventory (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 item_name text not null,
 category text not null default 'General',
 unit text not null default 'pcs',
 quantity numeric(14,3) not null default 0 check(quantity>=0),
 reorder_level numeric(14,3) not null default 0 check(reorder_level>=0),
 unit_cost numeric(14,2) not null default 0 check(unit_cost>=0),
 supplier_name text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.business_expenses (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 title text not null,
 category text not null default 'Other',
 amount numeric(14,2) not null check(amount>0),
 expense_date date not null default current_date,
 notes text not null default '',
 created_at timestamptz not null default now()
);

create table if not exists public.business_staff (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 full_name text not null,
 phone text,
 email text,
 job_title text not null,
 role text not null default 'staff' check(role in (
  'owner','manager','cashier','kitchen','inventory',
  'receptionist','housekeeping','accountant','staff'
 )),
 status text not null default 'active' check(status in ('active','inactive')),
 created_at timestamptz not null default now()
);

create table if not exists public.hotel_reservations (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 guest_name text not null,
 guest_phone text not null,
 room_name text not null,
 check_in date not null,
 check_out date not null,
 guests integer not null default 1 check(guests>0),
 total_amount numeric(14,2) not null default 0 check(total_amount>=0),
 status text not null default 'pending' check(status in (
  'pending','confirmed','checked_in','checked_out','cancelled'
 )),
 notes text not null default '',
 created_at timestamptz not null default now(),
 check(check_out>check_in)
);

create table if not exists public.business_audit_logs (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.business_accounts(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null,
 entity_type text not null,
 entity_id text,
 details jsonb not null default '{}',
 created_at timestamptz not null default now()
);

create index if not exists business_customers_business_idx on public.business_customers(business_id,created_at desc);
create index if not exists business_inventory_business_idx on public.business_inventory(business_id,item_name);
create index if not exists business_expenses_business_date_idx on public.business_expenses(business_id,expense_date desc);
create index if not exists business_staff_business_idx on public.business_staff(business_id,status);
create index if not exists hotel_reservations_business_dates_idx on public.hotel_reservations(business_id,check_in,check_out);
create index if not exists business_audit_business_idx on public.business_audit_logs(business_id,created_at desc);

alter table public.business_accounts enable row level security;
alter table public.business_customers enable row level security;
alter table public.business_inventory enable row level security;
alter table public.business_expenses enable row level security;
alter table public.business_staff enable row level security;
alter table public.hotel_reservations enable row level security;
alter table public.business_audit_logs enable row level security;

drop policy if exists business_accounts_owner on public.business_accounts;
create policy business_accounts_owner on public.business_accounts
for all to authenticated
using (owner_id=auth.uid())
with check (owner_id=auth.uid());

drop policy if exists business_customers_owner on public.business_customers;
create policy business_customers_owner on public.business_customers
for all to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()))
with check (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists business_inventory_owner on public.business_inventory;
create policy business_inventory_owner on public.business_inventory
for all to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()))
with check (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists business_expenses_owner on public.business_expenses;
create policy business_expenses_owner on public.business_expenses
for all to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()))
with check (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists business_staff_owner on public.business_staff;
create policy business_staff_owner on public.business_staff
for all to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()))
with check (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists hotel_reservations_owner on public.hotel_reservations;
create policy hotel_reservations_owner on public.hotel_reservations
for all to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()))
with check (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists business_audit_select_owner on public.business_audit_logs;
create policy business_audit_select_owner on public.business_audit_logs
for select to authenticated
using (exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid()));

drop policy if exists business_audit_insert_owner on public.business_audit_logs;
create policy business_audit_insert_owner on public.business_audit_logs
for insert to authenticated
with check (
 actor_id=auth.uid()
 and exists(select 1 from public.business_accounts b where b.id=business_id and b.owner_id=auth.uid())
);

grant select,insert,update,delete on public.business_accounts,
 public.business_customers,public.business_inventory,public.business_expenses,
 public.business_staff,public.hotel_reservations to authenticated;
grant select,insert on public.business_audit_logs to authenticated;

-- Create workspaces for existing approved hotel listings.
insert into public.business_accounts(owner_id,business_type,business_name)
select owner_id,'hotel',title
from public.moderation_items
where category='hotel' and status='approved' and owner_id is not null
on conflict(owner_id,business_type) do update
set business_name=excluded.business_name;

commit;
