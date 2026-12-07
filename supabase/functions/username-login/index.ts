import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service),auth=createClient(url,anon);
async function hash(s:string){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("")}
const allowedOrigins=new Set(["https://alnajaah.vercel.app","https://alnajaah-git.vercel.app"]);
const corsHeaders=(req:Request)=>{const origin=req.headers.get("origin")||"";return {"Access-Control-Allow-Origin":allowedOrigins.has(origin)?origin:"https://alnajaah.vercel.app","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8"};};
Deno.serve(async(req)=>{
 const headers=corsHeaders(req);
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers});
 try{
 const {username,password}=await req.json(),u=String(username||"").normalize("NFKC").trim().toLowerCase();
 if(!/^[\p{L}\p{N}._-]{3,24}$/u.test(u)||typeof password!=="string")return new Response(JSON.stringify({error:"بيانات الدخول غير صحيحة."}),{status:401,headers});
 const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
 const limited=await admin.rpc("consume_username_auth_rate_limit",{p_key_hash:await hash(ip),p_action:"login",p_limit:35,p_window_seconds:900});
 if(limited.error||limited.data!==true)return new Response(JSON.stringify({error:"محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة."}),{status:429,headers});
 const p=await admin.from("profiles").select("id,username,full_name,role,is_active").eq("username",u).maybeSingle();
 if(p.error||!p.data||!p.data.is_active)return new Response(JSON.stringify({error:"اسم المستخدم أو كلمة المرور غير صحيحة."}),{status:401,headers});
 const email="u-"+await hash(u)+"@login.alnajaah.invalid",signed=await auth.auth.signInWithPassword({email,password});
 if(signed.error||!signed.data.session)return new Response(JSON.stringify({error:"اسم المستخدم أو كلمة المرور غير صحيحة."}),{status:401,headers});
 return new Response(JSON.stringify({session:signed.data.session,user:p.data}),{status:200,headers});
 }catch(_){return new Response(JSON.stringify({error:"تعذر تسجيل الدخول."}),{status:400,headers})}
});