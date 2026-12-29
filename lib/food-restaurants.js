import {admin,supabase,requireUser,send} from "../api/_lib/supabase.js";
const clean=(v,n=2000)=>String(v??"").trim().slice(0,n);
async function uploadData(ownerId,data,name){
 if(!data)return null;
 const m=String(data).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
 if(!m)throw new Error("Only JPG, PNG or WEBP images are accepted.");
 const bytes=Buffer.from(m[2],"base64");if(bytes.length>5*1024*1024)throw new Error("Each image must be 5 MB or smaller.");
 const ext=m[1].split("/")[1].replace("jpeg","jpg"),path=ownerId+"/"+crypto.randomUUID()+"."+ext;
 const{error}=await admin.storage.from("food-media").upload(path,bytes,{contentType:m[1],upsert:false});
 if(error)throw new Error("Image upload failed: "+error.message);
 const{data:pub}=admin.storage.from("food-media").getPublicUrl(path);return pub.publicUrl;
}
export default async function handler(req,res){
 if(req.method==="GET"){
  const auth=await requireUser(req);
  if(!auth.error){
   const{data:restaurant,error}=await admin.from("food_restaurants").select("*").eq("owner_id",auth.user.id).maybeSingle();
   if(error)return send(res,500,{error:"Could not load restaurant account. Apply the Food SQL migration."});
   if(restaurant){
   const [l,o]=await Promise.all([
    admin.from("food_listings").select("*").eq("restaurant_id",restaurant.id).order("created_at",{ascending:false}),
    admin.from("food_orders").select("*").eq("restaurant_id",restaurant.id).order("created_at",{ascending:false})
   ]);
   if(l.error||o.error)return send(res,500,{error:"Could not load your restaurant dashboard."});
   return send(res,200,{restaurant,listings:l.data||[],orders:o.data||[]});
   }
  }
  const{data:restaurants,error}=await admin.from("food_restaurants").select("id,business_name,business_type,description,city,area,phone,services,logo_url,cover_url,status").eq("status","approved").order("created_at",{ascending:false});
  if(error)return send(res,500,{error:"Food marketplace is not initialized. Apply the Food SQL migration."});
  const ids=(restaurants||[]).map(x=>x.id);
  const{data:listings,error:listError}=await admin.from("food_listings").select("*").in("restaurant_id",ids.length?ids:["00000000-0000-0000-0000-000000000000"]).eq("status","approved").order("created_at",{ascending:false});
  if(listError)return send(res,500,{error:"Could not load approved food menus."});
  return send(res,200,{restaurants:restaurants||[],listings:listings||[]});
 }
 if(req.method==="POST"){
  const b=req.body||{},action=String(b.action||"");
  if(action==="register"){
   const email=clean(b.email,180).toLowerCase(),password=String(b.password||"");
   if(!/^\S+@\S+\.\S+$/.test(email)||password.length<8)return send(res,400,{error:"Enter a valid email and a password with at least 8 characters."});
   const required=["business_name","business_type","description","city","area","address","contact_person","phone"];
   if(required.some(k=>!clean(b[k])))return send(res,400,{error:"Complete all required restaurant information."});
   const{data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{pending_role:"food_restaurant",business_name:clean(b.business_name)}});
   if(createError)return send(res,400,{error:/already|exists|registered/i.test(createError.message)?"This email already has an account. Sign in instead.":createError.message});
   try{
    const [logo,cover,sample]=await Promise.all([uploadData(created.user.id,b.logo,"logo"),uploadData(created.user.id,b.cover,"cover"),uploadData(created.user.id,b.sample_food,"food")]);
    const row={owner_id:created.user.id,business_name:clean(b.business_name,180),business_type:clean(b.business_type,60),description:clean(b.description,3000),city:clean(b.city,100),area:clean(b.area,100),address:clean(b.address,300),contact_person:clean(b.contact_person,150),phone:clean(b.phone,50),email,services:clean(b.services,200),logo_url:logo,cover_url:cover,sample_food_url:sample,status:"pending"};
    const{data:restaurant,error}=await admin.from("food_restaurants").insert(row).select().single();
    if(error)throw new Error("Could not save restaurant application. "+error.message);
    const{data:sessionData,error:loginError}=await supabase.auth.signInWithPassword({email,password});
    if(loginError)throw new Error("Account was created but automatic sign-in failed. Please sign in.");
    return send(res,201,{restaurant,session:sessionData.session,message:"Restaurant application submitted. It is pending Super Admin approval."});
   }catch(e){await admin.auth.admin.deleteUser(created.user.id);return send(res,400,{error:e.message||"Could not submit restaurant application."});}
  }
  const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
  if(action==="listing"){
   const{data:restaurant,error}=await admin.from("food_restaurants").select("id,status").eq("owner_id",auth.user.id).maybeSingle();
   if(error||!restaurant)return send(res,404,{error:"Register your restaurant first."});
   if(restaurant.status!=="approved")return send(res,403,{error:"Your restaurant must be approved before submitting menu items."});
   const item={restaurant_id:restaurant.id,owner_id:auth.user.id,item_name:clean(b.item_name,180),price:Number(b.price),category:clean(b.category,80)||"Other",description:clean(b.description,2000),photo_url:await uploadData(auth.user.id,b.photo,"menu"),status:"pending"};
   if(!item.item_name||!Number.isFinite(item.price)||item.price<=0)return send(res,400,{error:"Enter a menu item name and valid price."});
   const{data,error:insertError}=await admin.from("food_listings").insert(item).select().single();
   if(insertError)return send(res,500,{error:"Could not submit menu item."});
   return send(res,201,{listing:data,message:"Menu item submitted for Super Admin approval."});
  }
 }
 res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}
