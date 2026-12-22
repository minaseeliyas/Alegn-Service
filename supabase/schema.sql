create extension if not exists pgcrypto;
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade,role text not null check(role in('job_seeker','employer','admin')) default 'job_seeker',full_name text,phone text,location text,headline text,skills text,experience text,cv_url text,portfolio_url text,company_name text,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.jobs(id uuid primary key default gen_random_uuid(),employer_id uuid not null references public.profiles(id) on delete cascade,title text not null,company_name text not null,location text not null,employment_type text not null default 'full_time',workplace_type text not null default 'onsite',description text not null,requirements text default '',salary_min numeric,salary_max numeric,currency text not null default 'ETB',status text not null check(status in('pending','published','rejected','closed')) default 'pending',created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.applications(id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete cascade,applicant_id uuid not null references public.profiles(id) on delete cascade,cover_letter text default '',cv_url text,portfolio_url text,status text not null check(status in('submitted','reviewing','shortlisted','rejected','hired')) default 'submitted',created_at timestamptz not null default now(),unique(job_id,applicant_id));
create index if not exists jobs_status_created_idx on public.jobs(status,created_at desc);
create index if not exists jobs_employer_idx on public.jobs(employer_id);
create index if not exists applications_applicant_idx on public.applications(applicant_id,created_at desc);
create index if not exists applications_job_idx on public.applications(job_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;
drop policy if exists "Public can read published jobs" on public.jobs;
create policy "Public can read published jobs" on public.jobs for select using(status='published');

-- ALEGN multi-step registration and CV profile fields.
alter table public.profiles
 add column if not exists photo_url text,
 add column if not exists date_of_birth date,
 add column if not exists gender text,
 add column if not exists country text,
 add column if not exists city text,
 add column if not exists occupation_title text,
 add column if not exists sector text,
 add column if not exists sub_sectors jsonb not null default '[]'::jsonb,
 add column if not exists about_me text,
 add column if not exists education text,
 add column if not exists certifications text,
 add column if not exists languages text;


-- ALEGN Job Seeker profile and application contact fields
alter table public.profiles
 add column if not exists cover_letter text,
 add column if not exists certificate_urls jsonb not null default '[]'::jsonb,
 add column if not exists telegram_username text;

alter table public.applications
 add column if not exists contact_phone text,
 add column if not exists telegram_username text;


-- Company employer verification and approval gate
alter table public.profiles add column if not exists employer_type text not null default 'company' check (employer_type in ('private','company')), add column if not exists company_verification_status text not null default 'not_required' check (company_verification_status in ('not_required','pending','approved','rejected')), add column if not exists company_profile_complete boolean not null default false;
create table if not exists public.company_verifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references public.profiles(id) on delete cascade,
 company_name text not null,
 representative_type text not null check (representative_type in ('general_manager','recruiter')),
 trade_license_path text not null,
 representative_id_path text not null,
 authorization_letter_path text,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(id),
 review_note text
);
create index if not exists company_verifications_status_idx on public.company_verifications(status,submitted_at desc);
alter table public.company_verifications enable row level security;
drop policy if exists "Users can read own company verification" on public.company_verifications;
create policy "Users can read own company verification" on public.company_verifications for select using (auth.uid()=user_id);
-- Service-role API performs all writes and admin reviews. Keep verification documents in a private Supabase Storage bucket.
