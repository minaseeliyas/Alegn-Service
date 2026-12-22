import {admin,requireUser,send} from "./_lib/supabase.js";
export default async function handler(req,res){
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const{data:profile}=await admin.from("profiles").select("role,employer_type,company_verification_status").eq("id",auth.user.id).maybeSingle();
 if(req.method==="POST"){
  if(!profile||profile.employer_type!=="company")return send(res,403,{error:"Company accounts only."});
  const b=req.body||{},name=String(b.company_name||"").trim(),rep=String(b.representative_type||"");
  const trade=String(b.trade_license_path||""),repId=String(b.representative_id_path||""),letter=String(b.authorization_letter_path||"");
  if(!name||!trade||!repId||!["general_manager","recruiter"].includes(rep))return send(res,400,{error:"Company name, trade licence, representative type and representative ID are required."});
  if(![trade,repId,letter].filter(Boolean).every(p=>p.startsWith(auth.user.id+"/company_")))return send(res,400,{error:"Invalid verification document reference."});
  if(rep==="recruiter"&&!letter)return send(res,400,{error:"Recruiter authorization letter is required."});
  const row={user_id:auth.user.id,company_name:name,representative_type:rep,trade_license_path:trade,representative_id_path:repId,authorization_letter_path:letter||null,status:"pending",submitted_at:new Date().toISOString(),reviewed_at:null,reviewed_by:null,review_note:null};
  const{data,error}=await admin.from("company_verifications").upsert(row,{onConflict:"user_id"}).select("id,company_name,representative_type,status,submitted_at").single();
  if(error)return send(res,500,{error:"Could not submit verification request. Please ensure the company_verifications SQL migration has been run in Supabase."});
  await admin.from("profiles").update({company_name:name,company_verification_status:"pending"}).eq("id",auth.user.id);
  return send(res,201,{verification:data,message:"Your company verification request has been submitted. You can create your company profile after admin approval."});
 }
 if(req.method==="GET"){
  if(profile?.role==="admin"){
   const{data,error}=await admin.from("company_verifications").select("*").order("submitted_at",{ascending:false});
   if(error)return send(res,500,{error:"Could not load verification requests. Check the Supabase migration."});
   const items=[];
   for(const v of data||[]){const docs={};for(const [k,p] of Object.entries({trade_license:v.trade_license_path,representative_id:v.representative_id_path,authorization_letter:v.authorization_letter_path})){if(p){const{data:s}=await admin.storage.from("company-verification-documents").createSignedUrl(p,300);docs[k]=s?.signedUrl||null;}}items.push({...v,documents:docs});}
   return send(res,200,{requests:items});
  }
  const{data,error}=await admin.from("company_verifications").select("id,company_name,representative_type,status,submitted_at,reviewed_at,review_note").eq("user_id",auth.user.id).maybeSingle();
  if(error)return send(res,500,{error:"Could not load company verification status."});
  return send(res,200,{verification:data,company_verification_status:profile?.company_verification_status||"not_submitted"});
 }
 if(req.method==="PATCH"){
  const {requireAdmin}=await import("./admin/_access.js");
  const adminAuth=await requireAdmin(req,"users");
  if(adminAuth.error)return send(res,adminAuth.status,{error:adminAuth.error});
  const b=req.body||{},id=String(b.id||""),status=String(b.status||"");
  if(!id||!["approved","rejected"].includes(status))return send(res,400,{error:"Choose a valid verification request and review decision."});
  const{data:v,error:lookupError}=await admin.from("company_verifications").select("user_id").eq("id",id).maybeSingle();
  if(lookupError||!v)return send(res,404,{error:"Verification request not found."});
  const{data,error}=await admin.from("company_verifications").update({status,reviewed_at:new Date().toISOString(),reviewed_by:auth.user.id,review_note:String(b.review_note||"").slice(0,1000)}).eq("id",id).select().single();
  if(error)return send(res,500,{error:"Could not save review decision."});
  await admin.from("profiles").update({company_verification_status:status}).eq("id",v.user_id);
  return send(res,200,{verification:data,message:status==="approved"?"Company approved. The owner can now complete the company profile.":"Company verification rejected."});
 }
 res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});
}