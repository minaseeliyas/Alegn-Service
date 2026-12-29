import {admin,requireUser,send} from "./_lib/supabase.js";

const categories=["Devices","Jobs","Foods","Hotels","Fashion","Rent","Groceries"];
const clean=(value,max=500)=>String(value??"").replace(/[<>]/g,"").trim().slice(0,max);

export default async function handler(req,res){
  if(req.method==="GET"){
    const mine=String(req.query?.mine||"")==="1";
    let query=admin.from("marketplace_listings")
      .select("id,owner_id,category,title,description,payload,status,created_at")
      .order("created_at",{ascending:false}).limit(100);
    if(mine){
      const auth=await requireUser(req);
      if(auth.error)return send(res,auth.status,{error:auth.error});
      query=query.eq("owner_id",auth.user.id);
    }else{
      query=query.eq("status","approved");
      const category=clean(req.query?.category,40);
      if(category&&categories.includes(category))query=query.eq("category",category);
    }
    const {data,error}=await query;
    if(error)return send(res,500,{error:"Could not load marketplace listings."});
    return send(res,200,{listings:data||[]});
  }
  if(req.method!=="POST"){
    res.setHeader("Allow","GET, POST");
    return send(res,405,{error:"Method not allowed."});
  }
  const auth=await requireUser(req);
  if(auth.error)return send(res,auth.status,{error:auth.error});
  const body=req.body||{};
  const category=clean(body.category,40);
  const title=clean(body.title,140);
  const description=clean(body.description,3000);
  const phone=clean(body.phone,40);
  const location=clean(body.location,160);
  const price=Number(body.price);
  if(!categories.includes(category)||!title||!phone||!location||!Number.isFinite(price)||price<0)
    return send(res,400,{error:"Complete the category, title, valid price, phone number and location."});
  const payload={price,currency:"ETB",phone,location};
  const {data,error}=await admin.from("marketplace_listings").insert({
    owner_id:auth.user.id,category,title,description,payload,status:"pending"
  }).select("id,status,created_at").single();
  if(error)return send(res,500,{error:"Could not submit your listing. Check that the marketplace database migration has been applied."});
  return send(res,201,{listing:data,message:"Your listing has been submitted for admin review."});
}
