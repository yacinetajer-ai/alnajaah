import { createClient } from '@supabase/supabase-js';
import './style.css';
import { initPracticeLab } from './practice-lab.js';
import { initLearningPaths } from './learning-paths.js';
import { initSecurityCenter } from './security-center.js';
(()=>{'use strict';
const SITE_ORIGIN='https://alnajaah-git.vercel.app';
const SUPABASE_URL='https://znmlvcgtjnafnzditbhn.supabase.co',KEY='sb_publishable_p8QetbIsUsedUl8QYJjjaA_u0JeBjK-';
const db=createClient(SUPABASE_URL,KEY),$=id=>document.getElementById(id);
let pdfjsModulePromise=null,officeModulesPromise=null;
async function loadPdfModules(){if(!pdfjsModulePromise)pdfjsModulePromise=Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.mjs?url')]).then(([pdf,worker])=>{pdf.GlobalWorkerOptions.workerSrc=worker.default;return pdf});return pdfjsModulePromise}
async function loadOfficeModules(){if(!officeModulesPromise)officeModulesPromise=Promise.all([import('mammoth/mammoth.browser.js'),import('jszip')]).then(([mammoth,zip])=>({mammoth:mammoth.default||mammoth,JSZip:zip.default||zip}));return officeModulesPromise}
const edge=SUPABASE_URL+'/functions/v1/';let user=null,profile=null,authReady=false,canUsePersonalAI=false,adminLessons=[],subjects=[],publicLessons=[],publicExams=[],activeGroup=null,groupChannel=null,notificationChannel=null,authMode='login';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'\&amp;','<':'\&lt;','>':'\&gt;','"':'\&quot;',"'":'\&#39;'}[c]));
function toast(s){$('toast').textContent=s;$('toast').classList.remove('hidden');setTimeout(()=>$('toast').classList.add('hidden'),4000)}
function subjectName(id){return subjects.find(x=>x.id===id)?.name||'عام'}

function renderHomeDashboard(){
 const grid=$('homeSubjectGrid');if(!grid)return;
 const coreSubjects=subjects.filter(subject=>bemSubjects.some(core=>core.name===subject.name));
 const coreIds=new Set(coreSubjects.map(subject=>subject.id));
 const iconFor=name=>name.includes('رياض')?'∑':name.includes('عربي')?'أ':name.includes('فرنسي')?'🇫🇷':name.includes('إنجليزي')?'🇬🇧':name.includes('طبيعة')?'🧬':name.includes('فيزي')?'⚛️':name.includes('تاريخ')?'🌍':name.includes('إسلام')?'☪️':'⚖️';
 const coreLessons=publicLessons.filter(x=>coreIds.has(x.subject_id));
 const lessonCount=coreLessons.length;
 if($('homeSubjectCount'))$('homeSubjectCount').textContent=String(coreSubjects.length);
 if($('homeLessonCount'))$('homeLessonCount').textContent=String(lessonCount);
 if($('homeExamCount'))$('homeExamCount').textContent=String(publicExams.filter(x=>coreIds.has(x.subject_id)).length);
 grid.innerHTML=coreSubjects.map(subject=>{
  const count=coreLessons.filter(x=>x.subject_id===subject.id).length;
  return '<article class="home-subject-card"><div class="home-subject-icon" aria-hidden="true">'+iconFor(subject.name)+'</div><div><b>'+esc(subject.name)+'</b><small>'+count+' '+(count===1?'درس':count===2?'درسان':count>=3&&count<=10?'دروس':'درساً')+' منشور</small></div><a href="/learn?subject='+encodeURIComponent(subject.id)+'" data-page-link="/learn?subject='+encodeURIComponent(subject.id)+'" data-learning-open-subject="'+subject.id+'">ابدأ التعلم</a></article>';
 }).join('')||'<p class="card p-4">لا توجد مواد نشطة متاحة حالياً.</p>';
 const latest=[...coreLessons].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,3);
 const latestBox=$('homeLatestLessons');
 if(latestBox)latestBox.innerHTML=latest.map(x=>'<div class="home-latest-row"><span>'+esc(subjectName(x.subject_id))+' · '+esc(x.title)+'</span><a href="/lessons" data-page-link="/lessons" data-home-subject="'+x.subject_id+'">فتح</a></div>').join('')||'<p class="muted text-sm">لا توجد دروس منشورة لعرضها حالياً.</p>';
}
document.addEventListener('click',event=>{
 const subjectLink=event.target.closest('[data-home-subject]');
 if(subjectLink){const filter=$('lessonFilterSubject');if(filter){filter.value=subjectLink.dataset.homeSubject;renderLessonResults()}}
});

function showAuth(){ $('authModal').classList.remove('hidden');$('authModal').classList.add('flex') }
function closeAuth(){ $('authModal').classList.add('hidden');$('authModal').classList.remove('flex') }
function setAuthMode(m){authMode=m;$('signupOnly').classList.toggle('hidden',m!=='signup');$('tabLogin').className='btn flex-1 '+(m==='login'?'primary':'bg-slate-100');$('tabSignup').className='btn flex-1 '+(m==='signup'?'primary':'bg-slate-100');$('authSubmit').textContent=m==='login'?'تسجيل الدخول':'إنشاء الحساب'}
const splitLessonTitles={"الصور البيانية: التشبيه والاستعارة والكناية":["التشبيه","الاستعارة","الكناية"],"الإحصاء: التكرارات والمتوسط والوسيط":["التكرارات الإحصائية","المتوسط الحسابي","الوسيط"],"الاتصال العصبي: المستقبلات الحسية والرسالة العصبية":["المستقبلات الحسية","الرسالة العصبية"]};
function lessonTopics(title){return splitLessonTitles[title]||[title]}
function renderLessonResults(){
 const q=($('lessonSearch')?.value||'').trim().toLowerCase(),sid=$('lessonFilterSubject')?.value||'',unit=$('lessonFilterUnit')?.value||'',term=$('lessonFilterTerm')?.value||'';
 const rows=publicLessons.filter(x=>(!sid||x.subject_id===sid)&&(!unit||x.unit===unit)&&(!term||(x.term||'غير محدد')===term)&&(!q||[x.title,x.unit,x.content,x.detailed_content,subjectName(x.subject_id)].join(' ').toLowerCase().includes(q)));
 const terms=['الفصل الأول','الفصل الثاني','الفصل الثالث','غير محدد'];
 const html=terms.map(t=>{
  const group=rows.filter(x=>(x.term||'غير محدد')===t).sort((a,b)=>(subjects.findIndex(s=>s.id===a.subject_id)-subjects.findIndex(s=>s.id===b.subject_id))||(Number(a.lesson_order)||0)-(Number(b.lesson_order)||0)||String(a.title||'').localeCompare(String(b.title||''),'ar'));
  if(!group.length)return '';
  const cards=group.map(x=>{
   const complete=String(x.detailed_content||'').trim().length>=120&&Array.isArray(x.examples)&&x.examples.length>0&&Array.isArray(x.exercises)&&x.exercises.length>0;
   return lessonTopics(x.title).map(topic=>'<article class="card p-5 flex flex-col"><span class="badge self-start">'+esc(subjectName(x.subject_id))+'</span><h3 class="font-black text-lg mt-3">'+esc(topic)+'</h3>'+(x.unit?'<p class="text-xs muted mt-1">'+esc(x.unit)+'</p>':'')+'<p class="text-sm text-slate-600 mt-3 leading-7 line-clamp-3">'+esc(lessonTopics(x.title).length>1?'درس مستقل ضمن البرنامج؛ افتح المصدر الخارجي لعرض شرحه وموارده.':x.content||'')+'</p><p class="text-xs mt-2 '+(complete?'text-emerald-700':'text-amber-700')+'">'+(complete?'شرح وأمثلة وتمرينات متاحة':'رابط مستقل للشرح والموارد')+'</p><div class="mt-auto pt-4 flex flex-wrap gap-2">'+(lessonTopics(x.title).length===1?'<button type="button" class="btn soft text-xs" data-open-lesson="'+x.id+'">اقرأ الدرس كاملا</button>':'')+'<a class="btn soft text-xs" target="_blank" rel="noopener" href="https://www.google.com/search?q='+encodeURIComponent(topic+' '+subjectName(x.subject_id)+' السنة الرابعة متوسط الجزائر')+'">فتح الدرس ومصادره</a>'+(lessonTopics(x.title).length===1?'<button type="button" class="btn soft text-xs" data-copy-lesson="'+x.id+'">نسخ رابط الدرس</button>':'')+'</div></article>').join('');
  }).join('');
  return '<section class="col-span-full"><div class="flex items-center gap-3 my-3"><h3 class="font-black text-xl">'+esc(t)+'</h3><span class="badge">'+group.length+' درس</span></div><div class="grid md:grid-cols-2 xl:grid-cols-3 gap-4">'+cards+'</div></section>';
 }).join('');
 $('lessonList').innerHTML=html||'<div class="card p-6">لا توجد نتائج مطابقة.</div>';
}
const bemSubjects=[{name:'اللغة العربية',slug:'arabic'},{name:'الرياضيات',slug:'mathematics'},{name:'اللغة الفرنسية',slug:'french'},{name:'اللغة الإنجليزية',slug:'english'},{name:'العلوم الفيزيائية والتكنولوجيا',slug:'physics'},{name:'علوم الطبيعة والحياة',slug:'sciences'},{name:'التربية الإسلامية',slug:'islamic'},{name:'التاريخ والجغرافيا',slug:'history-geography'},{name:'التربية المدنية',slug:'civic'}];
async function renderExamResults(){
 const q=($('examSearch')?.value||'').trim().toLowerCase(),sid=$('examFilterSubject')?.value||'',year=$('examFilterYear')?.value||'',type=$('examFilterType')?.value||'';
 const rows=publicExams.filter(x=>(!sid||x.subject_id===sid)&&(!year||String(x.year)===year)&&(!type||String(x.exam_type||'BEM')===type)&&(!q||[x.title,x.year,subjectName(x.subject_id),x.exam_type].join(' ').toLowerCase().includes(q)));
 const publicPdfUrl=path=>{const value=String(path||'');if(!value||!value.toLowerCase().endsWith('.pdf'))return null;if(value.startsWith('https://')){try{const u=new URL(value),allowed=['onec-dz.net','www.onec-dz.net','bem-algerie.net','www.bem-algerie.net','dzeducative.com','www.dzeducative.com','ency-education.net','www.ency-education.net','etudook.com','www.etudook.com','eddirasa.com','www.eddirasa.com'];if(!allowed.includes(u.hostname.toLowerCase()))return null;return '/api/exam-pdf?url='+encodeURIComponent(u.href)}catch{return null}}if(value.startsWith('http://')||value.split('/').some(part=>!part||part==='..'))return null;return '/files/exams/'+value.split('/').map(encodeURIComponent).join('/')};
 const makeCards=items=>items.map(x=>{
  const paths=(x.image_paths||[]).filter(Boolean),sol=(x.solution_paths||[]).filter(Boolean);
  const files=paths.filter(p=>String(p).toLowerCase().endsWith('.pdf')).map(p=>{const url=publicPdfUrl(p);return url?'<button type="button" class="btn soft text-xs" data-open-exam-pdf="'+esc(url)+'" data-exam-title="'+esc(x.title)+'">👁️ عرض الموضوع داخل المنصة</button><a class="btn soft text-xs" href="'+esc(url+(url.includes('?')?'&':'?')+'download=1')+'" download>⬇️ تحميل PDF</a>':''}).join('');
  const images=paths.filter(p=>!String(p).toLowerCase().endsWith('.pdf')&&!String(p).startsWith('http')).map(p=>{const url=publicPdfUrl(p);return url?'<a href="'+esc(url)+'" target="_blank" rel="noopener"><img src="'+esc(url)+'" alt="صفحة من '+esc(x.title)+'" loading="lazy" class="w-full rounded-xl border mt-2"></a>':''}).join('');
  const solutions=sol.filter(p=>String(p).toLowerCase().endsWith('.pdf')).map(p=>{const url=publicPdfUrl(p);return url?'<button type="button" class="btn soft text-xs" data-open-exam-pdf="'+esc(url)+'" data-exam-title="تصحيح '+esc(x.title)+'">👁️ عرض التصحيح داخل المنصة</button><a class="btn soft text-xs" href="'+esc(url+(url.includes('?')?'&':'?')+'download=1')+'" download>⬇️ تحميل التصحيح PDF</a>':''}).join('');
  const kind=String(x.exam_type||'BEM')==='BEM'?'شهادة التعليم المتوسط':String(x.exam_type);
  const sourceLink=x.source_url&&/^https:\/\//i.test(x.source_url)?'<a class="text-xs underline text-blue-700" href="'+esc(x.source_url)+'" target="_blank" rel="noopener noreferrer">المصدر: '+esc(x.source_label||'فتح المصدر')+'</a>':(x.source_label?'<p class="text-xs muted">'+esc(x.source_label)+'</p>':'');const verification=x.verification_status==='verified'&&x.is_official?'<span class="badge bg-emerald-50 text-emerald-800">ملف موثّق</span>':'';
  const verifiedBem=String(x.exam_type||'BEM')==='BEM'&&x.is_published===true&&x.is_official===true&&x.verification_status==='verified'&&(x.image_paths||[]).some(p=>String(p).toLowerCase().endsWith('.pdf'));
  const simulator=verifiedBem?'<button type="button" class="btn primary text-xs" data-start-bem-session="'+x.id+'">ابدأ المحاكاة / استئنافها</button>':'';
  const adminDuration=verifiedBem&&profile?.role==='super_admin'?'<button type="button" class="btn soft text-xs" data-set-bem-duration="'+x.id+'" data-current-duration="'+(x.duration_minutes||'')+'">تحديد/تعديل المدة الموثقة</button>':'';
  const durationLabel=verifiedBem?(x.duration_minutes?'المدة الموثقة: '+Number(x.duration_minutes)+' دقيقة':'المدة غير محددة — المؤقت غير مفعل'):'';
return '<article class="card p-5"><span class="badge">'+esc(subjectName(x.subject_id))+' · '+esc(kind)+' · '+x.year+'</span><h3 class="font-black mt-3">'+esc(x.title)+'</h3>'+(verification?'<div class="mt-2">'+verification+'</div>':'')+(sourceLink?'<div class="mt-2">'+sourceLink+'</div>':'')+(durationLabel?'<p class="text-xs muted mt-2">'+esc(durationLabel)+'</p>':'')+(files||images||solutions?'<div class="flex flex-wrap gap-2 mt-3">'+files+solutions+simulator+adminDuration+'</div>'+images:'<p class="text-sm text-amber-800 bg-amber-50 rounded-xl p-3 mt-3">لا يتوفر لهذا السجل ملف PDF داخلي صالح للتحميل.</p>')+'</article>';
 });
 const quarterly=rows.filter(x=>String(x.exam_type||'BEM')!=='BEM'),bem=rows.filter(x=>String(x.exam_type||'BEM')==='BEM');
 const qBox=$('quarterlyExamList'),bemBox=$('examList');
 if(qBox)qBox.innerHTML=makeCards(quarterly).join('')||'<div class="card p-5">لا توجد امتحانات فصلية منشورة بصيغة PDF في التخزين الداخلي.</div>';
 if(bemBox)bemBox.innerHTML=makeCards(bem).join('')||'<div class="card p-5">لا توجد مواضيع شهادة التعليم المتوسط بصيغة PDF مرفوعة في أرشيف المنصة بعد. لا نعرض روابط لمواقع خارجية بديلة.</div>';
}


let activeBemSession=null;
let activeBemExam=null;
let bemAnswerVersions=new Map();
let bemSaveTimers=new Map();
let bemTimerHandle=null;
let bemSubmitting=false;

function getExamPdfProxyUrl(path){
 const value=String(path||'');
 if(!value||!value.toLowerCase().endsWith('.pdf'))return null;
 if(value.startsWith('https://')){
  try{
   const url=new URL(value);
   const allowed=['onec-dz.net','www.onec-dz.net','bem-algerie.net','www.bem-algerie.net','dzeducative.com','www.dzeducative.com','ency-education.net','www.ency-education.net','etudook.com','www.etudook.com','eddirasa.com','www.eddirasa.com'];
   if(!allowed.includes(url.hostname.toLowerCase()))return null;
   return '/api/exam-pdf?url='+encodeURIComponent(url.href);
  }catch{return null}
 }
 if(value.startsWith('http://')||value.split('/').some(part=>!part||part==='..'))return null;
 return '/files/exams/'+value.split('/').map(encodeURIComponent).join('/');
}

function setBemSimulatorStatus(message,isError=false){
 const node=$('bemSimulatorSaveStatus');if(!node)return;
 node.textContent=message;
 node.classList.toggle('text-rose-700',!!isError);
 node.classList.toggle('text-emerald-700',!isError);
}

function addBemExamAnswerRow(questionRef='',response='',version=0){
 const host=$('bemSimulatorAnswers');if(!host)return null;
 host.querySelector('[data-bem-empty]')?.remove();
 const row=document.createElement('article');
 row.className='card p-3 space-y-2';
 row.dataset.bemAnswerRow='true';
 const refLabel=document.createElement('label');
 refLabel.className='block text-xs font-bold';
 refLabel.textContent='رقم السؤال أو الجزء';
 const ref=document.createElement('input');
 ref.className='field mt-1';ref.maxLength=120;ref.placeholder='مثال: التمرين 1 — السؤال 2';
 ref.value=questionRef;ref.dataset.bemQuestionRef='true';
 const answerLabel=document.createElement('label');
 answerLabel.className='block text-xs font-bold';
 answerLabel.textContent='إجابتك';
 const answer=document.createElement('textarea');
 answer.className='field mt-1';answer.rows=4;answer.maxLength=12000;
 answer.placeholder='اكتب إجابتك هنا...';answer.value=response;answer.dataset.bemResponse='true';
 const status=document.createElement('p');
 status.className='text-[11px] muted';status.dataset.bemAnswerStatus='true';
 status.textContent=questionRef?'إجابة مستعادة — جاهزة للتعديل.':'لم تحفظ بعد.';
 refLabel.append(ref);answerLabel.append(answer);row.append(refLabel,answerLabel,status);host.append(row);
 if(questionRef){bemAnswerVersions.set(questionRef,Number(version||0));row.dataset.bemSavedRef=questionRef;ref.readOnly=true;}
 ref.addEventListener('input',()=>queueBemAnswerSave(row));
 answer.addEventListener('input',()=>queueBemAnswerSave(row));
 return row;
}

function queueBemAnswerSave(row){
 if(!activeBemSession||activeBemSession.status!=='in_progress')return;
 const previous=bemSaveTimers.get(row);if(previous)clearTimeout(previous);
 const timer=setTimeout(()=>saveBemAnswerRow(row).catch(error=>setBemSimulatorStatus('تعذر حفظ الإجابة: '+error.message,true)),650);
 bemSaveTimers.set(row,timer);
 const status=row.querySelector('[data-bem-answer-status]');if(status)status.textContent='جار حفظ التعديل...';
}

async function saveBemAnswerRow(row){
 if(!activeBemSession||activeBemSession.status!=='in_progress')return false;
 const timer=bemSaveTimers.get(row);if(timer)clearTimeout(timer);bemSaveTimers.delete(row);
 const refInput=row.querySelector('[data-bem-question-ref]');
 const responseInput=row.querySelector('[data-bem-response]');
 const status=row.querySelector('[data-bem-answer-status]');
 const ref=String(refInput?.value||'').trim();
 const response=String(responseInput?.value||'');
 if(!ref&&!response)return true;
 if(!ref){if(status)status.textContent='أدخل رقم السؤال أو الجزء قبل الحفظ.';return false;}
 const rows=[...($('bemSimulatorAnswers')?.querySelectorAll('[data-bem-answer-row]')||[])];
 if(rows.some(other=>other!==row&&String(other.querySelector('[data-bem-question-ref]')?.value||'').trim()===ref)){
  if(status)status.textContent='مرجع السؤال مكرر؛ اختر مرجعاً مختلفاً.';return false;
 }
 const savedRef=row.dataset.bemSavedRef||'';
 if(savedRef&&savedRef!==ref){if(status)status.textContent='لا يمكن تغيير مرجع إجابة محفوظة؛ أضف صفاً جديداً.';return false;}
 const expected=Number(bemAnswerVersions.get(ref)||0);
 const {data,error}=await db.rpc('save_bem_exam_session_answer',{
  p_session_id:activeBemSession.session_id,
  p_question_ref:ref,
  p_response:response,
  p_expected_version:expected
 });
 if(error){
  if(status)status.textContent=error.code==='40001'?'تعارض حفظ مع تعديل أحدث؛ أعد تحميل الجلسة قبل المتابعة.':error.message;
  setBemSimulatorStatus('تعذر حفظ الإجابة: '+error.message,true);return false;
 }
 if(data?.status==='expired'){
  activeBemSession.status='expired';setBemExamReadOnly(true);
  if(status)status.textContent='انتهى وقت الامتحان؛ لم يُحفظ هذا التعديل.';
  setBemSimulatorStatus('انتهى وقت الامتحان. الجلسة الآن للقراءة فقط.',true);return false;
 }
 const version=Number(data?.answer_version??expected+1);
 bemAnswerVersions.set(ref,version);row.dataset.bemSavedRef=ref;refInput.readOnly=true;
 if(status)status.textContent='حُفظت الإجابة · '+new Date(data?.saved_at||Date.now()).toLocaleTimeString('ar-DZ');
 setBemSimulatorStatus('تم حفظ الإجابة تلقائياً.');
 return true;
}

async function saveAllBemExamAnswers(){
 const rows=[...($('bemSimulatorAnswers')?.querySelectorAll('[data-bem-answer-row]')||[])];
 for(const row of rows){if(!(await saveBemAnswerRow(row)))return false}
 return true;
}

function setBemExamReadOnly(readOnly){
 $('bemSimulatorAddAnswer').disabled=readOnly;
 $('bemSimulatorSubmit').disabled=readOnly;
 $('bemSimulatorAnswers').querySelectorAll('[data-bem-question-ref],[data-bem-response]').forEach(node=>{node.disabled=readOnly});
}

function stopBemExamTimer(){
 if(bemTimerHandle){clearInterval(bemTimerHandle);bemTimerHandle=null}
}

async function submitBemExamSession(fromTimer=false){
 if(!activeBemSession||bemSubmitting||activeBemSession.status!=='in_progress')return;
 if(!fromTimer&&!confirm('بعد التسليم لن تتمكن من تعديل الإجابات. هل تريد تسليم المحاولة؟'))return;
 bemSubmitting=true;const button=$('bemSimulatorSubmit');button.disabled=true;
 if(!fromTimer){
  const saved=await saveAllBemExamAnswers();
  if(!saved){bemSubmitting=false;button.disabled=false;return}
 }
 setBemSimulatorStatus(fromTimer?'انتهى الوقت؛ جار إغلاق الجلسة...':'جار حفظ الإجابات وتسليم الامتحان...');
 const {data,error}=await db.rpc('submit_bem_exam_session',{p_session_id:activeBemSession.session_id});
 bemSubmitting=false;
 if(error){button.disabled=false;return setBemSimulatorStatus('تعذر تسليم الامتحان: '+error.message,true)}
 activeBemSession.status=data?.status||'submitted';
 stopBemExamTimer();setBemExamReadOnly(true);
 $('bemSimulatorSessionState').textContent=activeBemSession.status==='expired'?'انتهت مدة الجلسة.':'تم تسليم المحاولة.';
 $('bemSimulatorResult').textContent='تم حفظ '+(data?.answers||[]).length+' إجابات. لا تُحتسب درجة آلية لورقة PDF حرة؛ راجع التصحيح الموثق عند توفره.';
 setBemSimulatorStatus(activeBemSession.status==='expired'?'انتهى الوقت وأُغلقت الجلسة.':'تم تسليم الامتحان وحفظ الإجابات.');
 const solution=(activeBemExam?.solution_paths||[]).map(getExamPdfProxyUrl).find(Boolean);
 if(solution){
  const link=document.createElement('button');link.type='button';link.className='btn soft text-xs mr-2';
  link.textContent='عرض التصحيح الموثق';
  link.addEventListener('click',()=>openExamPdf(solution,'التصحيح النموذجي — '+activeBemExam.title).catch(error=>examPdfStatus(error.message,true)));
  $('bemSimulatorResult').append(' ',link);
 }
}

function updateBemExamTimer(){
 if(!activeBemSession)return;
 const timer=$('bemSimulatorTimer');
 if(!activeBemSession.due_at){timer.textContent='المدة غير محددة — المؤقت غير مفعل';return}
 const remaining=Math.max(0,Math.ceil((new Date(activeBemSession.due_at).getTime()-Date.now())/1000));
 if(remaining<=0){
  timer.textContent='انتهى الوقت';stopBemExamTimer();
  submitBemExamSession(true).catch(error=>setBemSimulatorStatus('تعذر إنهاء الجلسة تلقائياً: '+error.message,true));return;
 }
 const hours=Math.floor(remaining/3600),minutes=Math.floor((remaining%3600)/60),seconds=remaining%60;
 timer.textContent='الوقت المتبقي: '+[hours,minutes,seconds].map(v=>String(v).padStart(2,'0')).join(':');
}

