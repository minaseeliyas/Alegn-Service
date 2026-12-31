import {supabase,admin,send,requireUser} from "./_lib/supabase.js";
import {requireAdmin} from "./admin/_access.js";
import {createClient} from "@supabase/supabase-js";
import {handleAi} from "../lib/ai-automation.js";
export default async function handler(req,res){
 if(!["POST","GET","PATCH"].includes(req.method)){res.setHeader("Allow","GET, POST, PATCH");return send(res,405,{error:"Method not allowed."});}
 const b=req.method==="GET"?(req.query||{}):(req.body||{}),rawAction=String(req.query?.action||b.action||"").trim().toLowerCase(),action=({signin:"login","sign-in":"login",sign_in:"login",register:"signup","create-account":"signup",create_account:"signup"}[rawAction]||rawAction),email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
 if(action.startsWith("ai_"))return handleAi(req,res,action.slice(3));
 if(action==="report_listing"){
  const clean=(v,max=1000)=>String(v||"").replace(/[<>]/g,"").trim().slice(0,max);
  const listingUrl=clean(b.listing_url,1000),title=clean(b.listing_title,180),category=clean(b.listing_category,100),reason=clean(b.reason,180),details=clean(b.details,3000),name=clean(b.reporter_name,100),reporterEmail=clean(b.reporter_email,180);
  if(!/^https:\/\/(?:alegn-service\.vercel\.app|www\.alegn\.com|alegn\.com)(?:\/|$)/i.test(listingUrl))return send(res,400,{error:"Please provide a valid ALEGN listing link."});
  if(!reason||details.length<15)return send(res,400,{error:"Choose a report reason and provide at least 15 characters of detail."});
  if(reporterEmail&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(reporterEmail))return send(res,400,{error:"Enter a valid email address."});
  const apiKey=process.env.RESEND_API_KEY;if(!apiKey)return send(res,503,{error:"Email delivery is not configured yet. Please use the support email link."});
  const from=process.env.RESEND_FROM_EMAIL||"ALEGN Reports <onboarding@resend.dev>";
  const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const textBody=["A new ALEGN listing report was submitted.","","Listing URL: "+listingUrl,"Listing title: "+(title||"Not provided"),"Category: "+(category||"Not provided"),"Reason: "+reason,"Details:",details,"","Reporter name: "+(name||"Not provided"),"Reporter email: "+(reporterEmail||"Not provided")].join("\\n");
  const htmlBody="<div style='font-family:Arial,sans-serif;color:#171717;line-height:1.6'><h2 style='background:#FFC400;padding:16px'>ALEGN — New listing report</h2><p><b>Listing:</b> <a href='"+esc(listingUrl)+"'>"+esc(listingUrl)+"</a></p><p><b>Title:</b> "+esc(title||"Not provided")+"</p><p><b>Category:</b> "+esc(category||"Not provided")+"</p><p><b>Reason:</b> "+esc(reason)+"</p><p><b>Details:</b><br>"+esc(details).replace(/\\n/g,"<br>")+"</p><hr><p><b>Reporter:</b> "+esc(name||"Not provided")+"</p><p><b>Reply email:</b> "+(reporterEmail?"<a href='mailto:"+esc(reporterEmail)+"'>"+esc(reporterEmail)+"</a>":"Not provided")+"</p></div>";
  try{const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:["eliyasminase123@gmail.com"],reply_to:reporterEmail||undefined,subject:"[ALEGN Listing Report] "+reason,text:textBody,html:htmlBody})});const data=await mail.json().catch(()=>({}));if(!mail.ok){console.error("Resend delivery error",data);return send(res,502,{error:"The report could not be delivered by email. Please contact ALEGN Support directly."});}return send(res,200,{ok:true,id:data.id});}
  catch(error){console.error("Listing report email error",error);return send(res,500,{error:"Unable to send the report right now. Please try again later."});}
 }
 if(action==="google_oauth"){
  const redirectTo=String(b.redirect_to||"https://alegn-service.vercel.app/jobs.html?employer_google=1");
  if(!/^https:\/\/alegn-service\.vercel\.app\//.test(redirectTo))return send(res,400,{error:"Invalid Google sign-in return address."});
  const base=String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
  const key=String(process.env.SUPABASE_ANON_KEY||"");
  if(!base||!key)return send(res,500,{error:"Google sign-in is not configured."});
  const url=base+"/auth/v1/authorize?provider=google&flow_type=implicit&redirect_to="+encodeURIComponent(redirectTo)+"&apikey="+encodeURIComponent(key);
  return send(res,200,{url});
 }
 if(action==="quick_job_seeker_signup"){
  const fullName=String(b.full_name||"").trim(),phone=String(b.phone||"").trim(),location=String(b.location||"").trim();
  if(!fullName)return send(res,400,{error:"Enter your first and last name."});
  const identity=(globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2));
  const internalEmail="jobseeker-"+identity+"@accounts.alegn.local";
  const temporaryPassword=(globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2))+"Aa9!";
  const{data:created,error:createError}=await admin.auth.admin.createUser({email:internalEmail,password:temporaryPassword,email_confirm:true,user_metadata:{pending_role:"job_seeker",registration_method:"quick_profile"}});
  if(createError)return send(res,400,{error:"Could not create your Job Seeker profile. Please try again."});
  const{error:profileError}=await admin.from("profiles").upsert({id:created.user.id,role:"job_seeker",full_name:fullName,phone:phone||null,location:location||null});
  if(profileError){await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not save your profile. Please try again."});}
  const{data:loginData,error:loginError}=await supabase.auth.signInWithPassword({email:internalEmail,password:temporaryPassword});
  if(loginError){await admin.from("profiles").delete().eq("id",created.user.id);await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not start your profile session. Please try again."});}
  return send(res,201,{user:created.user,session:loginData.session,message:"Your Job Seeker profile has been created."});
 }
 if(action==="create_job_seeker_account"){
  const fullName=String(b.full_name||"").trim(),phone=String(b.phone||"").trim(),location=String(b.location||"").trim(),accountPassword=String(b.password||"");
  if(!email||!/^[^\s]+@[^\s]+\.[^\s]+$/.test(email))return send(res,400,{error:"Enter a valid email address."});
  if(accountPassword.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});
  if(!fullName)return send(res,400,{error:"Enter your first and last name."});
  const{data:created,error:createError}=await admin.auth.admin.createUser({email,password:accountPassword,email_confirm:true,user_metadata:{pending_role:"job_seeker",registration_method:"email_password"}});
  if(createError)return send(res,400,{error:/already|registered|exists/i.test(createError.message)?"This email already has an ALEGN account. Please log in or use another email address.":createError.message});
  const{error:profileError}=await admin.from("profiles").upsert({id:created.user.id,role:"job_seeker",full_name:fullName,phone:phone||null,location:location||null});
  if(profileError){await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not save your Job Seeker profile. Please try again."});}
  const{data:loginData,error:loginError}=await supabase.auth.signInWithPassword({email,password:accountPassword});
  if(loginError){await admin.from("profiles").delete().eq("id",created.user.id);await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not start your account session. Please try again."});}
  return send(res,201,{user:created.user,session:loginData.session,message:"Your Job Seeker account is ready. Use this email and password to sign in anytime."});
 }
 if(action==="quick_employer_signup"){
  const employerType=b.employer_type==="private"?"private":"company",fullName=String(b.full_name||"").trim(),phone=String(b.phone||"").trim(),location=String(b.location||"").trim(),companyName=String(b.company_name||"").trim(),sector=String(b.sector||"").trim(),accountPassword=String(b.password||"");
  if(!email||!/^[^\s]+@[^\s]+\.[^\s]+$/.test(email))return send(res,400,{error:"Enter a valid account email address."});
  if(accountPassword.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});
  if(!phone||!location||!fullName)return send(res,400,{error:"Name, phone number and location are required."});
  if(employerType==="company"&&!companyName)return send(res,400,{error:"Enter the company or organization name."});
  const{data:created,error:createError}=await admin.auth.admin.createUser({email,password:accountPassword,email_confirm:true,user_metadata:{pending_role:"employer",employer_type:employerType}});
  if(createError)return send(res,400,{error:/already|registered|exists/i.test(createError.message)?"This email already has an ALEGN account. Please log in with that account or use another contact email.":createError.message});
  const{error:profileError}=await admin.from("profiles").upsert({id:created.user.id,role:"employer",employer_type:employerType,company_verification_status:employerType==="company"?"pending":"not_required",full_name:fullName,phone,location,company_name:employerType==="company"?companyName:"Private employer — "+fullName,headline:employerType==="company"?sector:"Private employer"});
  if(profileError){await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not save employer information. Please try again."});}
  const{data:loginData,error:loginError}=await supabase.auth.signInWithPassword({email,password:accountPassword});
  if(loginError){await admin.from("profiles").delete().eq("id",created.user.id);await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not start your employer session. Please try again."});}
  return send(res,201,{user:created.user,session:loginData.session,message:"Your employer account and company profile are ready. Use this email and password to sign in again."});
 }
 if(action==="send_email_otp"){
  const role=b.role;
  if(!email)return send(res,400,{error:"Enter a valid email address."});
  if(!["job_seeker","employer","marketplace_user"].includes(role))return send(res,400,{error:"Choose a valid ALEGN account type."});
  const temporaryPassword=(globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2))+"Aa9!";
  const{data,error}=await supabase.auth.signUp({email,password:temporaryPassword,options:{data:{pending_role:role},emailRedirectTo:"https://alegn-service.vercel.app/jobs.html"}});
  if(error){if(/already registered|already exists/i.test(error.message)){const retry=await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:"https://alegn-service.vercel.app/jobs.html"}});if(!retry.error)return send(res,200,{message:"A fresh confirmation link has been sent. Open the newest email to continue your ALEGN registration."});}return send(res,400,{error:error.message});}
  return send(res,201,{user:data.user,session:data.session,message:data.session?"Email verified automatically. Continue with your information.":"A confirmation link has been sent. Open it to continue your ALEGN registration."});
 }
 if(action==="resend_email_otp"){
  if(!email)return send(res,400,{error:"Email address is required."});
  const{error}=await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:"https://alegn-service.vercel.app/jobs.html"}});
  if(error)return send(res,400,{error:error.message});
  return send(res,200,{message:"A new confirmation link has been sent to your email."});
 }
 if(action==="set_password"){
  const token=String(b.access_token||""),nextPassword=String(b.password||"");
  if(!token)return send(res,401,{error:"Your verification session has expired. Please verify your email again."});
  if(nextPassword.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});
  const userClient=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const{data,error}=await userClient.auth.updateUser({password:nextPassword});
  if(error)return send(res,400,{error:error.message});
  return send(res,200,{user:data.user,message:"Password created successfully."});
 }
 if(action==="signup"){
  const role=b.role,fullName=String(b.full_name||"").trim(),phone=String(b.phone||"").trim();
  if(!email||!password)return send(res,400,{error:"Email and create password are required."});
  if(!["job_seeker","employer","marketplace_user"].includes(role))return send(res,400,{error:"Choose a valid ALEGN account type."});
  if(password.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});
  const{data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{pending_role:role,full_name:fullName,phone}});
  if(createError)return send(res,400,{error:/already|registered|exists/i.test(createError.message)?"This email already has an ALEGN account. Please sign in or use another email address.":createError.message});
  const{error:profileError}=await admin.from("profiles").upsert({id:created.user.id,role,full_name:fullName||null,phone:phone||null});
  if(profileError){await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Could not save your ALEGN profile. Please try again."});}
  const{data:loginData,error:loginError}=await supabase.auth.signInWithPassword({email,password});
  if(loginError){await admin.from("profiles").delete().eq("id",created.user.id);await admin.auth.admin.deleteUser(created.user.id);return send(res,500,{error:"Account created but sign-in could not start. Please try signing in."});}
  return send(res,201,{user:created.user,session:loginData.session,message:"Your ALEGN account is ready. You can sign in immediately without email verification."});
 }
 if(action==="verify_otp"){
  const token=String(b.token||"").trim();
  if(!email||!/^\d{6}$/.test(token))return send(res,400,{error:"Enter the 6-digit code sent to your email."});
  const{data,error}=await supabase.auth.verifyOtp({email,token,type:"signup"});
  if(error)return send(res,400,{error:"The verification code is invalid or expired. Request a new code and try again."});
  return send(res,200,{user:data.user,session:data.session,message:"Email verified. Complete your profile."});
 }
 if(action==="forgot_password"){
  if(!email)return send(res,400,{error:"Enter your account email address."});
  const{error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:"https://alegn-service.vercel.app/reset-password.html"});
  if(error)return send(res,400,{error:error.message});
  return send(res,200,{message:"If the account exists, a password reset link has been sent. Check your inbox and spam folder."});
 }
 if(action==="logout"){
  const token=String(b.access_token||"");
  if(!token)return send(res,400,{error:"No active ALEGN session was supplied."});
  const userClient=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const{error}=await userClient.auth.signOut();
  if(error)return send(res,400,{error:error.message});
  return send(res,200,{message:"You have been logged out of ALEGN."});
 }
 if(action==="login"){
  if(!email||!password)return send(res,400,{error:"Email and password are required."});
  const{data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error)return send(res,401,{error:"Email or password is incorrect, or the email is not verified."});
  return send(res,200,{user:data.user,session:data.session});
 }

 // Unified account, listing and messaging API (kept inside this route to respect Vercel Hobby's 12-function limit).
 const categories=["Devices","Jobs","Foods","Hotels","Fashion","Rent","Groceries"];
 const clean=(v,n=4000)=>String(v??"").trim().slice(0,n);
 const fail=(status,message)=>send(res,status,{error:message});
 const isAdminAction=String(action||"").startsWith("admin_");
 if(["account","add_role"].includes(action)){
  const auth=await requireUser(req);if(auth.error)return fail(auth.status,auth.error);
  if(action==="account"){
   const [profile,roles,member]=await Promise.all([
    admin.from("profiles").select("*").eq("id",auth.user.id).maybeSingle(),
    admin.from("user_roles").select("role,status,created_at").eq("user_id",auth.user.id).order("created_at"),
    admin.from("admin_members").select("role,is_active").eq("user_id",auth.user.id).maybeSingle()
   ]);
   if(roles.error)return fail(503,"Apply the unified accounts and messaging SQL migration first.");
   return send(res,200,{user:{id:auth.user.id,email:auth.user.email},profile:profile.data||{},roles:roles.data||[],admin:member.data?.is_active?member.data:null});
  }
  const allowed=["seller","restaurant_owner","hotel_owner","employer","job_seeker","rental_provider"],role=clean(b.role,40);
  if(!allowed.includes(role))return fail(400,"Choose a valid additional account role.");
  const {data:old}=await admin.from("user_roles").select("id,status").eq("user_id",auth.user.id).eq("role",role).maybeSingle();
  if(old)return send(res,200,{role:old,message:"This role is already linked to your account."});
  const pending=["seller","restaurant_owner","hotel_owner","rental_provider"].includes(role);
  const {data,error}=await admin.from("user_roles").insert({user_id:auth.user.id,role,status:pending?"pending":"active"}).select().single();
  if(error)return fail(503,"Could not add role. Apply the unified accounts and messaging SQL migration first.");
  return send(res,201,{role:data,message:pending?"Role request submitted for Super Admin approval.":"Role added to your account."});
 }
 if(action==="listings" && req.method==="GET"){
  const category=clean(b.category,30);let q=admin.from("marketplace_listings").select("id,owner_id,category,title,description,payload,status,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(100);
  if(category){if(!categories.includes(category))return fail(400,"Invalid category.");q=q.eq("category",category);}
  const {data,error}=await q;if(error)return fail(503,"Marketplace listing tables are not initialized. Apply the unified accounts and messaging SQL migration.");
  return send(res,200,{listings:data||[]});
 }
 if(action==="create_listing" && req.method==="POST"){
  const auth=await requireUser(req);if(auth.error)return fail(auth.status,auth.error);
  const category=clean(b.category,30),title=clean(b.title,180),description=clean(b.description,3000);
  if(!categories.includes(category)||!title||!description)return fail(400,"Category, title and description are required.");
  const {data,error}=await admin.from("marketplace_listings").insert({owner_id:auth.user.id,category,title,description,payload:b.payload&&typeof b.payload==="object"?b.payload:{},status:"pending"}).select().single();
  if(error)return fail(503,"Could not save listing. Apply the unified accounts and messaging SQL migration.");
  return send(res,201,{listing:data,message:"Listing submitted for Super Admin review."});
 }
 if(["conversations","thread","admin_conversations","admin_thread"].includes(action) || ["start","send","admin_reply"].includes(action)){
  const adminAction=String(action).startsWith("admin_");
  let auth;
  if(adminAction){auth=await requireAdmin(req,"audit");if(auth.error)return fail(auth.status,auth.error);if(auth.member.role!=="super_admin")return fail(403,"Only the Super Administrator can review platform conversations.");}
  else {auth=await requireUser(req);if(auth.error)return fail(auth.status,auth.error);}
  const uid=auth.user.id;
  const participant=(c)=>c&&(c.participant_one===uid||c.participant_two===uid);
  if(req.method==="GET"&&action==="conversations"){
   const {data,error}=await admin.from("conversations").select("*").or("participant_one.eq."+uid+",participant_two.eq."+uid).order("last_message_at",{ascending:false}).limit(100);
   if(error)return fail(503,"Messaging tables are not initialized. Apply the unified accounts and messaging SQL migration.");
   const ids=[...new Set((data||[]).flatMap(c=>[c.participant_one,c.participant_two]))],{data:profiles}=ids.length?await admin.from("profiles").select("id,full_name").in("id",ids):{data:[]},names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"ALEGN user"]));
   return send(res,200,{conversations:(data||[]).map(c=>({...c,other_user_id:c.participant_one===uid?c.participant_two:c.participant_one,other_user_name:names.get(c.participant_one===uid?c.participant_two:c.participant_one)||"ALEGN user"}))});
  }
  if(req.method==="GET"&&action==="admin_conversations"){
   const {data,error}=await admin.from("conversations").select("*").order("last_message_at",{ascending:false}).limit(500);if(error)return fail(503,"Messaging tables are not initialized.");
   const ids=[...new Set((data||[]).flatMap(c=>[c.participant_one,c.participant_two]))],{data:profiles}=ids.length?await admin.from("profiles").select("id,full_name").in("id",ids):{data:[]},names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"ALEGN user"]));
   return send(res,200,{conversations:(data||[]).map(c=>({...c,participant_one_name:names.get(c.participant_one)||"ALEGN user",participant_two_name:names.get(c.participant_two)||"ALEGN user"}))});
  }
  if(req.method==="GET"&&(action==="thread"||action==="admin_thread")){
   const id=clean(b.conversation_id,60),{data:c}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();if(!c)return fail(404,"Conversation not found.");
   if(!adminAction&&!participant(c))return fail(403,"You are not a participant in this conversation.");
   const {data:messages,error}=await admin.from("messages").select("*").eq("conversation_id",id).order("created_at").limit(500);if(error)return fail(500,"Could not load messages.");
   if(!adminAction)await admin.from("messages").update({read_at:new Date().toISOString()}).eq("conversation_id",id).neq("sender_id",uid).is("read_at",null);
   return send(res,200,{conversation:c,messages:messages||[]});
  }
  if(req.method==="POST"&&action==="start"){
   const recipient=clean(b.recipient_id,60),category=clean(b.category,30),title=clean(b.listing_title,180),listingId=clean(b.listing_id,60)||null;
   if(!recipient||recipient===uid||!categories.includes(category))return fail(400,"Choose a valid listing owner and category.");
   const {data:target}=await admin.auth.admin.getUserById(recipient);if(!target?.user)return fail(404,"Listing owner account not found.");
   if(listingId){const {data:l}=await admin.from("marketplace_listings").select("id,owner_id,status").eq("id",listingId).maybeSingle();if(!l||l.owner_id!==recipient||l.status!=="approved")return fail(404,"This listing is not available for messaging.");}
   const one=uid<recipient?uid:recipient,two=uid<recipient?recipient:uid;
   let q=admin.from("conversations").select("*").eq("participant_one",one).eq("participant_two",two).eq("category",category).eq("listing_title",title);q=listingId?q.eq("listing_id",listingId):q.is("listing_id",null);
   const {data:old,error:lookup}=await q.maybeSingle();if(lookup)return fail(500,"Could not open conversation.");if(old)return send(res,200,{conversation:old});
   const {data:c,error}=await admin.from("conversations").insert({participant_one:one,participant_two:two,listing_id:listingId,category,listing_title:title}).select().single();if(error)return fail(500,"Could not start conversation.");
   return send(res,201,{conversation:c});
  }
  if(req.method==="POST"&&(action==="send"||action==="admin_reply")){
   const id=clean(b.conversation_id,60),body=clean(b.body,4000);if(!id||!body)return fail(400,"Write a message before sending.");
   const {data:c}=await admin.from("conversations").select("*").eq("id",id).maybeSingle();if(!c)return fail(404,"Conversation not found.");
   if(!adminAction&&!participant(c))return fail(403,"You cannot send messages in this conversation.");
   const {data:m,error}=await admin.from("messages").insert({conversation_id:id,sender_id:uid,body}).select().single();if(error)return fail(500,"Message could not be sent.");
   await admin.from("conversations").update({last_message:body.slice(0,180),last_message_at:m.created_at}).eq("id",id);return send(res,201,{message:m});
  }
 }
 return send(res,400,{error:"Unsupported authentication action."});
}