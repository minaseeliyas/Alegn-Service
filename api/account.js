import {admin,send,requireUser} from "./_lib/supabase.js";
const ROLES=["customer","seller","restaurant_owner","hotel_owner","employer","job_seeker","rental_provider"];
export default async function handler(req,res){
 if(!["GET","POST"].includes(req.method)){res.setHeader("Allow","GET,POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  const [profile,roles,adminMember]=await Promise.all([
   admin.from("profiles").select("*").eq("id",auth.user.id).maybeSingle(),
   admin.from("user_roles").select("role,status,created_at").eq("user_id",auth.user.id).order("created_at"),
   admin.from("admin_members").select("role,is_active").eq("user_id",auth.user.id).maybeSingle()
  ]);
  if(roles.error)return send(res,503,{error:"Apply the unified accounts and messaging SQL migration first."});
  return send(res,200,{user:{id:auth.user.id,email:auth.user.email},profile:profile.data||{},roles:roles.data||[],admin:adminMember.data?.is_active?adminMember.data:null});
 }
 const role=String(req.body?.role||"");
 if(!ROLES.includes(role)||role==="customer")return send(res,400,{error:"Choose a valid additional account role."});
 const {data:existing}=await admin.from("user_roles").select("id,status").eq("user_id",auth.user.id).eq("role",role).maybeSingle();
 if(existing)return send(res,200,{message:"This role is already linked to your account.",role:existing});
 const {data,error}=await admin.from("user_roles").insert({user_id:auth.user.id,role,status:role==="seller"||role==="restaurant_owner"||role==="hotel_owner"||role==="rental_provider"?"pending":"active"}).select().single();
 if(error)return send(res,500,{error:"Could not add this role. Apply the unified accounts and messaging SQL migration first."});
 return send(res,201,{role:data,message:data.status==="pending"?"Role request submitted for Super Admin approval.":"Role added to your account."});
}
