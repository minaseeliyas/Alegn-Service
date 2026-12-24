import { createClient } from "@supabase/supabase-js";
const url=process.env.SUPABASE_URL, anonKey=process.env.SUPABASE_ANON_KEY, serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!anonKey||!serviceKey) throw new Error("Supabase environment variables are not configured.");
export const supabase=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
export const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
export async function requireUser(req){const h=req.headers.authorization||"",token=h.startsWith("Bearer ")?h.slice(7):"";if(!token)return{error:"Authentication required.",status:401};const{data,error}=await supabase.auth.getUser(token);if(error||!data.user)return{error:"Invalid or expired session.",status:401};return{user:data.user};}
export function send(res,status,body){res.status(status).setHeader("Cache-Control","no-store").json(body);}
