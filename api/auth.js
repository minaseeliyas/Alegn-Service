import {supabase,admin,send} from "./_lib/supabase.js";
import {createClient} from "@supabase/supabase-js";
import marketplace from "./_lib/marketplace.js";
import food from "./_lib/food.js";
import rooms from "./_lib/rooms.js";
import business from "./_lib/business.js";
export default async function handler(req,res){
 const resource=String(req.query?.resource||"");
 if(resource==="marketplace")return marketplace(req,res);
 if(resource==="food"){req.query.resource=String(req.query.food_action||"restaurants");return food(req,res);}
 if(resource==="rooms")return rooms(req,res);
 if(resource==="business")return business(req,res);
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const b=req.body||{},action=b.action,email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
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
  const role=b.role;
  if(!email||!password)return send(res,400,{error:"Email and password are required."});
  if(!["job_seeker","employer","marketplace_user"].includes(role))return send(res,400,{error:"Choose a valid ALEGN account type."});
  if(password.length<6)return send(res,400,{error:"Use a password with at least 6 characters."});
  const{data,error}=await supabase.auth.signUp({email,password,options:{data:{pending_role:role,full_name:String(b.full_name||"").trim(),phone:String(b.phone||"").trim()}}});
  if(error)return send(res,400,{error:error.message});
  return send(res,201,{user:data.user,session:data.session,message:data.session?"Email confirmed automatically. Continue to your profile.":"A confirmation link has been sent. Open it to continue your ALEGN registration."});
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
 return send(res,400,{error:"Unsupported authentication action."});
}