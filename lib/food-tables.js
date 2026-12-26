import {admin,requireUser,send} from "../api/_lib/supabase.js";
const clean=(v,n=120)=>String(v??"").trim().slice(0,n);
export default async function handler(req,res){
 if(req.method==="GET"&&req.query?.token){
  const token=clean(req.query.token,80);
  const{data:table,error}=await admin.from("food_tables").select("id,table_number,restaurant_id,is_active,food_restaurants!inner(id,business_name,status,logo_url,cover_url,city,area)").eq("qr_token",token).eq("is_active",true).maybeSingle();
  if(error||!table||table.food_restaurants.status!=="approved")return send(res,404,{error:"This restaurant table QR code is invalid or inactive."});
  return send(res,200,{table:{id:table.id,table_number:table.table_number},restaurant:table.food_restaurants});
 }
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const{data:restaurant}=await admin.from("food_restaurants").select("id,status").eq("owner_id",auth.user.id).maybeSingle();
 if(!restaurant)return send(res,404,{error:"Restaurant account not found."});
 if(restaurant.status!=="approved")return send(res,403,{error:"Your restaurant must be approved before managing tables."});
 if(req.method==="GET"){
  const{data,error}=await admin.from("food_tables").select("*").eq("restaurant_id",restaurant.id).order("created_at",{ascending:true});
  if(error)return send(res,500,{error:"Could not load restaurant tables."});
  return send(res,200,{tables:data||[]});
 }
 if(req.method==="POST"){
  const b=req.body||{},number=clean(b.table_number,60);
  if(!number)return send(res,400,{error:"Enter a table number or name."});
  const{data,error}=await admin.from("food_tables").insert({restaurant_id:restaurant.id,table_number:number}).select().single();
  if(error)return send(res,400,{error:error.code==="23505"?"That table already exists.": "Could not create table."});
  return send(res,201,{table:data});
 }
 if(req.method==="PATCH"){
  const b=req.body||{},id=clean(b.id,50);
  const{data,error}=await admin.from("food_tables").update({is_active:!!b.is_active}).eq("id",id).eq("restaurant_id",restaurant.id).select().single();
  if(error||!data)return send(res,404,{error:"Table not found."});
  return send(res,200,{table:data});
 }
 res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});
}