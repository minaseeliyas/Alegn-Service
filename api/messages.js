import {admin,send,requireUser} from "./_lib/supabase.js";
import {requireAdmin} from "./admin/_access.js";

const CATEGORIES=["Devices","Jobs","Foods","Hotels","Fashion","Rent","Groceries"];
const clean=(v,n=4000)=>String(v??"").trim().slice(0,n);
const fail=(res,status,error)=>send(res,status,{error});
async function isParticipant(conversation,userId){
 return conversation && (conversation.participant_one===userId || conversation.participant_two===userId);
}
async function adminMode(req){
 const auth=await requireAdmin(req,"audit");
 if(auth.error)return {error:auth.error,status:auth.status};
 if(auth.member.role!=="super_admin")return {error:"Only the Super Administrator can review platform conversations.",status:403};
 return auth;
}
export default async function handler(req,res){
 if(!["GET","POST","PATCH"].includes(req.method)){res.setHeader("Allow","GET,POST,PATCH");return fail(res,405,"Method not allowed.");}
 const action=clean(req.method==="GET"?req.query?.action:req.body?.action,40);
 const isAdmin=action.startsWith("admin_");
 const auth=isAdmin?await adminMode(req):await requireUser(req);
 if(auth.error)return fail(res,auth.status,auth.error);
 const user=auth.user;
 if(req.method==="GET" && action==="conversations"){
  const {data,error}=await admin.from("conversations").select("*")
   .or("participant_one.eq."+user.id+",participant_two.eq."+user.id)
   .order("last_message_at",{ascending:false}).limit(100);
  if(error)return fail(res,500,"Could not load your conversations.");
  const ids=[...new Set((data||[]).flatMap(c=>[c.participant_one,c.participant_two]))];
  const {data:profiles}=ids.length?await admin.from("profiles").select("id,full_name,role").in("id",ids):{data:[]};
  const names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"ALEGN user"]));
  return send(res,200,{conversations:(data||[]).map(c=>({...c,other_user_id:c.participant_one===user.id?c.participant_two:c.participant_one,other_user_name:names.get(c.participant_one===user.id?c.participant_two:c.participant_one)||"ALEGN user"}))});
 }
 if(req.method==="GET" && action==="thread"){
  const id=clean(req.query?.conversation_id,60);if(!id)return fail(res,400,"Conversation ID is required.");
  const {data:conversation,error}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();
  if(error||!conversation)return fail(res,404,"Conversation not found.");
  if(!await isParticipant(conversation,user.id))return fail(res,403,"You are not a participant in this conversation.");
  const {data:messages,error:messageError}=await admin.from("messages").select("*").eq("conversation_id",id).order("created_at",{ascending:true}).limit(500);
  if(messageError)return fail(res,500,"Could not load this conversation.");
  await admin.from("messages").update({read_at:new Date().toISOString()}).eq("conversation_id",id).neq("sender_id",user.id).is("read_at",null);
  return send(res,200,{conversation,messages:messages||[]});
 }
 if(req.method==="GET" && action==="admin_conversations"){
  const {data,error}=await admin.from("conversations").select("*").order("last_message_at",{ascending:false}).limit(500);
  if(error)return fail(res,500,"Could not load platform conversations. Apply the messaging SQL migration first.");
  const ids=[...new Set((data||[]).flatMap(c=>[c.participant_one,c.participant_two]))];
  const {data:profiles}=ids.length?await admin.from("profiles").select("id,full_name,role").in("id",ids):{data:[]};
  const names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"ALEGN user"]));
  return send(res,200,{conversations:(data||[]).map(c=>({...c,participant_one_name:names.get(c.participant_one)||"ALEGN user",participant_two_name:names.get(c.participant_two)||"ALEGN user"}))});
 }
 if(req.method==="GET" && action==="admin_thread"){
  const id=clean(req.query?.conversation_id,60);if(!id)return fail(res,400,"Conversation ID is required.");
  const {data:conversation,error}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();
  if(error||!conversation)return fail(res,404,"Conversation not found.");
  const {data:messages,error:messageError}=await admin.from("messages").select("*").eq("conversation_id",id).order("created_at",{ascending:true}).limit(500);
  if(messageError)return fail(res,500,"Could not load this conversation.");
  return send(res,200,{conversation,messages:messages||[]});
 }
 if(req.method==="POST" && action==="start"){
  const b=req.body||{},recipient=clean(b.recipient_id,60),category=clean(b.category,30),title=clean(b.listing_title,180),listingId=clean(b.listing_id,60)||null;
  if(!recipient||recipient===user.id)return fail(res,400,"Choose a valid listing owner.");
  if(!CATEGORIES.includes(category))return fail(res,400,"Choose a valid ALEGN category.");
  const {data:target}=await admin.auth.admin.getUserById(recipient);
  if(!target?.user)return fail(res,404,"Listing owner account not found.");
  if(listingId){
   const {data:listing}=await admin.from("marketplace_listings").select("id,owner_id,category,title,status").eq("id",listingId).maybeSingle();
   if(!listing||listing.owner_id!==recipient||listing.status!=="approved")return fail(res,404,"This listing is not available for messaging.");
  }
  const one=user.id<recipient?user.id:recipient,two=user.id<recipient?recipient:user.id;
  let query=admin.from("conversations").select("*").eq("participant_one",one).eq("participant_two",two).eq("category",category).eq("listing_title",title);
  if(listingId)query=query.eq("listing_id",listingId);else query=query.is("listing_id",null);
  const {data:existing,error:lookupError}=await query.maybeSingle();
  if(lookupError)return fail(res,500,"Could not open the conversation.");
  if(existing)return send(res,200,{conversation:existing});
  const {data:conversation,error}=await admin.from("conversations").insert({participant_one:one,participant_two:two,listing_id:listingId,category,listing_title:title}).select().single();
  if(error)return fail(res,500,"Could not start this conversation.");
  return send(res,201,{conversation});
 }
 if(req.method==="POST" && action==="send"){
  const b=req.body||{},id=clean(b.conversation_id,60),body=clean(b.body,4000);
  if(!id||!body)return fail(res,400,"Write a message before sending.");
  const {data:conversation}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();
  if(!conversation||!await isParticipant(conversation,user.id))return fail(res,403,"You cannot send messages in this conversation.");
  const {data:message,error}=await admin.from("messages").insert({conversation_id:id,sender_id:user.id,body}).select().single();
  if(error)return fail(res,500,"Your message could not be sent.");
  await admin.from("conversations").update({last_message:body.slice(0,180),last_message_at:message.created_at}).eq("id",id);
  return send(res,201,{message});
 }
 if(req.method==="POST" && action==="admin_reply"){
  const b=req.body||{},id=clean(b.conversation_id,60),body=clean(b.body,4000);
  if(!id||!body)return fail(res,400,"Write a message before sending.");
  const {data:conversation}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();
  if(!conversation)return fail(res,404,"Conversation not found.");
  const {data:message,error}=await admin.from("messages").insert({conversation_id:id,sender_id:user.id,body}).select().single();
  if(error)return fail(res,500,"Your admin reply could not be sent.");
  await admin.from("conversations").update({last_message:body.slice(0,180),last_message_at:message.created_at}).eq("id",id);
  return send(res,201,{message});
 }
 return fail(res,400,"Unsupported messaging action.");
}
