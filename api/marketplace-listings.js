import { admin, requireUser, send } from "./_lib/supabase.js";
const CATEGORIES=["Devices","Fashion","Rent","Hotels","Groceries"];
const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
export default async function handler(req,res){
 if(req.method==="GET"){
  const category=clean(req.query?.category,30),mine=req.query?.mine==="1";
  if(mine){
   const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
   const {data,error}=await admin.from("marketplace_listings").select("*").eq("owner_id",auth.user.id).order("created_at",{ascending:false}).limit(200);
   if(error)return send(res,500,{error:"Could not load your submissions."});
   return send(res,200,{listings:data||[]});
  }
  let query=admin.from("marketplace_listings").select("*").eq("status","approved").order("created_at",{ascending:false}).limit(300);
  if(category){if(!CATEGORIES.includes(category))return send(res,400,{error:"Unknown category."});query=query.eq("category",category);}
  const {data,error}=await query;if(error)return send(res,500,{error:"Could not load approved listings."});
  return send(res,200,{listings:data||[]});
 }
 if(req.method==="POST"){
  const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
  const b=req.body||{},category=clean(b.category,30),title=clean(b.title,140),description=clean(b.description,2500);
  if(!CATEGORIES.includes(category)||!title||!description)return send(res,400,{error:"Category, title and description are required."});
  const payload=(b.payload&&typeof b.payload==="object"&&!Array.isArray(b.payload))?b.payload:{};
  if(typeof payload.image==="string"&&payload.image.length>1800000)return send(res,413,{error:"Please use a smaller listing photo (maximum about 1.3 MB)."});
  const {data,error}=await admin.from("marketplace_listings").insert({owner_id:auth.user.id,category,title,description,payload,status:"pending"}).select("*").single();
  if(error)return send(res,500,{error:"Could not submit this listing. "+error.message});
  return send(res,201,{listing:data,message:"Submitted successfully. Your listing is pending Super Admin review."});
 }
 res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}