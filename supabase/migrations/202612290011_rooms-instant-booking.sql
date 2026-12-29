-- ALEGN Rooms: approved listings and instant reservations.
-- Run this migration in the Supabase SQL Editor for the ALEGN project.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.room_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  room_type text not null check (room_type in ('Private room','Entire home','Shared room','Guesthouse','Apartment','Hotel room')),
  description text not null,
  city text not null,
  area text not null,
  address text not null,
  price_per_night numeric(12,2) not null check (price_per_night > 0),
  capacity integer not null check (capacity between 1 and 30),
  amenities text[] not null default '{}',
  images text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_bookings (
  id uuid primary key default gen_random_uuid(),
  booking_reference text not null unique default ('ALR-' || upper(substr(encode(gen_random_bytes(6),'hex'),1,10))),
  listing_id uuid not null references public.room_listings(id) on delete restrict,
  guest_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null,
  customer_phone text not null,
  check_in date not null,
  check_out date not null,
  guests integer not null check (guests between 1 and 30),
  nights integer generated always as ((check_out - check_in)) stored,
  nightly_price numeric(12,2) not null,
  total_price numeric(12,2) not null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','completed')),
  created_at timestamptz not null default now(),
  check (check_out > check_in),
  check (total_price > 0)
);

-- Exclusion constraint is the final concurrency-safe guard against overlapping confirmed stays.
alter table public.room_bookings
  drop constraint if exists room_bookings_no_overlap;
alter table public.room_bookings
  add constraint room_bookings_no_overlap
  exclude using gist (
    listing_id with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (status = 'confirmed');

create index if not exists room_listings_public_idx on public.room_listings(status, created_at desc);
create index if not exists room_listings_owner_idx on public.room_listings(owner_id, created_at desc);
create index if not exists room_bookings_guest_idx on public.room_bookings(guest_id, created_at desc);

alter table public.room_listings enable row level security;
alter table public.room_bookings enable row level security;
revoke all on public.room_listings, public.room_bookings from anon, authenticated;

create or replace function public.book_room_instant(
  p_listing_id uuid,
  p_guest_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_customer_name text,
  p_customer_phone text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := p_guest_id;
  v_room public.room_listings%rowtype;
  v_booking public.room_bookings%rowtype;
  v_nights integer;
begin
  if v_user is null then raise exception 'Please sign in to book a room.'; end if;
  if p_check_in is null or p_check_out is null or p_check_in < current_date or p_check_out <= p_check_in then
    raise exception 'Choose valid future check-in and check-out dates.';
  end if;
  if p_guests is null or p_guests < 1 then raise exception 'Guest count must be at least one.'; end if;
  select * into v_room from public.room_listings where id = p_listing_id and status = 'approved' for update;
  if not found then raise exception 'This room is not available for booking.'; end if;
  if p_guests > v_room.capacity then raise exception 'Guest count exceeds this room capacity.'; end if;
  v_nights := p_check_out - p_check_in;
  begin
    insert into public.room_bookings(
      listing_id, guest_id, customer_name, customer_phone, check_in, check_out,
      guests, nightly_price, total_price, status
    ) values (
      v_room.id, v_user, trim(p_customer_name), trim(p_customer_phone), p_check_in, p_check_out,
      p_guests, v_room.price_per_night, v_room.price_per_night * v_nights, 'confirmed'
    ) returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'These dates have just been booked. Please choose different dates.';
  end;
  return jsonb_build_object(
    'id', v_booking.id,
    'booking_reference', v_booking.booking_reference,
    'listing_id', v_booking.listing_id,
    'check_in', v_booking.check_in,
    'check_out', v_booking.check_out,
    'guests', v_booking.guests,
    'nights', v_booking.nights,
    'nightly_price', v_booking.nightly_price,
    'total_price', v_booking.total_price,
    'status', v_booking.status
  );
end;
$$;

revoke all on function public.book_room_instant(uuid,uuid,date,date,integer,text,text) from public, anon, authenticated;
grant execute on function public.book_room_instant(uuid,uuid,date,date,integer,text,text) to service_role;
