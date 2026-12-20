import {admin,send} from "../_lib/supabase.js";
import {requireAdmin,audit} from "./_access.js";
export default async function handler(req,res){
 const auth=await requireAdmin(req,"jobs");if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  const {data,error}=await admin.from("jobs").select("*").eq("status","pending").order("created_at",{ascending:true});
  if(error)return send(res,500,{error:"Could not load pending vacancies."});
  return send(res,200,{jobs:data});
 }
 if(req.method==="PATCH"){
  const {id,status}=req.body||{};
  if(!id||!["published","rejected","closed"].includes(status))return send(res,400,{error:"A vacancy ID and valid moderation status are required."});
  const {data,error}=await admin.from("jobs").update({status,updated_at:new Date().toISOString()}).eq("id",id).select().single();
  if(error)return send(res,400,{error:"Could not update vacancy status."});
  await audit(auth.user.id,"job_"+status,"job",id,{status});
  return send(res,200,{job:data});
 }
 res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}