import {admin,requireUser,send} from "../api/_lib/supabase.js";
import {requireAdmin,audit} from "../api/admin/_access.js";
const CATEGORIES=["Devices","Fashion","Rent","Hotels","Groceries"];
const allowed={Devices:"products",Fashion:"products",Groceries:"products",Rent:"rentals",Hotels:"hotels"};
const clean=(v,n=1200)=>String(v??"").trim().slice(0,n);
export async function listings(req,res){
 if(req.method==="GET"){
  const category=clean(req.query?.category,30),mine=req.query?.mine==="1";
  if(mine){const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});const {data,error}=await admin.from("marketplace_listings").select("*").eq("owner_id",auth.user.id).order("created_at",{ascending:false}).limit(200);if(error)return send(res,500,{error:"Could not load your submissions."});return send(res,200,{listings:data||[]});}
  let q=admin.from("marketplace_listings").select("*").eq("status","approved").order("created_at",{ascending:false}).limit(300);
  if(category){if(!CATEGORIES.includes(category))return send(res,400,{error:"Unknown category."});q=q.eq("category",category);}
  const {data,error}=await q;if(error)return send(res,500,{error:"Could not load approved listings."});return send(res,200,{listings:data||[]});
 }
 if(req.method==="POST"){
  const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
  const b=req.body||{},category=clean(b.category,30),title=clean(b.title,140),description=clean(b.description,2500);
  if(!CATEGORIES.includes(category)||!title||!description)return send(res,400,{error:"Category, title and description are required."});
  const payload=b.payload&&typeof b.payload==="object"&&!Array.isArray(b.payload)?b.payload:{};
  if(typeof payload.image==="string"&&payload.image.length>1800000)return send(res,413,{error:"Please use a smaller listing photo (maximum about 1.3 MB)."});
  const {data,error}=await admin.from("marketplace_listings").insert({owner_id:auth.user.id,category,title,description,payload,status:"pending"}).select("*").single();
  if(error)return send(res,500,{error:"Could not submit this listing. "+error.message});
  return send(res,201,{listing:data,message:"Submitted successfully. Your listing is pending Super Admin review."});
 }
 res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});
}
export async function requests(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const b=req.body||{},listingId=clean(b.listing_id,50),name=clean(b.name,120),phone=clean(b.phone,40),message=clean(b.message,1200),category=clean(b.category,30);
 if(!listingId||!name||!phone)return send(res,400,{error:"Listing, name and phone number are required."});
 const {data:listing,error:lookup}=await admin.from("marketplace_listings").select("id,owner_id,category,title,status").eq("id",listingId).eq("status","approved").maybeSingle();
 if(lookup||!listing)return send(res,404,{error:"This listing is no longer available."});
 if(listing.owner_id===auth.user.id)return send(res,400,{error:"You cannot send an enquiry to your own listing."});
 if(category&&category!==listing.category)return send(res,400,{error:"Listing category mismatch."});
 const body=[name+" · "+phone,message].filter(Boolean).join("\n\n");
 const {data:conversation,error:ce}=await admin.from("conversations").insert({participant_one:auth.user.id,participant_two:listing.owner_id,listing_id:listing.id,category:listing.category,listing_title:listing.title,last_message:body,last_message_at:new Date().toISOString()}).select().single();
 if(ce)return send(res,500,{error:"Could not create your enquiry conversation. "+ce.message});
 const {data:sent,error:me}=await admin.from("messages").insert({conversation_id:conversation.id,sender_id:auth.user.id,body}).select().single();
 if(me){await admin.from("conversations").delete().eq("id",conversation.id);return send(res,500,{error:"Could not send your enquiry. "+me.message});}
 return send(res,201,{conversation_id:conversation.id,message:sent,message_text:"Your enquiry has been sent to the listing owner through ALEGN Messages."});
}
export async function adminListings(req,res){
 const auth=await requireAdmin(req,"overview");if(auth.error)return send(res,auth.status,{error:auth.error});
 if(req.method==="GET"){
  if(auth.member.role!=="super_admin"&&!auth.permissions.some(p=>["products","rentals","hotels"].includes(p)))return send(res,403,{error:"You cannot review marketplace listings."});
  const category=String(req.query?.category||"");let q=admin.from("marketplace_listings").select("*").order("created_at",{ascending:false}).limit(500);
  if(category){if(!allowed[category])return send(res,400,{error:"Invalid category."});if(!auth.permissions.includes(allowed[category]))return send(res,403,{error:"You cannot review this category."});q=q.eq("category",category);}
  else if(auth.member.role!=="super_admin")q=q.in("category",Object.keys(allowed).filter(c=>auth.permissions.includes(allowed[c])));
  const {data,error}=await q;if(error)return send(res,500,{error:"Could not load marketplace review queue."});
  let listingsData=(data||[]).map(x=>({...x,source:"marketplace"}));
  if(!category||category==="Hotels"){
   if(auth.member.role==="super_admin"||auth.permissions.includes("hotels")){
    const {data:rooms,error:roomError}=await admin.from("room_listings").select("id,owner_id,title,description,room_type,city,area,address,price_per_night,capacity,amenities,images,status,created_at").order("created_at",{ascending:false}).limit(300);
    if(!roomError)listingsData=listingsData.concat((rooms||[]).map(x=>({id:"room:"+x.id,source:"room_listing",category:"Hotels",title:x.title,description:x.description,payload:{subcategory:x.room_type,location:[x.area,x.city].filter(Boolean).join(", "),price_display:"ETB "+x.price_per_night+" / night",image:x.images?.[0]||"",images:x.images||[],capacity:x.capacity,amenities:x.amenities,address:x.address},status:x.status,created_at:x.created_at,owner_id:x.owner_id})));
   }
  }
  return send(res,200,{listings:listingsData});
 }
 if(req.method==="PATCH"){
  const {id,status,review_note}=req.body||{};if(!id||!["approved","rejected","hidden","pending"].includes(status))return send(res,400,{error:"Listing ID and valid decision are required."});
  if(String(id).startsWith("room:")){
   if(!auth.permissions.includes("hotels"))return send(res,403,{error:"You cannot review hotel listings."});
   if(!["approved","rejected"].includes(status))return send(res,400,{error:"Hotel rooms can be approved or rejected."});
   const roomId=String(id).slice(5),{data:room,error:roomError}=await admin.from("room_listings").update({status}).eq("id",roomId).select().maybeSingle();
   if(roomError||!room)return send(res,404,{error:"Hotel room listing not found or could not be updated."});
   await audit(auth.user.id,"hotel_room_"+status,"room_listing",roomId,{status});
   return send(res,200,{listing:{...room,id:"room:"+room.id,category:"Hotels",source:"room_listing"}});
  }
  const {data:old,error:lookup}=await admin.from("marketplace_listings").select("id,category").eq("id",id).maybeSingle();if(lookup||!old)return send(res,404,{error:"Listing not found."});
  if(!auth.permissions.includes(allowed[old.category]))return send(res,403,{error:"You cannot review this category."});
  const patch={status,updated_at:new Date().toISOString(),review_note:String(review_note||"").slice(0,1000)};
  if(status==="approved"||status==="rejected"||status==="hidden"){patch.reviewed_by=auth.user.id;patch.reviewed_at=new Date().toISOString();}
  const {data,error}=await admin.from("marketplace_listings").update(patch).eq("id",id).select().single();if(error)return send(res,500,{error:"Could not update listing status."});
  await audit(auth.user.id,"marketplace_"+status,old.category,id,{status});return send(res,200,{listing:data});
 }
 res.setHeader("Allow","GET, PATCH");return send(res,405,{error:"Method not allowed."});
}