import {admin,requireUser,send} from "../_lib/supabase.js";
export default async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const {data:profile}=await admin.from("profiles").select("role").eq("id",auth.user.id).maybeSingle();
 if(profile?.role!=="admin")return send(res,403,{error:"Administrator access required."});
 const [profiles,jobs,applications]=await Promise.all([
  admin.from("profiles").select("id,role,full_name,phone,location,headline,skills,company_name,created_at,email").order("created_at",{ascending:false}).limit(500),
  admin.from("jobs").select("*").order("created_at",{ascending:false}).limit(500),
  admin.from("applications").select("*").order("created_at",{ascending:false}).limit(1000)
 ]);
 if(profiles.error||jobs.error||applications.error)return send(res,500,{error:"Could not load administrator data."});
 const userIds=[...new Set((profiles.data||[]).map(p=>p.id))];
 const {data:authUsers,error:userError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
 if(userError)return send(res,500,{error:"Could not load account email addresses."});
 const emails=new Map((authUsers.users||[]).map(u=>[u.id,u.email||""]));
 const users=(profiles.data||[]).map(p=>({...p,email:emails.get(p.id)||""}));
 return send(res,200,{users,jobs:jobs.data||[],applications:applications.data||[],counts:{users:users.length,jobSeekers:users.filter(u=>u.role==="job_seeker").length,employers:users.filter(u=>u.role==="employer").length,jobs:(jobs.data||[]).length,pendingJobs:(jobs.data||[]).filter(j=>j.status==="pending").length,applications:(applications.data||[]).length}});
}