async function openBemExamSimulator(examId){
 if(!user)return showAuth();
 const exam=publicExams.find(row=>row.id===examId);
 if(!exam||exam.is_published!==true||exam.is_official!==true||exam.verification_status!=='verified'||String(exam.exam_type||'BEM')!=='BEM'){
  toast('لا يمكن بدء محاكاة إلا لامتحان BEM منشور ومتحقق رسمياً.');return;
 }
 const paperPath=(exam.image_paths||[]).find(path=>String(path).toLowerCase().endsWith('.pdf'));
 const paperUrl=getExamPdfProxyUrl(paperPath);
 if(!paperUrl){toast('لا يتوفر ملف PDF صالح لهذا الامتحان.');return}
 const {data,error}=await db.rpc('start_bem_exam_session',{p_exam_paper_id:exam.id});
 if(error){toast('تعذر بدء المحاكاة: '+error.message+'. قد يحتاج تحديث قاعدة البيانات إلى التطبيق أولاً.');return}
 activeBemSession=data;activeBemExam=exam;bemAnswerVersions=new Map();
 bemSaveTimers.forEach(timer=>clearTimeout(timer));bemSaveTimers=new Map();
 $('bemSimulatorTitle').textContent='محاكي شهادة التعليم المتوسط';
 $('bemSimulatorMeta').textContent=subjectName(exam.subject_id)+' · '+exam.year+' · '+(exam.session||'الدورة العادية')+' · '+exam.title;
 $('bemSimulatorOpenPaper').onclick=()=>openExamPdf(paperUrl,exam.title).catch(error=>examPdfStatus(error.message,true));
 $('bemSimulatorDurationNote').textContent=exam.duration_minutes?'المدة الموثقة: '+exam.duration_minutes+' دقيقة.':'لا توجد مدة موثقة لهذا الامتحان؛ المؤقت غير مفعل.';
 $('bemSimulatorResult').textContent='';
 $('bemSimulatorSessionState').textContent=data.resumed?'استُعيدت جلسة سابقة وإجاباتها.':'بدأت جلسة جديدة.';
 $('bemSimulatorAnswers').replaceChildren();
 const {data:answers,error:answersError}=await db.from('bem_exam_session_answers')
  .select('question_ref,response,answer_version,saved_at')
  .eq('session_id',data.session_id).order('question_ref',{ascending:true});
 if(answersError){setBemSimulatorStatus('تعذر استعادة الإجابات: '+answersError.message,true);return}
 (answers||[]).forEach(answer=>addBemExamAnswerRow(answer.question_ref,answer.response,answer.answer_version));
 if(!(answers||[]).length)addBemExamAnswerRow();
 const status=data.status||'in_progress';setBemExamReadOnly(status!=='in_progress');
 $('bemSimulatorSubmit').textContent=status==='in_progress'?'تسليم المحاولة':'أُغلقت المحاولة';
 $('bemSimulatorModal').classList.remove('hidden');$('bemSimulatorModal').classList.add('flex');
 stopBemExamTimer();
 if(status==='in_progress'&&data.due_at)bemTimerHandle=setInterval(updateBemExamTimer,1000);
 updateBemExamTimer();
 setBemSimulatorStatus((answers||[]).length?'تم استعادة '+answers.length+' إجابات محفوظة.':'ابدأ بكتابة إجابتك في ورقة الإجابة الرقمية.');
}

$('bemSimulatorAddAnswer')?.addEventListener('click',()=>{if(activeBemSession?.status==='in_progress')addBemExamAnswerRow()});
$('bemSimulatorSubmit')?.addEventListener('click',()=>submitBemExamSession(false));
$('bemSimulatorClose')?.addEventListener('click',()=>{stopBemExamTimer();$('bemSimulatorModal').classList.add('hidden');$('bemSimulatorModal').classList.remove('flex')});
$('examList')?.addEventListener('click',async event=>{
 const button=event.target.closest('[data-set-bem-duration]');if(!button)return;
 if(profile?.role!=='super_admin')return toast('تحديد مدة الامتحان متاح للمسؤول الأعلى فقط.');
 const raw=prompt('أدخل المدة بالدقائق من 30 إلى 240 من مصدر موثق، أو اتركها فارغة لإلغاء المؤقت:',button.dataset.currentDuration||'');
 if(raw===null)return;
 const duration=raw.trim()===''?null:Number(raw);
 if(duration!==null&&(!Number.isInteger(duration)||duration<30||duration>240))return toast('يجب إدخال عدد صحيح بين 30 و240 دقيقة.');
 button.disabled=true;
 const result=await db.rpc('admin_set_bem_exam_duration',{p_exam_paper_id:button.dataset.setBemDuration,p_duration_minutes:duration});
 button.disabled=false;
 if(result.error)return toast('تعذر تحديث المدة: '+result.error.message+'. تحقق من تطبيق ترحيل جلسات BEM أولاً.');
 toast(duration===null?'أُزيلت مدة الامتحان وأُوقف المؤقت.':'تم حفظ المدة الموثقة: '+duration+' دقيقة.');
 await loadPublic();
});

$('bemSimulatorModal')?.addEventListener('click',event=>{if(event.target===$('bemSimulatorModal')){stopBemExamTimer();$('bemSimulatorModal').classList.add('hidden');$('bemSimulatorModal').classList.remove('flex')}});
document.addEventListener('click',event=>{
 const start=event.target.closest('[data-start-bem-session]');
 if(start){event.preventDefault();openBemExamSimulator(start.dataset.startBemSession).catch(error=>toast('تعذر فتح المحاكي: '+error.message))}
});
let activeExamPdf=null,activeExamPage=1,activeExamScale=1,activeExamRender=null;
function examPdfStatus(message,isError=false){const node=$('examPdfStatus');if(node){node.textContent=message||'';node.classList.toggle('text-rose-700',!!isError);node.classList.toggle('text-slate-500',!isError)}}
async function renderActiveExamPage(){
 if(!activeExamPdf)return;
 if(activeExamRender){try{activeExamRender.cancel()}catch{}activeExamRender=null}
 const host=$('examPdfCanvasHost');host.replaceChildren();examPdfStatus('جار تجهيز الصفحة...');
 try{
  const page=await activeExamPdf.getPage(activeExamPage),base=page.getViewport({scale:1});
  const fit=$('examPdfFit')?.value||'width',available=Math.max(260,host.clientWidth-28);
  const fitScale=fit==='height'?Math.max(.25,(host.clientHeight-28)/base.height):Math.max(.25,available/base.width);
  const scale=fit==='actual'?1:fitScale;const viewport=page.getViewport({scale:scale*activeExamScale});
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{alpha:false});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.setAttribute('aria-label','صفحة '+activeExamPage+' من ملف الامتحان');
  canvas.style.width=Math.min(viewport.width,available)+'px';canvas.style.height='auto';canvas.style.display='block';canvas.style.margin='0 auto 18px';canvas.style.background='#fff';canvas.style.boxShadow='0 2px 12px #0002';
  host.append(canvas);activeExamRender=page.render({canvasContext:context,viewport});
  await activeExamRender.promise;activeExamRender=null;
  $('examPdfPageInfo').textContent=activeExamPage+' / '+activeExamPdf.numPages;
  $('examPdfPrev').disabled=activeExamPage<=1;$('examPdfNext').disabled=activeExamPage>=activeExamPdf.numPages;
  examPdfStatus('تم تحميل الصفحة '+activeExamPage+' بنجاح.');
 }catch(error){if(error?.name!=='RenderingCancelledException')examPdfStatus('تعذر عرض الصفحة: '+(error?.message||'خطأ غير معروف'),true)}
}
async function openExamPdf(url,title){
 const modal=$('examPdfModal');if(!modal)return toast('قارئ PDF غير متاح في هذه الصفحة.');
 modal.classList.remove('hidden');modal.classList.add('flex');$('examPdfTitle').textContent=title||'ملف امتحان';$('examPdfPageInfo').textContent='—';$('examPdfCanvasHost').replaceChildren();$('examPdfDownload').href=url+(url.includes('?')?'&':'?')+'download=1';$('examPdfSearch').value='';activeExamPage=1;activeExamScale=1;
 if(activeExamPdf){try{await activeExamPdf.destroy()}catch{}activeExamPdf=null}
 examPdfStatus('جار تحميل ملف PDF...');
 try{
  const pdfjs=await loadPdfModules();
  activeExamPdf=await pdfjs.getDocument({url,disableRange:false,disableStream:false,rangeChunkSize:65536,isEvalSupported:false}).promise;
  $('examPdfPageInfo').textContent='1 / '+activeExamPdf.numPages;
  await renderActiveExamPage();
 }catch(error){examPdfStatus('تعذر تحميل ملف الامتحان. تحقق من الاتصال أو صلاحية الملف ثم أعد المحاولة. '+(error?.message||''),true)}
}
async function closeExamPdf(){
 const modal=$('examPdfModal');modal.classList.add('hidden');modal.classList.remove('flex');
 if(activeExamRender){try{activeExamRender.cancel()}catch{}activeExamRender=null}
 if(activeExamPdf){try{await activeExamPdf.destroy()}catch{}activeExamPdf=null}
 $('examPdfCanvasHost').replaceChildren();examPdfStatus('');
}
document.addEventListener('click',event=>{
 const open=event.target.closest('[data-open-exam-pdf]');
 if(open){event.preventDefault();openExamPdf(open.dataset.openExamPdf,open.dataset.examTitle).catch(error=>examPdfStatus(error.message,true))}
});
$('examPdfClose')?.addEventListener('click',closeExamPdf);
$('examPdfModal')?.addEventListener('click',event=>{if(event.target===$('examPdfModal'))closeExamPdf()});
$('examPdfPrev')?.addEventListener('click',()=>{if(activeExamPdf&&activeExamPage>1){activeExamPage--;renderActiveExamPage()}});
$('examPdfNext')?.addEventListener('click',()=>{if(activeExamPdf&&activeExamPage<activeExamPdf.numPages){activeExamPage++;renderActiveExamPage()}});
$('examPdfZoomOut')?.addEventListener('click',()=>{activeExamScale=Math.max(.5,activeExamScale-.15);renderActiveExamPage()});
$('examPdfZoomIn')?.addEventListener('click',()=>{activeExamScale=Math.min(3,activeExamScale+.15);renderActiveExamPage()});
$('examPdfFit')?.addEventListener('change',()=>renderActiveExamPage());
$('examPdfFullscreen')?.addEventListener('click',()=>{const panel=$('examPdfPanel');if(!document.fullscreenElement)panel.requestFullscreen?.().catch(()=>{});else document.exitFullscreen?.()});
$('examPdfSearchBtn')?.addEventListener('click',async()=>{
 const query=$('examPdfSearch').value.trim().toLocaleLowerCase();if(!query||!activeExamPdf)return;
 examPdfStatus('جار البحث داخل نص الملف...');
 try{for(let pageNo=1;pageNo<=activeExamPdf.numPages;pageNo++){const page=await activeExamPdf.getPage(pageNo),content=await page.getTextContent(),text=content.items.map(item=>item.str||'').join(' ').toLocaleLowerCase();if(text.includes(query)){activeExamPage=pageNo;await renderActiveExamPage();examPdfStatus('عُثر على العبارة في الصفحة '+pageNo);return}}examPdfStatus('لم يُعثر على العبارة. قد يكون الملف مصوراً دون طبقة نصية.',true)}catch(error){examPdfStatus('تعذر البحث داخل الملف: '+error.message,true)}
});

