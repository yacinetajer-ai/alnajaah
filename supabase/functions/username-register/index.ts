import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db=createClient(url,secret),auth=createClient(url,anon);
const allowedOrigins=new Set(["https://alnajaah.vercel.app","https://alnajaah-git.vercel.app"]);
const corsHeaders=(req:Request)=>{const origin=req.headers.get("origin")||"";const isAlnajaahVercelOrigin=/^https:\/\/alnajaah(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);return {"Access-Control-Allow-Origin":(allowedOrigins.has(origin)||isAlnajaahVercelOrigin)?origin:"https://alnajaah-git.vercel.app","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8","Vary":"Origin"};};
const out=(status:number,x:unknown,headers:Record<string,string>)=>new Response(JSON.stringify(x),{status,headers});
async function hash(x:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x));return [...new Uint8Array(d)].map(v=>v.toString(16).padStart(2,"0")).join("")}
Deno.serve(async(req)=>{
 const h=corsHeaders(req);
 if(req.method==="OPTIONS")return new Response("ok",{headers:h});
 if(req.method!=="POST")return out(405,{error:"method"},h);
 try{
 const b=await req.json(),u=String(b.username||"").normalize("NFKC").trim().toLowerCase();
 if(!/^[\p{L}\p{N}._-]{3,24}$/u.test(u)||typeof b.password!=="string"||b.password.length<10||b.password.length>128||typeof b.full_name!=="string"||b.full_name.trim().length<2)return out(400,{error:"بيانات التسجيل غير صالحة"},h);
 const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
 const limited=await db.rpc("consume_username_auth_rate_limit",{p_key_hash:await hash(ip),p_action:"register",p_limit:10,p_window_seconds:3600});
 if(limited.error||limited.data!==true)return out(429,{error:"تجاوزت عدد محاولات إنشاء الحساب. حاول لاحقًا."},h);
 const old=await db.from("profiles").select("id").eq("username",u).maybeSingle();
 if(old.data)return out(409,{error:"اسم المستخدم مستخدم"},h);
 let role="student";
 if(b.bootstrap_code){
  const root=await db.from("profiles").select("id").eq("role","super_admin").limit(1);
  if(root.error)return out(500,{error:"تعذر التحقق من حالة المدير الأعلى"},h);
  if(root.data?.length)return out(409,{error:"المدير الأعلى مهيأ مسبقًا"},h);
  const check=await db.rpc("consume_superadmin_bootstrap",{p_code:String(b.bootstrap_code).trim()});
  if(check.error||check.data!==true)return out(403,{error:"رمز التهيئة غير صالح أو منتهي"},h);
  role="super_admin";
 }
 const email="u-"+await hash(u)+"@login.alnajaah.invalid";
 const created=await db.auth.admin.createUser({email,password:b.password,email_confirm:true,user_metadata:{full_name:b.full_name.trim()}});
 if(created.error||!created.data.user)return out(400,{error:"تعذر إنشاء حساب المصادقة: "+(created.error?.message||"unknown")},h);
 const saved=await db.from("profiles").update({username:u,full_name:b.full_name.trim(),role,is_active:true}).eq("id",created.data.user.id).select("id").maybeSingle();
 if(saved.error||!saved.data){await db.auth.admin.deleteUser(created.data.user.id);return out(400,{error:"تعذر تحديث الملف الشخصي: "+(saved.error?.message||"profile not found")},h)}
 const session=await auth.auth.signInWithPassword({email,password:b.password});
 if(session.error||!session.data.session)return out(201,{created:true,role,login_required:true,user:{id:created.data.user.id,username:u,full_name:b.full_name.trim()}},h);
 return out(201,{created:true,role,session:session.data.session,user:{id:created.data.user.id,username:u,full_name:b.full_name.trim()}},h);
 }catch(e){return out(400,{error:"تعذر إتمام التسجيل"},h)}
});