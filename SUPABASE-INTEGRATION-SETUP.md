# ALEGN shared Supabase integration

This branch keeps the existing public website and existing jobs endpoints while adding shared marketplace, food, room, business and image-storage routes. The Vercel routes are consolidated through existing serverless functions to stay within the Hobby-plan 12-function limit.

## Deployment and environment

The Vercel project is `alegn-service`. Its `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` variables are configured for Production and Preview. Keep the same Supabase project values in both environments. Never expose the service-role key in browser code.

## Supabase SQL setup

Before enabling the new marketplace and room flows, open the Supabase SQL Editor for the ALEGN project and apply these scripts in order:

1. `supabase/migrations/202612290001_marketplace_listings.sql`
2. `supabase/migrations/202612290009_food-marketplace.sql` (requires `supabase/admin-system.sql`; apply that first only if the admin foundation is not already installed)
3. `supabase/migrations/202612290010_food-qr-orders.sql`
4. `supabase/migrations/202612290011_rooms-instant-booking.sql`
5. `supabase/migrations/202612290012_business-erp-crm.sql`
6. `supabase/migrations/202612290013_unified-accounts-messaging.sql`

Do not re-run unrelated existing job migrations if they are already installed. The scripts use `IF NOT EXISTS` for most objects, but review any SQL errors rather than ignoring them.

## Shared storage

The existing authenticated `/api/upload` route now supports public image categories:
- `marketplace_image`
- `restaurant_logo`
- `restaurant_cover`
- `food_image`
- `room_image`

The route creates the public `alegn-marketplace-media` bucket on first use. Private company verification documents remain in their private bucket; job files remain in the job-seeker bucket.

## Current implementation status

- Homepage login and registration now call the existing Supabase Auth API.
- Homepage listing submissions now require a signed-in account and are saved as pending marketplace listings.
- Approved marketplace listings are loaded into the homepage Marketplace Listings section.
- Food, room, business and food-admin API routes are routed through existing serverless functions.
- Existing jobs API remains in place and is not replaced.
- Public website category-page UI and existing static demo catalogue sections still need their own data-binding pass; this branch does not silently replace the current public site's design with the separate `web-rebuild` interface.

## Verification

After the SQL scripts are applied, check:
- `GET /api/marketplace` returns `200` and an empty or populated `listings` array.
- `GET /api/food/restaurants` returns `200`.
- `GET /api/rooms` returns `200` and a `rooms` array.
- `GET /api/jobs` continues returning published jobs.
- Sign-up and sign-in work through the homepage forms.
