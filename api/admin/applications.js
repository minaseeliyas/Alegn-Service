import {admin,requireUser,send} from "../_lib/supabase.js";
export default async function handler(req,res){
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const {data:profile}=await admin.from("profiles").select("role").eq("id",auth.user.id).maybeSingle();
 if(profile?.role!=="admin")return send(res,403,{error:"Administrator access required."});
 if(req.method!=="PATCH"){res.setHeader("Allow","PATCH");return send(res,405,{error:"Method not allowed."});}
 const {id,status}=req.body||{};
 if(!id||!["submitted","reviewing","shortlisted","rejected","hired"].includes(status))return send(res,400,{error:"Application ID and valid status are required."});
 const {data,error}=await admin.from("applications").update({status}).eq("id",id).select().single();
 if(error)return send(res,400,{error:"Could not update application status."});
 return send(res,200,{application:data});
}