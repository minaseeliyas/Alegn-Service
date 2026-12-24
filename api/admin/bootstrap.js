import {admin,requireUser,send} from "../_lib/supabase.js";
const OWNER_EMAIL="eliyasminase123@gmail.com";
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const email=String(auth.user.email||"").trim().toLowerCase();
 if(email!==OWNER_EMAIL||!auth.user.email_confirmed_at)return send(res,403,{error:"This verified account is not authorized for the one-time Super Administrator setup."});
 const {data:existingSuper,error:checkError}=await admin.from("admin_members").select("user_id").eq("role","super_admin").limit(1);
 if(checkError)return send(res,503,{error:"Apply the ALEGN admin-system SQL migration before setup."});
 if(existingSuper?.length){
  if(existingSuper[0].user_id===auth.user.id)return send(res,200,{success:true,already_configured:true,role:"super_admin"});
  return send(res,409,{error:"A Super Administrator is already configured. The one-time setup is locked."});
 }
 const {data:existing}=await admin.from("admin_members").select("user_id").eq("user_id",auth.user.id).maybeSingle();
 const write=existing
  ? await admin.from("admin_members").update({role:"super_admin",is_active:true,updated_at:new Date().toISOString()}).eq("user_id",auth.user.id).select().single()
  : await admin.from("admin_members").insert({user_id:auth.user.id,role:"super_admin",is_active:true}).select().single();
 if(write.error)return send(res,409,{error:"Super Administrator setup could not be completed. Check whether another setup attempt has already completed."});
 await admin.from("admin_audit_logs").insert({actor_id:auth.user.id,action:"super_admin_bootstrapped",target_type:"admin_member",target_id:auth.user.id,details:{email:OWNER_EMAIL}});
 return send(res,200,{success:true,role:"super_admin",message:"ALEGN Super Administrator is configured."});
}