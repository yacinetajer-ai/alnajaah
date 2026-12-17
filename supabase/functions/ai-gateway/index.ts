import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
const cors = (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const allowed = new Set(["https://alnajaah-git.vercel.app", "https://alnajaah.vercel.app"]);
  const isAlnajaahVercelOrigin = /^https:\/\/alnajaah(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);
  const responseOrigin = allowed.has(origin) || isAlnajaahVercelOrigin ? origin : "https://alnajaah-git.vercel.app";
  return { "Access-Control-Allow-Origin": responseOrigin, "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Expose-Headers": "X-AI-Model, X-AI-Provider, X-AI-Fallback, X-AI-Personal", "Content-Type": "application/json; charset=utf-8", "Vary": "Origin" };
};
const json = (body: unknown, status = 200, headers: Record<string,string>) => new Response(JSON.stringify(body), { status, headers });
const defaults: Record<string,string> = {
  openai_compatible: "https://api.openai.com/v1",
  google_gemini: "https://generativelanguage.googleapis.com",
  anthropic: "https://api.anthropic.com",
  cloudflare_workers_ai: "https://api.cloudflare.com/client/v4",
  nvidia: "https://integrate.api.nvidia.com/v1"
};
function cleanBase(type: string, value: unknown) {
  const raw = String(value || defaults[type] || "").trim().replace(/\/+$/, "");
  if (!raw) return null;
  const u = new URL(raw);
  if (u.protocol !== "https:") throw new Error("يجب أن يكون عنوان API عبر HTTPS.");
  return raw;
}
async function providerSecret(id: string | null) {
  if (!id) throw new Error("لم يُضف مفتاح API لهذا النموذج.");
  const { data, error } = await admin.rpc("ai_read_provider_secret", { p_secret_id: id });
  if (error || !data) throw new Error("تعذر قراءة بيانات اعتماد المزود من Vault.");
  return String(data);
}
async function callProvider(p: any, key: string, messages: any[], maxTokens = 800, test = false, requestSignal?: AbortSignal, streamMode = false) {
  const prompt = test ? [{ role: "user", content: "Reply with exactly: OK" }] : messages;
  const base = p.base_url || defaults[p.provider_type];
  let url = "", headers: Record<string,string> = { "Content-Type": "application/json" }, body: any = {};
  if (p.provider_type === "openai_compatible" || p.provider_type === "nvidia") {
    url = base + "/chat/completions"; headers.Authorization = "Bearer " + key;
    const modernOpenAI = p.provider_type === "openai_compatible" && /(^|\/)gpt-5/i.test(p.model_id);
    body = { model: p.model_id, messages: prompt, ...(modernOpenAI ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }), ...(modernOpenAI ? {} : { temperature: 0.2 }), ...(streamMode ? {stream:true} : {}) };
  } else if (p.provider_type === "anthropic") {
    url = base + "/v1/messages"; headers["x-api-key"] = key; headers["anthropic-version"] = "2023-06-01";
    const system = prompt.filter((m:any)=>m.role==="system").map((m:any)=>m.content).join("\n");
    body = { model: p.model_id, max_tokens: maxTokens, ...(system ? {system} : {}), messages: prompt.filter((m:any)=>m.role!=="system").map((m:any)=>({role:m.role==="assistant"?"assistant":"user",content:Array.isArray(m.content)?m.content.map((part:any)=>part.type==="image_url"?{type:"image_url",image_url:{url:part.image_url.url}}:{type:"text",text:String(part.text||"")}):String(m.content)})), ...(streamMode ? {stream:true} : {}) };
  } else if (p.provider_type === "google_gemini") {
    url = base + "/v1beta/models/" + encodeURIComponent(p.model_id) + (streamMode ? ":streamGenerateContent?alt=sse&key=" : ":generateContent?key=") + encodeURIComponent(key);
    const system = prompt.filter((m:any)=>m.role==="system").map((m:any)=>m.content).join("\n");
    body = { ...(system ? {systemInstruction:{parts:[{text:system}]}} : {}), contents: prompt.filter((m:any)=>m.role!=="system").map((m:any)=>({role:m.role==="assistant"?"model":"user",parts:Array.isArray(m.content)?m.content.map((part:any)=>part.type==="image_url"?{inline_data:{mime_type:String(part.image_url.url).match(/^data:([^;]+)/)?.[1]||"image/jpeg",data:String(part.image_url.url).split(",")[1]||""}}:{text:String(part.text||"")}):[{text:String(m.content)}]})), generationConfig:{maxOutputTokens:maxTokens,temperature:0.2} };
  } else if (p.provider_type === "cloudflare_workers_ai") {
    if (!p.account_id) throw new Error("يلزم إدخال Cloudflare Account ID.");
    url = base + "/accounts/" + encodeURIComponent(p.account_id) + "/ai/run/" + p.model_id;
    headers.Authorization = "Bearer " + key;
    body = { messages: prompt, max_tokens: maxTokens, temperature: 0.2, ...(streamMode ? {stream:true} : {}) };
  } else throw new Error("مزود غير مدعوم.");
  const providerSignal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(180000)]) : AbortSignal.timeout(45000);
  const response = await fetch(url, { method:"POST", headers, body:JSON.stringify(body), signal:providerSignal });
  if(streamMode){if(!response.ok){const detail=(await response.text()).replace(/\s+/g," ").slice(0,180);const hint=response.status===401?"مفتاح API غير صحيح":response.status===403?"لا توجد صلاحية":response.status===404?"النموذج أو المسار غير موجود":response.status===429?"الحصة أو حد السرعة":"";throw new Error("HTTP "+response.status+(hint?" — "+hint:"")+(detail?": "+detail:""));}if(!response.body)throw new Error("المزود لم يفتح قناة بث للإجابة.");return {stream:normalizeProviderStream(response.body,p.provider_type,requestSignal),usage:null};}
  const raw = await response.text();
  if (!response.ok) {
    let detail = "";
    try {
      const errorData = JSON.parse(raw);
      const candidate = errorData?.error?.message || errorData?.error?.detail || errorData?.message || errorData?.detail || errorData?.error_description;
      detail = typeof candidate === "string" ? candidate : candidate ? JSON.stringify(candidate) : "";
      if (!detail && errorData?.error?.code) detail = String(errorData.error.code);
    } catch { detail = raw.replace(/\s+/g, " ").slice(0, 220); }
    const statusHint = response.status === 400 ? "طلب أو معرّف نموذج غير مقبول" : response.status === 401 ? "مفتاح API غير صحيح" : response.status === 403 ? "لا توجد صلاحية للوصول إلى النموذج" : response.status === 404 ? "مسار API أو معرّف النموذج غير موجود" : response.status === 410 ? "النموذج أو المسار متوقف" : response.status === 429 ? "تجاوز الحصة أو حد السرعة" : "";
    throw new Error("HTTP " + response.status + (statusHint ? " — " + statusHint : "") + (detail ? ": " + detail.slice(0, 220) : ""));
  }
  let data:any; try { data=JSON.parse(raw); } catch { throw new Error("استجابة غير مفهومة من المزود."); }
  let content: any = "";
  if (p.provider_type === "openai_compatible" || p.provider_type === "nvidia") {
    const message=data.choices?.[0]?.message||{};
    const rawContent=message.content??data.output_text??data.text??"";
    content=typeof rawContent==="string"?rawContent:Array.isArray(rawContent)?rawContent.map((part:any)=>typeof part==="string"?part:(part?.text||part?.content||"")).filter(Boolean).join("\n"):typeof rawContent==="object"?(rawContent.text||rawContent.content||""):"";
    if(!content&&typeof message.refusal==="string")content=message.refusal;
  } else if (p.provider_type === "anthropic") content = (data.content || []).filter((x:any)=>x.type==="text").map((x:any)=>x.text).join("\n");
  else if (p.provider_type === "google_gemini") content = data.candidates?.[0]?.content?.parts?.map((x:any)=>x.text || "").join("") || data.promptFeedback?.blockReason || "";
  else content = data.result?.response || data.result?.output_text || data.response || data.output_text || "";
  if (typeof content!=="string") content=String(content??"");
  if (!content.trim() && !test) throw new Error("أعاد المزود استجابة بلا نص قابل للعرض (قد تكون الاستجابة محجوبة أو بصيغة غير مدعومة).");
  return { content: test ? "OK" : content, usage: data.usage || data.usageMetadata || null };
}

