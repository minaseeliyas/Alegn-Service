import {admin,send} from "../api/_lib/supabase.js";
import {requireUser} from "../api/_lib/supabase.js";
const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
export default async function handler(req,res){
 if(req.method==="POST"){
  const b=req.body||{},restaurantId=clean(b.restaurant_id,50),customer=clean(b.customer_name),phone=clean(b.customer_phone,50),fulfillment=clean(b.fulfillment,50),items=Array.isArray(b.items)?b.items.slice(0,30):[];
  if(!restaurantId||!customer||!phone||!items.length||!["Restaurant delivery","Takeaway","Dine-in"].includes(fulfillment))return send(res,400,{error:"Complete customer details, items and fulfillment method."});
  if(fulfillment==="Restaurant delivery"&&!clean(b.delivery_address,500))return send(res,400,{error:"Enter the delivery address."});
  const{data:restaurant,error:rErr}=await admin.from("food_restaurants").select("id,status").eq("id",restaurantId).eq("status","approved").maybeSingle();
  if(rErr||!restaurant)return send(res,404,{error:"This restaurant is not currently accepting orders."});
  const ids=items.map(x=>clean(x.listing_id,50));
  const{data:valid,error}=await admin.from("food_listings").select("id,item_name,price").in("id",ids).eq("restaurant_id",restaurantId).eq("status","approved");
  if(error||!valid||valid.length!==ids.length)return send(res,400,{error:"One or more menu items are no longer available."});
  const normalized=items.map(x=>{const item=valid.find(v=>v.id===x.listing_id);const qty=Math.max(1,Math.min(30,Number(x.quantity)||1));return{listing_id:item.id,name:item.item_name,price:Number(item.price),quantity:qty}});
  const total=normalized.reduce((s,x)=>s+x.price*x.quantity,0);
  let table=null;
  if(fulfillment==="Dine-in"){
   const tableId=clean(b.table_id,50);
   if(!tableId)return send(res,400,{error:"Scan the restaurant table QR code to place a dine-in order."});
   const{data:t}=await admin.from("food_tables").select("id,table_number,restaurant_id,is_active").eq("id",tableId).eq("restaurant_id",restaurantId).eq("is_active",true).maybeSingle();
   if(!t)return send(res,400,{error:"This table QR code is invalid or inactive."});
   table=t;
  }
  const{data:order,error:insertError}=await admin.from("food_orders").insert({restaurant_id:restaurantId,customer_name:customer,customer_phone:phone,items:normalized,total,fulfillment,delivery_address:fulfillment==="Restaurant delivery"?clean(b.delivery_address,500):null,table_id:table?.id||null,table_number:table?.table_number||null,order_channel:table?"QR table":"Online"}).select().single();
  if(insertError)return send(res,500,{error:"Could not place your order."});
  return send(res,201,{order,message:"Your order has been sent to the restaurant."});
 }
 if(req.method==="GET"){
  const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
  const{data:r}=await admin.from("food_restaurants").select("id").eq("owner_id",auth.user.id).maybeSingle();
  if(!r)return send(res,404,{error:"Restaurant account not found."});
  const{data,error}=await admin.from("food_orders").select("*").eq("restaurant_id",r.id).order("created_at",{ascending:false});
  if(error)return send(res,500,{error:"Could not load restaurant orders."});
  return send(res,200,{orders:data||[]});
 }
 if(req.method==="PATCH"){
  const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
  const b=req.body||{},id=clean(b.id,50),status=clean(b.status,30);
  if(!["Accepted","Preparing","Ready","Completed","Rejected"].includes(status))return send(res,400,{error:"Choose a valid order status."});
  const{data:r}=await admin.from("food_restaurants").select("id").eq("owner_id",auth.user.id).maybeSingle();
  if(!r)return send(res,404,{error:"Restaurant account not found."});
  const{data,error}=await admin.from("food_orders").update({status,updated_at:new Date().toISOString()}).eq("id",id).eq("restaurant_id",r.id).select().single();
  if(error||!data)return send(res,404,{error:"Order not found or could not be updated."});
  return send(res,200,{order:data});
 }
 res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});
}