async function loadPublic(){
  const safeQuery=async(label,build)=>{try{const r=await build();if(r.error){console.error('Public '+label+' query failed:',r.error);return {data:[],error:r.error}}return {data:r.data||[],error:null}}catch(error){console.error('Public '+label+' query threw:',error);return {data:[],error}}};
 const [s,l,e,n]=await Promise.all([
  safeQuery('subjects',()=>db.from('subjects').select('*').eq('is_active',true).order('sort_order')),
  safeQuery('lessons',()=>db.from('lessons').select('*').eq('is_published',true).order('term',{ascending:true}).order('lesson_order',{ascending:true}).order('created_at',{ascending:false})),
  safeQuery('exams',()=>db.from('exam_papers').select('*').eq('is_published',true).order('year',{ascending:false})),
  safeQuery('announcements',()=>db.from('announcements').select('*').eq('is_published',true).order('published_at',{ascending:false}))
 ]);
 subjects=s.data;
 const activeSubjectIds=new Set(subjects.map(x=>x.id));
 publicLessons=l.data.filter(x=>!activeSubjectIds.size||activeSubjectIds.has(x.subject_id));
 publicExams=e.data.filter(x=>x.is_published===true&&(!activeSubjectIds.size||activeSubjectIds.has(x.subject_id))&&(String(x.exam_type||'BEM')!=='BEM'||(x.is_official===true&&x.verification_status==='verified'&&(x.image_paths||[]).length>0)));
 renderHomeDashboard();
 const showLoadError=(id,error,label)=>{const el=$(id);if(!el)return;if(error){el.innerHTML='<div class="card p-5 border border-rose-200 text-rose-800" role="alert">تعذر تحميل '+label+': '+esc(error.message||'خطأ في الاتصال')+'. <button type="button" class="btn soft text-xs mr-2" data-retry-public>إعادة المحاولة</button></div>'}};
 const lessonTotal=String(publicLessons.reduce((total,x)=>total+lessonTopics(x.title).length,0));
 const examTotal=String(publicExams.length);
 if($('subjectCount'))$('subjectCount').textContent=String(subjects.length);
 if($('lessonCount'))$('lessonCount').textContent=lessonTotal;
 if($('examCount'))$('examCount').textContent=examTotal;
 if($('quickLessonCount'))$('quickLessonCount').textContent=lessonTotal;
 if($('quickExamCount'))$('quickExamCount').textContent=examTotal;
 if($('quickSubjectCount'))$('quickSubjectCount').textContent=String(subjects.length);
 ['lessonSubject','examSubject','groupSubject','lessonFilterSubject','examFilterSubject'].forEach(id=>{if($(id))$(id).innerHTML='<option value="">'+(id.includes('Filter')?'كل المواد':'اختر المادة')+'</option>'+subjects.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')});
 const units=[...new Set(publicLessons.map(x=>x.unit).filter(Boolean))].sort();
 $('lessonFilterUnit').innerHTML='<option value="">كل المحاور</option>'+units.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
 const years=Array.from({length:20},(_,i)=>String(new Date().getFullYear()-i));
 $('examFilterYear').innerHTML='<option value="">كل السنوات</option>'+years.map(x=>'<option value="'+x+'">'+x+'</option>').join('');
 $('aiLessonSelect').innerHTML='<option value="">دون درس محدد</option>'+publicLessons.map(x=>'<option value="'+x.id+'">'+esc(subjectName(x.subject_id))+' — '+esc(x.title)+'</option>').join('');
 if(l.error)showLoadError('lessonList',l.error,'الدروس');else renderLessonResults();
 if(e.error)showLoadError('examList',e.error,'الامتحانات');else await renderExamResults();
 if(n.error)showLoadError('newsList',n.error,'الإعلانات');else $('newsList').innerHTML=n.data.map(x=>'<article class="card p-5"><h3 class="font-black">'+esc(x.title)+'</h3><p class="text-sm text-slate-600 mt-2 leading-7 whitespace-pre-wrap">'+esc(x.body)+'</p></article>').join('')||'<div class="card p-5">لا توجد إعلانات منشورة.</div>';
 const failed=[s,l,e,n].filter(x=>x.error).length;
 $('sync').textContent=failed?'جزئي · تعذر تحميل بعض البيانات':'متصل · المزامنة الفورية مفعلة';
 window.dispatchEvent(new Event('alnajaah:public-data-ready'));
}
['lessonSearch','lessonFilterSubject','lessonFilterUnit','lessonFilterTerm'].forEach(id=>$(id)?.addEventListener('input',renderLessonResults));
['examSearch','examFilterSubject','examFilterYear','examFilterType'].forEach(id=>$(id)?.addEventListener('input',renderExamResults));


function assetLink(path,label){return '<button class="btn soft text-xs" data-asset="'+esc(path)+'">'+esc(label)+'</button>'}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-asset]');if(!b)return;const p=b.dataset.asset;if(/^https?:\/\//i.test(p)){window.open(p,'_blank','noopener');return}const r=await db.storage.from('learning-assets').createSignedUrl(p,3600);if(r.error)return toast(r.error.message);window.open(r.data.signedUrl,'_blank','noopener')});
async function refreshAccount(){profile=null;canUsePersonalAI=false;if(user){const p=await db.from('profiles').select('*').eq('id',user.id).maybeSingle();profile=p.data||null;if(profile?.is_active===false){await db.auth.signOut();user=null;profile=null;toast('هذا الحساب معطّل. تواصل مع إدارة المنصة لإعادة تفعيله.')}canUsePersonalAI=!!profile?.can_use_personal_ai_key}
const roleLabels={super_admin:'مسؤول أعلى',institution_admin:'مدير',teacher:'أستاذ',student:'تلميذ'};
document.body.dataset.role=profile?.role||'guest';
const isSuperAdmin=profile?.role==='super_admin';
['adminOverview','adminQuickNav','aiAdminPanel','adminGroupPanel','lessonAdminPanel'].forEach(id=>$(id)?.classList.toggle('hidden',!isSuperAdmin));
$('accountBtn').textContent=!user?'دخول / حساب جديد':(profile?.full_name||profile?.username||'حساب')+' · '+(roleLabels[profile?.role]||'مستخدم');
$('accountActionBtn').classList.toggle('hidden',!user);$('accountBtn').classList.toggle('primary',!user);
$('notifyBtn').classList.toggle('hidden',!user);$('chatLocked').classList.toggle('hidden',!!user);$('chatApp').classList.toggle('hidden',!user);$('chatLogin').classList.toggle('hidden',!!user);$('teacherTools').classList.toggle('hidden',!['student','teacher','institution_admin','super_admin'].includes(profile?.role));
$('aiPersonalPanel').classList.add('hidden');$('aiModeWrap').classList.toggle('hidden',!user||!canUsePersonalAI);$('managePersonalKey').classList.toggle('hidden',!user||!canUsePersonalAI);if(!canUsePersonalAI)$('aiMode').value='platform';
if(user){await loadAiHistory(true);await loadGroups();await loadNotifications();subscribeNotifications();if(profile?.role==='super_admin'){loadAdminOverview().catch(e=>console.warn('admin overview',e));initSecurityCenter({db,user,profile}).catch(e=>console.warn('security center',e))}else{initSecurityCenter({db,user:null,profile:null})}}else{aiCurrentConversationId=null;aiConversation=[];renderAiConversation();renderAiHistoryList([]);$('groupList').innerHTML='';if(groupChannel)db.removeChannel(groupChannel);if(notificationChannel)db.removeChannel(notificationChannel)}authReady=true;window.dispatchEvent(new Event('alnajaah:account-ready'))}
async function refreshSession(){const r=await db.auth.getSession();user=r.data.session?.user||null;await refreshAccount()}
function canManageClassGroup(group){
 return !!user&&!!group&&(
  profile?.role==='super_admin'||
  (profile?.role==='institution_admin'&&group.institution_id===profile.institution_id)||
  group.owner_id===user.id||
  (group.teacher_id===user.id&&profile?.role==='teacher')
 );
}
async function loadGroups(){
 if(!user){$('groupList').innerHTML='<p class="text-sm muted">سجّل الدخول لعرض أقسامك.</p>';return}
 const membership=await db.from('class_group_members').select('group_id,group_role').eq('user_id',user.id);
 if(membership.error){$('groupList').innerHTML='<p class="text-sm text-red-600">'+esc(membership.error.message)+'</p>';return}
 const ids=(membership.data||[]).map(x=>x.group_id);
 let groups=[];
 if(ids.length){
  const result=await db.from('class_groups').select('id,name,description,academic_year,subject_id,teacher_id,owner_id,institution_id,group_type,visibility,join_policy,is_active').in('id',ids).eq('is_active',true).order('name');
  if(result.error){$('groupList').innerHTML='<p class="text-sm text-red-600">تعذر تحميل أقسامك: '+esc(result.error.message)+'</p>';return}
  groups=result.data||[];
 }
 $('groupList').innerHTML=groups.map(x=>'<button class="groupButton w-full text-right p-3 rounded-xl border border-emerald-900/10 hover:bg-emerald-50 '+(activeGroup?.id===x.id?'bg-emerald-50':'')+'" data-group="'+x.id+'"><b class="block">'+esc(x.name)+'</b><small class="muted">'+esc(subjectName(x.subject_id))+' · '+esc(x.academic_year)+' · '+(x.owner_id===user.id?'مسؤول القسم':'عضو')+'</small></button>').join('')||'<p class="text-sm muted">لم تنضم إلى قسم بعد. أنشئ قسماً أو انضم إلى أحد الأقسام المتاحة.</p>';
 const browse=$('browseGroupList');
 if(browse){
  browse.innerHTML='<p class="text-xs muted">جار تحميل الأقسام العامة...</p>';
  if(profile?.role==='student'){
   const result=await db.rpc('list_public_class_groups');
   if(result.error){
    browse.innerHTML='<p class="text-xs muted">قائمة الأقسام العامة غير متاحة حتى تثبيت تحديث الأقسام 6.1.</p>';
   }else{
    browse.innerHTML=(result.data||[]).map(g=>'<article class="rounded-xl border p-3"><b class="block text-sm">'+esc(g.name)+'</b><p class="text-xs muted mt-1">'+esc(g.description||'')+'</p><p class="text-[11px] muted mt-1">'+esc(subjectName(g.subject_id))+' · '+esc(g.academic_year)+' · '+Number(g.member_count||0)+' أعضاء</p>'+(g.join_policy==='open'?'<button type="button" class="btn soft text-xs mt-2" data-public-group-join="'+g.id+'">انضمام مباشر</button>':g.join_policy==='approval'?'<button type="button" class="btn soft text-xs mt-2" data-public-group-request="'+g.id+'">طلب انضمام</button>':'<span class="text-[11px] muted block mt-2">يتطلب دعوة من المسؤول</span>')+'</article>').join('')||'<p class="text-xs muted">لا توجد أقسام عامة متاحة في مؤسستك حالياً.</p>';
   }
  }else browse.innerHTML='<p class="text-xs muted">استعراض الأقسام العامة متاح لحسابات التلاميذ.</p>';
 }
 if(activeGroup&&ids.includes(activeGroup.id))await openGroup(activeGroup.id);
}
async function loadGroupInvites(groupId,canManage){
 const panel=$('groupInvitesPanel'),list=$('groupInvitesList');
 if(!panel||!list)return;
 if(!canManage){panel.classList.add('hidden');return}
 const result=await db.rpc('list_class_group_invites',{p_group_id:groupId});
 if(result.error){panel.classList.add('hidden');return}
 const rows=result.data||[];
 panel.classList.remove('hidden');
 list.innerHTML=rows.map(invite=>{
  const expired=new Date(invite.expires_at).getTime()<=Date.now();
  const revoked=!!invite.revoked_at;
  const status=revoked?'ملغى':expired?'منتهي':'نشط';
  return '<article class="border rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"><div><b class="text-xs">'+status+'</b><p class="text-[11px] muted">استخدم '+Number(invite.use_count||0)+' من '+Number(invite.max_uses||0)+' · ينتهي '+new Date(invite.expires_at).toLocaleDateString('ar-DZ')+'</p></div>'+(!revoked&&!expired?'<button type="button" class="text-xs text-rose-700 underline" data-revoke-group-invite="'+invite.id+'">إلغاء الرمز</button>':'')+'</article>';
 }).join('')||'<p class="text-xs muted">لم تُنشأ رموز دعوة بعد.</p>';
}
async function loadGroupMembers(groupId,canManage){
 const panel=$('groupMembersPanel'),list=$('groupMembersList');
 if(!panel||!list)return;
 const result=await db.rpc('list_class_group_members',{p_group_id:groupId});
 if(result.error){panel.classList.add('hidden');return}
 const rows=result.data||[];
 panel.classList.remove('hidden');
 $('groupMemberCount').textContent=rows.length+' أعضاء';
 list.innerHTML=rows.map(m=>{
  const role=m.group_role==='owner'?'مسؤول القسم':m.group_role==='assistant'?'مساعد':'عضو';
  const actions=canManage&&m.group_role!=='owner'?
   '<div class="flex gap-1"><button type="button" class="text-xs underline" data-group-role-user="'+m.user_id+'" data-next-role="'+(m.group_role==='assistant'?'member':'assistant')+'">'+(m.group_role==='assistant'?'إلغاء المساعدة':'تعيين مساعد')+'</button><button type="button" class="text-xs text-rose-700 underline" data-remove-member="'+m.user_id+'">إزالة</button></div>':'';
  return '<div class="flex items-center gap-2 border rounded-lg px-2 py-1.5 text-xs"><span class="min-w-0"><b>'+esc(m.full_name||m.username||'عضو')+'</b><small class="block muted">'+role+'</small></span>'+actions+'</div>';
 }).join('')||'<p class="text-xs muted">لا يوجد أعضاء.</p>';
}
async function loadGroupJoinRequests(groupId,canManage){
 const panel=$('groupRequestsPanel'),list=$('groupRequestsList');
 if(!panel||!list)return;
 const membership=await db.from('class_group_members').select('group_role').eq('group_id',groupId).eq('user_id',user.id).maybeSingle();
 const canReview=canManage||membership.data?.group_role==='assistant';
 if(!canReview){panel.classList.add('hidden');return}
 const result=await db.rpc('list_class_group_join_requests',{p_group_id:groupId});
 if(result.error){panel.classList.add('hidden');return}
 panel.classList.toggle('hidden',!(result.data||[]).length);
 list.innerHTML=(result.data||[]).map(x=>'<article class="border rounded-lg p-3 flex flex-wrap justify-between gap-2"><div><b class="text-sm">'+esc(x.full_name||x.username||'تلميذ')+'</b><p class="text-xs muted">'+esc(x.message||'طلب انضمام')+'</p></div><div class="flex gap-2"><button type="button" class="btn primary text-xs" data-review-request="'+x.id+'" data-approve="true">قبول</button><button type="button" class="btn soft text-xs" data-review-request="'+x.id+'" data-approve="false">رفض</button></div></article>').join('');
}
async function openGroup(id){
 const result=await db.from('class_groups').select('id,institution_id,name,grade,academic_year,subject_id,teacher_id,owner_id,created_by,description,group_type,visibility,join_policy,cover_path,is_active,created_at,updated_at').eq('id',id).single();
 if(result.error)return toast(result.error.message);
 activeGroup=result.data;
 const canManage=canManageClassGroup(activeGroup);
 $('activeGroupName').textContent=activeGroup.name;
 $('activeGroupMeta').textContent=subjectName(activeGroup.subject_id)+' · '+activeGroup.academic_year+' · '+(activeGroup.group_type==='bem_prep'?'التحضير للبيام':activeGroup.group_type==='revision'?'مراجعة':activeGroup.group_type==='collaboration'?'تعاون':'قسم دراسي')+' · '+(activeGroup.visibility==='public'?'عام':'خاص');
 $('copyInvite').classList.toggle('hidden',!canManage);
 $('deleteGroup').classList.toggle('hidden',!canManage);
 $('leaveGroup').classList.remove('hidden');
 $('reportGroup').classList.remove('hidden');
 $('copyInvite').onclick=async()=>{
  const invite=await db.rpc('create_class_group_invite',{p_group_id:activeGroup.id,p_valid_days:7,p_max_uses:20});
  if(invite.error)return toast('تعذر إنشاء الدعوة: '+invite.error.message);
  const code=invite.data;
  await loadGroupInvites(id,canManage);
  const inviteUrl=new URL('/classroom',location.origin);inviteUrl.searchParams.set('invite',code);
  try{await navigator.clipboard.writeText(inviteUrl.toString());toast('نُسخ رابط الدعوة الصالح 7 أيام. الرمز: '+code)}
  catch{window.prompt('انسخ رابط الدعوة (صالح 7 أيام)',inviteUrl.toString())}
 };
 $('refreshGroupInvites').onclick=()=>loadGroupInvites(id,canManage);
 $('editGroup').classList.toggle('hidden',!canManage);
 $('editGroup').onclick=async()=>{
  const name=window.prompt('اسم القسم',activeGroup.name);if(name===null)return;
  const description=window.prompt('وصف القسم',activeGroup.description||'');if(description===null)return;
  const typeMap={'study_class':'قسم دراسي','revision':'مراجعة','collaboration':'تعاون','bem_prep':'التحضير للبيام'};
  const typeLabel=window.prompt('نوع القسم: study_class / revision / collaboration / bem_prep',activeGroup.group_type||'study_class');if(typeLabel===null)return;
  const visibility=window.prompt('الخصوصية: public / private',activeGroup.visibility||'private');if(visibility===null)return;
  const joinPolicy=window.prompt('الانضمام: open / approval / invite_only',activeGroup.join_policy||'invite_only');if(joinPolicy===null)return;
  const updated=await db.rpc('update_class_group_details',{p_group_id:id,p_name:name,p_description:description,p_group_type:typeLabel,p_visibility:visibility,p_join_policy:joinPolicy,p_subject_id:activeGroup.subject_id||null});
  if(updated.error)return toast('تعذر تعديل القسم: '+updated.error.message);
  await openGroup(id);await loadGroups();toast('تم تحديث إعدادات القسم.');
 };
 $('deleteGroup').onclick=async()=>{
  if(!activeGroup||!confirm('سيتم أرشفة القسم مع الاحتفاظ برسائله وعضوياته. لا يمكن للمالك الطالب أرشفة قسم ما زال يضم أعضاء آخرين. هل تريد المتابعة؟'))return;
  const groupId=activeGroup.id;
  const archived=await db.rpc('deactivate_class_group',{p_group_id:groupId});
  if(archived.error)return toast('تعذر أرشفة القسم: '+archived.error.message);
  if(groupChannel){await db.removeChannel(groupChannel);groupChannel=null}
  activeGroup=null;$('activeGroupName').textContent='اختر قسمًا';$('activeGroupMeta').textContent='ستظهر الرسائل هنا';
  $('messages').innerHTML='<p class="muted text-sm text-center m-auto">اختر قسمًا لبدء المحادثة.</p>';
  $('messageText').disabled=true;$('sendBtn').disabled=true;
  $('groupMembersPanel').classList.add('hidden');$('groupRequestsPanel').classList.add('hidden');
  await loadGroups();toast('تمت أرشفة القسم مع الاحتفاظ ببياناته.');
 };
 $('leaveGroup').onclick=async()=>{
  if(!activeGroup||!confirm('هل تريد مغادرة هذا القسم؟ إذا كنت المسؤول الحالي فستُنقل الملكية إلى عضو نشط آخر، أو يؤرشف القسم إذا لم يبق أعضاء.'))return;
  const groupId=activeGroup.id;
  const left=await db.rpc('leave_class_group',{p_group_id:groupId});
  if(left.error)return toast('تعذر مغادرة القسم: '+left.error.message);
  if(groupChannel){await db.removeChannel(groupChannel);groupChannel=null}
  activeGroup=null;$('activeGroupName').textContent='اختر قسمًا';$('activeGroupMeta').textContent='ستظهر الرسائل هنا';
  $('messages').innerHTML='<p class="muted text-sm text-center m-auto">اختر قسمًا لبدء المحادثة.</p>';
  $('messageText').disabled=true;$('sendBtn').disabled=true;
  await loadGroups();toast('تمت مغادرة القسم ومعالجة الملكية عند الحاجة.');
 };
 $('reportGroup').onclick=async()=>{
  if(!activeGroup)return;
  const reason=window.prompt('ما طبيعة المشكلة أو المحتوى غير المناسب؟');
  if(!reason||!reason.trim())return;
  const details=window.prompt('تفاصيل إضافية (اختياري)')||'';
  const reported=await db.rpc('report_class_group_content',{p_group_id:activeGroup.id,p_reason:reason.trim(),p_details:details});
  if(reported.error)return toast('تعذر إرسال البلاغ: '+reported.error.message);
  toast('تم إرسال البلاغ إلى الجهة المشرفة.');
 };
 $('messageText').disabled=false;$('sendBtn').disabled=false;
 await Promise.all([loadGroupMembers(id,canManage),loadGroupJoinRequests(id,canManage),loadGroupInvites(id,canManage),loadMessages()]);
 if(groupChannel)db.removeChannel(groupChannel);
 groupChannel=db.channel('class-chat-'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'class_messages',filter:'group_id=eq.'+id},payload=>{if(payload.new.sender_id!==user.id)appendMessage(payload.new)}).subscribe();
}
async function loadMessages(){const r=await db.from('class_messages').select('id,group_id,sender_id,body,attachments,created_at').eq('group_id',activeGroup.id).is('deleted_at',null).order('created_at',{ascending:true}).limit(150);if(r.error)return toast(r.error.message);$('messages').innerHTML='';(r.data||[]).forEach(m=>appendMessage(m,false));$('messages').scrollTop=$('messages').scrollHeight}
function appendMessage(m,scroll=true){const node=document.createElement('div');node.className='bubble '+(m.sender_id===user?.id?'mine':'');const files=(m.attachments||[]).map(a=>'<button class="text-xs underline ml-2" data-chatfile="'+esc(a.path)+'">'+esc(a.name)+'</button>').join('');node.innerHTML='<div class="text-xs font-bold muted mb-1">'+(m.sender_id===user?.id?'أنت':m.sender_id?'عضو بالقسم':'مستخدم محذوف')+'</div><div class="whitespace-pre-wrap text-sm leading-6">'+esc(m.body)+'</div>'+(files?'<div class="mt-2">'+files+'</div>':'')+'<div class="text-[10px] muted mt-2">'+new Date(m.created_at).toLocaleString('ar-DZ')+'</div>';$('messages').appendChild(node);if(scroll)$('messages').scrollTop=$('messages').scrollHeight}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-chatfile]');if(!b)return;const r=await db.storage.from('class-chat-files').createSignedUrl(b.dataset.chatfile,3600);if(r.error)return toast(r.error.message);window.open(r.data.signedUrl,'_blank','noopener')});
async function sendMessage(e){e.preventDefault();if(!activeGroup||!user)return;const body=$('messageText').value.trim(),file=$('messageFile').files[0];if(!body&&!file)return;const attachments=[];try{if(file){if(file.size>10*1024*1024)throw new Error('الملف أكبر من 10 ميغابايت');const ext=file.name.split('.').pop().replace(/[^a-zA-Z0-9]/g,'').slice(0,8)||'file',path=activeGroup.id+'/'+user.id+'/'+crypto.randomUUID()+'.'+ext;const up=await db.storage.from('class-chat-files').upload(path,file,{contentType:file.type});if(up.error)throw up.error;attachments.push({path,name:file.name,type:file.type,size:file.size})}const ins=await db.from('class_messages').insert({group_id:activeGroup.id,sender_id:user.id,body:body||'ملف مرفق',attachments}).select().single();if(ins.error)throw ins.error;$('messageText').value='';$('messageFile').value='';appendMessage(ins.data)}catch(x){toast(x.message||'تعذر إرسال الرسالة')}}
async function createGroup(e){
 e.preventDefault();
 if(!user||!profile?.institution_id)return toast('حسابك غير مرتبط بمؤسسة بعد. اطلب إسناد مؤسستك من المسؤول الأعلى.');
 const f=new FormData(e.target);
 const name=String(f.get('name')||'').normalize('NFKC').replace(/\s+/g,' ').trim();
 const academicYear=String(f.get('academic_year')||'').trim();
 const description=String(f.get('description')||'').trim();
 const groupType=String(f.get('group_type')||'study_class');
 const visibility=String(f.get('visibility')||'private');
 const joinPolicy=String(f.get('join_policy')||'invite_only');
 const subjectId=f.get('subject_id')||null;
 if(name.length<2||name.length>80)return toast('يجب أن يكون اسم القسم بين حرفين و80 حرفاً.');
 if(description.length>500)return toast('الوصف أطول من الحد المسموح.');
 if(!/^\d{4}-\d{4}$/.test(academicYear))return toast('صيغة السنة الدراسية غير صحيحة. مثال: 2026-2027.');
 if(visibility==='public'&&joinPolicy==='invite_only')return toast('القسم العام يحتاج انضماماً مباشراً أو طلب موافقة.');
 if(visibility==='private'&&joinPolicy==='open')return toast('الانضمام المباشر متاح للأقسام العامة فقط.');
 const args={p_name:name,p_description:description,p_group_type:groupType,p_visibility:visibility,p_join_policy:joinPolicy,p_subject_id:subjectId,p_academic_year:academicYear};
 const rpcName=profile.role==='student'?'create_student_class_group':'create_managed_class_group';
 const created=await db.rpc(rpcName,args);
 if(created.error){
  if(created.error.code==='23505')return toast('يوجد قسم بالاسم نفسه في المؤسسة والسنة الدراسية المحددتين.');
  return toast('تعذر إنشاء القسم: '+created.error.message);
 }
 e.target.reset();
 $('groupAcademicYear').value=academicYear;
 await loadGroups();await openGroup(created.data);
 toast('تم إنشاء القسم. يمكنك الآن إنشاء رمز دعوة ومشاركته مع زملائك.');
}
async function joinGroup(e){
 e.preventDefault();
 const params=new URL(location.href).searchParams;
 const code=String(new FormData(e.target).get('code')||params.get('invite')||'').trim();
 if(!code)return toast('أدخل رمز الدعوة أولاً.');
 const joined=await db.rpc('join_class_group',{p_invite_code:code});
 if(joined.error)return toast('تعذر الانضمام: '+joined.error.message);
 e.target.reset();params.delete('invite');history.replaceState({},'',location.pathname+(params.toString()?'?'+params.toString():''));await loadGroups();await openGroup(joined.data);toast('تم الانضمام إلى القسم بنجاح.');
}
async function loadNotifications(){const r=await db.from('user_notifications').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);if(r.error)return;const rows=r.data||[];$('notifyCount').textContent=rows.filter(x=>!x.is_read).length;$('notificationList').innerHTML=rows.map(x=>'<button class="w-full text-right p-3 rounded-xl border mb-2 '+(x.is_read?'bg-white':'bg-emerald-50')+'" data-notif="'+x.id+'"><b class="block">'+esc(x.title)+'</b><span class="text-xs">'+esc(x.body)+'</span></button>').join('')||'<p class="muted text-sm">لا توجد إشعارات.</p>'}
function subscribeNotifications(){if(notificationChannel)db.removeChannel(notificationChannel);notificationChannel=db.channel('notifications-'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'user_notifications',filter:'user_id=eq.'+user.id},loadNotifications).subscribe()}
async function openAdmin(){if(!['super_admin','institution_admin','teacher'].includes(profile?.role))return toast('غير مصرح');$('adminModal').classList.remove('hidden');await refreshAdmin()}
function examReviewPdfUrl(path){
 const value=String(path||'');
 if(!value||!value.toLowerCase().endsWith('.pdf'))return null;
 if(value.startsWith('https://')){
  try{const u=new URL(value),allowed=['onec-dz.net','www.onec-dz.net','bem-algerie.net','www.bem-algerie.net','dzeducative.com','www.dzeducative.com','ency-education.net','www.ency-education.net','etudook.com','www.etudook.com','eddirasa.com','www.eddirasa.com'];return allowed.includes(u.hostname.toLowerCase())?'/api/exam-pdf?url='+encodeURIComponent(u.href):null}catch{return null}
 }
 if(value.startsWith('http://')||value.split('/').some(part=>!part||part==='..'))return null;
 return '/files/exams/'+value.split('/').map(encodeURIComponent).join('/');
}
async function loadBemReviewQueue(){
 const queue=$('bemReviewQueue'),list=$('bemReviewList');
 if(!queue||!list)return;
 if(profile?.role!=='super_admin'){queue.classList.add('hidden');return}
 queue.classList.remove('hidden');
 const subjectSelect=$('examSourceSubject');if(subjectSelect&&subjectSelect.options.length<=1)subjectSelect.innerHTML='<option value="">اختر المادة</option>'+subjects.filter(s=>s.is_active).map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('');
 list.innerHTML='<p class="text-sm muted">جار تحميل قائمة المراجعة...</p>';
 const result=await db.from('exam_papers').select('id,title,year,session,subject_id,source_label,source_url,license_note,verification_status,is_official,image_paths,solution_paths,paper_sha256s,solution_sha256s,paper_sizes,solution_sizes,paper_page_counts,solution_page_counts,created_at').eq('exam_type','BEM').eq('is_published',false).in('verification_status',['pending','rejected']).order('created_at',{ascending:false});
 if(result.error){list.innerHTML='<p class="text-sm text-rose-700">تعذر تحميل قائمة المراجعة: '+esc(result.error.message)+'</p>';return}
 const rows=result.data||[];
 if(!rows.length){list.innerHTML='<p class="text-sm muted">لا توجد ملفات بانتظار المراجعة حالياً. لا يُنشر أي امتحان تلقائياً.</p>';return}
 list.innerHTML=rows.map(x=>{
  const papers=(x.image_paths||[]).map((p,i)=>{const url=examReviewPdfUrl(p);return url?'<button type="button" class="btn soft text-xs" data-open-exam-pdf="'+esc(url)+'" data-exam-title="'+esc(x.title)+' — الموضوع '+(i+1)+'">معاينة الموضوع '+(i+1)+'</button>':''}).join('');
  const solutions=(x.solution_paths||[]).map((p,i)=>{const url=examReviewPdfUrl(p);return url?'<button type="button" class="btn soft text-xs" data-open-exam-pdf="'+esc(url)+'" data-exam-title="تصحيح '+esc(x.title)+' — '+(i+1)+'">معاينة التصحيح '+(i+1)+'</button>':''}).join('');
  const pages=(x.paper_page_counts||[]).reduce((a,b)=>a+Number(b||0),0);
  const size=(x.paper_sizes||[]).reduce((a,b)=>a+Number(b||0),0);
  const metadataReady=(x.image_paths||[]).length>0&&(x.paper_sha256s||[]).length===(x.image_paths||[]).length&&(x.paper_sizes||[]).length===(x.image_paths||[]).length&&(x.paper_page_counts||[]).length===(x.image_paths||[]).length;
  const solutionsReady=(x.solution_paths||[]).length===0||((x.solution_sha256s||[]).length===(x.solution_paths||[]).length&&(x.solution_sizes||[]).length===(x.solution_paths||[]).length&&(x.solution_page_counts||[]).length===(x.solution_paths||[]).length);const canVerify=metadataReady&&solutionsReady&&String(x.source_label||'').trim()&&String(x.license_note||'').trim();
  const source=x.source_url&&/^https:\/\//i.test(x.source_url)?'<a class="underline text-blue-700" href="'+esc(x.source_url)+'" target="_blank" rel="noopener noreferrer">فتح رابط المصدر الأصلي</a>':'<span class="muted">لم يسجل رابط مصدر مباشر</span>';
  const status=x.verification_status==='rejected'?'مرفوض سابقاً — يحتاج مراجعة جديدة':'بانتظار التحقق';
  return '<article class="border rounded-2xl p-4 space-y-3"><div class="flex flex-wrap items-center justify-between gap-2"><div><b>'+esc(x.title)+'</b><p class="text-xs muted">'+esc(subjectName(x.subject_id))+' · '+x.year+' · '+esc(x.session||'الدورة العادية')+' · '+status+'</p></div><span class="badge">'+(metadataReady?'بيانات PDF مكتملة':'بيانات PDF ناقصة')+'</span></div><div class="flex flex-wrap gap-2">'+papers+solutions+'</div><div class="text-xs muted">عدد الصفحات: '+(pages||'—')+' · الحجم: '+(size?((size/1048576).toFixed(2)+' MB'):'—')+' · ملفات التصحيح: '+(x.solution_paths||[]).length+'</div><div class="text-sm"><b>المصدر:</b> '+esc(x.source_label||'غير محدد')+' · '+source+'</div><p class="text-xs whitespace-pre-wrap">'+esc(x.license_note||'لا يوجد بيان حقوق إعادة نشر.')+'</p><div class="flex flex-wrap gap-2"><button type="button" class="btn primary text-xs" data-verify-bem="'+x.id+'" '+(canVerify?'':'disabled')+'>اعتماد ونشر بعد تأكيد الحقوق</button><button type="button" class="btn soft text-xs" data-reject-bem="'+x.id+'">رفض مع تسجيل السبب</button></div></article>';
 }).join('');
}
$('examSourceLinkForm')?.addEventListener('submit',async event=>{
 event.preventDefault();
 if(profile?.role!=='super_admin')return toast('إضافة مصادر امتحانات البيام متاحة للمسؤول الأعلى فقط');
 const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
 button.disabled=true;
 try{
  const data=new FormData(form),year=Number(data.get('year')),subjectId=String(data.get('subject_id')||''),subject=subjects.find(s=>s.id===subjectId);
  const pdfUrl=String(data.get('pdf_url')||'').trim(),sourceLabel=String(data.get('source_label')||'').trim(),licenseNote=String(data.get('license_note')||'').trim();
  const session=String(data.get('session')||'الدورة العادية').trim(),sourceRaw=String(data.get('source_url')||'').trim(),solutionPdfUrl=String(data.get('solution_pdf_url')||'').trim();
  if(!Number.isInteger(year)||year<2007||year>2100||!subject)throw new Error('تحقق من السنة والمادة.');
  if(!sourceLabel||!licenseNote)throw new Error('المصدر وبيان الحقوق مطلوبان.');
  const paperProxy=examReviewPdfUrl(pdfUrl);if(!paperProxy)throw new Error('رابط PDF غير مسموح؛ استخدم HTTPS من أحد المصادر التعليمية المعتمدة في القائمة.');
  const inspect=async url=>{
   const proxy=examReviewPdfUrl(url);if(!proxy)throw new Error('رابط PDF غير مسموح أو ليس ملف PDF.');
   const response=await fetch(proxy,{cache:'no-store'});
   if(!response.ok)throw new Error('تعذر جلب ملف PDF من المصدر (HTTP '+response.status+').');
   const blob=await response.blob(),file=new File([blob],'source.pdf',{type:'application/pdf'});
   return await inspectPdfFile(file);
  };
  const paper=await inspect(pdfUrl),solution=solutionPdfUrl?await inspect(solutionPdfUrl):null;
  const sourceUrl=sourceRaw||pdfUrl;let parsedSource;try{parsedSource=new URL(sourceUrl)}catch{throw new Error('رابط المصدر غير صالح.')}
  if(parsedSource.protocol!=='https:')throw new Error('يجب أن يكون رابط المصدر آمناً HTTPS.');
  const payload={subject_id:subjectId,year,exam_type:'BEM',title:subject.name+' — شهادة التعليم المتوسط '+year,session,image_paths:[pdfUrl],solution_paths:solution?[solutionPdfUrl]:[],source_label:sourceLabel,source_url:parsedSource.href,license_note:licenseNote,is_published:false,institution_id:null,verification_status:'pending',is_official:false,paper_sha256s:[paper.sha256],paper_sizes:[paper.size],paper_page_counts:[paper.pageCount],solution_sha256s:solution?[solution.sha256]:[],solution_sizes:solution?[solution.size]:[],solution_page_counts:solution?[solution.pageCount]:[]};
  const result=await db.from('exam_papers').insert(payload);
  if(result.error)throw result.error;
  toast('تم فحص الملف وإضافته إلى قائمة المراجعة دون نشره. الصفحات: '+paper.pageCount);
  form.reset();await loadBemReviewQueue();
 }catch(error){toast(error.message||'تعذر إضافة ملف المصدر.')}finally{button.disabled=false}
});
$('bemReviewList')?.addEventListener('click',async event=>{
 const verify=event.target.closest('[data-verify-bem]'),reject=event.target.closest('[data-reject-bem]');
 if(profile?.role!=='super_admin')return toast('اعتماد امتحانات البيام متاح للمسؤول الأعلى فقط');
 if(verify){
  if(!confirm('أؤكد أنني راجعت الملف والمصدر، وأن إعادة نشره مسموحة قانونياً؟ لن يُنشر دون هذا الإقرار.'))return;
  verify.disabled=true;
  const result=await db.rpc('admin_verify_bem_exam',{p_exam_id:verify.dataset.verifyBem,p_rights_confirmed:true});
  if(result.error)toast('تعذر اعتماد الملف: '+result.error.message);else toast('تم اعتماد الامتحان ونشره بعد التحقق.');
  await loadPublic();await loadBemReviewQueue();return;
 }
 if(reject){
  const reason=prompt('اكتب سبب الرفض (خمسة أحرف على الأقل):')||'';
  if(reason.trim().length<5)return toast('سبب الرفض قصير جداً.');
  reject.disabled=true;
  const result=await db.rpc('admin_reject_bem_exam',{p_exam_id:reject.dataset.rejectBem,p_reason:reason.trim()});
  if(result.error)toast('تعذر رفض الملف: '+result.error.message);else toast('تم رفض الملف وتسجيل السبب.');
  await loadBemReviewQueue();
 }
});
async function refreshAdmin(){
 const role=profile?.role,isRoot=role==='super_admin',isInstitutionAdmin=role==='institution_admin',isTeacher=role==='teacher';
 $('aiAdminOnlyHeader')?.classList.toggle('hidden',!isRoot);
 $('institutionForm').classList.toggle('hidden',!isRoot);
 $('lessonForm').classList.toggle('hidden',!(isRoot||isInstitutionAdmin||isTeacher));
 $('examForm').classList.toggle('hidden',!(isRoot||isInstitutionAdmin));$('examBulkZipForm')?.classList.toggle('hidden',!isRoot);$('examSourceLinkForm')?.classList.toggle('hidden',!isRoot);$('bemReviewQueue')?.classList.toggle('hidden',!isRoot);
 $('newsForm').classList.toggle('hidden',!(isRoot||isInstitutionAdmin));
 $('adminUsers').parentElement.classList.toggle('hidden',isTeacher);
 $('adminModal').querySelector('h2').textContent=isTeacher?'فضاء الأستاذ':isInstitutionAdmin?'لوحة إدارة المؤسسة':'لوحة الإدارة المركزية';
 const lessonPicker=$('existingLessonId');if(lessonPicker){lessonPicker.innerHTML='<option value="">إضافة درس جديد</option>'+publicLessons.map(x=>'<option value="'+x.id+'">'+esc(subjectName(x.subject_id))+' — '+esc(x.title)+'</option>').join('')}
 $('aiAdminPanel').classList.toggle('hidden',!isRoot);$('adminOverview')?.classList.toggle('hidden',!isRoot);$('adminQuickNav')?.classList.toggle('hidden',!isRoot);$('adminGroupPanel')?.classList.toggle('hidden',!isRoot);$('lessonAdminPanel')?.classList.toggle('hidden',!isRoot);if(isRoot){await loadAiProviders();await loadAdminOverview();await loadBemReviewQueue()}
 if(isRoot){const all=await db.from('lessons').select('id,title,subject_id,term,is_published,lesson_order,content,detailed_content,examples,exercises,youtube_url').order('title');if(all.error)return toast(all.error.message);adminLessons=all.data||[];$('lessonAdminPanel').classList.remove('hidden');const ready=adminLessons.filter(x=>String(x.detailed_content||'').trim().length>=120&&Array.isArray(x.examples)&&x.examples.length>0&&Array.isArray(x.exercises)&&x.exercises.length>0).length;$('lessonAdminPanel').querySelector('h3').textContent='إدارة الدروس · '+ready+' من '+adminLessons.length+' مستوفية للشرح والأمثلة والتمرينات';$('lessonAdminList').innerHTML=adminLessons.map(x=>{const detail=String(x.detailed_content||'').trim().length>=120,examples=Array.isArray(x.examples)&&x.examples.length>0,exercises=Array.isArray(x.exercises)&&x.exercises.length>0,video=!!x.youtube_url;return '<div class="border rounded-xl p-3 flex items-center justify-between gap-2"><div class="min-w-0 flex-1"><b class="block truncate">'+esc(x.title)+'</b><small class="muted">'+esc(subjectName(x.subject_id))+' · '+esc(x.term||'غير محدد')+' · ترتيب '+(Number(x.lesson_order)||0)+'</small><div class="flex flex-wrap gap-1 mt-2"><span class="badge '+(detail?'':'bg-amber-50 text-amber-800')+'">'+(detail?'شرح مفصل':'شرح ناقص')+'</span><span class="badge '+(examples?'':'bg-amber-50 text-amber-800')+'">'+(examples?'أمثلة '+x.examples.length:'لا أمثلة')+'</span><span class="badge '+(exercises?'':'bg-amber-50 text-amber-800')+'">'+(exercises?'تمرينات '+x.exercises.length:'لا تمرينات')+'</span><span class="badge '+(video?'':'bg-slate-100 text-slate-600')+'">'+(video?'فيديو محدد':'بحث يوتيوب')+'</span></div></div><div class="flex flex-col gap-2 shrink-0"><button class="btn soft text-xs" data-edit-lesson="'+x.id+'">تحرير</button><button class="btn text-xs bg-rose-50 text-rose-700" data-delete-lesson="'+x.id+'">حذف</button></div></div>'}).join('')||'<p class="muted">لا توجد دروس.</p>'}else $('lessonAdminPanel').classList.add('hidden');if(isTeacher){$('adminUsers').innerHTML='';return}
 const [p,i]=await Promise.all([
  db.from('profiles').select('id,username,full_name,role,institution_id,is_active,can_use_personal_ai_key').order('created_at',{ascending:false}),
  isRoot?db.from('institutions').select('id,name,wilaya,municipality').order('name'):Promise.resolve({data:[],error:null})
 ]);
 if(p.error||i.error)return toast((p.error||i.error).message);
 const roleOptions=isRoot?['student','teacher','institution_admin','super_admin']:['student','teacher'];
 $('adminUsers').innerHTML='<div class="grid md:grid-cols-2 gap-4"><div><h4 class="font-bold mb-2">المستخدمون</h4>'+
 (p.data||[]).map(x=>'<div class="border-b py-3"><b>'+esc(x.full_name||x.username)+'</b><small class="block muted">'+esc(x.username||'')+'</small><small class="block text-xs '+(x.is_active?'text-emerald-700':'text-rose-700')+'">'+(x.is_active?'الحساب نشط':'الحساب موقوف')+'</small><div class="flex gap-2 mt-2 flex-wrap"><select class="field text-xs flex-1" data-role="'+x.id+'">'+roleOptions.map(v=>'<option '+(v===x.role?'selected':'')+'>'+v+'</option>').join('')+'</select>'+
 (isRoot?'<select class="field text-xs flex-1" data-inst="'+x.id+'"><option value="">دون مؤسسة</option>'+(i.data||[]).map(y=>'<option value="'+y.id+'" '+(x.institution_id===y.id?'selected':'')+'>'+esc(y.name)+'</option>').join('')+'</select><label class="text-xs flex items-center gap-1"><input type="checkbox" data-ai-permission="'+x.id+'" '+(x.can_use_personal_ai_key?'checked':'')+(x.role!=='student'?' disabled':'')+'> السماح بمفتاح AI خاص</label>':'')+
 '<button class="btn soft text-xs" data-saveuser="'+x.id+'">حفظ الصلاحيات</button><button class="btn text-xs '+(x.is_active?'bg-rose-50 text-rose-700':'bg-emerald-50 text-emerald-700')+'" data-toggle-user="'+x.id+'" data-active="'+x.is_active+'">'+(x.is_active?'تعطيل الحساب':'تفعيل الحساب')+'</button>'+(isRoot?'<button class="btn text-xs bg-amber-50 text-amber-800" data-reset-password="'+x.id+'">إصدار كلمة مرور مؤقتة</button>'+(x.role==='student'?'<button class="btn text-xs bg-rose-50 text-rose-700" data-delete-student="'+x.id+'">حذف نهائي</button>':''):'')+'</div></div>').join('')+
 '</div>'+(isRoot?'<div><h4 class="font-bold mb-2">المؤسسات</h4>'+(i.data||[]).map(x=>'<div class="border-b py-3"><b>'+esc(x.name)+'</b><small class="block muted">'+esc([x.wilaya,x.municipality].filter(Boolean).join(' · '))+'</small></div>').join('')+'</div>':'')+'</div>';
 if(isRoot){const groups=await db.from('class_groups').select('id,name,academic_year,subject_id,created_at,is_active').order('created_at',{ascending:false});if(groups.error)return toast('تعذر تحميل الأقسام: '+groups.error.message);$('adminGroupList').innerHTML=(groups.data||[]).map(g=>'<article class="border rounded-xl p-3 flex items-center justify-between gap-2"><div><b class="block">'+esc(g.name)+'</b><small class="muted">'+esc(subjectName(g.subject_id))+' · '+esc(g.academic_year||'')+' · '+(g.is_active?'نشط':'معطل')+'</small></div>'+(g.is_active?'<button type="button" class="btn text-xs bg-rose-50 text-rose-700" data-admin-deactivate-group="'+g.id+'" data-group-name="'+esc(g.name)+'">تعطيل القسم</button>':'<button type="button" class="btn text-xs bg-emerald-50 text-emerald-700" data-admin-reactivate-group="'+g.id+'" data-group-name="'+esc(g.name)+'">إعادة التفعيل</button>')+'</article>').join('')||'<p class="muted text-sm">لا توجد أقسام مسجلة.</p>'}

}


