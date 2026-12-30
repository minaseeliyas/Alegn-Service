# ALEGN shared marketplace workflow setup

The `web-rebuild` branch now connects the marketplace categories to the shared Supabase review system.

## One-time database setup

In the Supabase project used by the ALEGN Vercel app, open **SQL Editor** and run these scripts in order:

1. `supabase/unified-accounts-messaging.sql` — run only if the shared `marketplace_listings`, `conversations`, and `messages` tables have not already been created.
2. `supabase/marketplace-workflow.sql` — safe to run after the shared accounts migration; creates/updates the marketplace listing table and moderation fields.

Do not run the unified accounts migration again if those shared tables are already initialized.

## Category workflows

- Devices, Fashion, Rent and Groceries: seller submits a listing; it is saved as `pending`; it is not public until Super Admin approves it.
- Hotels: room listings continue through the existing `room_listings` and booking workflow. Pending room submissions are included in the Super Admin Marketplace listings queue.
- Foods: continue through the Food Management workflow.
- Jobs: continue through the Jobs and Employer Approval workflow.

## Super Admin review

Open `/admin.html`, sign in as the existing Super Administrator, and open **Marketplace listings**. Review and approve or reject submissions. Approved listings are returned by the public marketplace API. The Super Admin review actions are logged.

## Customer enquiries

For approved Devices, Fashion, Rent and Groceries listings, a signed-in customer can send an enquiry. The message is saved to the shared ALEGN `conversations` and `messages` tables and delivered to the listing owner's Messages area. Hotel bookings remain handled by the existing room-booking workflow.

## Server configuration

The existing ALEGN server API must have `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` configured in Vercel. The service-role key must never be exposed in browser code.
