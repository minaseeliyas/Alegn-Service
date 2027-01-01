import {admin,requireUser} from "../_lib/supabase.js";

export const ADMIN_ROLES = [
  "super_admin","product_admin","job_admin","rental_admin",
  "hotel_admin","shop_admin","user_admin","marketing_admin"
];
export const ADMIN_LABELS = {
  super_admin:"Super Administrator",
  product_admin:"Product Administrator",
  job_admin:"Job Administrator",
  rental_admin:"Rental Administrator",
  hotel_admin:"Hotel Administrator",
  shop_admin:"Shop Administrator",
  user_admin:"User Administrator",
  marketing_admin:"Marketing Administrator"
};
const ACCESS = {
  super_admin:["overview","users","jobs","applications","products","rentals","hotels","shops","marketing","food","admins","audit","ai"],
  product_admin:["overview","products"],
  job_admin:["overview","jobs","applications"],
  rental_admin:["overview","rentals"],
  hotel_admin:["overview","hotels"],
  shop_admin:["overview","shops"],
  user_admin:["overview","users"],
  marketing_admin:["overview","marketing"]
};
const PRIMARY_OWNER_EMAIL = "eliyasminase123@gmail.com";

export async function requireAdmin(req, section) {
  const auth = await requireUser(req);
  if (auth.error) return {error:auth.error,status:auth.status};

  const isPrimaryOwner = String(auth.user.email || "").trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
  const {data:member,error} = await admin.from("admin_members")
    .select("user_id,role,is_active").eq("user_id",auth.user.id).maybeSingle();

  if (error) return {error:"Administration system is not initialized. Apply the ALEGN admin migration first.",status:503};

  // The verified primary owner account is the root administrator. It may
  // access the dashboard even if its admin_members row has not been seeded.
  // Other accounts must always have an active, recognized membership row.
  if (!member && !isPrimaryOwner)
    return {error:"Administrator access required.",status:403};
  if (member && (!member.is_active || !ADMIN_ROLES.includes(member.role)))
    return {error:"Administrator access required.",status:403};

  const effectiveRole = isPrimaryOwner ? "super_admin" : member.role;
  const effectiveMember = member
    ? (effectiveRole === member.role ? member : {...member,role:effectiveRole})
    : {user_id:auth.user.id,role:"super_admin",is_active:true};

  if (section && !ACCESS[effectiveRole].includes(section))
    return {error:"You do not have permission to access this department.",status:403};
  return {user:auth.user,member:effectiveMember,permissions:ACCESS[effectiveRole]};
}

export async function audit(actorId,action,targetType,targetId,details={}) {
  await admin.from("admin_audit_logs").insert({
    actor_id:actorId,action,target_type:targetType,target_id:String(targetId||""),
    details
  });
}