async function loadAdminOverview(){
 const [profiles,groups,conversations,messages,conversationCount,questionCount,institutions]=await Promise.all([
  db.from('profiles').select('id,username,full_name,role,is_active,institution_id,created_at').order('created_at',{ascending:false}),
  db.from('class_groups').select('id,name,is_active,academic_year'),
  db.from('ai_conversations').select('id,user_id,title,updated_at').order('updated_at',{ascending:false}).limit(5000),
  db.from('ai_conversation_messages').select('user_id,conversation_id,role,created_at').eq('role','user').limit(5000),
  db.from('ai_conversations').select('id',{count:'exact',head:true}),
  db.from('ai_conversation_messages').select('id',{count:'exact',head:true}).eq('role','user'),
  db.from('institutions').select('id,name,wilaya,municipality')
 ]);
 const failure=[profiles,groups,conversations,messages,institutions].find(x=>x.error);if(failure)throw failure.error;
 const users=profiles.data||[],sections=groups.data||[],chats=conversations.data||[],questions=messages.data||[];
 adminOverviewUsers=users;adminOverviewChats=chats;adminOverviewQuestions=questions;adminOverviewInstitutions=institutions.data||[];
 adminOverviewStats=new Map(users.map(u=>[u.id,{chats:0,questions:0,ai:chats.some(c=>c.user_id===u.id)}]));
 for(const c of chats){const x=adminOverviewStats.get(c.user_id);if(x)x.chats++}
 for(const m of questions){const x=adminOverviewStats.get(m.user_id);if(x)x.questions++}
 const aiUsers=new Set(chats.map(x=>x.user_id));const roleNames={super_admin:'المسؤول الأعلى',institution_admin:'مدير',teacher:'أستاذ',student:'تلميذ'};
 const metrics=[['المستخدمون',users.length],['الأقسام',sections.length],['مستخدمو الذكاء الاصطناعي',aiUsers.size],['الأسئلة المرسلة',questionCount.count??questions.length],['المحادثات',conversationCount.count??chats.length],['الأقسام النشطة',sections.filter(x=>x.is_active).length]];
 $('adminMetricCards').innerHTML=metrics.map(([label,value])=>'<article class="rounded-xl bg-emerald-50 p-3"><small class="text-xs muted">'+label+'</small><b class="block text-2xl mt-1">'+value+'</b></article>').join('');
 $('sideAdminUsers').textContent=users.length;$('sideAdminGroups').textContent=sections.length;$('sideAdminChats').textContent=conversationCount.count??chats.length;$('sideAdminQuestions').textContent=questionCount.count??questions.length;
 $('sideAdminStudents').textContent=users.filter(u=>u.role==='student').length;$('sideAdminTeachers').textContent=users.filter(u=>u.role==='teacher').length;$('sideAdminManagers').textContent=users.filter(u=>u.role==='institution_admin').length;
 const counts=new Map();for(const u of users)counts.set(u.id,{chats:0,questions:0});for(const c of chats)if(counts.has(c.user_id))counts.get(c.user_id).chats++;for(const m of questions)if(counts.has(m.user_id))counts.get(m.user_id).questions++;
 const roleCards=[['student','التلاميذ','👨‍🎓'],['teacher','الأساتذة','👨‍🏫'],['institution_admin','المدراء','🧑‍💼']];
 $('adminUserMetrics').innerHTML=roleCards.map(([role,label,icon])=>'<button type="button" class="admin-role-card" data-admin-role="'+role+'"><span class="text-2xl">'+icon+'</span><b>'+users.filter(u=>u.role===role).length+'</b><span class="font-bold">'+label+'</span><small class="block muted mt-1">اضغط لعرض الحسابات والتفاصيل</small></button>').join('');
 const userMap=new Map(users.map(u=>[u.id,u]));$('adminConversationMetrics').innerHTML=chats.map(c=>{const u=userMap.get(c.user_id);return '<article class="border rounded-xl p-3"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><b class="block truncate">'+esc(c.title||'محادثة جديدة')+'</b><small class="muted">'+esc(u?.full_name||u?.username||'مستخدم')+' · '+esc(roleNames[u?.role]||u?.role||'')+' · '+new Date(c.updated_at).toLocaleString('ar-DZ')+'</small></div><button class="btn soft text-xs shrink-0" type="button" data-admin-conversation="'+c.id+'">عرض</button></div></article>'}).join('')||'<p class="text-xs muted">لا توجد محادثات مسجلة.</p>';
 try{const result=await aiGateway({operation:'list'}),providers=result.providers||[];$('adminModelMetrics').innerHTML=providers.map(p=>{const start=new Date(p.quota_period+'T00:00:00Z'),reset=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,1)),used=Number(p.monthly_requests)||0,quota=p.monthly_quota,exhausted=quota!==null&&used>=quota;return '<article class="border rounded-xl p-3"><div class="flex justify-between gap-2"><b>'+esc(p.name)+'</b><span class="badge '+(exhausted?'bg-rose-100 text-rose-800':'bg-emerald-100 text-emerald-800')+'">'+(exhausted?'استهلك الحصة':p.is_enabled?'مفعّل':'معطّل')+'</span></div><p class="text-xs muted mt-1">'+esc(p.model_id)+'</p><p class="text-sm mt-2">الاستهلاك: '+used+(quota===null?' / غير محدود':' / '+quota)+'</p><p class="text-xs muted mt-1">إعادة ضبط الحصة: '+(quota===null?'لا توجد حصة محددة':reset.toLocaleDateString('ar-DZ'))+'</p><p class="text-xs muted mt-1">Circuit Breaker: '+esc(p.circuit_state||'closed')+' · الإخفاقات: '+Number(p.consecutive_failures||0)+' · JSON: '+(p.question_json_capable?'مؤهل':'غير مؤهل')+'</p><p class="text-xs mt-1 '+(p.qualification_status==='qualified_free'&&p.free_tier_verified?'text-emerald-700':'text-amber-700')+'">أهلية مجانية: '+esc(p.qualification_status||'unverified')+' · المتبقي: '+(p.free_quota_remaining==null?'غير مثبت':Number(p.free_quota_remaining))+'</p>'+(p.last_error&&!String(p.last_error).startsWith('capability:')?'<p class="text-xs text-rose-700 mt-1">'+esc(p.last_error)+'</p>':'')+'</article>'}).join('')||'<p class="text-xs muted">لم تُسجل نماذج.</p>'}catch(e){$('adminModelMetrics').innerHTML='<p class="text-xs text-rose-700">'+esc(e.message)+'</p>'}
}
 
