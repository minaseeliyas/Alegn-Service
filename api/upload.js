import {admin,requireUser,send} from "./_lib/supabase.js";
export const config={api:{bodyParser:{sizeLimit:"5mb"}}};
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 const auth=await requireUser(req);if(auth.error)return send(res,auth.status,{error:auth.error});
 const b=req.body||{},category=String(b.category||""),name=String(b.file_name||"").trim(),mime=String(b.mime_type||""),encoded=String(b.content_base64||"");
 const mediaCategories=["marketplace_image","restaurant_logo","restaurant_cover","food_image","room_image"];
 if(!["cv","certificate","portfolio","company_trade_license","company_representative_id","company_authorization_letter",...mediaCategories].includes(category))return send(res,400,{error:"Invalid upload category."});
 const companyDoc=category.startsWith("company_"),publicMedia=mediaCategories.includes(category);const allowed=publicMedia?["image/jpeg","image/png","image/webp"]:companyDoc?["application/pdf","image/jpeg","image/png","image/webp"]:category==="cv"?["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]:category==="certificate"?["application/pdf","image/jpeg","image/png","image/webp"]:["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","image/jpeg","image/png","image/webp"];
 if(!allowed.includes(mime))return send(res,400,{error:"This file type is not supported."});
 if(!name||!encoded||encoded.length>4*1024*1024)return send(res,413,{error:"File is missing or too large. Maximum upload size is 3 MB."});
 const bytes=Buffer.from(encoded,"base64");if(bytes.length>3*1024*1024)return send(res,413,{error:"Maximum upload size is 3 MB."});
 const safeName=name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100),path=auth.user.id+"/"+category+"/"+Date.now()+"-"+safeName,bucket=companyDoc?"company-verification-documents":publicMedia?"alegn-marketplace-media":"job-seeker-files";
 const{error:bucketError}=await admin.storage.getBucket(bucket);
 if(bucketError){const{error:createError}=await admin.storage.createBucket(bucket,{public:!companyDoc,fileSizeLimit:3*1024*1024,allowedMimeTypes:["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","image/jpeg","image/png","image/webp"]});if(createError&&!/already exists/i.test(createError.message))return send(res,500,{error:"File storage is not ready. Please try again later."});}
 const{error:uploadError}=await admin.storage.from(bucket).upload(path,bytes,{contentType:mime,upsert:false});
 if(uploadError)return send(res,500,{error:"Could not upload the file. Please try again."});
 if(companyDoc){const{data:signed,error:signedError}=await admin.storage.from(bucket).createSignedUrl(path,60*60);if(signedError)return send(res,500,{error:"Could not prepare secure document upload receipt."});return send(res,201,{path,category,preview_url:signed.signedUrl});}const{data}=admin.storage.from(bucket).getPublicUrl(path);
 return send(res,201,{url:data.publicUrl,path,category});
}
