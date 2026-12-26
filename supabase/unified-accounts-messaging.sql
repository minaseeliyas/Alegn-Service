-- ALEGN unified accounts and messaging v1
-- Run this once in Supabase SQL Editor before deploying the matching app changes.
-- Existing auth.users and profiles tables are reused; existing Foods and Jobs tables are not altered.

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in (
    'customer','seller','restaurant_owner','hotel_owner',
    'employer','job_seeker','rental_provider','super_admin'
  )),
  status text not null default 'active' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now(),
  unique(user_id, role)
);
create index if not exists user_roles_user_idx on public.user_roles(user_id,status);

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
create index if not exists marketplace_listings_public_idx on public.marketplace_listings(category,status,created_at desc);
create index if not exists marketplace_listings_owner_idx on public.marketplace_listings(owner_id,created_at desc);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one uuid not null references auth.users(id) on delete cascade,
  participant_two uuid not null references auth.users(id) on delete cascade,
  listing_id uuid references public.marketplace_listings(id) on delete set null,
  category text not null check (category in ('Devices','Jobs','Foods','Hotels','Fashion','Rent','Groceries')),
  listing_title text not null default '',
  last_message text not null default '',
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint conversations_distinct_users check (participant_one <> participant_two)
);
create index if not exists conversations_participant_one_idx on public.conversations(participant_one,last_message_at desc);
create index if not exists conversations_participant_two_idx on public.conversations(participant_two,last_message_at desc);
create index if not exists conversations_last_message_idx on public.conversations(last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_conversation_idx on public.messages(conversation_id,created_at asc);

alter table public.user_roles enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.user_roles,public.marketplace_listings,public.conversations,public.messages from anon,authenticated;
-- Access is performed only through API routes that verify the Supabase bearer token.

-- Give every newly created account the shared customer role automatically.
create or replace function public.alegn_assign_default_role()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.user_roles(user_id,role,status)
  values(new.id,'customer','active')
  on conflict(user_id,role) do nothing;
  return new;
end;
$$;
drop trigger if exists alegn_auth_user_default_role on auth.users;
create trigger alegn_auth_user_default_role
after insert on auth.users
for each row execute function public.alegn_assign_default_role();
