-- ALEGN Job Seeker profile and application contact fields
alter table public.profiles
 add column if not exists cover_letter text,
 add column if not exists certificate_urls jsonb not null default '[]'::jsonb,
 add column if not exists telegram_username text;

alter table public.applications
 add column if not exists contact_phone text,
 add column if not exists telegram_username text;
