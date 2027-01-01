import {admin,send} from "../_lib/supabase.js";
import {requireAdmin} from "./_access.js";
export default async function handler(req,res){
 if(String(req.query?.resource||"")==="food"){
  const auth=await requireAdmin(req,"food");if(auth.error)return send(res,auth.status,{error:auth.error});
  if(req.method==="GET"){
   const [restaurants,listings,orders]=await Promise.all([
    admin.from("food_restaurants").select("*").order("created_at",{ascending:false}).limit(500),
    admin.from("food_listings").select("*").order("created_at",{ascending:false}).limit(1000),
    admin.from("food_orders").select("*").order("created_at",{ascending:false}).limit(1000)
   ]);
   if(restaurants.error||listings.error||orders.error)return send(res,500,{error:"Could not load Food administration records. Apply supabase/food-marketplace.sql in Supabase first."});
   return send(res,200,{restaurants:restaurants.data||[],listings:listings.data||[],orders:orders.data||[]});
  }
  if(req.method==="PATCH"){
   const b=req.body||{},type=String(b.type||""),id=String(b.id||""),status=String(b.status||""),note=String(b.review_note||"").slice(0,1000);
   if(!id)return send(res,400,{error:"A record ID is required."});
   let table,allowed;
   if(type==="restaurant"){table="food_restaurants";allowed=["approved","rejected","hidden"]}
   else if(type==="listing"){table="food_listings";allowed=["approved","rejected","hidden"]}
   else if(type==="order"){table="food_orders";allowed=["Accepted","Preparing","Ready","Completed","Rejected"]}
   else return send(res,400,{error:"Unknown Food record type."});
   if(!allowed.includes(status))return send(res,400,{error:"Invalid Food status."});
   const patch=type==="order"?{status,updated_at:new Date().toISOString()}:{status,review_note:note,reviewed_by:auth.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()};
   const{data,error}=await admin.from(table).update(patch).eq("id",id).select().single();
   if(error||!data)return send(res,404,{error:"Could not update this Food record. Check that the Food migration has been applied."});
   await audit(auth.user.id,"food_"+type+"_"+status,type,id,{status,review_note:note});
   return send(res,200,{record:data});
  }
  res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
 }
 if(req.method==="POST"){
  const b=req.body||{},id=String(b.verification_id||""),kind=String(b.document||"");
  const columns={trade_license:"trade_license_path",representative_id:"representative_id_path",authorization_letter:"authorization_letter_path"};
  const column=columns[kind];
  if(!id||!column)return send(res,400,{error:"Choose a valid employer document."});
  const auth=await requireAdmin(req,"users");
  if(auth.error)return send(res,auth.status,{error:auth.error});
  const {data:row,error}=await admin.from("company_verifications").select("id,company_name,"+column).eq("id",id).maybeSingle();
  if(error)return send(res,500,{error:"Could not find the employer verification record."});
  if(!row)return send(res,404,{error:"Employer verification record not found."});
  const path=row[column];
  if(!path)return send(res,404,{error:"This document was not submitted with the company form."});
  const {data,error:storageError}=await admin.storage.from("company-verification-documents").createSignedUrl(path,900,{download:false});
  if(storageError||!data?.signedUrl)return send(res,502,{error:"The document is recorded, but secure storage could not open it. Check that the company-verification-documents bucket and file exist. "+(storageError?.message||"")});
  return send(res,200,{url:data.signedUrl,company_name:row.company_name,document:kind});
 }
 if(req.method!=="GET"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireAdmin(req,"overview");if(auth.error)return send(res,auth.status,{error:auth.error});
 const p=auth.permissions;
 const [profiles,jobs,applications,moderation]=await Promise.all([
  p.includes("users")?admin.from("profiles").select("*").order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
  p.includes("jobs")?admin.from("jobs").select("*").order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
  p.includes("applications")?admin.from("applications").select("*").order("created_at",{ascending:false}).limit(1000):Promise.resolve({data:[],error:null}),
  p.some(x=>["products","rentals","hotels","shops","marketing"].includes(x))?admin.from("moderation_items").select("*").order("created_at",{ascending:false}).limit(1000):Promise.resolve({data:[],error:null})
 ]);
 if(profiles.error||jobs.error||applications.error||moderation.error)return send(res,500,{error:"Could not load administrator data. Confirm the ALEGN admin migration has been applied."});
 const {data:authUsers,error:userError}=p.includes("users")?await admin.auth.admin.listUsers({page:1,perPage:1000}):{data:{users:[]},error:null};
 if(userError)return send(res,500,{error:"Could not load account email addresses."});
 const emails=new Map((authUsers?.users||[]).map(u=>[u.id,u.email||""]));
 const users=(profiles.data||[]).map(u=>({...u,email:emails.get(u.id)||""}));
 const {data:employerApprovals,error:verificationError}=p.includes("users")?await admin.from("company_verifications").select("*").order("submitted_at",{ascending:false}).limit(500):{data:[],error:null};
 if(verificationError)return send(res,500,{error:"Could not load employer verification requests. Check the company verification migration."});
 const verifications=[];
 for(const v of employerApprovals||[]){const documents={};for(const [key,path] of Object.entries({trade_license:v.trade_license_path,representative_id:v.representative_id_path,authorization_letter:v.authorization_letter_path})){if(path){const {data:signed,error}=await admin.storage.from("company-verification-documents").createSignedUrl(path,3600);documents[key]={url:signed?.signedUrl||null,error:error?.message||null,path};}else{documents[key]={url:null,error:"No file was submitted.",path:null};}}const profile=users.find(u=>u.id===v.user_id)||null;verifications.push({...v,account_email:profile?.email||"",profile,documents});}
 const submittedUserIds=new Set(verifications.map(v=>v.user_id));
 for(const profile of users.filter(u=>u.role==="employer"&&u.employer_type==="company"&&!submittedUserIds.has(u.id))){
  verifications.push({id:"profile-"+profile.id,user_id:profile.id,company_name:profile.company_name||profile.full_name||"Company profile",representative_type:"not_submitted",status:"not_submitted",submitted_at:profile.created_at||null,account_email:profile.email||"",profile,documents:{trade_license:{url:null,error:"No verification request submitted.",path:null},representative_id:{url:null,error:"No verification request submitted.",path:null},authorization_letter:{url:null,error:"No verification request submitted.",path:null}}});
 }
 const counts={users:users.length,jobSeekers:users.filter(u=>u.role==="job_seeker").length,employers:users.filter(u=>u.role==="employer").length,jobs:(jobs.data||[]).length,pendingJobs:(jobs.data||[]).filter(j=>j.status==="pending").length,applications:(applications.data||[]).length,pendingModeration:(moderation.data||[]).filter(x=>x.status==="pending").length};
 return send(res,200,{users,jobs:jobs.data||[],applications:applications.data||[],moderation:moderation.data||[],employerApprovals:verifications,counts,admin:{role:auth.member.role,permissions:p}});
}