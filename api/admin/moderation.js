import {admin,send} from "../_lib/supabase.js";
import {requireAdmin,audit} from "./_access.js";
import {adminListings} from "../../lib/marketplace.js";
const section={product:"products",rental:"rentals",hotel:"hotels",shop:"shops",marketing:"marketing"};
export default async function handler(req,res){
 if(String(req.query?.resource||"")==="marketplace-listings")return adminListings(req,res);
 const auth=await requireAdmin(req,"overview");if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  const category=String(req.query?.category||"");
  if(!section[category]||!auth.permissions.includes(section[category]))return send(res,403,{error:"You do not have permission for this content department."});
  const {data,error}=await admin.from("moderation_items").select("*").eq("category",category).order("created_at",{ascending:false}).limit(500);
  if(error)return send(res,500,{error:"Could not load moderation queue."});
  return send(res,200,{items:data});
 }
 if(req.method==="PATCH"){
  const {id,status,review_note}=req.body||{};
  if(!id||!["approved","rejected","hidden"].includes(status))return send(res,400,{error:"Content ID and valid moderation decision are required."});
  const {data:item,error:lookupError}=await admin.from("moderation_items").select("id,category").eq("id",id).maybeSingle();
  if(lookupError||!item)return send(res,404,{error:"Moderation item not found."});
  if(!auth.permissions.includes(section[item.category]))return send(res,403,{error:"You cannot moderate this department."});
  const {data,error}=await admin.from("moderation_items").update({status,reviewed_by:auth.user.id,reviewed_at:new Date().toISOString(),review_note:String(review_note||"").slice(0,1000),updated_at:new Date().toISOString()}).eq("id",id).select().single();
  if(error)return send(res,400,{error:"Could not update moderation status."});
  await audit(auth.user.id,"content_"+status,item.category,id,{status});
  return send(res,200,{item:data});
 }
 res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}