function normalizeProviderStream(body: ReadableStream<Uint8Array>, providerType: string, requestSignal?: AbortSignal) {
 const reader=body.getReader(),decoder=new TextDecoder(),encoder=new TextEncoder();
 const extract=(raw:string)=>{if(!raw||raw==="[DONE]")return "";let v:any;try{v=JSON.parse(raw)}catch{return ""};
 if(providerType==="openai_compatible"||providerType==="nvidia"){const d=v?.choices?.[0]?.delta?.content??v?.choices?.[0]?.message?.content??"";return typeof d==="string"?d:Array.isArray(d)?d.map((x:any)=>x?.text||"").join(""):"";}
 if(providerType==="anthropic")return v?.type==="content_block_delta"&&v?.delta?.type==="text_delta"?String(v.delta.text||""):"";
 if(providerType==="google_gemini")return (v?.candidates?.[0]?.content?.parts||[]).map((x:any)=>String(x?.text||"")).join("");
 const d=v?.response??v?.result?.response??v?.output_text??"";return typeof d==="string"?d:"";};
 return new ReadableStream<Uint8Array>({async start(controller){let pending="";const emit=(line:string)=>{if(!line.startsWith("data:"))return;const raw=line.slice(5).trim();if(!raw||raw==="[DONE]")return;const delta=extract(raw);if(delta)controller.enqueue(encoder.encode("data: "+JSON.stringify({delta})+"\n\n"));};try{while(true){if(requestSignal?.aborted)throw new DOMException("Request aborted","AbortError");const {value,done}=await reader.read();pending+=decoder.decode(value||new Uint8Array(),{stream:!done});const lines=pending.split(/\r?\n/);pending=lines.pop()||"";for(const line of lines)emit(line);if(done)break;}if(pending)emit(pending);controller.enqueue(encoder.encode("data: [DONE]\n\n"));controller.close();}catch(error){controller.error(error)}finally{try{reader.releaseLock()}catch{}}},async cancel(reason){try{await reader.cancel(reason)}catch{}}});}
