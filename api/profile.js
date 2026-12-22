import {admin,requireUser,send} from "./_lib/supabase.js";
export default async function handler(req,res){
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  const{data,error}=await admin.from("profiles").select("*").eq("id",auth.user.id).maybeSingle();
  if(error)return send(res,500,{error:"Could not load profile."});
  return send(res,200,{profile:data});
 }
 if(req.method==="PATCH"){
  const b=req.body||{},allowed=["full_name","phone","location","headline","skills","experience","cv_url","portfolio_url","company_name","employer_type","company_profile_complete","photo_url","date_of_birth","gender","country","city","occupation_title","sector","sub_sectors","about_me","education","certifications","languages","cover_letter","certificate_urls","telegram_username"],update=Object.fromEntries(Object.entries(b).filter(([k])=>allowed.includes(k)));
  if(b.role!==undefined){if(!["job_seeker","employer"].includes(b.role))return send(res,400,{error:"Invalid account role."});if(b.role==="employer"){const{data:current}=await admin.from("profiles").select("employer_type,company_verification_status").eq("id",auth.user.id).maybeSingle();if(current?.employer_type==="company"&&current.company_verification_status!=="approved")return send(res,403,{error:"Your company must be approved by ALEGN before creating its company profile."});}update.role=b.role;}
  const{data,error}=await admin.from("profiles").upsert({id:auth.user.id,...update}).select().single();
  if(error)return send(res,400,{error:"Could not update profile."});
  return send(res,200,{profile:data});
 }
 res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}