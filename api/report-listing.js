export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed."});}
 const b=req.body||{};
 const clean=(v,max=1000)=>String(v||"").replace(/[<>]/g,"").trim().slice(0,max);
 const listingUrl=clean(b.listing_url,1000),title=clean(b.listing_title,180),category=clean(b.listing_category,100),reason=clean(b.reason,180),details=clean(b.details,3000),name=clean(b.reporter_name,100),email=clean(b.reporter_email,180);
 if(!/^https:\/\/(?:alegn-service\.vercel\.app|www\.alegn\.com|alegn\.com)(?:\/|$)/i.test(listingUrl))return res.status(400).json({error:"Please provide a valid ALEGN listing link."});
 if(!reason||details.length<15)return res.status(400).json({error:"Choose a report reason and provide at least 15 characters of detail."});
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"Enter a valid email address."});
 const apiKey=process.env.RESEND_API_KEY;
 if(!apiKey)return res.status(503).json({error:"Email delivery is not configured yet. Please use the support email link."});
 const from=process.env.RESEND_FROM_EMAIL||"ALEGN Reports <onboarding@resend.dev>";
 const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const textBody=[
 "A new ALEGN listing report was submitted.",
 "",
 "Listing URL: "+listingUrl,
 "Listing title: "+(title||"Not provided"),
 "Category: "+(category||"Not provided"),
 "Reason: "+reason,
 "Details:",
 details,
 "",
 "Reporter name: "+(name||"Not provided"),
 "Reporter email: "+(email||"Not provided")
 ].join("\n");
 const htmlBody="<div style='font-family:Arial,sans-serif;color:#171717;line-height:1.6'><h2 style='background:#FFC400;padding:16px'>ALEGN — New listing report</h2><p><b>Listing:</b> <a href='"+esc(listingUrl)+"'>"+esc(listingUrl)+"</a></p><p><b>Title:</b> "+esc(title||"Not provided")+"</p><p><b>Category:</b> "+esc(category||"Not provided")+"</p><p><b>Reason:</b> "+esc(reason)+"</p><p><b>Details:</b><br>"+esc(details).replace(/\n/g,"<br>")+"</p><hr><p><b>Reporter:</b> "+esc(name||"Not provided")+"</p><p><b>Reply email:</b> "+(email?"<a href='mailto:"+esc(email)+"'>"+esc(email)+"</a>":"Not provided")+"</p></div>";
 try{
  const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:["eliyasminase123@gmail.com"],reply_to:email||undefined,subject:"[ALEGN Listing Report] "+reason,text:textBody,html:htmlBody})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){console.error("Resend delivery error",data);return res.status(502).json({error:"The report could not be delivered by email. Please contact ALEGN Support directly."});}
  return res.status(200).json({ok:true,id:data.id});
 }catch(error){console.error("Listing report email error",error);return res.status(500).json({error:"Unable to send the report right now. Please try again later."});}
}