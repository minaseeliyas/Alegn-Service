import {supabase,admin,send} from "./_lib/supabase.js";
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const b=req.body||{},action=b.action,email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
 if(!email||!password)return send(res,400,{error:"Email and password are required."});
 if(action==="signup"){const role=b.role;if(!["job_seeker","employer"].includes(role))return send(res,400,{error:"Choose job seeker or employer."});if(password.length<8)return send(res,400,{error:"Use a password with at least 8 characters."});const{data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:String(b.full_name||"").trim()}}});if(error)return send(res,400,{error:error.message});if(data.user){const{error:profileError}=await admin.from("profiles").upsert({id:data.user.id,role,full_name:String(b.full_name||"").trim(),phone:String(b.phone||"").trim(),company_name:role==="employer"?String(b.company_name||"").trim():null});if(profileError)return send(res,500,{error:"Account created but profile setup failed. Contact ALEGN support."});}return send(res,201,{user:data.user,session:data.session,message:data.session?"Account created.":"Check your email to confirm your account, then sign in."});}
 if(action==="login"){const{data,error}=await supabase.auth.signInWithPassword({email,password});if(error)return send(res,401,{error:"Email or password is incorrect."});return send(res,200,{user:data.user,session:data.session});}
 return send(res,400,{error:"Action must be signup or login."});
}
