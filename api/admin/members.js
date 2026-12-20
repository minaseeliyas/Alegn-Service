import {admin,send} from "../_lib/supabase.js";
import {requireAdmin,audit,ADMIN_ROLES,ADMIN_LABELS} from "./_access.js";
const assignable=ADMIN_ROLES.filter(r=>r!=="super_admin");
export default async function handler(req,res){
 const auth=await requireAdmin(req,"admins");if(auth.error)return send(res,auth.status,{error:auth.error});
 if(auth.member.role!=="super_admin")return send(res,403,{error:"Only the Super Administrator can manage administrator accounts."});
 if(req.method==="GET"){
  const {data,error}=await admin.from("admin_members").select("user_id,role,is_active,created_at,updated_at").order("created_at",{ascending:false});
  if(error)return send(res,500,{error:"Could not load administrator accounts."});
  const {data:users,error:userError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
  if(userError)return send(res,500,{error:"Could not load administrator emails."});
  const emails=new Map((users.users||[]).map(u=>[u.id,u.email||""]));
  const memberIds=new Set((data||[]).map(x=>x.user_id));
  const {data:profiles,error:profileError}=await admin.from("profiles").select("id,full_name").limit(1000);
  if(profileError)return send(res,500,{error:"Could not load eligible ALEGN accounts."});
  const availableUsers=(profiles||[]).filter(p=>!memberIds.has(p.id)&&emails.has(p.id)).map(p=>({user_id:p.id,email:emails.get(p.id),full_name:p.full_name||""}));
  return send(res,200,{administrators:(data||[]).map(x=>({...x,email:emails.get(x.user_id)||"",label:ADMIN_LABELS[x.role]})),available_users:availableUsers});
 }
 if(req.method==="POST"){
  const {user_id,role}=req.body||{};
  if(!user_id||!assignable.includes(role))return send(res,400,{error:"Select a verified user and a valid department role. Super Administrator cannot be assigned here."});
  const {data:user,error:userError}=await admin.auth.admin.getUserById(user_id);
  if(userError||!user?.user?.email_confirmed_at)return send(res,400,{error:"The selected account does not exist or its email is not verified."});
  const {data,error}=await admin.from("admin_members").insert({user_id,role,is_active:true}).select().single();
  if(error)return send(res,409,{error:"Could not add this administrator. The account may already have an administrator role."});
  await audit(auth.user.id,"administrator_added","admin_member",user_id,{role,email:user.user.email});
  return send(res,201,{administrator:{...data,email:user.user.email,label:ADMIN_LABELS[role]}});
 }
 if(req.method==="PATCH"){
  const {user_id,role,is_active}=req.body||{};
  if(!user_id||user_id===auth.user.id)return send(res,400,{error:"Choose another administrator account. You cannot modify your own Super Administrator account here."});
  if(role!==undefined&&!assignable.includes(role))return send(res,400,{error:"Invalid department role. Super Administrator is protected."});
  const patch={updated_at:new Date().toISOString()};
  if(role!==undefined)patch.role=role;
  if(typeof is_active==="boolean")patch.is_active=is_active;
  if(Object.keys(patch).length===1)return send(res,400,{error:"No valid change supplied."});
  const {data:existing}=await admin.from("admin_members").select("role").eq("user_id",user_id).maybeSingle();
  if(!existing||existing.role==="super_admin")return send(res,403,{error:"Super Administrator account cannot be modified by this action."});
  const {data,error}=await admin.from("admin_members").update(patch).eq("user_id",user_id).select().single();
  if(error)return send(res,400,{error:"Could not update administrator."});
  await audit(auth.user.id,"administrator_updated","admin_member",user_id,patch);
  return send(res,200,{administrator:data});
 }
 if(req.method==="DELETE"){
  const {user_id}=req.body||{};
  if(!user_id||user_id===auth.user.id)return send(res,400,{error:"You cannot remove your own Super Administrator account."});
  const {data:existing}=await admin.from("admin_members").select("role").eq("user_id",user_id).maybeSingle();
  if(!existing||existing.role==="super_admin")return send(res,403,{error:"Super Administrator account cannot be removed."});
  const {error}=await admin.from("admin_members").delete().eq("user_id",user_id);
  if(error)return send(res,400,{error:"Could not remove administrator."});
  await audit(auth.user.id,"administrator_removed","admin_member",user_id,{role:existing.role});
  return send(res,200,{success:true});
 }
 res.setHeader("Allow","GET, POST, PATCH, DELETE");return send(res,405,{error:"Method not allowed."});
}