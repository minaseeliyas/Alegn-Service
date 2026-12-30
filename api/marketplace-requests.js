import {admin,requireUser,send} from "./_lib/supabase.js";
const clean=(v,n=1200)=>String(v??"").trim().slice(0,n);
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const b=req.body||{},listingId=clean(b.listing_id,50),name=clean(b.name,120),phone=clean(b.phone,40),message=clean(b.message,1200),category=clean(b.category,30);
 if(!listingId||!name||!phone)return send(res,400,{error:"Listing, name and phone number are required."});
 const {data:listing,error:lookup}=await admin.from("marketplace_listings").select("id,owner_id,category,title,status").eq("id",listingId).eq("status","approved").maybeSingle();
 if(lookup||!listing)return send(res,404,{error:"This listing is no longer available."});
 if(listing.owner_id===auth.user.id)return send(res,400,{error:"You cannot send an enquiry to your own listing."});
 const actualCategory=listing.category;
 if(category&&category!==actualCategory)return send(res,400,{error:"Listing category mismatch."});
 const body=[name+" · "+phone,message].filter(Boolean).join("\n\n");
 const {data:conversation,error:conversationError}=await admin.from("conversations").insert({participant_one:auth.user.id,participant_two:listing.owner_id,listing_id:listing.id,category:actualCategory,listing_title:listing.title,last_message:body,last_message_at:new Date().toISOString()}).select().single();
 if(conversationError)return send(res,500,{error:"Could not create your enquiry conversation. "+conversationError.message});
 const {data:sent,error:messageError}=await admin.from("messages").insert({conversation_id:conversation.id,sender_id:auth.user.id,body}).select().single();
 if(messageError){await admin.from("conversations").delete().eq("id",conversation.id);return send(res,500,{error:"Could not send your enquiry. "+messageError.message});}
 return send(res,201,{conversation_id:conversation.id,message:sent,message_text:"Your enquiry has been sent to the listing owner through ALEGN Messages."});
}