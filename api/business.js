import {admin,send,requireUser} from "./_lib/supabase.js";

const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
const num=(v,min=0)=>{const x=Number(v);return Number.isFinite(x)&&x>=min?x:null;};
async function context(req){
 const auth=await requireUser(req);if(auth.error)return {error:auth.error,status:auth.status};
 const {data:accounts,error}=await admin.from("business_accounts").select("*").eq("owner_id",auth.user.id).eq("status","active").order("created_at");
 if(error)return {error:"Business workspace is not initialized. Apply supabase/business-erp-crm.sql first.",status:503};
 if(!accounts?.length)return {error:"No active restaurant or hotel workspace is linked to this account. Ask ALEGN Super Admin to activate your business workspace.",status:403};
 const id=clean(req.query?.business_id||req.body?.business_id,50);
 const business=accounts.find(x=>x.id===id)||accounts[0];
 return {user:auth.user,business,accounts};
}
async function log(business,user,action,type,id,details={}){
 await admin.from("business_audit_logs").insert({business_id:business.id,actor_id:user.id,action,entity_type:type,entity_id:String(id||""),details});
}
export default async function handler(req,res){
 const ctx=await context(req);if(ctx.error)return send(res,ctx.status,{error:ctx.error});
 const {business,user,accounts}=ctx;
 if(req.method==="GET"){
  const [customers,inventory,expenses,staff,orders,reservations]=await Promise.all([
   admin.from("business_customers").select("*").eq("business_id",business.id).order("created_at",{ascending:false}).limit(500),
   admin.from("business_inventory").select("*").eq("business_id",business.id).order("item_name").limit(500),
   admin.from("business_expenses").select("*").eq("business_id",business.id).order("expense_date",{ascending:false}).limit(500),
   admin.from("business_staff").select("*").eq("business_id",business.id).order("created_at",{ascending:false}).limit(300),
   business.source_restaurant_id?admin.from("food_orders").select("*").eq("restaurant_id",business.source_restaurant_id).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
   business.business_type==="hotel"?admin.from("hotel_reservations").select("*").eq("business_id",business.id).order("check_in",{ascending:false}).limit(500):Promise.resolve({data:[],error:null})
  ]);
  const results=[customers,inventory,expenses,staff,orders,reservations];if(results.some(x=>x.error))return send(res,500,{error:"Could not load the business workspace data."});
  const totalSales=(orders.data||[]).reduce((s,x)=>s+Number(x.total||0),0);
  const totalExpenses=(expenses.data||[]).reduce((s,x)=>s+Number(x.amount||0),0);
  return send(res,200,{business,accounts,customers:customers.data||[],inventory:inventory.data||[],expenses:expenses.data||[],staff:staff.data||[],orders:orders.data||[],reservations:reservations.data||[],metrics:{customers:customers.data?.length||0,orders:orders.data?.length||0,sales:totalSales,expenses:totalExpenses,lowStock:(inventory.data||[]).filter(x=>Number(x.quantity)<=Number(x.reorder_level)).length,pendingReservations:(reservations.data||[]).filter(x=>x.status==="pending").length}});
 }
 if(req.method==="POST"){
  const b=req.body||{},action=clean(b.action,40);let table,record;
  if(action==="customer"){
   const full_name=clean(b.full_name,160),phone=clean(b.phone,50);if(!full_name||!phone)return send(res,400,{error:"Customer name and phone are required."});
   table="business_customers";record={business_id:business.id,full_name,phone,email:clean(b.email,180)||null,notes:clean(b.notes,1000),tags:Array.isArray(b.tags)?b.tags.slice(0,10).map(x=>clean(x,30)):[]};
  }else if(action==="inventory"){
   const item_name=clean(b.item_name,160),quantity=num(b.quantity),reorder_level=num(b.reorder_level),unit_cost=num(b.unit_cost);
   if(!item_name||quantity===null||reorder_level===null||unit_cost===null)return send(res,400,{error:"Enter an item name and valid non-negative stock, reorder level and unit cost."});
   table="business_inventory";record={business_id:business.id,item_name,category:clean(b.category,80)||"General",unit:clean(b.unit,30)||"pcs",quantity,reorder_level,unit_cost,supplier_name:clean(b.supplier_name,160)||null};
  }else if(action==="expense"){
   const title=clean(b.title,160),amount=num(b.amount,0.01);if(!title||amount===null)return send(res,400,{error:"Enter an expense title and amount greater than zero."});
   table="business_expenses";record={business_id:business.id,title,category:clean(b.category,80)||"Other",amount,expense_date:clean(b.expense_date,10)||new Date().toISOString().slice(0,10),notes:clean(b.notes,1000)};
  }else if(action==="staff"){
   const full_name=clean(b.full_name,160),job_title=clean(b.job_title,100);if(!full_name||!job_title)return send(res,400,{error:"Staff name and job title are required."});
   table="business_staff";record={business_id:business.id,full_name,phone:clean(b.phone,50)||null,email:clean(b.email,180)||null,job_title,role:["owner","manager","cashier","kitchen","inventory","receptionist","housekeeping","accountant","staff"].includes(b.role)?b.role:"staff"};
  }else if(action==="reservation"){
   if(business.business_type!=="hotel")return send(res,403,{error:"Hotel reservations are available for hotel workspaces."});
   const check_in=clean(b.check_in,10),check_out=clean(b.check_out,10),total_amount=num(b.total_amount);
   if(!clean(b.guest_name,160)||!clean(b.guest_phone,50)||!clean(b.room_name,100)||!/^\d{4}-\d{2}-\d{2}$/.test(check_in)||!/^\d{4}-\d{2}-\d{2}$/.test(check_out)||check_out<=check_in||total_amount===null)return send(res,400,{error:"Complete guest, room, dates and valid amount. Check-out must be after check-in."});
   table="hotel_reservations";record={business_id:business.id,guest_name:clean(b.guest_name,160),guest_phone:clean(b.guest_phone,50),room_name:clean(b.room_name,100),check_in,check_out,guests:Math.max(1,Math.min(30,Number(b.guests)||1)),total_amount,status:"pending",notes:clean(b.notes,1000)};
  }else return send(res,400,{error:"Unknown business action."});
  const {data,error}=await admin.from(table).insert(record).select().single();if(error)return send(res,500,{error:"Could not save this record. "+error.message});
  await log(business,user,"create",action,data.id);return send(res,201,{record:data,message:"Saved successfully."});
 }
 if(req.method==="PATCH"){
  const b=req.body||{},type=clean(b.type,30),id=clean(b.id,50),status=clean(b.status,30);if(!id)return send(res,400,{error:"Record ID is required."});
  let table,patch;
  if(type==="inventory"){table="business_inventory";const quantity=num(b.quantity);if(quantity===null)return send(res,400,{error:"Enter a valid stock quantity."});patch={quantity,updated_at:new Date().toISOString()};}
  else if(type==="reservation"&&business.business_type==="hotel"){table="hotel_reservations";if(!["confirmed","checked_in","checked_out","cancelled"].includes(status))return send(res,400,{error:"Invalid reservation status."});patch={status};}
  else if(type==="staff"){table="business_staff";if(!["active","inactive"].includes(status))return send(res,400,{error:"Invalid staff status."});patch={status};}
  else return send(res,400,{error:"Unsupported update."});
  const {data,error}=await admin.from(table).update(patch).eq("id",id).eq("business_id",business.id).select().maybeSingle();if(error||!data)return send(res,404,{error:"Record not found or update failed."});
  await log(business,user,"update",type,id,patch);return send(res,200,{record:data});
 }
 res.setHeader("Allow","GET,POST,PATCH");return send(res,405,{error:"Method not allowed."});
}
