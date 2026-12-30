import {admin,send} from "../_lib/supabase.js";
import {requireAdmin,audit} from "./_access.js";
const allowed={Devices:"products",Fashion:"products",Groceries:"products",Rent:"rentals",Hotels:"hotels"};
export default async function handler(req,res){
 const auth=await requireAdmin(req,"overview");if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  if(auth.member.role!=="super_admin"&&!auth.permissions.some(p=>["products","rentals","hotels"].includes(p)))return send(res,403,{error:"You cannot review marketplace listings."});
  const category=String(req.query?.category||"");
  let q=admin.from("marketplace_listings").select("*").order("created_at",{ascending:false}).limit(500);
  if(category){if(!allowed[category])return send(res,400,{error:"Invalid category."});if(!auth.permissions.includes(allowed[category]))return send(res,403,{error:"You cannot review this category."});q=q.eq("category",category);}
  else if(auth.member.role!=="super_admin")q=q.in("category",Object.keys(allowed).filter(c=>auth.permissions.includes(allowed[c])));
  const {data,error}=await q;if(error)return send(res,500,{error:"Could not load marketplace review queue."});
  return send(res,200,{listings:data||[]});
 }
 if(req.method==="PATCH"){
  const {id,status,review_note}=req.body||{};if(!id||!["approved","rejected","hidden"].includes(status))return send(res,400,{error:"Listing ID and valid decision are required."});
  const {data:old,error:lookup}=await admin.from("marketplace_listings").select("id,category").eq("id",id).maybeSingle();
  if(lookup||!old)return send(res,404,{error:"Listing not found."});
  if(!auth.permissions.includes(allowed[old.category]))return send(res,403,{error:"You cannot review this category."});
  const {data,error}=await admin.from("marketplace_listings").update({status,updated_at:new Date().toISOString(),reviewed_by:auth.user.id,reviewed_at:new Date().toISOString(),review_note:String(review_note||"").slice(0,1000)}).eq("id",id).select().single();
  if(error)return send(res,500,{error:"Could not update listing status."});
  await audit(auth.user.id,"marketplace_"+status,old.category,id,{status});
  return send(res,200,{listing:data});
 }
 res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}