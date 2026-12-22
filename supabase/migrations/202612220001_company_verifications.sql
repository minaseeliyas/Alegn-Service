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
