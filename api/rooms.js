import { admin, requireUser, send } from "./_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method === "GET") {
    const { data, error } = await admin.from("room_listings")
      .select("id,title,room_type,description,city,area,address,price_per_night,capacity,amenities,images,created_at")
      .eq("status", "approved").order("created_at", { ascending: false });
    if (error) return send(res, 500, { error: "Could not load available rooms." });
    return send(res, 200, { rooms: data || [] });
  }
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });
  const auth = await requireUser(req);
  if (auth.error) return send(res, auth.status, { error: auth.error });
  const body = req.body || {};

  if (body.action === "create") {
    const title = String(body.title || "").trim();
    const room_type = String(body.room_type || "").trim();
    const description = String(body.description || "").trim();
    const city = String(body.city || "").trim();
    const area = String(body.area || "").trim();
    const address = String(body.address || "").trim();
    const price = Number(body.price_per_night);
    const capacity = Number(body.capacity);
    const images = Array.isArray(body.images) ? body.images.slice(0, 8).filter(x => typeof x === "string" && /^https:\/\//i.test(x)) : [];
    const amenities = Array.isArray(body.amenities) ? body.amenities.slice(0, 20).map(x => String(x).slice(0, 60)) : [];
    if (!title || !room_type || !description || !city || !area || !address || !Number.isFinite(price) || price <= 0 || !Number.isInteger(capacity) || capacity < 1 || !images.length)
      return send(res, 400, { error: "Complete all room details, add a valid nightly price and capacity, and provide at least one image URL." });
    const { data, error } = await admin.from("room_listings").insert({
      owner_id: auth.user.id, title, room_type, description, city, area, address,
      price_per_night: price, capacity, amenities, images, status: "pending"
    }).select("id,status").single();
    if (error) return send(res, 500, { error: "Could not submit the room for review." });
    return send(res, 201, { listing: data, message: "Room submitted for admin approval." });
  }

  if (body.action === "book") {
    const { listing_id, check_in, check_out, guests, customer_name, customer_phone } = body;
    if (!listing_id || !/^\d{4}-\d{2}-\d{2}$/.test(String(check_in || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(check_out || "")) ||
        !Number.isInteger(Number(guests)) || Number(guests) < 1 || !String(customer_name || "").trim() || !String(customer_phone || "").trim())
      return send(res, 400, { error: "Enter valid dates, guests, your name and phone number." });
    const { data, error } = await admin.rpc("book_room_instant", {
      p_listing_id: listing_id, p_guest_id: auth.user.id, p_check_in: check_in, p_check_out: check_out,
      p_guests: Number(guests), p_customer_name: String(customer_name).trim(),
      p_customer_phone: String(customer_phone).trim()
    });
    if (error) {
      const msg = String(error.message || "");
      if (/not available|capacity|date|past/i.test(msg)) return send(res, 409, { error: msg });
      return send(res, 500, { error: "Booking could not be completed. Please try again." });
    }
    return send(res, 201, { booking: data, message: "Your room is confirmed." });
  }
  if (body.action === "my_bookings") {
    const { data, error } = await admin.from("room_bookings")
      .select("id,booking_reference,listing_id,check_in,check_out,guests,total_price,status,created_at,room_listings(title,city,area)")
      .eq("guest_id", auth.user.id).order("created_at", { ascending: false });
    if (error) return send(res, 500, { error: "Could not load your bookings." });
    return send(res, 200, { bookings: data || [] });
  }
  if (body.action === "owner_bookings") {
    const { data, error } = await admin.from("room_bookings")
      .select("id,booking_reference,listing_id,check_in,check_out,guests,total_price,status,customer_name,customer_phone,created_at,room_listings!inner(title,owner_id)")
      .eq("room_listings.owner_id", auth.user.id).order("created_at", { ascending: false });
    if (error) return send(res, 500, { error: "Could not load owner reservations." });
    return send(res, 200, { bookings: data || [] });
  }
  return send(res, 400, { error: "Unknown room action." });
}