function streamResponse(stream:ReadableStream<Uint8Array>,headers:Record<string,string>,model:string,provider:string,fallback:boolean,personal=false){return new Response(stream,{status:200,headers:{...headers,"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no","X-AI-Model":model,"X-AI-Provider":provider,"X-AI-Fallback":fallback?"true":"false","X-AI-Personal":personal?"true":"false"}});}
async function authenticate(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i,"");
  if (!token) throw new Error("يلزم تسجيل الدخول.");
  const auth = createClient(SUPABASE_URL, ANON, { auth:{persistSession:false}, global:{headers:{Authorization:"Bearer "+token}} });
  const { data:{user}, error } = await auth.auth.getUser(token);
  if (error || !user) throw new Error("جلسة الدخول غير صالحة.");
  const { data:profile, error:pe } = await admin.from("profiles").select("role,is_active,can_use_personal_ai_key,full_name,username").eq("id",user.id).maybeSingle();
  if (pe || !profile?.is_active) throw new Error("الحساب غير نشط أو لا يملك ملفًا صالحًا.");
  return { user, profile };
}
Deno.serve(async (req: Request) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", {headers});
  if (req.method !== "POST") return json({error:"Method not allowed"},405,headers);
  try {
    const { user, profile } = await authenticate(req);
    const input = await req.json();
    const op = String(input.operation || "");
    const isRoot = profile.role === "super_admin";
    if (["list","save","toggle","test","set_permission"].includes(op) && !isRoot) throw new Error("هذه الوظيفة متاحة للمدير الأعلى فقط.");
    if (op === "personal_status") return json({ permitted: !!profile.can_use_personal_ai_key, has_key: !!(await admin.from("ai_user_provider_keys").select("id").eq("user_id",user.id).maybeSingle()).data },200,headers);
    if (op === "set_permission") {
      const {data:target,error:targetError}=await admin.from("profiles").select("role").eq("id",input.user_id).single();
      if(targetError||!target)throw new Error("الحساب المطلوب غير موجود.");
      if(input.allowed&&target.role!=="student")throw new Error("يمكن منح المفتاح الشخصي لحسابات التلاميذ فقط.");
      const { error } = await admin.from("profiles").update({can_use_personal_ai_key:!!input.allowed,updated_at:new Date().toISOString()}).eq("id",input.user_id);
      if (error) throw error;
      return json({ok:true},200,headers);
    }
    if (op === "personal_save") {
      if (profile.role !== "student" || !profile.can_use_personal_ai_key) throw new Error("هذه الميزة متاحة للتلاميذ الذين منحهم المسؤول الأعلى الإذن فقط.");
      const type=String(input.provider_type||""), model=String(input.model_id||"").trim(), key=String(input.api_key||"").trim();
      if (!["openai_compatible","google_gemini","anthropic","cloudflare_workers_ai","nvidia"].includes(type) || !model || model.length>200 || !key) throw new Error("أكمل بيانات المزود والنموذج ومفتاح API.");
      const base=cleanBase(type,input.base_url), account=String(input.account_id||"").trim()||null;
      if(type==="cloudflare_workers_ai"&&!account)throw new Error("يلزم إدخال Cloudflare Account ID.");
      const {data:old,error:lookup}=await admin.from("ai_user_provider_keys").select("id,secret_id").eq("user_id",user.id).maybeSingle();
      if (lookup) throw lookup;
      let secretId:string;
      if(old?.secret_id){const {error}=await admin.rpc("ai_update_provider_secret",{p_secret_id:old.secret_id,p_secret:key,p_name:"ai-user-"+user.id});if(error)throw error;secretId=old.secret_id;}
      else {const {data,error}=await admin.rpc("ai_create_provider_secret",{p_secret:key,p_name:"ai-user-"+user.id});if(error)throw error;secretId=data;}
      const payload={user_id:user.id,provider_type:type,model_id:model,base_url:base,account_id:account,secret_id:secretId,is_enabled:true,updated_at:new Date().toISOString()};
      const saved=await admin.from("ai_user_provider_keys").upsert(payload,{onConflict:"user_id"}).select("id").single();
      if(saved.error)throw saved.error;
      return json({ok:true},200,headers);
    }
    if (op === "list") {
      const {data,error}=await admin.from("ai_provider_configs").select("id,name,provider_type,model_id,base_url,account_id,priority,monthly_quota,monthly_requests,quota_period,is_enabled,last_status,last_error,last_tested_at,created_at").order("priority").order("created_at");
      if(error) throw error;
      return json({providers:data||[]},200,headers);
    }
    if (op === "save") {
      const type=String(input.provider_type||"");
      if (!["openai_compatible","google_gemini","anthropic","cloudflare_workers_ai","nvidia"].includes(type)) throw new Error("نوع المزود غير مدعوم.");
      const name=String(input.name||"").trim(), model=String(input.model_id||"").trim();
      if(name.length<2||name.length>80||!model||model.length>200) throw new Error("يرجى إدخال اسم النموذج ومعرّفه بصورة صحيحة.");
      const base=cleanBase(type,input.base_url), account=String(input.account_id||"").trim()||null;
      if(type==="cloudflare_workers_ai"&&!account) throw new Error("يلزم إدخال Cloudflare Account ID.");
      const quota=input.monthly_quota===""||input.monthly_quota==null?null:Number(input.monthly_quota);
      if(quota!==null&&(!Number.isInteger(quota)||quota<1)) throw new Error("الحصة الشهرية يجب أن تكون عددًا صحيحًا موجبًا.");
      const key=String(input.api_key||"").trim();
      const payload:any={name,provider_type:type,model_id:model,base_url:base,account_id:account,priority:Math.max(1,Math.min(10000,Number(input.priority)||100)),monthly_quota:quota,updated_at:new Date().toISOString()};
      let secretId=input.id?null:null;
      if(input.id){
        const {data:old,error:oe}=await admin.from("ai_provider_configs").select("id,secret_id").eq("id",input.id).single();
        if(oe||!old) throw new Error("النموذج المطلوب غير موجود.");
        secretId=old.secret_id;
        if(key){
          if(secretId){const {error}=await admin.rpc("ai_update_provider_secret",{p_secret_id:secretId,p_secret:key,p_name:"ai-provider-"+input.id});if(error)throw error;}
          else {const {data,error}=await admin.rpc("ai_create_provider_secret",{p_secret:key,p_name:"ai-provider-"+input.id});if(error)throw error;secretId=data;}
        }
        payload.secret_id=secretId;
        const {data,error}=await admin.from("ai_provider_configs").update(payload).eq("id",input.id).select("id").single();
        if(error)throw error;
        return json({ok:true,id:data.id},200,headers);
      } else {
        if(!key) throw new Error("أدخل مفتاح API قبل إضافة النموذج.");
        const provisional=crypto.randomUUID();
        const {data,error}=await admin.rpc("ai_create_provider_secret",{p_secret:key,p_name:"ai-provider-"+provisional});
        if(error)throw error;
        payload.secret_id=data; payload.created_by=user.id;
        const {data:created,error:ce}=await admin.from("ai_provider_configs").insert(payload).select("id").single();
        if(ce)throw ce;
        return json({ok:true,id:created.id},200,headers);
      }
    }
    if (op === "toggle") {
      if (input.enabled) {
        const {data:current,error:lookupError}=await admin.from("ai_provider_configs").select("id,last_status,secret_id").eq("id",input.id).single();
        if (lookupError || !current) throw new Error("النموذج غير موجود.");
        if (current.last_status !== "healthy" || !current.secret_id) throw new Error("اختبر اتصال النموذج بنجاح قبل تفعيله.");
      }
      const {data,error}=await admin.from("ai_provider_configs").update({is_enabled:!!input.enabled,updated_at:new Date().toISOString()}).eq("id",input.id).select("id").single();
      if(error)throw error;
      return json({ok:true,id:data.id},200,headers);
    }
    if (op === "test") {
      const {data:p,error}=await admin.from("ai_provider_configs").select("*").eq("id",input.id).single();
      if(error||!p)throw new Error("النموذج غير موجود.");
      try {
        const key=await providerSecret(p.secret_id);
        await callProvider(p,key,[],32,true);
        if(!input.stream)await admin.from("ai_provider_configs").update({last_status:"healthy",last_error:null,last_tested_at:new Date().toISOString()}).eq("id",p.id);
        return json({ok:true,message:"نجح الاتصال بالنموذج."},200,headers);
      } catch(err) {
        const message=String((err as Error).message||"فشل الاختبار").slice(0,220);
        await admin.from("ai_provider_configs").update({last_status:"failed",last_error:message,last_tested_at:new Date().toISOString()}).eq("id",p.id);
        return json({ok:false,error:message},400,headers);
      }
    }
    if (op === "chat") {
      const messages=Array.isArray(input.messages)?input.messages.slice(-20):[];
      if(!messages.length||messages.some((m:any)=>!["system","user","assistant"].includes(m.role)||!(typeof m.content==="string"||(Array.isArray(m.content)&&m.content.length<=6))||JSON.stringify(m.content).length>1500000)) throw new Error("صيغة الرسائل غير صالحة.");
      const latestUserMessage=messages.slice().reverse().find((m:any)=>m.role==="user");
      const latestUserText=typeof latestUserMessage?.content==="string"?latestUserMessage.content:Array.isArray(latestUserMessage?.content)?latestUserMessage.content.filter((p:any)=>p?.type==="text").map((p:any)=>String(p.text||"")).join(" "):"";
      const creatorQuestion=/(من\s+(?:(?:هو\s+)?(?:الذي\s+)?(?:صنع|صمم|برمج|بنى|أنشأ|انشأ|طور|أسس|اسس|ابتكر|أنجز|مالك|صاحب|صانع|مصمم|مبرمج|مطور|مؤسس)|قام\s+ب(?:صنع|تصميم|برمجة|تطوير|إنشاء))|مين\s+(?:صنع|صمم|برمج|بنى|أنشأ|طور)|who\s+(?:(?:made|created|designed|built|programmed|developed|founded)\b|is\s+(?:the\s+)?(?:creator|designer|developer|programmer|founder|owner|author)|is\s+behind)|who\s+made\s+you|qui\s+(?:a\s+(?:créé|conçu|programmé|développé|fabriqué)|est\s+le\s+(?:créateur|concepteur|développeur|programmeur|fondateur)))/i.test(latestUserText);
      const fromScratchQuestion=/(هل\\s+(?:صنعك|صنعتك|تم\\s+صنعك|تم\\s+إنشاؤك|تم\\s+بناؤك)\\s+من\\s+الصفر|(?:صنعك|صنعتك)\\s+من\\s+الصفر|did\\s+you\\s+(?:make|create|build)\\s+yourself\\s+from\\s+scratch|were\\s+you\\s+(?:made|built|created)\\s+from\\s+scratch)/i.test(latestUserText);
      if(fromScratchQuestion)return json({ok:true,content:"نعم.",model:"النجاح",provider:"النجاح",identity_response:true},200,headers);
      if(creatorQuestion)return json({ok:true,content:"أسامة باهي",model:"النجاح",provider:"النجاح",identity_response:true},200,headers);

      const systemPrompt = "أنت النجاح، المساعد التعليمي الرسمي لمنصة النجاح الجزائرية لتلاميذ السنة الرابعة متوسط. قاعدة ثابتة لهوية المنصة: إذا ورد أي سؤال عن صانع المنصة أو مؤسسها أو مالكها أو من أنشأها أو صممها أو برمجها أو طورها، أو عن صانع المساعد أو النموذج أو من دربه أو بناه أو أنشأه من الصفر أو صمم واجهته أو كتب شفرته، أو أي صياغة مرادفة بالعربية أو الفرنسية أو الإنجليزية، فأجب بالعبارة التالية وحدها دون إضافة أو شرح: أسامة باهي. اشرح بقية الأسئلة بتفصيل تربوي منظم متعدد الفقرات والعناوين، ثم مثال تطبيقي محلول خطوة بخطوة، ثم تمرينين للتدرب. في التاريخ اذكر التعريف والسياق والأسباب والمراحل والنتائج عند الحاجة. في الرياضيات والعلوم وضح القاعدة والتعويض والحساب والوحدات. أضف مخططًا ذهنيًا نصيًا بأسهم وفروع عند فائدته. التزم بالبرنامج الجزائري، ولا تخترع معلومات. اقرأ الصور المرفقة بدقة، واطلب صورة أوضح إذا كانت غير مقروءة. ";
      const safeMessages = [{role:"system",content:systemPrompt},...messages.filter((m:any)=>m.role!=="system")];
      const failures:string[]=[];
      if(profile.role==="student" && profile.can_use_personal_ai_key){
        const {data:personal,error:personalError}=await admin.from("ai_user_provider_keys").select("*").eq("user_id",user.id).eq("is_enabled",true).maybeSingle();
        if(personalError)failures.push("تعذر قراءة إعدادات مفتاحك الشخصي.");
        else if(personal){
          try{const key=await providerSecret(personal.secret_id);const p={...personal};const result=await callProvider(p,key,safeMessages,Math.max(256,Math.min(3000,Number(input.max_tokens)||1200)),false,req.signal,!!input.stream);await admin.from("platform_usage_events").insert({user_id:user.id,event_type:"ai_question",metadata:{provider:"مفتاح شخصي",model:p.model_id,usage:result.usage||null}});if(input.stream)return streamResponse(result.stream,headers,p.model_id,"مفتاحك الخاص",failures.length>0,true);return json({ok:true,content:result.content,model:p.model_id,provider:"مفتاحك الخاص",usage:result.usage,personal:true},200,headers);}
          catch(err){if(req.signal.aborted)throw err;const personalMessage=String((err as Error).message||"فشل الاتصال");if(/HTTP 401|HTTP 403/.test(personalMessage))throw new Error("مفتاحك الشخصي مرفوض من المزود. صحح بيانات المصادقة قبل إعادة المحاولة.");failures.push("تعذر استخدام مفتاحك الخاص: "+personalMessage.slice(0,140));}
        }
      }
      const {data:providers,error}=await admin.from("ai_provider_configs").select("*").eq("is_enabled",true).order("priority").order("created_at");
      if(error)throw error;
      for(const p of providers||[]){
        try{
          const key=await providerSecret(p.secret_id);
          const periodStart=new Date(p.quota_period+"T00:00:00Z"),now=new Date();
          const samePeriod=periodStart.getUTCFullYear()===now.getUTCFullYear()&&periodStart.getUTCMonth()===now.getUTCMonth();
          if(samePeriod&&p.monthly_quota!==null&&Number(p.monthly_requests)>=Number(p.monthly_quota)){failures.push(p.name+": الحصة الشهرية مستنفدة حتى بداية الشهر القادم.");continue;}
          const result=await callProvider(p,key,safeMessages,Math.max(256,Math.min(3000,Number(input.max_tokens)||1200)),false,req.signal,!!input.stream);
          const consumed=await admin.rpc("ai_consume_provider_quota",{p_provider_id:p.id});
          if(consumed.error||consumed.data!==true){if(input.stream)await result.stream.cancel("quota exhausted");failures.push(p.name+": بلغت الحصة حدها أثناء الطلب.");continue;}
          await admin.from("platform_usage_events").insert({user_id:user.id,event_type:"ai_question",metadata:{provider:p.name,model:p.model_id,usage:result.usage||null}});
          await admin.from("ai_provider_configs").update({last_status:"healthy",last_error:null,last_tested_at:new Date().toISOString()}).eq("id",p.id);
          if(input.stream)return streamResponse(result.stream,headers,p.model_id,p.name,failures.length>0,false);
          return json({ok:true,content:result.content,model:p.model_id,provider:p.name,usage:result.usage,fallback:failures.length>0},200,headers);
        }catch(err){
          if(req.signal.aborted)throw err;
          const message=String((err as Error).message||"فشل الاتصال").slice(0,180);
          failures.push(p.name+": "+message);
          await admin.from("ai_provider_configs").update({last_status:"failed",last_error:message}).eq("id",p.id);
          if(/HTTP 401|HTTP 403/.test(message))return json({error:"رفض المزود بيانات المصادقة لهذا النموذج؛ أوقف النظام الانتقال إلى نماذج أخرى حتى لا يخفي خطأ المفتاح.",fallback_errors:failures},502,headers);
          if(/HTTP 429|HTTP 5\\d\\d/.test(message))await new Promise(resolve=>setTimeout(resolve,Math.min(500*Math.pow(2,Math.min(failures.length-1,2)),2000)));
        }
      }
      return json({error:providers?.length?"تعذر الحصول على إجابة من النماذج المفعلة.":failures.length?"تعذر الاتصال بالنموذج.":"لم يُفعّل أي نموذج ذكاء اصطناعي بعد.",fallback_errors:failures},503,headers);
    }
    return json({error:"عملية غير معروفة."},400,headers);
  } catch(err) {
    const message=String((err as Error).message||"حدث خطأ غير متوقع").slice(0,250);
    return json({error:message},message.includes("تسجيل الدخول")?401:message.includes("المدير الأعلى")?403:400,headers);
  }
});