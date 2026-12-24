import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service),auth=createClient(url,anon);
async function hash(s:string){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("")}
const allowedOrigins=new Set(["https://alnajaah.vercel.app","https://alnajaah-git.vercel.app"]);
const corsHeaders=(req:Request)=>{const origin=req.headers.get("origin")||"";const isAlnajaahVercelOrigin=/^https:\/\/alnajaah(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);return {"Access-Control-Allow-Origin":(allowedOrigins.has(origin)||isAlnajaahVercelOrigin)?origin:"https://alnajaah-git.vercel.app","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8","Vary":"Origin"};};
Deno.serve(async(req)=>{
 const headers=corsHeaders(req);
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers});
 try{
 const body=await req.json();
 if(body.operation==="admin_reset_password"){
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return new Response(JSON.stringify({error:"يلزم تسجيل الدخول."}),{status:401,headers});
  const caller=createClient(url,anon,{auth:{persistSession:false},global:{headers:{Authorization:"Bearer "+token}}});
  const {data:{user:actor},error:authError}=await caller.auth.getUser(token);
  if(authError||!actor)return new Response(JSON.stringify({error:"جلسة الدخول غير صالحة."}),{status:401,headers});
  const {data:actorProfile}=await admin.from("profiles").select("role,is_active").eq("id",actor.id).maybeSingle();
  if(actorProfile?.role!=="super_admin"||!actorProfile.is_active)return new Response(JSON.stringify({error:"هذه العملية متاحة للمسؤول الأعلى فقط."}),{status:403,headers});
  const targetId=String(body.user_id||"");
  const {data:target,error:targetError}=await admin.from("profiles").select("id,username,full_name").eq("id",targetId).single();
  if(targetError||!target)return new Response(JSON.stringify({error:"الحساب المطلوب غير موجود."}),{status:404,headers});
  const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes=crypto.getRandomValues(new Uint8Array(24));
  const temporaryPassword=Array.from(bytes,b=>alphabet[b%alphabet.length]).join("");
  const changed=await admin.auth.admin.updateUserById(targetId,{password:temporaryPassword});
  if(changed.error)return new Response(JSON.stringify({error:"تعذر إعادة تعيين كلمة المرور."}),{status:400,headers});
  const audit=await admin.from("audit_logs").insert({
   actor_id:actor.id,
   action:"admin_password_reset",
   entity_type:"profile",
   entity_id:targetId,
   details:{method:"temporary_password"}
  });
  if(audit.error)console.error("audit_log_write_failed",audit.error.code||"unknown");
  return new Response(JSON.stringify({ok:true,username:target.username,temporary_password:temporaryPassword}),{status:200,headers});
 }
 if(body.operation==="admin_delete_student_preview"||body.operation==="admin_delete_student"){
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return new Response(JSON.stringify({error:"يلزم تسجيل الدخول."}),{status:401,headers});
  const caller=createClient(url,anon,{auth:{persistSession:false},global:{headers:{Authorization:"Bearer "+token}}});
  const {data:{user:actor},error:authError}=await caller.auth.getUser(token);
  if(authError||!actor)return new Response(JSON.stringify({error:"جلسة الدخول غير صالحة."}),{status:401,headers});
  const {data:actorProfile}=await admin.from("profiles").select("role,is_active").eq("id",actor.id).maybeSingle();
  if(actorProfile?.role!=="super_admin"||!actorProfile.is_active)return new Response(JSON.stringify({error:"هذه العملية متاحة للمسؤول الأعلى فقط."}),{status:403,headers});
  const targetId=String(body.user_id||"");
  if(!/^[0-9a-f-]{36}$/i.test(targetId))return new Response(JSON.stringify({error:"معرف الحساب غير صالح."}),{status:400,headers});
  const {data:preview,error:previewError}=await admin.rpc("admin_student_deletion_data",{p_user_id:targetId});
  if(previewError||!preview)return new Response(JSON.stringify({error:"الحساب غير موجود أو ليس حساب تلميذ."}),{status:404,headers});
  if(Number(preview.owned_groups||0)>0)return new Response(JSON.stringify({error:"لا يمكن حذف الحساب قبل نقل ملكية الأقسام التي يديرها."}),{status:409,headers});
  const counts={
   ai_conversations:Number(preview.ai_conversations||0),
   ai_messages:Number(preview.ai_messages||0),
   class_messages:Number(preview.class_messages||0),
   group_memberships:Number(preview.group_memberships||0),
   lesson_progress:Number(preview.lesson_progress||0),
   favorites:Number(preview.favorites||0),
   enrollments:Number(preview.enrollments||0),
   notifications:Number(preview.notifications||0),
   personal_keys:Number(preview.personal_keys||0),
   voice_notes:Number(preview.voice_notes||0),
   class_files:Number(preview.class_files||0)
  };
  if(body.operation==="admin_delete_student_preview"){
   return new Response(JSON.stringify({ok:true,preview:{username:preview.username,full_name:preview.full_name,counts,owned_groups:Number(preview.owned_groups||0)}}),{status:200,headers});
  }
  const confirmation=String(body.confirm_username||"").normalize("NFKC").trim().toLowerCase();
  if(!preview.username||confirmation!==String(preview.username).normalize("NFKC").trim().toLowerCase())
   return new Response(JSON.stringify({error:"لم يتطابق اسم المستخدم المكتوب مع الحساب المطلوب."}),{status:400,headers});
  const started=await admin.from("audit_logs").insert({
   actor_id:actor.id,action:"admin_student_deletion_started",entity_type:"profile",entity_id:targetId,details:counts
  });
  if(started.error)return new Response(JSON.stringify({error:"تعذر تسجيل عملية الحذف؛ لم يُحذف الحساب."}),{status:500,headers});
  const deleted=await admin.auth.admin.deleteUser(targetId);
  if(deleted.error){
   await admin.from("audit_logs").insert({actor_id:actor.id,action:"admin_student_deletion_failed",entity_type:"profile",entity_id:targetId,details:{error_code:deleted.error.code||"unknown"}});
   return new Response(JSON.stringify({error:"تعذر حذف الحساب. لم تكتمل العملية."}),{status:400,headers});
  }
  let cleanupPending=false;
  let personalKeysRemoved=0;
  const secretIds=Array.isArray(preview.personal_secret_ids)?preview.personal_secret_ids:[];
  if(secretIds.length){
   const keyCleanup=await admin.rpc("admin_delete_vault_secrets",{p_secret_ids:secretIds});
   if(keyCleanup.error){
    cleanupPending=true;
    await admin.from("audit_logs").insert({actor_id:actor.id,action:"admin_student_vault_cleanup_failed",entity_type:"profile",entity_id:targetId,details:{secret_ids:secretIds,error_code:keyCleanup.error.code||"unknown"}});
   }else personalKeysRemoved=Number(keyCleanup.data||0);
  }
  const voicePaths=Array.isArray(preview.voice_note_paths)?preview.voice_note_paths:[];
  if(voicePaths.length){
   const removed=await admin.storage.from("ai-voice-notes").remove(voicePaths);
   if(removed.error){
    cleanupPending=true;
    await admin.from("audit_logs").insert({actor_id:actor.id,action:"admin_student_voice_cleanup_failed",entity_type:"profile",entity_id:targetId,details:{file_count:voicePaths.length,error_code:removed.error.statusCode||"unknown"}});
   }
  }
  const completed=await admin.from("audit_logs").insert({
   actor_id:actor.id,action:"admin_student_deleted",entity_type:"profile",entity_id:targetId,
   details:{...counts,personal_keys_removed:personalKeysRemoved,class_messages_anonymized:counts.class_messages,cleanup_pending:cleanupPending}
  });
  if(completed.error)console.error("student_delete_audit_write_failed",completed.error.code||"unknown");
  return new Response(JSON.stringify({ok:true,deleted:true,counts,cleanup_pending:cleanupPending}),{status:200,headers});
 }
 const {username,password}=body,u=String(username||"").normalize("NFKC").trim().toLowerCase();
 if(!/^[\p{L}\p{N}._-]{3,24}$/u.test(u)||typeof password!=="string")return new Response(JSON.stringify({error:"بيانات الدخول غير صحيحة."}),{status:401,headers});
 const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
 const limited=await admin.rpc("consume_username_auth_rate_limit",{p_key_hash:await hash(ip),p_action:"login",p_limit:35,p_window_seconds:900});
 if(limited.error||limited.data!==true)return new Response(JSON.stringify({error:"محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة."}),{status:429,headers});
 const p=await admin.from("profiles").select("id,username,full_name,role,is_active").eq("username",u).maybeSingle();
 if(p.error||!p.data||!p.data.is_active)return new Response(JSON.stringify({error:"اسم المستخدم أو كلمة المرور غير صحيحة."}),{status:401,headers});
 const email="u-"+await hash(u)+"@login.alnajaah.invalid",signed=await auth.auth.signInWithPassword({email,password});
 if(signed.error||!signed.data.session)return new Response(JSON.stringify({error:"اسم المستخدم أو كلمة المرور غير صحيحة."}),{status:401,headers});
 return new Response(JSON.stringify({session:signed.data.session,user:p.data}),{status:200,headers});
 }catch(_){return new Response(JSON.stringify({error:"تعذر تنفيذ العملية."}),{status:400,headers})}
});