function renderAdminRoleUsers(){
 const role=adminSelectedRole,roleNames={student:'التلاميذ',teacher:'الأساتذة',institution_admin:'المدراء'};
 const institution=$('adminUserSearchInstitution');if(institution&&institution.options.length!==adminOverviewInstitutions.length+1)institution.innerHTML='<option value="">كل المؤسسات</option>'+adminOverviewInstitutions.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');
 const institutionId=institution?.value||'';
 const name=($('adminUserSearchName')?.value||'').trim().toLowerCase(),username=($('adminUserSearchUsername')?.value||'').trim().toLowerCase(),status=$('adminUserSearchStatus')?.value||'',ai=$('adminUserSearchAi')?.value||'',from=$('adminUserDateFrom')?.value||'',to=$('adminUserDateTo')?.value||'';
 const rows=adminOverviewUsers.filter(u=>u.role===role&&(!name||String(u.full_name||'').toLowerCase().includes(name))&&(!username||String(u.username||'').toLowerCase().includes(username))&&(!status||(status==='active'?u.is_active:!u.is_active))&&(!ai||(ai==='used'?adminOverviewStats.get(u.id)?.ai:!adminOverviewStats.get(u.id)?.ai))&&(!institutionId||u.institution_id===institutionId)&&(!from||String(u.created_at||'').slice(0,10)>=from)&&(!to||String(u.created_at||'').slice(0,10)<=to));
 $('adminRolePanelTitle').textContent=roleNames[role]+' · '+rows.length+' حساب';
 $('adminRoleUserResults').innerHTML=rows.map(u=>{const st=adminOverviewStats.get(u.id)||{chats:0,questions:0,ai:false},inst=adminOverviewInstitutions.find(x=>x.id===u.institution_id);return '<article class="admin-user-row flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><b>'+esc(u.full_name||'دون اسم')+'</b><small class="block muted">اسم المستخدم: '+esc(u.username||'—')+' · '+esc(inst?.name||'دون مؤسسة')+'</small><small class="block muted">'+(u.is_active?'حساب نشط':'حساب موقوف')+' · '+new Date(u.created_at||Date.now()).toLocaleDateString('ar-DZ')+' · '+st.chats+' محادثات · '+st.questions+' سؤالًا</small></div><div class="flex gap-2 flex-wrap"><button type="button" class="btn soft text-xs" data-admin-user-detail="'+u.id+'">التفاصيل والمحادثات</button><button type="button" class="btn text-xs bg-amber-50 text-amber-800" data-reset-password="'+u.id+'">إصدار كلمة مرور مؤقتة</button>'+(profile?.role==='super_admin'||['student','teacher'].includes(role)?'<button type="button" class="btn soft text-xs" data-toggle-user="'+u.id+'" data-active="'+String(u.is_active)+'" data-role="'+u.role+'" data-institution="'+(u.institution_id||'')+'">'+(u.is_active?'تعطيل الحساب':'إعادة تفعيل')+'</button>':'')+(role==='student'?'<button type="button" class="btn text-xs bg-rose-50 text-rose-700" data-delete-student="'+u.id+'">حذف نهائي</button>':'')+'</div></article>'}).join('')||'<p class="muted text-sm p-3">لا توجد حسابات مطابقة للفلاتر.</p>';
}
async function showAdminUserDetail(id){
 const u=adminOverviewUsers.find(x=>x.id===id);if(!u)return toast('لم يتم العثور على الحساب.');
 const chats=adminOverviewChats.filter(c=>c.user_id===id),st=adminOverviewStats.get(id)||{chats:0,questions:0};
 const inst=adminOverviewInstitutions.find(x=>x.id===u.institution_id);
 $('adminSelectedUserDetail').classList.remove('hidden');
 $('adminSelectedUserContent').innerHTML='<div class="flex flex-wrap justify-between items-start gap-2"><div><h4 class="font-black text-lg">'+esc(u.full_name||'دون اسم')+'</h4><p class="text-sm muted">'+esc(u.username||'')+' · '+esc(({student:"تلميذ",teacher:"أستاذ",institution_admin:"مدير"}[u.role]||u.role))+'</p></div><button id="closeAdminSelectedUser" type="button" class="btn soft text-xs">إغلاق</button></div><div class="admin-detail-grid mt-3"><div class="card p-3"><small class="muted">الحالة</small><b class="block">'+(u.is_active?'نشط':'موقوف')+'</b></div><div class="card p-3"><small class="muted">المؤسسة</small><b class="block">'+esc(inst?.name||'غير محددة')+'</b></div><div class="card p-3"><small class="muted">المحادثات</small><b class="block">'+st.chats+'</b></div><div class="card p-3"><small class="muted">الأسئلة</small><b class="block">'+st.questions+'</b></div></div><div class="mt-3 rounded-xl bg-amber-50 p-3 text-sm"><b>كلمة المرور:</b> لا يمكن استرجاع كلمة المرور الحالية أو عرضها؛ يمكن للمسؤول الأعلى إصدار كلمة مرور مؤقتة جديدة وتظهر له مرة واحدة فقط.<div class="mt-2"><button type="button" class="btn text-xs bg-white text-amber-900" data-reset-password="'+u.id+'">إصدار كلمة مرور مؤقتة</button></div></div><h5 class="font-bold mt-4 mb-2">محادثات هذا الحساب ('+chats.length+')</h5><div class="space-y-2">'+(chats.map(c=>'<article class="border rounded-xl p-3 flex justify-between items-center gap-2"><div><b>'+esc(c.title||'محادثة جديدة')+'</b><small class="block muted">'+new Date(c.updated_at).toLocaleString('ar-DZ')+'</small></div><button type="button" class="btn soft text-xs" data-admin-conversation="'+c.id+'">فتح المحادثة</button></article>').join('')||'<p class="muted text-sm">لا توجد محادثات لهذا الحساب.</p>')+'</div>';
 $('adminSelectedUserDetail').scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function showAdminConversation(id){
 const [c,m]=await Promise.all([db.from('ai_conversations').select('id,title,user_id').eq('id',id).single(),db.from('ai_conversation_messages').select('role,content,created_at').eq('conversation_id',id).order('created_at',{ascending:true}).limit(200)]);
 if(c.error||m.error)return toast('تعذر عرض المحادثة: '+(c.error||m.error).message);
 const p=await db.from('profiles').select('full_name,username,role').eq('id',c.data.user_id).single(),owner=p.data||{};
 $('adminConversationDetail').innerHTML='<article class="border rounded-xl p-4 bg-slate-50"><div class="flex justify-between gap-2"><div><b>'+esc(c.data.title)+'</b><p class="text-xs muted">'+esc(owner.full_name||owner.username||'')+' · '+esc(owner.username||'')+' · '+esc(owner.role||'')+'</p></div><button type="button" class="btn soft text-xs" id="closeAdminConversation">إغلاق</button></div><div class="space-y-3 mt-3">'+(m.data||[]).map(x=>'<div class="rounded-xl p-3 '+(x.role==='user'?'bg-emerald-50':'bg-white border')+'"><small class="font-bold">'+(x.role==='user'?'المستخدم':'النجاح')+'</small><p class="text-sm whitespace-pre-wrap mt-1">'+esc(x.content&&typeof x.content==='object'?(x.content.type==='audio'?'[رسالة صوتية]':JSON.stringify(x.content)):x.content)+'</p><small class="muted">'+new Date(x.created_at).toLocaleString('ar-DZ')+'</small></div>').join('')+'</div></article>';
}

let adminOverviewUsers=[],adminOverviewChats=[],adminOverviewQuestions=[],adminOverviewInstitutions=[],adminOverviewStats=new Map(),adminSelectedRole='student';
let aiConversation=[],aiCurrentConversationId=null;
function visibleAiContent(message){if(message.displayContent!==undefined)return String(message.displayContent);if(message.content&&typeof message.content==='object'&&message.content.type==='audio')return 'رسالة صوتية';if(typeof message.content==='string')return message.content;if(Array.isArray(message.content)){return message.content.filter(x=>x?.type==='text').map(x=>x.text||'').join('\n')+(message.content.some(x=>x?.type==='image_url')?'\n[صورة مرفقة]':'')}return String(message.content??'')}
function addAiMessage(role,content,userIndex=-1){const wrap=document.createElement('div');wrap.className='ai-message-wrap '+(role==='user'?'ai-user-wrap':'ai-assistant-wrap');wrap.dataset.role=role;wrap.dataset.userIndex=userIndex;const node=document.createElement('div');node.className='bubble '+(role==='user'?'mine':'');node.style.whiteSpace='normal';if(content&&typeof content==='object'&&content.type==='audio'){node.classList.add('ai-audio-message');node.innerHTML='<span class="text-sm font-bold">🎙️ رسالة صوتية</span><audio controls preload="none" class="block w-full mt-2"></audio>';db.storage.from('ai-voice-notes').createSignedUrl(content.path,3600).then(r=>{if(!r.error){const player=node.querySelector('audio');if(player)player.src=r.data.signedUrl}})}else if(role==='assistant'){node.classList.add('ai-response');node.innerHTML=renderAiMarkdown(content)}else{node.textContent=content;node.style.whiteSpace='pre-wrap'}wrap.append(node);const bar=document.createElement('div');bar.className='ai-message-actions';const add=(label,action,svg)=>{const b=document.createElement('button');b.type='button';b.className='ai-icon-btn';b.title=label;b.setAttribute('aria-label',label);b.dataset[action]='';b.innerHTML=svg;bar.append(b)};add(role==='user'?'نسخ السؤال':'نسخ الإجابة','copyAi','<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5H5v11h3"/></svg>');if(role==='user'){add('تعديل السؤال','editAi','<svg viewBox="0 0 24 24"><path d="m14 5 5 5M4 20l4.5-1 11-11a2 2 0 0 0-3-3l-11 11Z"/></svg>');add('إعادة الطلب','retryAi','<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5M5 9a7 7 0 0 1 13-2l2 5M4 12l2 6a7 7 0 0 0 13-3"/></svg>')}else if(userIndex>=0){add('إعادة توليد الإجابة','retryAi','<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5M5 9a7 7 0 0 1 13-2l2 5M4 12l2 6a7 7 0 0 0 13-3"/></svg>')}wrap.append(bar);$('aiMessages').append(wrap);return wrap}
let aiRequestBusy=false,aiRequestController=null;
function renderAiConversation(statusText=''){const box=$('aiMessages');if(!box)return;const wasNearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<180;box.replaceChildren();if(!aiConversation.length){const greeting=document.createElement('p');greeting.className='muted text-sm text-center m-auto';greeting.innerHTML='<span class="block text-xl md:text-2xl font-extrabold leading-relaxed">مرحبًا بك! أنا النجاح، اسألني عما تريد تعلمه.</span>';box.append(greeting)}else{let lastUser=-1;aiConversation.forEach((m,i)=>{if(m.role==='user')lastUser=i;addAiMessage(m.role,m.content,lastUser)})}if(statusText){const status=document.createElement('p');status.className='ai-status text-sm';status.setAttribute('role','status');status.textContent=statusText;box.append(status)}if(wasNearBottom)requestAnimationFrame(()=>box.scrollTo({top:box.scrollHeight,behavior:'auto'}))}

function formatMathExpr(expr){
 let s=String(expr||'').trim();
 const syms={'\\times':'×','\\cdot':'·','\\div':'÷','\\pm':'±','\\mp':'∓','\\le':'≤','\\leq':'≤','\\ge':'≥','\\geq':'≥','\\ne':'≠','\\neq':'≠','\\approx':'≈','\\equiv':'≡','\\infty':'∞','\\pi':'π','\\alpha':'α','\\beta':'β','\\gamma':'γ','\\delta':'δ','\\Delta':'Δ','\\theta':'θ','\\lambda':'λ','\\mu':'μ','\\sigma':'σ','\\Omega':'Ω','\\omega':'ω','\\rightarrow':'→','\\to':'→','\\Rightarrow':'⇒','\\Leftrightarrow':'⇔','\\in':'∈','\\notin':'∉','\\subset':'⊂','\\cup':'∪','\\cap':'∩','\\forall':'∀','\\exists':'∃','\\angle':'∠','\\triangle':'△','\\parallel':'∥','\\perp':'⊥','\\degree':'°','\\circ':'°','\\left':'','\\right':'','\\,':' ','\\;':' ','\\!':''};
 for(const [k,v] of Object.entries(syms))s=s.split(k).join(v);
 s=s.replace(/\\text\{([^{}]+)\}/g,'$1').replace(/\\mathrm\{([^{}]+)\}/g,'$1').replace(/\\mathbf\{([^{}]+)\}/g,'<strong>$1</strong>');
 for(let i=0;i<3;i++){
  s=s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'<span class="ai-frac"><span class="ai-frac-num">$1</span><span class="ai-frac-den">$2</span></span>');
  s=s.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g,'<sup>$1</sup>√(<span class="ai-sqrt">$2</span>)');
  s=s.replace(/\\sqrt\{([^{}]+)\}/g,'√(<span class="ai-sqrt">$1</span>)');
 }
 s=s.replace(/\^\{([^{}]+)\}/g,'<sup>$1</sup>').replace(/\^([0-9a-zA-Z+\-])/g,'<sup>$1</sup>');
 s=s.replace(/_\{([^{}]+)\}/g,'<sub>$1</sub>').replace(/_([0-9a-zA-Z])/g,'<sub>$1</sub>');
 return s;
}
function renderAiMarkdown(value){
 const raw=String(value??'');const blocks=[];const stash=html=>{const idx=blocks.push(html)-1;return '\u0000B'+idx+'\u0000'};
 let safe=esc(raw);
 safe=safe.replace(/```([\s\S]*?)```/g,(_,code)=>stash('<pre class="ai-code" dir="ltr"><code>'+code.replace(/^\n+|\n+$/g,'')+'</code></pre>'));
 safe=safe.replace(/\$\$([\s\S]+?)\$\$/g,(_,expr)=>stash('<div class="ai-math-block" dir="ltr">'+formatMathExpr(expr)+'</div>'));
 safe=safe.replace(/\\\[([\s\S]+?)\\\]/g,(_,expr)=>stash('<div class="ai-math-block" dir="ltr">'+formatMathExpr(expr)+'</div>'));
 safe=safe.replace(/\\\((.+?)\\\)/g,(_,expr)=>stash('<span class="ai-math" dir="ltr">'+formatMathExpr(expr)+'</span>'));
 safe=safe.replace(/(^|[^\\$])\$([^\n$]+?)\$/g,(_,pre,expr)=>/^\s*\d/.test(expr)&&expr.trim().length<=3&&!/[\\^_+\-=*/]/.test(expr)?pre+'$'+expr+'$':pre+stash('<span class="ai-math" dir="ltr">'+formatMathExpr(expr)+'</span>'));
 safe=safe.replace(/`([^`\n]+)`/g,(_,code)=>stash('<code class="ai-inline-code" dir="ltr">'+code+'</code>'));
 safe=safe.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>');
 safe=safe.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+?)\*/g,'$1<em>$2</em>');
 safe=safe.replace(/(?:^[-*] .+(?:\n|$))+/gm,list=>'<ul>'+list.trim().split('\n').map(line=>'<li>'+line.replace(/^[-*] /,'')+'</li>').join('')+'</ul>');
 safe=safe.replace(/(?:^\d+\. .+(?:\n|$))+/gm,list=>'<ol>'+list.trim().split('\n').map(line=>'<li>'+line.replace(/^\d+\. /,'')+'</li>').join('')+'</ol>');
 safe=safe.replace(/\n/g,'<br>').replace(/(<\/(?:h[1-3]|ul|ol|pre|div)>)<br>/g,'$1').replace(/<br>(<(?:h[1-3]|ul|ol|pre|div))/g,'$1');
 safe=safe.replace(/\u0000B(\d+)\u0000/g,(_,i)=>blocks[Number(i)]||'');
 return safe;
}
function persistableAiContent(content){
 if(content&&typeof content==='object'&&!Array.isArray(content)&&content.type==='audio')return content;
 if(Array.isArray(content))return content.filter(x=>x?.type==='text').map(x=>String(x.text||'')).join('\n')+(content.some(x=>x?.type==='image_url')?'\n[صورة مرفقة]':'');
 return String(content??'');
}
function renderAiHistoryList(rows){
 const box=$('aiHistoryList');if(!box)return;
 box.innerHTML=(rows||[]).map(x=>'<div class="ai-history-row '+(x.id===aiCurrentConversationId?'active':'')+'"><button type="button" class="ai-history-open" data-ai-history="'+x.id+'"><span class="block truncate">'+esc(x.title||'محادثة جديدة')+'</span><small>'+new Date(x.updated_at).toLocaleDateString('ar-DZ')+'</small></button><button type="button" class="ai-history-rename" title="تعديل الاسم" aria-label="تعديل اسم المحادثة" data-ai-history-rename="'+x.id+'">✎</button><button type="button" class="ai-history-delete" title="حذف المحادثة" aria-label="حذف المحادثة" data-ai-history-delete="'+x.id+'">×</button></div>').join('')||'<p class="text-xs muted p-3">لا توجد محادثات محفوظة بعد.</p>';
}
async function loadAiHistory(selectLatest=true){
 if(!user)return;
 const r=await db.from('ai_conversations').select('id,title,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(60);
 if(r.error){console.error('AI history load failed',r.error);return}
 renderAiHistoryList(r.data||[]);
 if(selectLatest&&r.data?.length)await openAiConversation(r.data[0].id,false);
 else if(!r.data?.length){aiCurrentConversationId=null;aiConversation=[];renderAiConversation()}
}
async function openAiConversation(id,refreshList=true){
 if(aiRequestBusy||aiMediaRecorder?.state==='recording')return toast('انتظر انتهاء الرد أو التسجيل الصوتي قبل الانتقال إلى محادثة أخرى.');
 const c=await db.from('ai_conversations').select('id,title').eq('id',id).eq('user_id',user.id).single();
 if(c.error)return toast('تعذر فتح المحادثة: '+c.error.message);
 const r=await db.from('ai_conversation_messages').select('role,content,created_at').eq('conversation_id',id).eq('user_id',user.id).order('created_at',{ascending:true}).limit(200);
 if(r.error)return toast('تعذر تحميل الرسائل: '+r.error.message);
 aiCurrentConversationId=id;aiConversation=(r.data||[]).map(m=>({role:m.role,content:typeof m.content==='string'?m.content:m.content}));
 renderAiConversation();
 if(refreshList)await loadAiHistory(false);
}
async function ensureAiConversation(firstText){
 if(aiCurrentConversationId)return aiCurrentConversationId;
 const title=String(firstText||'محادثة جديدة').replace(/\s+/g,' ').trim().slice(0,72)||'محادثة جديدة';
 const r=await db.from('ai_conversations').insert({user_id:user.id,title}).select('id').single();
 if(r.error)throw new Error('تعذر حفظ المحادثة: '+r.error.message);
 aiCurrentConversationId=r.data.id;await loadAiHistory(false);return aiCurrentConversationId;
}
async function saveAiMessage(role,content){
 const id=await ensureAiConversation(role==='user'?persistableAiContent(content):'محادثة جديدة');
 const saved=await db.from('ai_conversation_messages').insert({conversation_id:id,user_id:user.id,role,content:persistableAiContent(content)});
 if(saved.error)throw new Error('تعذر حفظ الرسالة: '+saved.error.message);
 await db.from('ai_conversations').update({updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);
 if(role==='user'&&aiConversation.filter(x=>x.role==='user').length===1){
  const titleSource=content&&typeof content==='object'&&content.type==='audio'?'رسالة صوتية':persistableAiContent(content);
  const title=String(titleSource).replace(/\s+/g,' ').slice(0,72)||'محادثة جديدة';
  await db.from('ai_conversations').update({title,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);
 }
 await loadAiHistory(false);
}
async function replaceSavedAiMessages(){
 if(!aiCurrentConversationId)return;
 const d=await db.from('ai_conversation_messages').delete().eq('conversation_id',aiCurrentConversationId).eq('user_id',user.id);
 if(d.error)throw new Error('تعذر تحديث سجل المحادثة: '+d.error.message);
 for(const m of aiConversation){
  const r=await db.from('ai_conversation_messages').insert({conversation_id:aiCurrentConversationId,user_id:user.id,role:m.role,content:persistableAiContent(m.content)});
  if(r.error)throw new Error('تعذر حفظ الرسالة المعدلة: '+r.error.message);
 }
 await db.from('ai_conversations').update({updated_at:new Date().toISOString()}).eq('id',aiCurrentConversationId).eq('user_id',user.id);
 await loadAiHistory(false);
}
async function startNewAiConversation(){
 if(aiRequestBusy||aiMediaRecorder?.state==='recording')return toast('انتظر انتهاء الرد أو التسجيل الصوتي قبل إنشاء محادثة جديدة.');
 aiCurrentConversationId=null;aiConversation=[];renderAiConversation();$('aiQuestion').focus();renderAiHistoryList((await db.from('ai_conversations').select('id,title,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(60)).data||[]);
}
$('aiNewConversation')?.addEventListener('click',startNewAiConversation);
$('aiHistoryList')?.addEventListener('click',async e=>{
 const open=e.target.closest('[data-ai-history]'),del=e.target.closest('[data-ai-history-delete]'),rename=e.target.closest('[data-ai-history-rename]');
 if(open)return openAiConversation(open.dataset.aiHistory);
 if(rename){if(aiRequestBusy)return toast('انتظر انتهاء الرد قبل تعديل الاسم.');const id=rename.dataset.aiHistoryRename;const current=await db.from('ai_conversations').select('title').eq('id',id).eq('user_id',user.id).single();if(current.error)return toast('تعذر قراءة اسم المحادثة: '+current.error.message);const title=prompt('اكتب الاسم الجديد للمحادثة:',current.data.title||'');if(title===null)return;const clean=title.trim().slice(0,100);if(!clean)return toast('لا يمكن ترك اسم المحادثة فارغًا.');const saved=await db.from('ai_conversations').update({title:clean,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);if(saved.error)return toast('تعذر تعديل اسم المحادثة: '+saved.error.message);await loadAiHistory(false);toast('تم تعديل اسم المحادثة.');return}
 if(del){if(aiRequestBusy)return toast('أوقف الرد قبل حذف المحادثة.');if(!confirm('حذف هذه المحادثة ورسائلها نهائيًا؟'))return;const id=del.dataset.aiHistoryDelete;const r=await db.from('ai_conversations').delete().eq('id',id).eq('user_id',user.id).select('id').maybeSingle();if(r.error)return toast('تعذر حذف المحادثة: '+r.error.message);if(!r.data)return toast('لم تُحذف المحادثة؛ قد لا تكون موجودة أو لا تملك صلاحية حذفها. حدّث القائمة وحاول مجددًا.');if(aiCurrentConversationId===id){aiCurrentConversationId=null;aiConversation=[];renderAiConversation()}await loadAiHistory(false);toast('حُذفت المحادثة ورسائلها.');return}
});

function setAiBusy(busy,status=''){aiRequestBusy=busy;$('aiSendBtn').disabled=busy;$('aiStopBtn').classList.toggle('hidden',!busy);$('aiStopBtn').disabled=!busy;$('aiStopBtn').textContent='إيقاف الرد';renderAiConversation(status)}
function beginAiRequest(status){aiRequestController=new AbortController();setAiBusy(true,status);return aiRequestController}
$('aiStopBtn')?.addEventListener('click',()=>{if(!aiRequestBusy||!aiRequestController)return;aiRequestController.abort();$('aiStopBtn').disabled=true;$('aiStopBtn').textContent='جار إيقاف الرد...'});
async function copyAiText(value){try{await navigator.clipboard.writeText(value);toast('تم النسخ')}catch{const t=document.createElement('textarea');t.value=value;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();toast(ok?'تم النسخ':'تعذر النسخ')}}
async function retryAi(index,edited){if(aiRequestBusy)return toast('انتظر انتهاء الطلب الحالي.');const msg=aiConversation[index];if(!msg||msg.role!=='user')return;aiConversation=aiConversation.slice(0,index+1);if(edited!==undefined){msg.content=edited;msg.displayContent=edited}try{await replaceSavedAiMessages()}catch(e){return toast(e.message)}const controller=beginAiRequest('النجاح يكتب إجابة جديدة...');let assistantIndex=-1;try{const r=await aiGatewayStream({operation:'chat',messages:aiConversation.filter(m=>!(m.content&&typeof m.content==='object'&&m.content.type==='audio')),max_tokens:3000,ai_mode:canUsePersonalAI?$('aiMode').value:'platform'},controller.signal,delta=>{if(assistantIndex<0){assistantIndex=aiConversation.length;aiConversation.push({role:'assistant',content:''})}aiConversation[assistantIndex].content+=delta;renderAiConversation()});if(controller.signal.aborted){if(assistantIndex>=0&&aiConversation[assistantIndex]?.content){aiConversation[assistantIndex].content+='\n\n[تم إيقاف التوليد؛ الإجابة المعروضة جزئية.]';await saveAiMessage('assistant',aiConversation[assistantIndex].content).catch(console.error)}return;}if(assistantIndex<0||!aiConversation[assistantIndex].content.trim())throw new Error('وصلت استجابة فارغة من النموذج.');if(r.partial)aiConversation[assistantIndex].content+='\n\n[انتهى اتصال النموذج قبل علامة اكتمال البث؛ الإجابة جزئية.]';await saveAiMessage('assistant',aiConversation[assistantIndex].content);if(r.fallback)toast('تم التحويل تلقائيًا إلى نموذج آخر')}catch(e){const partial=assistantIndex>=0?aiConversation[assistantIndex]:null;if(partial?.content){partial.content+='\n\n'+(controller.signal.aborted?'[تم إيقاف التوليد؛ الإجابة جزئية.]':'[انقطع الاتصال؛ الإجابة أعلاه جزئية ويمكن إعادة المحاولة.]');await saveAiMessage('assistant',partial.content).catch(console.error)}else if(!controller.signal.aborted){const errorText='تعذر الحصول على إجابة الآن: '+e.message;aiConversation.push({role:'assistant',content:errorText});await saveAiMessage('assistant',errorText).catch(console.error)}}finally{if(aiRequestController===controller){aiRequestController=null;setAiBusy(false,controller.signal.aborted?'تم إيقاف الرد.':'')}}}
$('aiMessages').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const w=b.closest('.ai-message-wrap');if(!w)return;const bubble=w.querySelector('.bubble'),index=+w.dataset.userIndex;if(b.hasAttribute('data-copy-ai'))return copyAiText(bubble.textContent);if(b.hasAttribute('data-retry-ai'))return retryAi(index);if(b.hasAttribute('data-edit-ai')){if(w.querySelector('.ai-edit-area'))return;const t=document.createElement('textarea');t.className='field ai-edit-area mt-2';t.rows=3;t.value=bubble.textContent;const save=document.createElement('button');save.type='button';save.className='btn primary text-xs mt-2';save.textContent='إرسال التعديل';save.onclick=()=>{const v=t.value.trim();if(!v)return toast('اكتب السؤال أولًا');retryAi(index,v)};const cancel=document.createElement('button');cancel.type='button';cancel.className='btn soft text-xs mt-2 mr-2';cancel.textContent='إلغاء';cancel.onclick=()=>{t.remove();save.remove();cancel.remove()};w.append(t,save,cancel);t.focus()}});
async function extractPdfText(file){if(file.size>10*1024*1024)throw Error('حجم PDF يتجاوز 10 ميغابايت.');const pdfjsLib=await loadPdfModules();const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;let out='';for(let n=1;n<=Math.min(pdf.numPages,18);n++){const page=await pdf.getPage(n),c=await page.getTextContent();out+='\n[الصفحة '+n+']\n'+c.items.map(x=>x.str||'').join(' ');if(out.length>24000)break}if(!out.trim())throw Error('تعذر استخراج نص PDF؛ إذا كان مصورًا أرسل صورة واضحة.');return out.slice(0,24000)}
async function extractOfficeText(file,ext){
 const {JSZip,mammoth}=await loadOfficeModules();
 const zip=await JSZip.loadAsync(await file.arrayBuffer()),parser=new DOMParser();let out='';
 if(ext==='docx')out=(await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;
 else if(ext==='pptx'){const ns=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort();for(const n of ns){const x=parser.parseFromString(await zip.file(n).async('text'),'application/xml');out+='\n'+[...x.getElementsByTagNameNS('*','t')].map(t=>t.textContent||'').join(' ')+'\n';if(out.length>24000)break}}
 else if(ext==='odt'){const f=zip.file('content.xml');if(!f)throw Error('ملف ODT غير سليم');const x=parser.parseFromString(await f.async('text'),'application/xml');out=[...x.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0','p')].map(t=>t.textContent||'').join('\n')}
 else if(ext==='xlsx'||ext==='xlsm'){const f=zip.file('xl/sharedStrings.xml');let shared=[];if(f){const x=parser.parseFromString(await f.async('text'),'application/xml');shared=[...x.getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent||'').join(''))}const names=Object.keys(zip.files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort();for(const n of names){const x=parser.parseFromString(await zip.file(n).async('text'),'application/xml');for(const row of [...x.getElementsByTagName('row')])out+=[...row.getElementsByTagName('c')].map(c=>{const v=c.getElementsByTagName('v')[0]?.textContent||'';return c.getAttribute('t')==='s'?(shared[+v]||''):v}).join(' | ')+'\n';if(out.length>24000)break}}
 if(!out.trim())throw Error('لم أستطع استخراج نص من الملف');return out.slice(0,24000)
}
async function extractAttachment(file){if(file.size>10*1024*1024)throw Error('الحد الأقصى لحجم الملف 10 ميغابايت');const ext=(file.name.split('.').pop()||'').toLowerCase();
 if(ext==='pdf'||file.type==='application/pdf')return {kind:'text',text:await extractPdfText(file)};
 if(file.type.startsWith('image/')||['png','jpg','jpeg','webp','gif','bmp'].includes(ext))return {kind:'image',data:await fileData(file)};
 if(['docx','pptx','xlsx','xlsm','odt'].includes(ext))return {kind:'text',text:await extractOfficeText(file,ext)};
 if(['txt','md','csv','tsv','json','xml','html','htm','rtf','log','yaml','yml','ini','js','ts','py','css','sql'].includes(ext)||file.type.startsWith('text/')){let text=await file.text();if(ext==='html'||ext==='htm')text=text.replace(/<[^>]+>/g,' ');if(ext==='rtf')text=text.replace(/\\par[d]?/g,'\n').replace(/[{}]/g,'');return {kind:'text',text:text.slice(0,24000)}}
 throw Error('الصيغ المدعومة: PDF وDOCX وPPTX وXLSX وXLSM وODT وTXT وCSV وRTF والصور والملفات النصية')}
async function fileData(file){const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',0.78));if(!blob)throw Error('تعذر تجهيز الصورة للقراءة');return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>no(Error('تعذرت قراءة الصورة'));r.readAsDataURL(blob)})}
const aiQuestion=$('aiQuestion');
function resizeAiComposer(){aiQuestion.style.height='auto';const height=Math.max(104,Math.min(aiQuestion.scrollHeight,240));aiQuestion.style.height=height+'px';aiQuestion.style.overflowY=aiQuestion.scrollHeight>240?'auto':'hidden'}
aiQuestion.addEventListener('input',resizeAiComposer);
aiQuestion.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('aiChatForm').requestSubmit()}});
let pendingAiFile=null,pendingAiPreviewUrl=null;
function updateAiAttachmentPreview(file){pendingAiFile=file||null;const preview=$('aiFilePreview');if(!preview)return;preview.replaceChildren();if(pendingAiPreviewUrl){URL.revokeObjectURL(pendingAiPreviewUrl);pendingAiPreviewUrl=null}if(!file){preview.classList.add('hidden');return}const label=document.createElement('span');label.textContent=file.name+' · '+(file.size/1024/1024).toFixed(2)+' MB';if(file.type?.startsWith('image/')){pendingAiPreviewUrl=URL.createObjectURL(file);const image=document.createElement('img');image.src=pendingAiPreviewUrl;image.alt='معاينة الصورة قبل إرسالها إلى النجاح';image.className='ai-file-preview-image';preview.append(image)}const remove=document.createElement('button');remove.type='button';remove.className='ai-remove-attachment';remove.textContent='إزالة';remove.addEventListener('click',()=>{ $('aiAttachment').value='';$('aiImageAttachment').value='';$('aiCameraAttachment')&&($('aiCameraAttachment').value='');$('aiFrontCameraAttachment')&&($('aiFrontCameraAttachment').value='');updateAiAttachmentPreview(null)});preview.append(label,remove);preview.classList.remove('hidden')}
const attachMenu=$('aiAttachMenu');
$('aiAttachBtn')?.addEventListener('click',()=>{const open=attachMenu.classList.contains('hidden');attachMenu.classList.toggle('hidden',!open);$('aiAttachBtn').setAttribute('aria-expanded',String(open))});
let aiCameraStream=null,aiCameraFacing='environment';
function stopAiCamera(){if(aiCameraStream){aiCameraStream.getTracks().forEach(t=>t.stop());aiCameraStream=null}const v=$('aiCameraVideo');if(v)v.srcObject=null;$('aiCameraModal')?.classList.add('hidden');$('aiCameraModal')?.classList.remove('flex')}
async function openAiCamera(facing){
 aiCameraFacing=facing==='user'?'user':'environment';
 const fallback=()=>facing==='user'?$('aiFrontCameraAttachment')?.click():$('aiCameraAttachment')?.click();
 if(!navigator.mediaDevices?.getUserMedia||!$('aiCameraModal')||!$('aiCameraVideo'))return fallback();
 const modal=$('aiCameraModal'),video=$('aiCameraVideo'),status=$('aiCameraStatus');
 stopAiCamera();
 modal.classList.remove('hidden');modal.classList.add('flex');
 if(status)status.textContent=aiCameraFacing==='user'?'جار تشغيل الكاميرا الأمامية...':'جار تشغيل الكاميرا الخلفية...';
 try{
  aiCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:aiCameraFacing},width:{ideal:1280},height:{ideal:720}},audio:false});
  video.srcObject=aiCameraStream;
  await video.play().catch(()=>{});
  if(status)status.textContent=aiCameraFacing==='user'?'الكاميرا الأمامية جاهزة — التقط صورة واضحة.':'الكاميرا الخلفية جاهزة — التقط صورة واضحة.';
 }catch(err){
  stopAiCamera();
  toast('تعذر فتح الكاميرا المباشرة؛ سيتم فتح أداة الكاميرا/الملفات البديلة.');
  fallback();
 }
}
$('aiCameraClose')?.addEventListener('click',stopAiCamera);
$('aiCameraSwitch')?.addEventListener('click',()=>openAiCamera(aiCameraFacing==='user'?'environment':'user'));
$('aiCameraCapture')?.addEventListener('click',async()=>{
 const video=$('aiCameraVideo');if(!video||!video.videoWidth)return toast('الكاميرا غير جاهزة بعد.');
 const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',0.88));
 if(!blob)return toast('تعذر التقاط الصورة.');
 const file=new File([blob],'camera-'+Date.now()+'.jpg',{type:'image/jpeg'});
 stopAiCamera();
 $('aiAttachment').value='';if($('aiImageAttachment'))$('aiImageAttachment').value='';
 if($('aiCameraAttachment'))$('aiCameraAttachment').value='';if($('aiFrontCameraAttachment'))$('aiFrontCameraAttachment').value='';
 updateAiAttachmentPreview(file);
 toast('تم التقاط الصورة وإرفاقها.');
});
attachMenu?.addEventListener('click',e=>{const action=e.target.closest('[data-ai-attach]')?.dataset.aiAttach;if(!action)return;attachMenu.classList.add('hidden');$('aiAttachBtn').setAttribute('aria-expanded','false');if(action==='file')$('aiAttachment').click();if(action==='image')$('aiImageAttachment').click();if(action==='camera')openAiCamera('environment');if(action==='camera-front')openAiCamera('user');if(action==='lesson'){$('aiLessonPicker').classList.remove('hidden');$('aiLessonSearch').focus()}});
document.addEventListener('click',e=>{if(!e.target.closest('.ai-attachment-menu-wrap')){attachMenu?.classList.add('hidden');$('aiAttachBtn')?.setAttribute('aria-expanded','false')}});
$('aiAttachment').addEventListener('change',()=>{if($('aiAttachment').files[0]){$('aiImageAttachment').value='';$('aiCameraAttachment').value='';$('aiFrontCameraAttachment').value='';updateAiAttachmentPreview($('aiAttachment').files[0])}});
$('aiImageAttachment')?.addEventListener('change',()=>{if($('aiImageAttachment').files[0]){$('aiAttachment').value='';$('aiCameraAttachment').value='';$('aiFrontCameraAttachment').value='';updateAiAttachmentPreview($('aiImageAttachment').files[0])}});
$('aiCameraAttachment')?.addEventListener('change',()=>{if($('aiCameraAttachment').files[0]){$('aiAttachment').value='';$('aiImageAttachment').value='';$('aiFrontCameraAttachment').value='';updateAiAttachmentPreview($('aiCameraAttachment').files[0])}});
$('aiFrontCameraAttachment')?.addEventListener('change',()=>{if($('aiFrontCameraAttachment').files[0]){$('aiAttachment').value='';$('aiImageAttachment').value='';$('aiCameraAttachment').value='';updateAiAttachmentPreview($('aiFrontCameraAttachment').files[0])}});
$('aiLessonSearch')?.addEventListener('input',()=>{const q=$('aiLessonSearch').value.trim().toLowerCase();for(const option of [...$('aiLessonSelect').options]){option.hidden=!!q&& !option.textContent.toLowerCase().includes(q)}});
const aiLearningModes={
 explain:{label:'اشرح لي',prompt:'[نمط المساعدة: اشرح لي] اشرح المفهوم خطوة بخطوة بلغة واضحة مع مثال تطبيقي محلول وفق منهاج السنة الرابعة متوسط في الجزائر: '},
 solve:{label:'حل معي',prompt:'[نمط المساعدة: حل معي] ساعدني في حل هذا التمرين تفاعليًا خطوة بخطوة مع توضيح القاعدة والوحدات: '},
 quiz:{label:'اختبرني',prompt:'[نمط المساعدة: اختبرني] طرح عليّ 3 أسئلة تدريبية متدرجة الصعوبة (سهل، متوسط، متقدم) حول هذا الموضوع دون كشف الحل قبل إجابتي: '},
 correct:{label:'صحح إجابتي',prompt:'[نمط المساعدة: صحح إجابتي] راجع إجابتي التالية، وحدد بدقة مواضع الصواب والخطأ، ثم قدّم التصحيح النموذجي والشرح: '},
 review:{label:'راجع معي',prompt:'[نمط المساعدة: راجع معي] نظّم معي مراجعة سريعة ومركّزة للنقاط الأساسية والقوانين والأخطاء الشائعة في: '},
 bem:{label:'حضرني للبيام',prompt:'[نمط المساعدة: حضرني للبيام] حضّرني لشهادة التعليم المتوسط حول هذا الدرس بمنهجية الأسئلة الوزارية وسلّم التنقيط ونصائح الإجابة: '},
 summarize:{label:'لخص الدرس',prompt:'[نمط المساعدة: لخص الدرس] لخّص الدرس في نقاط منظمة ومخطط ذهني نصي مختصر يسهل حفظه: '},
 exercises:{label:'أنشئ تمارين',prompt:'[نمط المساعدة: أنشئ تمارين] أنشئ 3 تمارين تطبيقية متنوعة (مع حلولها النموذجية منفصلة في النهاية) حول: '}
};
let activeAiLearningMode='';
$('aiModesBar')?.addEventListener('click',e=>{
 const btn=e.target.closest('[data-ai-mode-chip]');if(!btn)return;
 const mode=btn.dataset.aiModeChip;
 activeAiLearningMode=activeAiLearningMode===mode?'':mode;
 document.querySelectorAll('[data-ai-mode-chip]').forEach(chip=>{
  const on=chip.dataset.aiModeChip===activeAiLearningMode;
  chip.setAttribute('aria-pressed',String(on));
  chip.classList.toggle('is-active',on);
 });
 const hint=$('aiActiveModeHint');
 if(hint){hint.textContent=activeAiLearningMode?'الوضع النشط: '+aiLearningModes[activeAiLearningMode].label+' (سيُوجَّه المساعد بهذا الأسلوب).':'';hint.classList.toggle('hidden',!activeAiLearningMode)}
 aiQuestion?.focus();
});
$('aiLessonSelect')?.addEventListener('change',()=>{if($('aiLessonSelect').value){const lesson=publicLessons.find(x=>x.id===$('aiLessonSelect').value);if(lesson){$('aiAttachment').value='';if($('aiImageAttachment'))$('aiImageAttachment').value='';if($('aiCameraAttachment'))$('aiCameraAttachment').value='';if($('aiFrontCameraAttachment'))$('aiFrontCameraAttachment').value='';updateAiAttachmentPreview(null);const preview=$('aiFilePreview');preview.replaceChildren();const span=document.createElement('span');span.textContent='الدرس المرفق: '+lesson.title;const remove=document.createElement('button');remove.type='button';remove.className='ai-remove-attachment';remove.textContent='إزالة';remove.addEventListener('click',()=>{$('aiLessonSelect').value='';preview.replaceChildren();preview.classList.add('hidden')});preview.append(span,remove);preview.classList.remove('hidden');$('aiLessonPicker').classList.add('hidden')}}});
$('aiChatForm').onsubmit=async e=>{e.preventDefault();if(!user)return showAuth();if(aiRequestBusy)return toast('انتظر انتهاء الطلب الحالي.');const q=aiQuestion.value.trim(),file=pendingAiFile||$('aiAttachment').files[0]||$('aiImageAttachment')?.files[0]||$('aiCameraAttachment')?.files[0]||$('aiFrontCameraAttachment')?.files[0],id=$('aiLessonSelect').value,aiMode=canUsePersonalAI?$('aiMode').value:'platform',modeConfig=activeAiLearningMode?aiLearningModes[activeAiLearningMode]:null;if(aiMode==='personal'&&!canUsePersonalAI)return toast('لم يمنحك المسؤول الأعلى الإذن باستخدام مفتاح خاص.');if(!q&&!file&&!id)return;const lesson=id?publicLessons.find(v=>v.id===id):null,baseVisible=q||(lesson?'اشرح الدرس: '+lesson.title:'اشرح محتوى الملف المرفق'),visibleQuestion=modeConfig&&!q.startsWith('[نمط')?'['+modeConfig.label+'] '+baseVisible:baseVisible;const userIndex=aiConversation.length;aiConversation.push({role:'user',content:visibleQuestion,displayContent:visibleQuestion});aiQuestion.value='';resizeAiComposer();$('aiAttachment').value='';if($('aiImageAttachment'))$('aiImageAttachment').value='';if($('aiCameraAttachment'))$('aiCameraAttachment').value='';if($('aiFrontCameraAttachment'))$('aiFrontCameraAttachment').value='';updateAiAttachmentPreview(null);const filePreview=$('aiFilePreview');if(filePreview){filePreview.textContent='';filePreview.classList.add('hidden')}const controller=beginAiRequest('النجاح يقرأ الدرس والمرفق...');let assistantIndex=-1;try{let context='';if(lesson)context='\n[درس المنصة] المادة: '+subjectName(lesson.subject_id)+'؛ العنوان: '+lesson.title+'؛ الفصل: '+(lesson.term||'غير محدد')+'؛ المحور: '+(lesson.unit||'')+'\nالملخص: '+(lesson.content||'')+'\nالشرح: '+(lesson.detailed_content||'')+'\nأمثلة: '+JSON.stringify(lesson.examples||[])+'\nتمرينات: '+JSON.stringify(lesson.exercises||[]);const coreText=(modeConfig?modeConfig.prompt:'')+(q||'اشرح محتوى الملف المرفق أو الدرس المختار بالتفصيل')+context;const parts=[{type:'text',text:coreText}];if(file){const v=await extractAttachment(file);if(controller.signal.aborted)return;if(v.kind==='image')parts.push({type:'image_url',image_url:{url:v.data}});else parts[0].text+='\n[محتوى الملف '+file.name+']\n'+v.text}aiConversation[userIndex].content=parts.length===1?parts[0].text:parts;await saveAiMessage('user',aiConversation[userIndex].content);const r=await aiGatewayStream({operation:'chat',messages:aiConversation.filter(m=>!(m.content&&typeof m.content==='object'&&m.content.type==='audio')),max_tokens:3000,ai_mode:aiMode},controller.signal,delta=>{if(assistantIndex<0){assistantIndex=aiConversation.length;aiConversation.push({role:'assistant',content:''})}aiConversation[assistantIndex].content+=delta;renderAiConversation()});if(controller.signal.aborted){if(assistantIndex>=0&&aiConversation[assistantIndex]?.content){aiConversation[assistantIndex].content+='\n\n[تم إيقاف التوليد؛ الإجابة المعروضة جزئية.]';await saveAiMessage('assistant',aiConversation[assistantIndex].content).catch(console.error)}return;}if(assistantIndex<0||!aiConversation[assistantIndex].content.trim())throw new Error('وصلت استجابة فارغة من النموذج.');if(r.partial)aiConversation[assistantIndex].content+='\n\n[انتهى اتصال النموذج قبل علامة اكتمال البث؛ الإجابة جزئية.]';await saveAiMessage('assistant',aiConversation[assistantIndex].content);if(r.fallback)toast('تم التحويل تلقائيًا إلى نموذج آخر');$('aiLessonSelect').value=''}catch(x){const partial=assistantIndex>=0?aiConversation[assistantIndex]:null;if(partial?.content){partial.content+='\n\n'+(controller.signal.aborted?'[تم إيقاف التوليد؛ الإجابة جزئية.]':'[انقطع الاتصال؛ الإجابة أعلاه جزئية ويمكن إعادة المحاولة.]');await saveAiMessage('assistant',partial.content).catch(console.error)}else if(!controller.signal.aborted){aiQuestion.value=q;resizeAiComposer();if(file)updateAiAttachmentPreview(file);const errorText='تعذر الحصول على إجابة الآن: '+x.message;aiConversation.push({role:'assistant',content:errorText});await saveAiMessage('assistant',errorText).catch(console.error)}}finally{if(aiRequestController===controller){aiRequestController=null;setAiBusy(false,controller.signal.aborted?'تم إيقاف الرد.':'');aiQuestion.focus()}}};
$('aiSendBtn').type='button';$('aiSendBtn').addEventListener('click',()=>$('aiChatForm').requestSubmit());

let aiMediaRecorder=null,aiMediaStream=null,aiVoiceChunks=[],aiVoiceRecognition=null,aiVoiceTranscript='';
function speechApi(){return window.SpeechRecognition||window.webkitSpeechRecognition||null}
function startVoiceRecognition(){const Ctor=speechApi();if(!Ctor)return false;try{aiVoiceRecognition=new Ctor();aiVoiceRecognition.lang='ar-DZ';aiVoiceRecognition.continuous=true;aiVoiceRecognition.interimResults=true;aiVoiceRecognition.onresult=e=>{let final='';for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)final+=e.results[i][0].transcript+' ';if(final)aiVoiceTranscript+=final};aiVoiceRecognition.onerror=()=>{};aiVoiceRecognition.start();return true}catch{return false}}
let aiDictationBase='',aiDictationStart=0,aiDictationEnd=0;$('aiDictateBtn')?.addEventListener('click',()=>{const Ctor=speechApi();if(!Ctor)return toast('الإملاء الصوتي غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge.');if(aiVoiceRecognition){try{aiVoiceRecognition.stop()}catch{}aiVoiceRecognition=null;$('aiDictateBtn').textContent='🎙️ إملاء';$('aiVoiceStatus').textContent='تم إيقاف الإملاء.';return}try{aiDictationBase=aiQuestion.value;aiDictationStart=aiQuestion.selectionStart??aiDictationBase.length;aiDictationEnd=aiQuestion.selectionEnd??aiDictationStart;aiVoiceRecognition=new Ctor();aiVoiceRecognition.lang='ar-DZ';aiVoiceRecognition.continuous=true;aiVoiceRecognition.interimResults=true;const errorMap={'not-allowed':'يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح.','audio-capture':'لم يتم العثور على ميكروفون متاح.','no-speech':'لم يُلتقط صوت؛ حاول التحدث بوضوح.','network':'تعذر الاتصال بخدمة التعرف الصوتي.'};aiVoiceRecognition.onresult=e=>{const parts=[];for(let i=0;i<e.results.length;i++){const chunk=String(e.results[i][0]?.transcript||'').trim();if(!chunk)continue;if(parts.length&&chunk===parts[parts.length-1])continue;if(parts.length&&chunk.startsWith(parts[parts.length-1]))parts[parts.length-1]=chunk;else parts.push(chunk)}const transcript=parts.join(' ')+(e.results[e.results.length-1]?.isFinal?' ':'');aiQuestion.value=aiDictationBase.slice(0,aiDictationStart)+transcript+aiDictationBase.slice(aiDictationEnd);const caret=aiDictationStart+transcript.length;aiQuestion.setSelectionRange(caret,caret);resizeAiComposer()};aiVoiceRecognition.onerror=e=>{$('aiVoiceStatus').textContent=errorMap[e.error]||('تعذر الإملاء: '+(e.error||'خطأ'))};aiVoiceRecognition.onend=()=>{$('aiDictateBtn').textContent='🎙️ إملاء';aiVoiceRecognition=null};aiVoiceRecognition.start();$('aiDictateBtn').textContent='إيقاف الإملاء';$('aiVoiceStatus').textContent='استمع الآن... تحدث بوضوح.'}catch(e){toast('تعذر تشغيل الميكروفون: '+e.message)}});
$('aiVoiceRecordBtn')?.addEventListener('click',async()=>{if(aiMediaRecorder?.state==='recording'){aiMediaRecorder.stop();$('aiVoiceRecordBtn').disabled=true;$('aiVoiceStatus').textContent='جار حفظ الرسالة الصوتية...';return}if(aiRequestBusy)return toast('انتظر انتهاء رد النجاح قبل تسجيل رسالة صوتية جديدة.');if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('تسجيل الصوت غير مدعوم في هذا المتصفح.');if(!user)return showAuth();try{aiVoiceTranscript='';aiMediaStream=await navigator.mediaDevices.getUserMedia({audio:true});aiVoiceChunks=[];const mime=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':(MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':'');aiMediaRecorder=new MediaRecorder(aiMediaStream,mime?{mimeType:mime}:undefined);aiMediaRecorder.ondataavailable=e=>{if(e.data?.size)aiVoiceChunks.push(e.data)};aiMediaRecorder.onstop=async()=>{
 let controller=null,assistantIndex=-1,uploadedPath=null,audioMessageSaved=false;
 try{
  controller=beginAiRequest('النجاح يحفظ رسالتك الصوتية ويجهّز الإجابة...');
  try{aiVoiceRecognition?.stop()}catch{}
  aiVoiceRecognition=null;
  const transcript=String(aiVoiceTranscript||'').trim();
  const blob=new Blob(aiVoiceChunks,{type:aiMediaRecorder.mimeType||'audio/webm'});
  if(!blob.size)throw new Error('التسجيل الصوتي فارغ.');
  if(blob.size>10*1024*1024)throw new Error('حجم الرسالة الصوتية يتجاوز 10 ميغابايت.');
  const conversationId=await ensureAiConversation(transcript||'رسالة صوتية');
  const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
  const path=user.id+'/'+conversationId+'/'+crypto.randomUUID()+'.'+ext;
  const upload=await db.storage.from('ai-voice-notes').upload(path,blob,{contentType:blob.type,upsert:false});
  if(upload.error)throw upload.error;
  uploadedPath=path;
  const audioMeta={type:'audio',path,mime_type:blob.type,duration_seconds:null};
  aiConversation.push({role:'user',content:audioMeta});
  await saveAiMessage('user',audioMeta);
  audioMessageSaved=true;
  renderAiConversation();
  if(transcript){
   const transcriptMessage='تفريغ الرسالة الصوتية: '+transcript;
   aiConversation.push({role:'user',content:transcriptMessage});
   await saveAiMessage('user',transcriptMessage);
   const messages=aiConversation.filter(m=>!(m.content&&typeof m.content==='object'&&m.content.type==='audio'));
   const result=await aiGatewayStream({operation:'chat',messages,max_tokens:3000,ai_mode:canUsePersonalAI?$('aiMode').value:'platform'},controller.signal,delta=>{
    if(assistantIndex<0){assistantIndex=aiConversation.length;aiConversation.push({role:'assistant',content:''})}
    aiConversation[assistantIndex].content+=delta;renderAiConversation();
   });
   if(controller.signal.aborted){
    if(assistantIndex>=0&&aiConversation[assistantIndex]?.content){aiConversation[assistantIndex].content+='\n\n[تم إيقاف التوليد؛ الإجابة المعروضة جزئية.]';await saveAiMessage('assistant',aiConversation[assistantIndex].content).catch(console.error)}
   }else if(assistantIndex<0||!aiConversation[assistantIndex].content.trim()){
    throw new Error('وصلت استجابة فارغة من النموذج.');
   }else{
    if(result.partial)aiConversation[assistantIndex].content+='\n\n[انتهى اتصال النموذج قبل علامة اكتمال البث؛ الإجابة جزئية.]';
    await saveAiMessage('assistant',aiConversation[assistantIndex].content);
    if(result.fallback)toast('تم التحويل تلقائيًا إلى نموذج آخر');
   }
  }else{
   toast('حُفظت الرسالة الصوتية. لم يوفر المتصفح تفريغًا نصيًا؛ استخدم زر الإملاء لإرسال نصها للمساعد.');
  }
  $('aiVoiceStatus').textContent='تم حفظ الرسالة الصوتية.';
 }catch(err){
  const partial=assistantIndex>=0?aiConversation[assistantIndex]:null;
  if(partial?.content){
   partial.content+='\n\n'+(controller?.signal.aborted?'[تم إيقاف التوليد؛ الإجابة جزئية.]':'[انقطع الاتصال؛ الإجابة أعلاه جزئية ويمكن إعادة المحاولة.]');
   await saveAiMessage('assistant',partial.content).catch(console.error);
  }else if(!controller?.signal.aborted){
   const msg='تعذر إرسال الرسالة الصوتية: '+(err.message||err);
   aiConversation.push({role:'assistant',content:msg});
   await saveAiMessage('assistant',msg).catch(console.error);
   toast(msg);
   $('aiVoiceStatus').textContent='تعذر حفظ التسجيل.';
  }
 }finally{
  if(uploadedPath&&!audioMessageSaved)await db.storage.from('ai-voice-notes').remove([uploadedPath]).catch(console.error);
  if(controller&&aiRequestController===controller){aiRequestController=null;setAiBusy(false,controller.signal.aborted?'تم إيقاف الرد.':'')}
  aiMediaStream?.getTracks().forEach(t=>t.stop());aiMediaStream=null;aiMediaRecorder=null;aiVoiceChunks=[];aiVoiceTranscript='';
  $('aiVoiceRecordBtn').disabled=false;$('aiVoiceRecordBtn').textContent='● تسجيل صوتي';
 }};aiMediaRecorder.start();startVoiceRecognition();$('aiVoiceRecordBtn').textContent='■ إيقاف التسجيل';$('aiVoiceStatus').textContent='جار تسجيل رسالتك...'}catch(err){aiMediaStream?.getTracks().forEach(t=>t.stop());toast('تعذر الوصول إلى الميكروفون: '+(err.message||err))}});

$('managePersonalKey').onclick=()=>{$('aiPersonalPanel').classList.toggle('hidden');if(!$('aiPersonalPanel').classList.contains('hidden'))$('aiPersonalPanel').scrollIntoView({behavior:'smooth',block:'center'})};
$('aiPersonalForm').onsubmit=async e=>{e.preventDefault();if(!canUsePersonalAI)return toast('لم يمنحك المسؤول الأعلى هذا الإذن.');const f=new FormData(e.target),b=e.target.querySelector('button');b.disabled=true;try{await aiGateway({operation:'personal_save',provider_type:f.get('provider_type'),model_id:f.get('model_id'),base_url:f.get('base_url'),account_id:f.get('account_id'),api_key:f.get('api_key')});e.target.reset();toast('حُفظ مفتاحك الشخصي بصورة مشفرة.')}catch(x){toast(x.message)}finally{b.disabled=false}};

let aiProviders=[];
async function aiGateway(payload,signal=null){
 const session=await db.auth.getSession(),token=session.data.session?.access_token;
 if(!token)throw new Error('انتهت جلسة الدخول. سجّل الدخول مجددًا.');
 let response;try{const requestSignal=signal?AbortSignal.any([signal,AbortSignal.timeout(190000)]):AbortSignal.timeout(190000);response=await fetch(edge+'ai-gateway',{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+token},body:JSON.stringify(payload),signal:requestSignal})}catch(error){if(signal?.aborted)throw error;if(error?.name==='TimeoutError'||error?.name==='AbortError')throw new Error('استغرق الاتصال بمساعد النجاح وقتًا أطول من المعتاد. حاول مجددًا.');throw new Error('تعذر الاتصال بخدمة الذكاء الاصطناعي. تحقق من الاتصال ثم حاول مجددًا.')}
 let data={};try{data=await response.json()}catch(_){throw new Error('استجابة غير صالحة من بوابة الذكاء الاصطناعي.')}
 if(!response.ok){const details=Array.isArray(data.fallback_errors)?data.fallback_errors.join(' | '):'';throw new Error((data.error||'تعذر تنفيذ العملية.')+(details?' — تفاصيل المحاولات: '+details:''));}
 return data;
}

async function aiGatewayStream(payload,signal,onDelta){
 const session=await db.auth.getSession(),token=session.data.session?.access_token;
 if(!token)throw new Error('انتهت جلسة الدخول. سجّل الدخول مجددًا.');
 let response;
 try{const requestSignal=signal?AbortSignal.any([signal,AbortSignal.timeout(190000)]):AbortSignal.timeout(190000);response=await fetch(edge+'ai-gateway',{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+token},body:JSON.stringify({...payload,stream:true}),signal:requestSignal});}
 catch(error){if(signal?.aborted)throw error;if(error?.name==='TimeoutError'||error?.name==='AbortError')throw new Error('انتهت مهلة الاتصال بالمساعد. حاول مجددًا.');throw new Error('تعذر الاتصال بخدمة الذكاء الاصطناعي.');}
 if(!response.ok){let data={};try{data=await response.json()}catch{}const details=Array.isArray(data.fallback_errors)?data.fallback_errors.join(' | '):'';throw new Error((data.error||'تعذر تنفيذ الطلب.')+(details?' — '+details:''));}
 if(response.headers.get('content-type')?.includes('application/json')){const data=await response.json();const content=String(data.content||'');if(content)onDelta(content);return {received:content.length,model:data.model||'النجاح',provider:data.provider||'النجاح',fallback:false,personal:false}}if(!response.body)throw new Error('المزود لم يُرجع قناة بث قابلة للقراءة.');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',received=0,partial=false;
 try{while(true){const {value,done}=await reader.read();pending+=decoder.decode(value||new Uint8Array(),{stream:!done});const lines=pending.split(/\r?\n/);pending=lines.pop()||'';for(const line of lines){if(!line.startsWith('data:'))continue;const raw=line.slice(5).trim();if(!raw||raw==='[DONE]')continue;let item;try{item=JSON.parse(raw)}catch{continue}if(item.partial){partial=true;continue}const delta=String(item.delta||'');if(delta){received+=delta.length;onDelta(delta)}}if(done)break;}
 if(pending.startsWith('data:')){const raw=pending.slice(5).trim();try{const item=JSON.parse(raw);if(item.partial)partial=true;const delta=String(item.delta||'');if(delta){received+=delta.length;onDelta(delta)}}catch{}}
 }finally{try{reader.releaseLock()}catch{}}
 return {received,partial,model:response.headers.get('X-AI-Model')||'',provider:response.headers.get('X-AI-Provider')||'',fallback:response.headers.get('X-AI-Fallback')==='true',personal:response.headers.get('X-AI-Personal')==='true'};
}

async function loadAiProviders(){
 const box=$('aiProviderList');if(!box)return;
 try{
  const result=await aiGateway({operation:'list'});aiProviders=result.providers||[];
  box.innerHTML=aiProviders.map(p=>{const lastTest=p.last_tested_at?new Date(p.last_tested_at):null,age=lastTest?Date.now()-lastTest.getTime():Infinity,freeQualified=p.qualification_status==='qualified_free'&&p.free_tier_verified===true&&Number(p.free_quota_remaining)>=2&&p.qualification_expires_at&&new Date(p.qualification_expires_at).getTime()>Date.now(),freeStatus=freeQualified?'مجاني موثق · المتبقي '+Number(p.free_quota_remaining):p.qualification_status==='qualified_limited'?'مؤهل تقنيًا · المجانية غير متاحة':p.qualification_status==='failed'?'فشل التأهيل':p.qualification_status==='disabled'?'معطل إداريًا':'المجانية غير مثبتة؛ الاستدعاء متوقف',healthLabel=!lastTest?'لم يُختبر':p.last_status==='healthy'?(age<=86400000?'نجح اختبار اتصال حديث':'نجح اختبار اتصال سابق (قديم)'):'آخر نتيجة: '+String(p.last_status||'غير محددة'),testLabel=(freeQualified?(p.question_json_capable?'اجتاز اختبار المحادثة وJSON':'مؤهل للاختبار المجاني الأول'):freeStatus)+' · '+healthLabel;return '<article class="border rounded-xl p-3"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><b class="block">'+esc(p.name)+'</b><small class="muted">'+esc(p.provider_type)+' · '+esc(p.model_id)+'</small></div><span class="badge '+(p.is_enabled?'bg-emerald-100 text-emerald-800':'bg-slate-100 text-slate-600')+'">'+(p.is_enabled?'مفعّل':'معطّل')+'</span></div><div class="text-xs muted mt-2">الأولوية: '+p.priority+' · الاستخدام الشهري: '+p.monthly_requests+(p.monthly_quota?' / '+p.monthly_quota:' / غير محدود')+' · الاختبار: '+esc(testLabel)+' · آخر اختبار: '+(lastTest?esc(lastTest.toLocaleString('ar-DZ')):'—')+'</div><div class="text-xs mt-1 '+(freeQualified?'text-emerald-700':'text-amber-700')+'">أهلية التوليد: '+esc(freeStatus)+'</div><div class="text-xs muted mt-1">Circuit Breaker: '+esc(p.circuit_state==='open'?'مفتوحة':p.circuit_state==='half_open'?'اختبار التعافي':'مغلقة')+' · الإخفاقات المتتالية: '+Number(p.consecutive_failures||0)+' · آخر نجاح: '+(p.last_success_at?esc(new Date(p.last_success_at).toLocaleString('ar-DZ')):'—')+'</div>'+(p.last_error&&!String(p.last_error).startsWith('capability:')?'<p class="text-xs text-rose-700 mt-1">'+esc(p.last_error)+'</p>':'')+'<div class="flex flex-wrap gap-2 mt-3"><button class="btn soft text-xs" data-ai-test="'+p.id+'" '+(freeQualified?'':'disabled title="يلزم إثبات المجانية وحجز وحدتي اختبار"')+'>اختبار النموذج وJSON</button><button class="btn soft text-xs" data-ai-edit="'+p.id+'">تعديل</button><button class="btn '+(p.is_enabled?'bg-amber-50 text-amber-800':'primary')+' text-xs" data-ai-toggle="'+p.id+'" data-enabled="'+p.is_enabled+'">'+(p.is_enabled?'تعطيل':'تفعيل')+'</button></div></article>'}).join('')||'<p class="text-sm muted">لم تضف أي نماذج بعد. أضف النموذج الأول من النموذج أعلاه.</p>';
 }catch(e){box.innerHTML='<p class="text-sm text-rose-700">'+esc(e.message)+'</p>'}
}
function resetAiProviderForm(){const form=$('aiProviderForm');form.reset();form.elements.id.value='';form.elements.priority.value='100';$('aiProviderForm').querySelector('button[type="submit"]').textContent='حفظ النموذج'}
$('aiProviderForm').onsubmit=async e=>{
 e.preventDefault();const f=new FormData(e.target),id=f.get('id');
 if(!id&&!String(f.get('api_key')||'').trim())return toast('أدخل مفتاح API لإضافة النموذج.');
 const submit=e.target.querySelector('button[type="submit"]');submit.disabled=true;
 try{await aiGateway({operation:'save',id:id||undefined,name:f.get('name'),provider_type:f.get('provider_type'),model_id:f.get('model_id'),base_url:f.get('base_url'),api_key:f.get('api_key'),account_id:f.get('account_id'),monthly_quota:f.get('monthly_quota'),priority:f.get('priority')});resetAiProviderForm();toast('تم حفظ إعدادات النموذج بأمان. اختبر الاتصال قبل تفعيله.');await loadAiProviders()}
 catch(x){toast(x.message)}finally{submit.disabled=false}
};
$('aiProviderList').addEventListener('click',async e=>{
 const test=e.target.closest('[data-ai-test]'),toggle=e.target.closest('[data-ai-toggle]'),edit=e.target.closest('[data-ai-edit]');
 if(test){test.disabled=true;try{const r=await aiGateway({operation:'test',id:test.dataset.aiTest});toast((r.message||'نجح الاختبار')+(r.error?' · '+r.error:'')+(Number.isFinite(r.latency_ms)?' · زمن الاستجابة '+r.latency_ms+' ms':''));await loadAiProviders()}catch(x){toast(x.message);await loadAiProviders()}finally{test.disabled=false}return}
 if(toggle){toggle.disabled=true;try{await aiGateway({operation:'toggle',id:toggle.dataset.aiToggle,enabled:toggle.dataset.enabled!=='true'});toast('تم تحديث حالة النموذج');await loadAiProviders()}catch(x){toast(x.message)}finally{toggle.disabled=false}return}
 if(edit){const p=aiProviders.find(x=>x.id===edit.dataset.aiEdit);if(!p)return;const f=$('aiProviderForm');f.elements.id.value=p.id;f.elements.name.value=p.name;f.elements.provider_type.value=p.provider_type;f.elements.model_id.value=p.model_id;f.elements.base_url.value=p.base_url||'';f.elements.account_id.value=p.account_id||'';f.elements.monthly_quota.value=p.monthly_quota||'';f.elements.priority.value=p.priority||100;f.elements.api_key.value='';$('aiProviderForm').querySelector('button[type="submit"]').textContent='حفظ التعديلات';f.scrollIntoView({behavior:'smooth',block:'center'});}
});
$('refreshAiProviders').onclick=loadAiProviders;
$('refreshAdminMetrics')?.addEventListener('click',()=>loadAdminOverview().catch(e=>toast(e.message)));
$('adminConversationMetrics')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-conversation]');if(b)showAdminConversation(b.dataset.adminConversation)});
$('aiAdminSidebar')?.addEventListener('click',e=>{const roleButton=e.target.closest('[data-admin-role]');if(roleButton){adminSelectedRole=roleButton.dataset.adminRole;$('adminModal').classList.remove('hidden');refreshAdmin().then(()=>{ $('adminRoleUserPanel').classList.remove('hidden');renderAdminRoleUsers() }).catch(x=>toast(x.message));}if(e.target.closest('#sideOpenAdmin'))openAdmin()});
$('adminUserMetrics')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-role]');if(!b)return;adminSelectedRole=b.dataset.adminRole;$('adminRoleUserPanel').classList.remove('hidden');$('adminSelectedUserDetail').classList.add('hidden');renderAdminRoleUsers();$('adminRoleUserPanel').scrollIntoView({behavior:'smooth',block:'nearest'})});
['adminUserSearchName','adminUserSearchUsername','adminUserSearchStatus','adminUserSearchAi','adminUserSearchInstitution','adminUserDateFrom','adminUserDateTo'].forEach(id=>$(id)?.addEventListener('input',renderAdminRoleUsers));
$('adminUserFiltersReset')?.addEventListener('click',()=>{['adminUserSearchName','adminUserSearchUsername','adminUserSearchStatus','adminUserSearchAi','adminUserDateFrom','adminUserDateTo'].forEach(id=>{const n=$(id);if(n)n.value=''});renderAdminRoleUsers()});
$('closeAdminRolePanel')?.addEventListener('click',()=>$('adminRoleUserPanel').classList.add('hidden'));
$('adminRoleUserResults')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-user-detail]');if(b)showAdminUserDetail(b.dataset.adminUserDetail)});
$('adminSelectedUserDetail')?.addEventListener('click',e=>{if(e.target.closest('#closeAdminSelectedUser'))$('adminSelectedUserDetail').classList.add('hidden')});
$('adminConversationDetail')?.addEventListener('click',e=>{if(e.target.id==='closeAdminConversation')$('adminConversationDetail').replaceChildren()});
$('adminQuickNav')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-jump]');if(!b)return;const target=$(b.dataset.adminJump);target?.scrollIntoView({behavior:'smooth',block:'start'})});
$('resetAiProvider').onclick=resetAiProviderForm;

document.addEventListener('click',async e=>{const b=e.target.closest('[data-saveuser]');if(!b)return;const id=b.dataset.saveuser,role=document.querySelector('[data-role="'+id+'"]').value;let r;if(profile?.role==='super_admin'){const node=document.querySelector('[data-inst="'+id+'"]');const inst=node?.value||null;r=await db.rpc('admin_set_profile',{p_user_id:id,p_role:role,p_institution_id:inst,p_is_active:true});if(!r.error){const allow=role==='student'&&!!document.querySelector('[data-ai-permission="'+id+'"]')?.checked;try{await aiGateway({operation:'set_permission',user_id:id,allowed:allow})}catch(x){return toast('حُفظ الدور لكن تعذر تحديث إذن المفتاح: '+x.message)}}}else if(profile?.role==='institution_admin'){r=await db.rpc('institution_admin_assign_profile',{p_user_id:id,p_role:role,p_is_active:true})}else return toast('غير مصرح');toast(r.error?.message||'تم تحديث الصلاحيات');if(!r.error)await refreshAdmin()});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-toggle-user]');if(!b)return;
 if(!['super_admin','institution_admin'].includes(profile?.role))return toast('لا تملك صلاحية تعطيل الحسابات.');
 const id=b.dataset.toggleUser,wasActive=b.dataset.active==='true',nextActive=!wasActive;
 if(!confirm((nextActive?'إعادة تفعيل':'تعطيل')+' هذا الحساب؟'))return;
 b.disabled=true;
 try{
  const roleNode=document.querySelector('[data-role="'+id+'"]'),role=roleNode?.value||b.dataset.role;
  if(!role)throw new Error('تعذر تحديد دور الحساب.');
  let result;
  if(profile.role==='super_admin'){
   const institution=document.querySelector('[data-inst="'+id+'"]')?.value||b.dataset.institution||null;
   result=await db.rpc('admin_set_profile',{p_user_id:id,p_role:role,p_institution_id:institution,p_is_active:nextActive});
  }else{
   if(!['student','teacher'].includes(role))throw new Error('يمكن لمدير المؤسسة تعطيل حسابات التلاميذ والأساتذة فقط.');
   result=await db.rpc('institution_admin_assign_profile',{p_user_id:id,p_role:role,p_is_active:nextActive});
  }
  if(result.error)throw result.error;
  toast(nextActive?'تم تفعيل الحساب.':'تم تعطيل الحساب.');await refreshAdmin();
 }catch(error){toast(error.message||'تعذر تحديث حالة الحساب.')}finally{b.disabled=false}
});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-reset-password]');if(!b)return;if(profile?.role!=='super_admin')return toast('إعادة تعيين كلمات المرور متاحة للمسؤول الأعلى فقط');if(!confirm('سيتم تغيير كلمة مرور هذا الحساب وإصدار كلمة مرور مؤقتة جديدة. هل تريد المتابعة؟'))return;b.disabled=true;try{const session=await db.auth.getSession(),token=session.data.session?.access_token;if(!token)throw new Error('انتهت جلسة الدخول.');const response=await fetch(edge+'username-login',{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+token},body:JSON.stringify({operation:'admin_reset_password',user_id:b.dataset.resetPassword})});const data=await response.json();if(!response.ok)throw new Error(data.error||'تعذر إعادة التعيين');window.prompt('كلمة المرور المؤقتة الجديدة. انسخها وسلّمها لصاحب الحساب عبر قناة آمنة؛ لن تُعرض مرة أخرى:',data.temporary_password);toast('تم إصدار كلمة مرور مؤقتة جديدة.');}catch(err){toast(err.message)}finally{b.disabled=false}});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-delete-student]');if(!b)return;
 if(profile?.role!=='super_admin')return toast('حذف حسابات التلاميذ متاح للمسؤول الأعلى فقط');
 const id=b.dataset.deleteStudent;b.disabled=true;
 try{
  const session=await db.auth.getSession(),token=session.data.session?.access_token;
  if(!token)throw new Error('انتهت جلسة الدخول.');
  const call=async(operation,extra={})=>{
   const response=await fetch(edge+'username-login',{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY,'Authorization':'Bearer '+token},body:JSON.stringify({operation,user_id:id,...extra})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'تعذر تنفيذ العملية.');return data;
  };
  const result=await call('admin_delete_student_preview'),p=result.preview,c=p.counts;
  if(p.owned_groups>0)throw new Error('يجب نقل ملكية الأقسام التي يديرها الحساب قبل حذفه.');
  const summary='حذف نهائي لحساب «'+(p.full_name||p.username)+'» ('+p.username+').\\n\\nسيتم حذف: '+c.ai_conversations+' محادثة ذكاء اصطناعي، '+c.ai_messages+' رسالة ذكاء اصطناعي، '+c.personal_keys+' مفتاحاً شخصياً، '+c.lesson_progress+' سجل تقدم، '+c.favorites+' مفضلة، '+c.enrollments+' تسجيلات، '+c.notifications+' إشعارات، و'+c.voice_notes+' ملاحظات صوتية خاصة.\\n\\nستُحفظ '+c.class_messages+' رسالة صفية مع إخفاء هوية المرسل، وستبقى '+c.class_files+' مرفقات مشتركة متاحة لأعضاء القسم. ستُحذف عضويات الحساب من الأقسام. لا يمكن التراجع عن الحذف.\\n\\nهل تريد المتابعة؟';
  if(!confirm(summary))return;
  const typed=window.prompt('للتأكيد النهائي، اكتب اسم المستخدم تماماً: '+p.username);
  if(typed===null)return;
  if(typed.normalize('NFKC').trim().toLowerCase()!==String(p.username||'').normalize('NFKC').trim().toLowerCase())throw new Error('لم يتطابق اسم المستخدم؛ لم يُحذف الحساب.');
  const deleted=await call('admin_delete_student',{confirm_username:typed});
  await refreshAdmin();
  toast(deleted.cleanup_pending?'حُذف الحساب، لكن بقي تنظيف بعض الملفات الخاصة للمراجعة.':'تم حذف حساب التلميذ مع حفظ الرسائل الصفية وإخفاء هوية مرسلها.');
 }catch(err){toast(err.message||'تعذر حذف الحساب.')}finally{b.disabled=false}
});

document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-admin-deactivate-group],[data-admin-reactivate-group]');if(!b)return;
 if(profile?.role!=='super_admin')return toast('إدارة الأقسام متاحة للمسؤول الأعلى فقط');
 const reactivating=b.hasAttribute('data-admin-reactivate-group');
 const id=reactivating?b.dataset.adminReactivateGroup:b.dataset.adminDeactivateGroup;
 const name=b.dataset.groupName||'هذا القسم';
 const question=reactivating?'هل تريد إعادة تفعيل القسم «'+name+'»؟ ستعود العضويات السابقة إلى الوصول إليه.':'هل تريد تعطيل القسم «'+name+'»؟ ستُحفظ الرسائل والعضويات والملفات ولن يتمكن الأعضاء من الوصول إليه.';
 if(!confirm(question))return;
 b.disabled=true;
 const result=await db.rpc(reactivating?'reactivate_class_group':'deactivate_class_group',{p_group_id:id});
 if(result.error){b.disabled=false;return toast('تعذر تحديث القسم: '+result.error.message)}
 if(activeGroup?.id===id&&!reactivating){if(groupChannel){await db.removeChannel(groupChannel);groupChannel=null}activeGroup=null;$('activeGroupName').textContent='اختر قسمًا';$('activeGroupMeta').textContent='ستظهر الرسائل هنا';$('messages').innerHTML='<p class="muted text-sm text-center m-auto">اختر قسمًا من القائمة لبدء المحادثة.</p>';$('deleteGroup').classList.add('hidden');$('copyInvite').classList.add('hidden');$('messageText').disabled=true;$('sendBtn').disabled=true}
 await loadGroups();await refreshAdmin();toast(reactivating?'تمت إعادة تفعيل القسم.':'تم تعطيل القسم مع الاحتفاظ ببياناته.');
});

$('lessonAdminList').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit-lesson]');if(edit){$('existingLessonId').value=edit.dataset.editLesson;$('existingLessonId').dispatchEvent(new Event('change'));$('lessonForm').scrollIntoView({behavior:'smooth',block:'start'});return}const b=e.target.closest('[data-delete-lesson]');if(!b)return;if(profile?.role!=='super_admin')return toast('الحذف متاح للمسؤول الأعلى فقط');const x=adminLessons.find(v=>v.id===b.dataset.deleteLesson);if(!x||!confirm('هل تريد حذف الدرس نهائيا؟ '+x.title))return;b.disabled=true;const r=await db.from('lessons').delete().eq('id',x.id);if(r.error){b.disabled=false;return toast('تعذر الحذف: '+r.error.message)}toast('تم حذف الدرس');await loadPublic();await refreshAdmin()});
$('institutionForm').onsubmit=async e=>{e.preventDefault();if(profile?.role!=='super_admin')return toast('إضافة المؤسسات متاحة للمدير الأعلى فقط');const f=new FormData(e.target),r=await db.from('institutions').insert({name:f.get('name'),slug:'org-'+crypto.randomUUID().slice(0,10),wilaya:f.get('wilaya'),municipality:f.get('municipality')});toast(r.error?.message||'تمت إضافة المؤسسة');if(!r.error){e.target.reset();await refreshAdmin()}};
$('lessonForm').onsubmit=async e=>{e.preventDefault();if(!['super_admin','institution_admin','teacher'].includes(profile?.role))return toast('إضافة الدروس غير متاحة لهذا الحساب');const f=new FormData(e.target);let examples=[],exercises=[];try{examples=f.get('examples')?.trim()?JSON.parse(f.get('examples')):[];exercises=f.get('exercises')?.trim()?JSON.parse(f.get('exercises')):[];if(!Array.isArray(examples)||!Array.isArray(exercises))throw new Error('الأمثلة والتمرينات يجب أن تكون مصفوفتين بصيغة JSON.')}catch(_){return toast('صيغة JSON للأمثلة أو التمرينات غير صحيحة.')}const payload={title:f.get('title'),subject_id:f.get('subject_id'),unit:f.get('unit'),term:f.get('term')||'غير محدد',lesson_order:Number(f.get('lesson_order')||0),content:f.get('content'),detailed_content:f.get('detailed_content')||'',examples,exercises,youtube_url:f.get('youtube_url')||null,is_published:f.has('publish'),created_by:user.id,institution_id:profile?.institution_id||null};const lessonId=f.get('existing_lesson_id');const r=lessonId?await db.from('lessons').update(payload).eq('id',lessonId):await db.from('lessons').insert(payload);toast(r.error?.message||(lessonId?'تم تحديث الدرس':'تم حفظ الدرس'));if(!r.error){e.target.reset();$('existingLessonId').value='';await loadPublic();await refreshAdmin()}};
async function uploadAssets(files,folder){
 const paths=[];
 try{
  for(const file of files){
   const path=folder+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^\w.-]/g,'_');
   const result=await db.storage.from('learning-assets').upload(path,file);
   if(result.error)throw result.error;
   paths.push(path);
  }
  return paths;
 }catch(error){
  if(paths.length)await db.storage.from('learning-assets').remove(paths);
  throw error;
 }
}
async function inspectPdfFile(file){
 if(!file||file.size<8)throw new Error('ملف PDF فارغ أو غير صالح.');
 if(file.size>20*1024*1024)throw new Error('حجم ملف PDF يتجاوز 20 ميغابايت: '+file.name);
 const buffer=await file.arrayBuffer(),bytes=new Uint8Array(buffer);
 const header=new TextDecoder().decode(bytes.subarray(0,1024));
 if(!header.includes('%PDF-'))throw new Error('الملف لا يحمل ترويسة PDF سليمة: '+file.name);
 const pdfjs=await loadPdfModules(),pdf=await pdfjs.getDocument({data:bytes}).promise;
 const pageCount=pdf.numPages;await pdf.destroy();
 if(!Number.isInteger(pageCount)||pageCount<1)throw new Error('تعذر التحقق من صفحات الملف: '+file.name);
 const digest=await crypto.subtle.digest('SHA-256',buffer);
 const sha256=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 return {sha256,size:bytes.byteLength,pageCount};
}
$('examBulkZipForm').onsubmit=async e=>{
 e.preventDefault();
 if(profile?.role!=='super_admin')return toast('استيراد الأرشيف الوطني متاح للمسؤول الأعلى فقط');
 const f=new FormData(e.target),file=f.get('archive');
 if(!file||!file.size)return toast('اختر ملف ZIP أولا');
 if(file.size>200*1024*1024)return toast('حجم ملف ZIP يتجاوز 200 ميغابايت');
 const session=String(f.get('session')||'').normalize('NFKC').trim();
 const source_label=String(f.get('source_label')||'').trim();
 const source_url=String(f.get('source_url')||'').trim()||null;
 const license_note=String(f.get('license_note')||'').trim();
 if(!session||session.length>80||!source_label||source_label.length>160||!license_note||license_note.length>1000)return toast('أدخل الدورة والمصدر وبيان حقوق إعادة النشر بصورة صحيحة.');
 if(source_url&&!/^https:\/\//i.test(source_url))return toast('رابط المصدر يجب أن يبدأ بـ https://');
 const button=e.target.querySelector('button[type="submit"]');button.disabled=true;button.textContent='جار فحص ملفات PDF...';
 try{
  const {JSZip}=await loadOfficeModules(),zip=await JSZip.loadAsync(file),groups=new Map();
  const entries=Object.values(zip.files).filter(x=>!x.dir&&!x.name.startsWith('__MACOSX/'));
  if(!entries.length)throw new Error('الأرشيف فارغ');
  for(const entry of entries){
   const base=entry.name.split('/').pop();if(!base||base.startsWith('.'))continue;
   if(!base.toLowerCase().endsWith('.pdf'))throw new Error('يوجد ملف غير PDF داخل الأرشيف: '+base);
   const match=base.match(/^(20\d{2})__(.+)__(موضوع|التصحيح|تصحيح)\.pdf$/i);
   if(!match)throw new Error('اسم الملف غير مطابق للنمط المطلوب: '+base);
   const year=Number(match[1]),subjectLabel=match[2].trim(),kind=match[3];
   if(year<2007||year>new Date().getFullYear())throw new Error('سنة غير مقبولة في اسم الملف: '+base);
   const subject=subjects.find(x=>x.name.trim().toLowerCase()===subjectLabel.toLowerCase());
   if(!subject)throw new Error('اسم المادة غير مطابق لمادة نشطة: '+subjectLabel);
   const key=year+'|'+subject.id;
   if(!groups.has(key))groups.set(key,{year,subject,papers:[],solutions:[]});
   const blob=await entry.async('blob'),pdf=new File([blob],base,{type:'application/pdf'}),metadata=await inspectPdfFile(pdf);
   if(kind==='موضوع')groups.get(key).papers.push({file:pdf,metadata});
   else groups.get(key).solutions.push({file:pdf,metadata});
  }
  const ready=[...groups.values()];
  if(!ready.length||ready.some(x=>!x.papers.length))throw new Error('كل مادة وسنة يجب أن تتضمن ملف موضوع واحدًا على الأقل.');
  for(const group of ready){
   const duplicate=await db.from('exam_papers').select('id').eq('year',group.year).eq('subject_id',group.subject.id).eq('session',session).eq('exam_type','BEM').maybeSingle();
   if(duplicate.error)throw duplicate.error;
   if(duplicate.data)throw new Error('يوجد امتحان مسجل مسبقاً للمادة والسنة والدورة: '+group.subject.name+' '+group.year);
  }
  let saved=0;
  for(const group of ready){
   let uploaded=[];
   try{
    const image_paths=await uploadAssets(group.papers.map(x=>x.file),'papers');uploaded.push(...image_paths);
    const solution_paths=await uploadAssets(group.solutions.map(x=>x.file),'solutions');uploaded.push(...solution_paths);
    const payload={
     title:'موضوع شهادة التعليم المتوسط '+group.year+' — '+group.subject.name+' — '+session,
     subject_id:group.subject.id,year:group.year,exam_type:'BEM',session,image_paths,solution_paths,
     is_published:false,institution_id:null,source_label,source_url,license_note,
     verification_status:'pending',is_official:false,
     paper_sha256s:group.papers.map(x=>x.metadata.sha256),paper_sizes:group.papers.map(x=>x.metadata.size),
     paper_page_counts:group.papers.map(x=>x.metadata.pageCount),
     solution_sha256s:group.solutions.map(x=>x.metadata.sha256),solution_sizes:group.solutions.map(x=>x.metadata.size),
     solution_page_counts:group.solutions.map(x=>x.metadata.pageCount)
    };
    const result=await db.from('exam_papers').insert(payload);
    if(result.error)throw result.error;
    saved++;
   }catch(error){
    if(uploaded.length)await db.storage.from('learning-assets').remove(uploaded);
    throw error;
   }
  }
  toast('تم استيراد '+saved+' سجلات إلى قائمة مراجعة المسؤول الأعلى؛ لم يُنشر أي ملف تلقائياً.');
  e.target.reset();await loadPublic();await refreshAdmin();
 }catch(error){console.error('BEM ZIP import failed:',error);toast('تعذر استيراد الأرشيف: '+(error.message||'خطأ غير معروف'))}
 finally{button.disabled=false;button.textContent='فحص الأرشيف واستيراد ملفات PDF للمراجعة'}
};
$('examForm').onsubmit=async e=>{
 e.preventDefault();
 if(!['super_admin','institution_admin'].includes(profile?.role))return toast('إضافة الامتحانات متاحة للإدارة فقط');
 const f=new FormData(e.target),paperFiles=[...f.getAll('paper')].filter(x=>x.size),solutionFiles=[...f.getAll('solution')].filter(x=>x.size);
 const examType=String(f.get('exam_type')||'BEM'),isBem=examType==='BEM';
 if(isBem&&profile?.role!=='super_admin')return toast('إضافة امتحانات شهادة التعليم المتوسط واعتمادها متاح للمسؤول الأعلى فقط.');
 if(isBem&&!paperFiles.length)return toast('أرفق ملف الموضوع بصيغة PDF قبل حفظه للمراجعة.');
 const session=String(f.get('session')||'الدورة العادية').normalize('NFKC').trim();
 const source_label=String(f.get('source_label')||'').trim(),source_url=String(f.get('source_url')||'').trim()||null,license_note=String(f.get('license_note')||'').trim();
 if(isBem&&(!source_label||!license_note))return toast('أدخل مصدر الملف وبيان حقوق إعادة النشر قبل حفظ امتحان البيام.');
 if(isBem&&source_url&&!/^https:\/\//i.test(source_url))return toast('رابط المصدر يجب أن يبدأ بـ https://');
 let uploaded=[];
 try{
  let paperMeta=[],solutionMeta=[];
  if(isBem){
   for(const file of [...paperFiles,...solutionFiles]){
    if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))throw new Error('أرشيف شهادة التعليم المتوسط يقبل ملفات PDF فقط.');
   }
   for(const file of paperFiles)paperMeta.push(await inspectPdfFile(file));
   for(const file of solutionFiles)solutionMeta.push(await inspectPdfFile(file));
  }
  const image_paths=await uploadAssets(paperFiles,'papers');uploaded.push(...image_paths);
  const solution_paths=await uploadAssets(solutionFiles,'solutions');uploaded.push(...solution_paths);
  const payload={
   title:f.get('title'),subject_id:f.get('subject_id'),year:+f.get('year'),exam_type:examType,session,
   image_paths,solution_paths,is_published:isBem?false:f.has('publish'),institution_id:isBem?null:(profile?.institution_id||null),
   source_label:source_label||null,source_url,license_note:license_note||null,
   verification_status:'pending',is_official:false,
   paper_sha256s:paperMeta.map(x=>x.sha256),paper_sizes:paperMeta.map(x=>x.size),paper_page_counts:paperMeta.map(x=>x.pageCount),
   solution_sha256s:solutionMeta.map(x=>x.sha256),solution_sizes:solutionMeta.map(x=>x.size),solution_page_counts:solutionMeta.map(x=>x.pageCount)
  };
  const result=await db.from('exam_papers').insert(payload);
  if(result.error)throw result.error;
  toast(isBem?'تم حفظ امتحان البيام في قائمة المراجعة؛ لن يظهر للتلاميذ قبل اعتماده.':'تم حفظ الامتحان.');
  e.target.reset();await loadPublic();await refreshAdmin();
 }catch(error){
  if(uploaded.length)await db.storage.from('learning-assets').remove(uploaded);
  if(error?.code==='23505')return toast('يوجد امتحان مسجل مسبقاً للمادة والسنة والدورة المحددة.');
  toast(error.message||'تعذر حفظ الامتحان.');
 }
};
$('newsForm').onsubmit=async e=>{e.preventDefault();if(!['super_admin','institution_admin'].includes(profile?.role))return toast('إضافة الإعلانات متاحة للإدارة فقط');const f=new FormData(e.target),r=await db.from('announcements').insert({title:f.get('title'),body:f.get('body'),is_published:f.has('publish'),published_at:f.has('publish')?new Date().toISOString():null,institution_id:profile?.institution_id||null});toast(r.error?.message||'تم حفظ الإعلان');if(!r.error){e.target.reset();await loadPublic()}};

const contactLabels={phone:'هاتف',whatsapp:'واتساب',email:'بريد إلكتروني',facebook:'فيسبوك',instagram:'إنستغرام',telegram:'تلغرام',website:'موقع إلكتروني',other:'تواصل'};
function safeContactHref(type,value){const v=String(value||'').trim(),digits=v.split('').filter(c=>c>='0'&&c<='9').join('');const isUrl=v.startsWith('https://')||v.startsWith('http://');if(type==='phone')return 'tel:'+v.split('').filter(c=>(c>='0'&&c<='9')||c==='+').join('');if(type==='whatsapp')return 'https://wa.me/'+digits;if(type==='email')return 'mailto:'+v;if(type==='instagram')return isUrl?v:'https://instagram.com/'+v.replace('@','');if(type==='facebook'||type==='telegram'||type==='website')return isUrl?v:null;return isUrl?v:null}
async function loadContactChannels(admin=false){
 const r=await db.from('contact_channels').select('*').order('sort_order').order('created_at');
 if(r.error)throw r.error;const rows=r.data||[];
 const pub=$('contactChannelsPublic');if(pub)pub.innerHTML=rows.filter(x=>x.is_active).map(x=>{const href=safeContactHref(x.channel_type,x.value);return '<a class="card p-4 flex items-center gap-3" '+(href?'href="'+esc(href)+'" target="_blank" rel="noopener"':'')+'><span class="badge">'+esc(contactLabels[x.channel_type]||'تواصل')+'</span><span class="font-bold">'+esc(x.label)+'</span><span class="text-sm muted mr-auto">'+esc(x.value)+'</span></a>'}).join('')||'<p class="card p-5 text-sm muted">لم تُضف إدارة المنصة وسائل تواصل بعد.</p>';
 const list=$('contactAdminList');if(admin&&list)list.innerHTML=rows.map(x=>'<div class="border rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"><div><b>'+esc(x.label)+'</b><p class="text-xs muted">'+esc(contactLabels[x.channel_type]||x.channel_type)+' · '+esc(x.value)+'</p></div><div class="flex gap-2"><button type="button" class="btn soft text-xs" data-contact-toggle="'+x.id+'" data-active="'+x.is_active+'">'+(x.is_active?'إخفاء':'إظهار')+'</button><button type="button" class="btn soft text-xs" data-contact-delete="'+x.id+'">حذف</button></div></div>').join('')||'<p class="text-sm muted">لم تتم إضافة وسائل تواصل.</p>';
}
$('contactChannelsForm')?.addEventListener('submit',async e=>{e.preventDefault();if(profile?.role!=='super_admin')return toast('هذه العملية للمسؤول الأعلى فقط');const f=new FormData(e.currentTarget),r=await db.from('contact_channels').insert({channel_type:f.get('channel_type'),label:f.get('label'),value:f.get('value'),is_active:f.has('is_active')});if(r.error)return toast(r.error.message);e.currentTarget.reset();await loadContactChannels(true);toast('تمت إضافة وسيلة التواصل')});
document.addEventListener('click',async e=>{const toggle=e.target.closest('[data-contact-toggle]'),del=e.target.closest('[data-contact-delete]');if(!toggle&&!del)return;if(profile?.role!=='super_admin')return toast('هذه العملية للمسؤول الأعلى فقط');let r;if(toggle)r=await db.from('contact_channels').update({is_active:toggle.dataset.active!=='true'}).eq('id',toggle.dataset.contactToggle);else{if(!confirm('حذف وسيلة التواصل؟'))return;r=await db.from('contact_channels').delete().eq('id',del.dataset.contactDelete)}if(r.error)return toast(r.error.message);await loadContactChannels(true)});
loadContactChannels().catch(error=>console.warn('public contact channels',error));

function authWithTimeout(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=window.setTimeout(()=>reject(new Error(message)),ms)})]).finally(()=>window.clearTimeout(timer))}
async function authRequest(action,payload){const endpoint=action==='login'?'username-login':action==='register'?'username-register':null;if(!endpoint)throw new Error('عملية مصادقة غير معروفة.');const controller=new AbortController(),requestTimer=window.setTimeout(()=>controller.abort(),15000);let response;try{response=await fetch(edge+endpoint,{method:'POST',headers:{'Content-Type':'application/json','apikey':KEY},body:JSON.stringify(payload),signal:controller.signal})}catch(error){if(controller.signal.aborted)throw new Error('انتهت مهلة الاتصال بخدمة تسجيل الدخول. تحقق من الاتصال ثم حاول مجددا.');throw error}finally{window.clearTimeout(requestTimer)}let result;try{result=await response.json()}catch(_){throw new Error('استجابة غير صالحة من خدمة تسجيل الدخول.')}if(!response.ok)throw new Error(result?.error||'تعذر إتمام عملية المصادقة.');if(result?.session){const saved=await authWithTimeout(db.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token}),12000,'تم التحقق من الحساب لكن تثبيت جلسة الدخول استغرق وقتا أطول من المتوقع. أعد المحاولة.');if(saved.error)throw saved.error;}return result;}
$('authForm').onsubmit=async e=>{e.preventDefault();$('authSubmit').disabled=true;try{let result;if(authMode==='login')result=await authRequest('login',{username:$('username').value,password:$('password').value});else result=await authRequest('register',{username:$('username').value,password:$('password').value,full_name:$('fullName').value,bootstrap_code:$('bootstrapCode').value.trim()||undefined});if(result.login_required){$('authMessage').textContent='تم إنشاء الحساب. يمكنك الآن تسجيل الدخول باسم المستخدم وكلمة المرور.';setAuthMode('login');return}$('authMessage').textContent='تم بنجاح';closeAuth();await refreshSession();toast((result.role||result.user?.role)==='super_admin'?'مرحبًا بك، المدير الأعلى.':'تم تسجيل الدخول')}catch(x){$('authMessage').textContent=x.message}finally{$('authSubmit').disabled=false}};
$('accountBtn').onclick=()=>{if(!user)return showAuth();if(profile?.role==='super_admin'){history.pushState({},'','/admin/overview');window.dispatchEvent(new PopStateEvent('popstate'));return}if(['institution_admin','teacher'].includes(profile?.role))return openAdmin();toast('حسابك مسجل الدخول بالفعل.')};$('accountActionBtn').onclick=async()=>{const r=await db.auth.signOut();if(r.error)return toast(r.error.message);user=null;profile=null;await refreshAccount();toast('تم تسجيل الخروج')};$('chatLogin').onclick=showAuth;$('closeAuth').onclick=closeAuth;$('tabLogin').onclick=()=>setAuthMode('login');$('tabSignup').onclick=()=>setAuthMode('signup');$('sendMessage').onsubmit=sendMessage;$('createGroup').onsubmit=createGroup;$('joinGroup').onsubmit=joinGroup;$('reloadGroups').onclick=loadGroups;$('closeAdmin').onclick=()=>{if(profile?.role==='super_admin'){history.pushState({},'','/');window.dispatchEvent(new PopStateEvent('popstate'))}else $('adminModal').classList.add('hidden')};$('refreshAdmin').onclick=refreshAdmin;$('notifyBtn').onclick=()=>{$('notificationsModal').classList.remove('hidden');$('notificationsModal').classList.add('flex')};$('closeNotifications').onclick=()=>{$('notificationsModal').classList.add('hidden');$('notificationsModal').classList.remove('flex')};$('notificationList').addEventListener('click',async e=>{const b=e.target.closest('[data-notif]');if(!b)return;await db.from('user_notifications').update({is_read:true}).eq('id',b.dataset.notif);await loadNotifications()});$('groupList').addEventListener('click',e=>{const b=e.target.closest('[data-group]');if(b)openGroup(b.dataset.group)});
$('browseGroupList').addEventListener('click',async e=>{
 const join=e.target.closest('[data-public-group-join]');
 if(join){const r=await db.rpc('join_public_class_group',{p_group_id:join.dataset.publicGroupJoin});if(r.error)return toast(r.error.message);await loadGroups();await openGroup(r.data);toast('تم الانضمام إلى القسم العام.');return}
 const request=e.target.closest('[data-public-group-request]');
 if(request){const message=window.prompt('أضف رسالة قصيرة إلى مسؤول القسم (اختياري):')||'';const r=await db.rpc('request_class_group_join',{p_group_id:request.dataset.publicGroupRequest,p_message:message});if(r.error)return toast(r.error.message);toast('أُرسل طلب الانضمام للمراجعة.');await loadGroups()}
});
$('groupMembersList').addEventListener('click',async e=>{
 const role=e.target.closest('[data-group-role-user]');
 if(role){const r=await db.rpc('set_class_group_member_role',{p_group_id:activeGroup.id,p_user_id:role.dataset.groupRoleUser,p_group_role:role.dataset.nextRole});if(r.error)return toast(r.error.message);await loadGroupMembers(activeGroup.id,true);toast('تم تحديث صلاحية العضو.');return}
 const remove=e.target.closest('[data-remove-member]');
 if(remove){if(!confirm('هل تريد إزالة هذا العضو من القسم؟'))return;const r=await db.rpc('remove_class_group_member',{p_group_id:activeGroup.id,p_user_id:remove.dataset.removeMember});if(r.error)return toast(r.error.message);await loadGroupMembers(activeGroup.id,true);toast('تمت إزالة العضو.')}
});
$('groupInvitesList').addEventListener('click',async e=>{
 const revoke=e.target.closest('[data-revoke-group-invite]');if(!revoke)return;
 if(!confirm('إلغاء رمز الدعوة؟ لن يتمكن الزملاء من استخدامه بعد الآن.'))return;
 const result=await db.rpc('revoke_class_group_invite',{p_invite_id:revoke.dataset.revokeGroupInvite});
 if(result.error)return toast('تعذر إلغاء الرمز: '+result.error.message);
 await loadGroupInvites(activeGroup.id,canManageClassGroup(activeGroup));toast('تم إلغاء رمز الدعوة.');
});
$('groupRequestsList').addEventListener('click',async e=>{
 const review=e.target.closest('[data-review-request]');if(!review)return;
 const r=await db.rpc('review_class_group_join_request',{p_request_id:review.dataset.reviewRequest,p_approve:review.dataset.approve==='true'});
 if(r.error)return toast(r.error.message);
 await loadGroupJoinRequests(activeGroup.id,canManageClassGroup(activeGroup));await loadGroups();toast('تمت مراجعة طلب الانضمام.');
});$('messageFile').onchange=()=>{$('fileHint').textContent=$('messageFile').files[0]?.name||'الصور وملفات PDF، بحد أقصى 10 ميغابايت.'};$('existingLessonId').addEventListener('change',()=>{const x=publicLessons.find(v=>v.id===$('existingLessonId').value);const form=$('lessonForm');if(!x){form.reset();return}form.elements.title.value=x.title||'';form.elements.subject_id.value=x.subject_id||'';form.elements.unit.value=x.unit||'';form.elements.term.value=x.term||'غير محدد';form.elements.lesson_order.value=x.lesson_order||0;form.elements.content.value=x.content||'';form.elements.detailed_content.value=x.detailed_content||'';form.elements.examples.value=JSON.stringify(x.examples||[],null,2);form.elements.exercises.value=JSON.stringify(x.exercises||[],null,2);form.elements.youtube_url.value=x.youtube_url||'';form.elements.publish.checked=!!x.is_published});$('lessonList').addEventListener('click',e=>{const copy=e.target.closest('[data-copy-lesson]');if(copy){const u=new URL(location.href);u.searchParams.set('lesson',copy.dataset.copyLesson);navigator.clipboard.writeText(u.href).then(()=>toast('تم نسخ رابط الدرس')).catch(()=>toast(u.href));return}const b=e.target.closest('[data-open-lesson]');if(!b)return;const x=publicLessons.find(v=>v.id===b.dataset.openLesson);if(!x)return;const modal=$('lessonDetailModal');const deepUrl=new URL(location.href);if(deepUrl.searchParams.get('lesson')!==x.id){deepUrl.searchParams.set('lesson',x.id);history.pushState({lesson:x.id},'',deepUrl);}document.title=x.title+' | النجاح';$('lessonDetailSubject').textContent=subjectName(x.subject_id);$('lessonDetailTitle').textContent=x.title;$('lessonDetailUnit').textContent=x.unit||'';$('lessonDetailBody').innerHTML=renderAiMarkdown(x.detailed_content||x.content||'لم يضف الشرح المفصل لهذا الدرس بعد.');$('lessonDetailBody').classList.add('ai-response');const examples=Array.isArray(x.examples)?x.examples:[];const exercises=Array.isArray(x.exercises)?x.exercises:[];$('lessonDetailExamples').innerHTML=examples.length?examples.map((v,i)=>'<article class="border rounded-xl p-4"><b>مثال '+(i+1)+': '+esc(v.title||'تطبيق')+'</b><p class="text-sm mt-2 whitespace-pre-wrap">'+esc(v.prompt||'')+'</p><details class="mt-3"><summary class="cursor-pointer text-emerald-800 font-bold">عرض الحل خطوة بخطوة</summary><p class="text-sm leading-7 mt-2 whitespace-pre-wrap">'+esc(v.solution||'لا يتوفر تصحيح لهذا المثال بعد.')+'</p></details></article>').join(''):'<p class="text-sm muted">لم تُضف أمثلة محلولة لهذا الدرس بعد.</p>';$('lessonDetailExercises').innerHTML=exercises.length?exercises.map((v,i)=>'<article class="border rounded-xl p-4"><b>التمرين '+(i+1)+'</b><p class="text-sm mt-2 whitespace-pre-wrap">'+esc(v.prompt||'')+'</p>'+(Array.isArray(v.options)?'<div class="grid gap-2 mt-3">'+v.options.map((o,j)=>'<label class="flex items-center gap-2"><input type="radio" name="quiz-'+i+'" value="'+j+'"><span>'+esc(o)+'</span></label>').join('')+'</div><button type="button" class="btn soft text-xs mt-3" data-check-quiz="'+i+'">تحقق من الإجابة</button><p id="quiz-feedback-'+i+'" class="text-sm mt-2"></p>':'')+'<details class="mt-3"><summary class="cursor-pointer text-emerald-800 font-bold">عرض التصحيح النموذجي</summary><p class="text-sm leading-7 mt-2 whitespace-pre-wrap">'+esc(v.solution||'لا يتوفر تصحيح لهذا التمرين بعد.')+'</p></details></article>').join(''):'<p class="text-sm muted">لم تُضف تمرينات لهذا الدرس بعد.</p>';$('lessonDetailVideo').href=x.youtube_url||('https://www.youtube.com/results?search_query='+encodeURIComponent(x.title+' '+subjectName(x.subject_id)+' شرح السنة الرابعة متوسط الجزائر'));$('lessonVideoNote').textContent=x.youtube_url?'رابط فيديو محدد أضافه محرر المحتوى.':'هذه نتائج بحث على يوتيوب عن شروحات الدرس؛ لم يُعتمد فيديو بعينه بعد.';modal.classList.remove('hidden');modal.querySelector('#closeLessonDetail').focus()});$('markLessonComplete').onclick=()=>{if(!user)return showAuth();const id=new URL(location.href).searchParams.get('lesson'),lesson=publicLessons.find(x=>x.id===id);if(!lesson)return toast('تعذر تحديد الدرس المطلوب.');const target=new URL('/learn',location.origin);target.searchParams.set('subject',lesson.subject_id);target.searchParams.set('stage',lesson.id);window.location.assign(target.pathname+target.search)};
$('lessonDetailExercises').addEventListener('click',e=>{const b=e.target.closest('[data-check-quiz]');if(!b)return;const index=Number(b.dataset.checkQuiz),id=new URL(location.href).searchParams.get('lesson'),lesson=publicLessons.find(x=>x.id===id),exercise=lesson?.exercises?.[index],selected=document.querySelector('input[name="quiz-'+index+'"]:checked'),feedback=$('quiz-feedback-'+index);if(!selected)return toast('اختر إجابة أولا');const ok=Number(selected.value)===Number(exercise?.answer);feedback.textContent=ok?'إجابة صحيحة، أحسنت!':'ليست الإجابة الصحيحة؛ راجع التصحيح وحاول مرة أخرى.';feedback.className='text-sm mt-2 '+(ok?'text-emerald-700':'text-rose-700')});
$('closeLessonDetail').onclick=()=>{ $('lessonDetailModal').classList.add('hidden');const u=new URL(location.href);u.searchParams.delete('lesson');history.replaceState({},'',u);document.title='النجاح | المنصة التعليمية الجزائرية'};$('lessonDetailModal').addEventListener('click',e=>{if(e.target===$('lessonDetailModal'))$('lessonDetailModal').classList.add('hidden')});document.addEventListener('keydown',e=>{if(e.key==='Escape'){stopAiCamera();$('lessonDetailModal')?.classList.add('hidden');closeAuth();$('notificationsModal')?.classList.add('hidden');$('notificationsModal')?.classList.remove('flex');$('questionEditModal')?.classList.add('hidden');if($('examPdfModal')&&!$('examPdfModal').classList.contains('hidden'))closeExamPdf().catch(()=>{});if($('bemSimulatorModal')&&!$('bemSimulatorModal').classList.contains('hidden')){stopBemExamTimer();$('bemSimulatorModal').classList.add('hidden');$('bemSimulatorModal').classList.remove('flex')}document.body.classList.remove('ai-history-open');document.getElementById('aiHistoryToggle')?.setAttribute('aria-expanded','false')}});
db.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;if(!user){profile=null;canUsePersonalAI=false;}window.setTimeout(()=>{refreshAccount().catch(error=>{console.error('Account refresh failed after auth event:',error);$('accountBtn').textContent=user?'تعذر تحميل الحساب · إعادة المحاولة':'دخول / حساب جديد';toast('تم تحديث جلسة الدخول، لكن تعذر تحميل بيانات الحساب: '+(error.message||'خطأ غير معروف'))})},0)});
async function boot(){$('year').textContent=new Date().getFullYear();initLearningPaths({db,getUser:()=>user,getSubjects:()=>subjects,getLessons:()=>publicLessons,toast,showAuth});await refreshSession();await loadPublic();initPracticeLab({db,getUser:()=>user,getProfile:()=>profile,getSubjects:()=>subjects,toast});db.channel('public-live').on('postgres_changes',{event:'*',schema:'public',table:'lessons'},()=>loadPublic().catch(e=>console.error('Lessons refresh failed',e))).on('postgres_changes',{event:'*',schema:'public',table:'exam_papers'},()=>loadPublic().catch(e=>console.error('Exams refresh failed',e))).on('postgres_changes',{event:'*',schema:'public',table:'announcements'},()=>loadPublic().catch(e=>console.error('Announcements refresh failed',e))).subscribe();}
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}
function openDeepLink(){const id=new URL(location.href).searchParams.get('lesson');if(!id)return;const button=[...document.querySelectorAll('[data-open-lesson]')].find(x=>x.dataset.openLesson===id);if(button)button.click()}
window.addEventListener('popstate',()=>{const id=new URL(location.href).searchParams.get('lesson');if(id)openDeepLink();else $('lessonDetailModal').classList.add('hidden')});
boot().then(openDeepLink).catch(e=>{$('sync').textContent='تعذر الاتصال';['lessonList','examList','newsList'].forEach(id=>{const el=$(id);if(el)el.innerHTML='<div class="card p-6 text-rose-700">تعذر تحميل المحتوى: '+esc(e.message)+'</div>'});console.error('Public data loading failed:',e);toast('تعذر تحميل البيانات: '+e.message)});
function addPasswordToggle(input){if(!input||input.dataset.passwordToggleReady)return;input.dataset.passwordToggleReady='1';const wrap=document.createElement('span');wrap.className='password-field';input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);const button=document.createElement('button');button.type='button';button.className='password-toggle';button.textContent='◉';button.setAttribute('aria-label','إظهار كلمة المرور');button.setAttribute('aria-pressed','false');wrap.appendChild(button)}
function scanPasswordFields(root=document){root.querySelectorAll('input[type="password"]').forEach(addPasswordToggle)}
scanPasswordFields();new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches?.('input[type="password"]'))addPasswordToggle(n);scanPasswordFields(n)}}))).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',e=>{const b=e.target.closest('.password-toggle');if(!b)return;const input=b.parentElement.querySelector('input');if(!input)return;const show=input.type==='password';input.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'إخفاء كلمة المرور':'إظهار كلمة المرور');b.textContent=show?'◌':'◉';input.focus()});



/* Alnajaah navigation: public pages and embedded super-admin workspace. */
(()=>{
 const pageRoutes={
  '/':{selector:'main > section.hero',title:'النجاح | الرئيسية'},
  '/learn':{selector:'#learningPaths',title:'مساراتي التعليمية | النجاح'},
  '/library':{selector:'#library',title:'المكتبة التعليمية | النجاح'},
  '/lessons':{selector:'#lessons',title:'الدروس | النجاح'},
  '/practice':{selector:'#practice',title:'التدريب الذكي | النجاح'},
  '/exams':{selector:'#exams',title:'الامتحانات | النجاح'},
  '/announcements':{selector:'#news',title:'الإعلانات | النجاح'},
  '/contact':{selector:'#contactPage',title:'اتصل بنا | النجاح'},
  '/classroom':{selector:'#chat',title:'فضاء القسم | النجاح'},
  '/assistant':{selector:'#aiTutor',title:'مساعد النجاح | النجاح'}
 };
 const adminRoutes={
  '/admin/overview':{title:'الإحصاءات | لوحة المسؤول الأعلى',ids:['adminOverview']},
  '/admin/conversations':{title:'محادثات المستخدمين | لوحة المسؤول الأعلى',ids:['adminOverview'],conversations:true},
  '/admin/institutions':{title:'المؤسسات | لوحة المسؤول الأعلى',ids:['institutionForm']},
  '/admin/lessons':{title:'إدارة الدروس | لوحة المسؤول الأعلى',ids:['lessonForm','lessonAdminPanel']},
  '/admin/exams':{title:'إدارة الامتحانات | لوحة المسؤول الأعلى',ids:['examForm','examBulkZipForm']},
  '/admin/announcements':{title:'الإعلانات | لوحة المسؤول الأعلى',ids:['newsForm']},
  '/admin/contact':{title:'وسائل التواصل | لوحة المسؤول الأعلى',ids:['contactChannelsForm']},
  '/admin/models':{title:'النماذج الذكية | لوحة المسؤول الأعلى',ids:['aiAdminPanel']},
  '/admin/users':{title:'المستخدمون والصلاحيات | لوحة المسؤول الأعلى',ids:['adminUsers']},
  '/admin/groups':{title:'الأقسام | لوحة المسؤول الأعلى',ids:['adminGroupPanel']}
 };
 const adminJumpRoutes={
  adminOverview:'/admin/overview',adminConversationMetrics:'/admin/conversations',
  institutionForm:'/admin/institutions',lessonAdminPanel:'/admin/lessons',
  examForm:'/admin/exams',newsForm:'/admin/announcements',contactChannelsForm:'/admin/contact',aiAdminPanel:'/admin/models',
  adminUsers:'/admin/users',adminGroupPanel:'/admin/groups'
 };
 const style=document.createElement('style');
 style.textContent='main>section[hidden]{display:none!important} #adminModal[hidden],#adminModal.hidden{display:none!important} .admin-route-hidden{display:none!important} .admin-quick-nav{top:76px!important} .navbtn[aria-current="page"],.quick-link[aria-current="page"],#adminQuickNav a[aria-current="page"]{outline:2px solid #8fb8ff;outline-offset:1px} .platform-quickbar{margin-top:20px;background:transparent;border:0;box-shadow:none;padding:0} .quickbar-inner{display:flex;justify-content:flex-start;flex-wrap:wrap;gap:10px;padding:0} .quick-link:first-child{display:flex!important} .quick-link{background:#fff;color:#0b477e;border:1px solid #dbeafe;border-radius:12px;padding:12px 20px;font-weight:800} .quick-link.ai-link{background:#eaf2ff;color:#1556a7}';
 document.head.append(style);
 document.querySelectorAll('#adminQuickNav [data-admin-jump]').forEach(button=>{
  const path=adminJumpRoutes[button.dataset.adminJump];if(!path)return;
  const link=document.createElement('a');link.className=button.className;link.href=path;link.dataset.adminPageLink=path;link.textContent=button.textContent;button.replaceWith(link);
 });
 const hrefRoutes={'#':'/','#lessons':'/lessons','#exams':'/exams','#news':'/announcements','#chat':'/classroom','#aiTutor':'/assistant'};
 document.querySelectorAll('a[href]').forEach(a=>{
  const old=a.getAttribute('href');if(!(old in hrefRoutes)||a.id==='lessonDetailVideo')return;
  a.dataset.pageLink=hrefRoutes[old];a.setAttribute('href',hrefRoutes[old]);
 });
 function topChild(node,root){let current=node;while(current?.parentElement&&current.parentElement!==root)current=current.parentElement;return current?.parentElement===root?current:null}
 function showAdminPage(path){
  const config=adminRoutes[path],workspace=$('adminModal');if(!config||!workspace)return;
  const wrapper=workspace.querySelector('.admin-workspace');if(!wrapper)return;
  const header=wrapper.firstElementChild,nav=$('adminQuickNav');
  const targets=new Set(config.ids.map(id=>topChild($(id),wrapper)).filter(Boolean));
  [...wrapper.children].forEach(child=>{
   child.classList.toggle('admin-route-hidden',child!==header&&child!==nav&&!targets.has(child));
  });
  ['institutionForm','lessonForm','examForm','examBulkZipForm','newsForm','contactChannelsForm'].forEach(id=>{
   const form=$(id);if(form)form.classList.toggle('admin-route-hidden',!config.ids.includes(id));
  });
  const conversationOnly=config.conversations===true;
  ['adminMetricCards','adminUserMetrics','adminModelMetrics','adminRoleUserPanel','adminSelectedUserDetail'].forEach(id=>{
   const node=$(id);if(node)node.classList.toggle('admin-route-hidden',conversationOnly);
  });
  if(conversationOnly){
   $('adminConversationMetrics')?.classList.remove('admin-route-hidden');
   $('adminConversationDetail')?.classList.remove('admin-route-hidden');
  }else{
   $('adminConversationMetrics')?.classList.remove('admin-route-hidden');
   $('adminConversationDetail')?.classList.remove('admin-route-hidden');
  }
  workspace.classList.remove('hidden');
  document.querySelectorAll('main > section').forEach(section=>{section.hidden=section!==workspace});
  document.querySelectorAll('a[data-admin-page-link]').forEach(a=>{
   if(a.dataset.adminPageLink===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  syncRouteMetadata(path,config.title);document.body.classList.remove('ai-history-open');document.body.dataset.page=path;
  window.scrollTo({top:0,left:0,behavior:'auto'});
 }
 function renderRoute(){
  let path=location.pathname.replace(/\/+$/,'')||'/';
  if(path==='/admin'){history.replaceState({},'','/admin/overview');path='/admin/overview'}
  if(adminRoutes[path]){
   document.querySelectorAll('a[data-page-link]').forEach(a=>a.removeAttribute('aria-current'));
   if(!authReady){document.querySelectorAll('main > section').forEach(s=>s.hidden=true);return}
   if(profile?.role!=='super_admin'){
    history.replaceState({},'','/');if(user)toast('هذه الصفحات مخصصة للمسؤول الأعلى.');renderRoute();return;
   }
   if($('adminModal').classList.contains('hidden')){
    $('adminModal').classList.remove('hidden');
    openAdmin().then(()=>showAdminPage(path)).catch(error=>toast(error.message||'تعذر فتح لوحة الإدارة.'));
   }else showAdminPage(path);
   document.querySelectorAll('a[data-page-link]').forEach(a=>a.removeAttribute('aria-current'));
   document.querySelectorAll('a[data-admin-page-link]').forEach(a=>{if(a.dataset.adminPageLink===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
   return;
  }
  $('adminModal')?.classList.add('hidden');
  const route=pageRoutes[path]||pageRoutes['/'];
  document.querySelectorAll('main > section').forEach(section=>{
   section.hidden=path==='/'?!section.hasAttribute('data-home-section'):section!==document.querySelector(route.selector);
  });
  document.querySelectorAll('a[data-page-link]').forEach(a=>{
   if(a.dataset.pageLink===path)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('a[data-admin-page-link]').forEach(a=>a.removeAttribute('aria-current'));
  syncRouteMetadata(path,route.title);document.body.classList.remove('ai-history-open');document.body.dataset.page=path;
  window.dispatchEvent(new CustomEvent('alnajaah:route',{detail:{path}}));
  window.scrollTo({top:0,left:0,behavior:'auto'});
 }
 function navigate(path){
  const target=new URL(path,location.origin);
  let route=target.pathname.replace(/\/+$/,'')||'/';
  if(route==='/admin')route='/admin/overview';
  if(!pageRoutes[route]&&!adminRoutes[route]){route='/';target.search='';target.hash=''}
  const next=route+target.search+target.hash;
  if(location.pathname+location.search+location.hash!==next){history.replaceState({...history.state,scrollY:window.scrollY},'',location.href);history.pushState({scrollY:0},'',next);}
  renderRoute();
 }
 window.alnajaahNavigate = navigate;
 window.addEventListener('alnajaah:navigate',event=>{if(event.detail?.url)navigate(event.detail.url)});
 $('navAccountBtn')?.addEventListener('click',()=>{$('accountBtn')?.click()});
 document.addEventListener('click',event=>{
  const anchor=event.target.closest('a[data-page-link],a[data-admin-page-link]');
  if(!anchor||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();navigate(anchor.dataset.pageLink||anchor.dataset.adminPageLink);
 });
 document.addEventListener('click',event=>{if(event.target.closest('[data-retry-public]'))loadPublic().catch(e=>toast('تعذر إعادة التحميل: '+e.message))});
 document.getElementById('aiHistoryClose')?.addEventListener('click',()=>{document.body.classList.remove('ai-history-open');document.getElementById('aiHistoryToggle')?.setAttribute('aria-expanded','false');});
 document.getElementById('aiHistoryToggle')?.addEventListener('click',()=>{const open=document.body.classList.toggle('ai-history-open');document.getElementById('aiHistoryToggle')?.setAttribute('aria-expanded',String(open));});
 document.getElementById('aiHistoryBackdrop')?.addEventListener('click',()=>{document.body.classList.remove('ai-history-open');document.getElementById('aiHistoryToggle')?.setAttribute('aria-expanded','false');});
 const syncRouteMetadata=(path,title)=>{let robots=document.querySelector('meta[name="robots"]');if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.append(robots)}const privatePath=path.startsWith('/admin')||path==='/assistant'||path==='/classroom';const emptyExamArchive=path==='/exams'&&!publicExams.length;robots.content=(privatePath||emptyExamArchive)?'noindex,nofollow':'index,follow';let canonical=document.querySelector('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.append(canonical)}canonical.href=SITE_ORIGIN+path;document.title=title;};
 window.addEventListener('alnajaah:public-data-ready',()=>{if(location.pathname==='/exams')syncRouteMetadata('/exams','الامتحانات | النجاح')});
 window.addEventListener('popstate',event=>{renderRoute();const savedTop=Number.isFinite(event.state?.scrollY)?event.state.scrollY:0;window.scrollTo({top:savedTop,left:0,behavior:'auto'})});
 window.addEventListener('alnajaah:account-ready',renderRoute);
 renderRoute();
})();


const themeButton=document.getElementById('themeToggle');
const applyLearningTheme=dark=>{
 document.body.classList.toggle('dark-theme',dark);
 themeButton?.setAttribute('aria-pressed',String(dark));
 themeButton?.setAttribute('aria-label',dark?'تفعيل الوضع النهاري':'تفعيل الوضع الليلي');
 themeButton?.setAttribute('title',dark?'الوضع النهاري':'الوضع الليلي');
 if(themeButton)themeButton.textContent=dark?'☀️':'🌙';
};
let savedLearningTheme='light';
try{savedLearningTheme=localStorage.getItem('alnajaah-theme')||'light'}catch{}
applyLearningTheme(savedLearningTheme==='dark');
themeButton?.addEventListener('click',()=>{
 const dark=!document.body.classList.contains('dark-theme');
 applyLearningTheme(dark);
 try{localStorage.setItem('alnajaah-theme',dark?'dark':'light')}catch{}
});

})();
