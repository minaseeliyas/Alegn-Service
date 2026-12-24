# ALEGN Food — Super Admin setup

The Food module uses the existing ALEGN Super Admin system. It does not create a separate Food administrator.

## One-time Supabase setup

In the Supabase project connected to the `alegn-service` Vercel project, open **SQL Editor** and run:

1. `supabase/admin-system.sql` if the existing ALEGN admin tables have not already been created.
2. `supabase/food-marketplace.sql` to create restaurant, menu, order and public image-storage records.

Do not run the admin-system SQL again if the existing Super Admin system is already initialized.

## Super Admin

Open `/admin.html` on the ALEGN web app and sign in with the existing verified Super Admin account. The **Food Management** tab is visible only to the `super_admin` role.

From Food Management, the Super Admin can:
- Approve or reject restaurant account applications.
- Approve or reject menu/food listings.
- Review incoming orders and update order status.

## Restaurant owner flow

Restaurant owners register from **Post Food → Restaurant / Hotel**. After Super Admin approval, they sign in again and open their owner dashboard to submit menu items and manage incoming orders. Approved restaurants and approved menu items are returned by the public Food API.

## Vercel environment

The Vercel project requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key must be available to Preview and Production server functions; it must never be exposed in browser code.
