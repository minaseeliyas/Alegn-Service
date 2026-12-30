-- ALEGN shared marketplace moderation workflow for Devices, Fashion, Rent, Hotels and Groceries.
-- Jobs and Foods retain their existing dedicated workflows.
alter table public.marketplace_listings
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text;
create index if not exists marketplace_listings_review_queue_idx
  on public.marketplace_listings(category,status,created_at desc);
alter table public.marketplace_listings enable row level security;
revoke all on public.marketplace_listings from anon, authenticated;
-- The Vercel API verifies the signed-in user and uses the server-only service role.
-- Public reads are restricted to approved rows by /api/marketplace-listings.
