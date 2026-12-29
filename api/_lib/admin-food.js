import {admin,send} from "./supabase.js";
import {requireAdmin,audit} from "../admin/_access.js";
export default async function handler(req,res){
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
