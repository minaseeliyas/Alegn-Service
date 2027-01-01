-- ALEGN AI Events, Opportunities & Places Automation v2
-- Run once in Supabase SQL Editor after supabase/admin-system.sql.
create table if not exists public.ai_sources (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 url text not null,
 source_type text not null check(source_type in ('website','rss','api_feed','telegram')),
 content_types text not null default 'both' check(content_types in ('events','opportunities','places','events_opportunities','both')),
 is_active boolean not null default true,
 frequency_minutes integer not null default 1440 check(frequency_minutes >= 1440),
 last_checked_at timestamptz,
 last_status text not null default 'never' check(last_status in ('never','success','error')),
 last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(url)
);
create table if not exists public.ai_collection_jobs (
 id uuid primary key default gen_random_uuid(),
 source_id uuid references public.ai_sources(id) on delete set null,
 mode text not null check(mode in ('scheduled','manual')),
 status text not null default 'running' check(status in ('running','completed','failed')),
 items_found integer not null default 0,
 drafts_created integer not null default 0,
 duplicates integer not null default 0,
 error text,
 duration_ms integer,
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
create table if not exists public.ai_generated_drafts (
 id uuid primary key default gen_random_uuid(),
 source_id uuid references public.ai_sources(id) on delete set null,
 source_url text not null,
 source_hash text not null unique,
 category text not null check(category in ('events','opportunities','places')),
 title text not null,
 description text not null default '',
 payload jsonb not null default '{}'::jsonb,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 ai_confidence numeric(4,3) not null default 0,
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 review_note text,
 published_post_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.ai_public_posts (
 id uuid primary key default gen_random_uuid(),
 draft_id uuid not null unique references public.ai_generated_drafts(id) on delete restrict,
 category text not null check(category in ('events','places')),
 title text not null,
 description text not null default '',
 payload jsonb not null default '{}'::jsonb,
 source_url text not null,
 status text not null default 'published' check(status in ('published','hidden','archived')),
 published_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create index if not exists ai_sources_active_idx on public.ai_sources(is_active,last_checked_at);
create index if not exists ai_jobs_created_idx on public.ai_collection_jobs(created_at desc);
create index if not exists ai_drafts_status_idx on public.ai_generated_drafts(status,created_at desc);
create index if not exists ai_public_category_idx on public.ai_public_posts(category,status,published_at desc);
alter table public.ai_sources enable row level security;
alter table public.ai_collection_jobs enable row level security;
alter table public.ai_generated_drafts enable row level security;
alter table public.ai_public_posts enable row level security;
revoke all on public.ai_sources,public.ai_collection_jobs,public.ai_generated_drafts,public.ai_public_posts from anon,authenticated;
-- All writes and reads are served by server-side API routes after admin authentication.
