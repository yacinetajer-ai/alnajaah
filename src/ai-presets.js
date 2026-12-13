import {createClient} from '@supabase/supabase-js';
const URL='https://znmlvcgtjnafnzditbhn.supabase.co',KEY='sb_publishable_p8QetbIsUsedUl8QYJjjaA_u0JeBjK-',db=createClient(URL,KEY),endpoint=URL+'/functions/v1/ai-gateway';
const presets=[
['zai53','Z.AI GLM-5.3','openai_compatible','glm-5.3','https://api.z.ai/api/paas/v4','نموذج GLM للتفكير والشرح متعدد اللغات'],
['o55','OpenAI GPT-5.5','openai_compatible','gpt-5.5','https://api.openai.com/v1','شرح وتحليل عام'],
['o54m','OpenAI GPT-5.4 mini','openai_compatible','gpt-5.4-mini','https://api.openai.com/v1','استجابة أسرع للاستخدام اليومي'],
['g38','Google Gemini 3.8 Flash','google_gemini','gemini-3.8-flash','https://generativelanguage.googleapis.com','سريع ومتعدد اللغات'],
['g35','Google Gemini 3.5 Flash','google_gemini','gemini-3.5-flash','https://generativelanguage.googleapis.com','توازن بين السرعة والجودة'],
['g35l','Google Gemini 3.5 Flash Lite','google_gemini','gemini-3.5-flash-lite','https://generativelanguage.googleapis.com','خفيف للطلبات المتكررة'],
['co55','Claude Opus 5.5','anthropic','claude-opus-5-5','https://api.anthropic.com','للمهام المعقدة'],
['cs55','Claude Sonnet 5.5','anthropic','claude-sonnet-5-5','https://api.anthropic.com','جودة وسرعة متوازنة'],
['ch55','Claude Haiku 5.5','anthropic','claude-haiku-5-5','https://api.anthropic.com','سريع للمهام الخفيفة'],
['gr','Groq GPT-OSS 120B','openai_compatible','openai/gpt-oss-120b','https://api.groq.com/openai/v1','استدلال مفتوح سريع'],
['gl','Groq Llama 3.3 70B','openai_compatible','llama-3.3-70b-versatile','https://api.groq.com/openai/v1','نموذج متعدد الاستخدامات'],
['on','OpenRouter Nemotron 3 Ultra Free','openai_compatible','nvidia/nemotron-3-ultra:free','https://openrouter.ai/api/v1','مجاني وفق حدود المزود'],
['od','OpenRouter DeepSeek V4.1 Flash','openai_compatible','deepseek/deepseek-v4.1-flash-1017','https://openrouter.ai/api/v1','استدلال سريع'],
['oq','OpenRouter Qwen 3.8 27B','openai_compatible','qwen/qwen3.8-27b','https://openrouter.ai/api/v1','متعدد اللغات'],
['nv35','NVIDIA Nemotron 3.5 Lightning','nvidia','nvidia/nemotron-3.5-lightning-30b-a3b','https://integrate.api.nvidia.com/v1','نموذج NVIDIA سريع للاستدلال'],
['nvnano','NVIDIA Nemotron 3 Nano','nvidia','nvidia/nemotron-3-nano-30b-a3b','https://integrate.api.nvidia.com/v1','نموذج NVIDIA للاستدلال والكفاءة'],
['nvomni','NVIDIA Nemotron 3 Nano Omni Vision','nvidia','nvidia/nemotron-3-nano-omni-30b-a3b-reasoning','https://integrate.api.nvidia.com/v1','يدعم الصور والنصوص']
];
let registered=[];const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(){const box=$('aiBuiltInPresets');if(!box)return;box.innerHTML=presets.map(p=>{const exists=registered.some(x=>x.provider_type===p[2]&&x.model_id===p[3]&&(x.base_url||'')===p[4]);const form=exists?'<span class="badge bg-emerald-100 text-emerald-800">مضاف بالفعل</span>':`<form data-ai-preset="${p[0]}" class="mt-auto flex flex-col gap-2"><input name="api_key" type="password" class="field text-sm" required autocomplete="new-password" placeholder="مفتاح API فقط"><button class="btn primary text-sm" type="submit">إضافة النموذج</button></form>`;return `<article class="border rounded-xl p-3 flex flex-col gap-2"><div><b class="block text-sm">${esc(p[1])}</b><small class="muted">${esc(p[5])}</small><div class="text-[11px] muted mt-1" dir="ltr">${esc(p[3])}</div></div>${form}</article>`}).join('')}
async function request(payload){const {data:{session}}=await db.auth.getSession();if(!session?.access_token)throw Error('سجّل الدخول بحساب المسؤول الأعلى أولًا.');const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'تعذر تنفيذ العملية.');return d}
async function refresh(){try{const r=await request({operation:'list'});registered=r.providers||[]}catch(_){registered=[]}render()}
$('aiBuiltInPresets')?.addEventListener('submit',async e=>{const f=e.target.closest('form[data-ai-preset]');if(!f)return;e.preventDefault();const p=presets.find(x=>x[0]===f.dataset.aiPreset),key=new FormData(f).get('api_key')?.trim();if(!p||!key)return;const b=f.querySelector('button');b.disabled=true;b.textContent='جار الحفظ...';try{await request({operation:'save',name:p[1],provider_type:p[2],model_id:p[3],base_url:p[4],api_key:key,priority:100+registered.length*10,monthly_quota:''});f.reset();const t=$('toast');if(t){t.textContent='أضيف '+p[1]+' بنجاح. اختبر الاتصال ثم فعّله.';t.classList.remove('hidden')}await refresh();$('refreshAiProviders')?.click()}catch(err){const t=$('toast');if(t){t.textContent=err.message;t.classList.remove('hidden')}b.disabled=false;b.textContent='إضافة النموذج'}});
const panel=$('aiAdminPanel');if(panel)new MutationObserver(()=>{if(!panel.classList.contains('hidden'))refresh()}).observe(panel,{attributes:true,attributeFilter:['class']});
$('refreshAiProviders')?.addEventListener('click',()=>setTimeout(refresh,0));
db.auth.onAuthStateChange(()=>setTimeout(()=>{if(panel&&!panel.classList.contains('hidden'))refresh()},0));
