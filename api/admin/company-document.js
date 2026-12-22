import {admin,send} from "../_lib/supabase.js";
import {requireAdmin} from "./_access.js";

export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireAdmin(req,"users");
 if(auth.error)return send(res,auth.status,{error:auth.error});
 const b=req.body||{},id=String(b.verification_id||""),kind=String(b.document||"");
 const columns={trade_license:"trade_license_path",representative_id:"representative_id_path",authorization_letter:"authorization_letter_path"};
 const column=columns[kind];
 if(!id||!column)return send(res,400,{error:"Choose a valid employer document."});
 const {data:row,error}=await admin.from("company_verifications").select("id,company_name,"+column).eq("id",id).maybeSingle();
 if(error)return send(res,500,{error:"Could not find the employer verification record."});
 if(!row)return send(res,404,{error:"Employer verification record not found."});
 const path=row[column];
 if(!path)return send(res,404,{error:"This document was not submitted with the company form."});
 const {data,error:storageError}=await admin.storage.from("company-verification-documents").createSignedUrl(path,900,{download:false});
 if(storageError||!data?.signedUrl)return send(res,502,{error:"The document is recorded, but secure storage could not open it. Check that the company-verification-documents bucket and file exist. "+(storageError?.message||"")});
 return send(res,200,{url:data.signedUrl,company_name:row.company_name,document:kind});
}
