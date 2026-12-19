import {supabase,send} from "./_lib/supabase.js";
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const b=req.body||{},action=b.action,email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
 if(action==="signup"){
  const role=b.role;
  if(!email||!password)return send(res,400,{error:"Email and password are required."});
  if(!["job_seeker","employer"].includes(role))return send(res,400,{error:"Choose job seeker or employer."});
  if(password.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});
  const{data,error}=await supabase.auth.signUp({email,password,options:{data:{pending_role:role}}});
  if(error)return send(res,400,{error:error.message});
  return send(res,201,{user:data.user,session:data.session,message:data.session?"Email confirmed automatically. Continue to your profile.":"A verification code has been sent to your email."});
 }
 if(action==="verify_otp"){
  const token=String(b.token||"").trim();
  if(!email||!/^\\d{6}$/.test(token))return send(res,400,{error:"Enter the 6-digit code sent to your email."});
  const{data,error}=await supabase.auth.verifyOtp({email,token,type:"signup"});
  if(error)return send(res,400,{error:"The verification code is invalid or expired. Request a new code and try again."});
  return send(res,200,{user:data.user,session:data.session,message:"Email verified. Complete your profile."});
 }
 if(action==="login"){
  if(!email||!password)return send(res,400,{error:"Email and password are required."});
  const{data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error)return send(res,401,{error:"Email or password is incorrect, or the email is not verified."});
  return send(res,200,{user:data.user,session:data.session});
 }
 return send(res,400,{error:"Unsupported authentication action."});
}