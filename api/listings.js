import {admin,send,requireUser} from "./_lib/supabase.js";
const CATEGORIES=["Devices","Jobs","Foods","Hotels","Fashion","Rent","Groceries"];
const clean=(v,n=5000)=>String(v??"").trim().slice(0,n);
export default async function handler(req,res){
 if(req.method==="GET"){
  const category=clean(req.query?.category,30);
  let q=admin.from("marketplace_listings").select("id,owner_id,category,title,description,payload,status,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(100);
  if(category){if(!CATEGORIES.includes(category))return send(res,400,{error:"Invalid category."});q=q.eq("category",category);}
  const {data,error}=await q;if(error)return send(res,503,{error:"Marketplace listings are not initialized. Apply the ALEGN marketplace migration first."});
  return send(res,200,{listings:data||[]});
 }
 if(req.method!=="POST"){res.setHeader("Allow","GET,POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const b=req.body||{},category=clean(b.category,30),title=clean(b.title,180),description=clean(b.description,3000);
 if(!CATEGORIES.includes(category)||!title||!description)return send(res,400,{error:"Category, title and description are required."});
 const payload=b.payload&&typeof b.payload==="object"?b.payload:{};
 const {data,error}=await admin.from("marketplace_listings").insert({owner_id:auth.user.id,category,title,description,payload,status:"pending"}).select().single();
 if(error)return send(res,503,{error:"Could not save the listing. Apply the ALEGN marketplace migration first."});
 return send(res,201,{listing:data,message:"Listing submitted for Super Admin review."});
}
