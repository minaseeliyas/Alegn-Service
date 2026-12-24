-- ALEGN Administration System v1
-- Run once in Supabase SQL Editor before deploying the matching API changes.
create table if not exists public.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in (
    'super_admin','product_admin','job_admin','rental_admin',
    'hotel_admin','shop_admin','user_admin','marketing_admin'
  )),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.moderation_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  category text not null check(category in ('product','rental','hotel','shop','marketing')),
  title text not null,
  description text not null default '',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check(status in ('pending','approved','rejected','hidden')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists admin_members_role_idx on public.admin_members(role) where is_active;
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs(created_at desc);
create index if not exists moderation_items_status_category_idx on public.moderation_items(category,status,created_at desc);
alter table public.admin_members enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.moderation_items enable row level security;
-- No direct client policies: all privileged operations go through verified server API routes.
revoke all on public.admin_members from anon, authenticated;
revoke all on public.admin_audit_logs from anon, authenticated;
revoke all on public.moderation_items from anon, authenticated;

-- Exactly one Super Administrator account may exist.
create unique index if not exists admin_members_single_super_admin_idx
  on public.admin_members(role) where role='super_admin';
