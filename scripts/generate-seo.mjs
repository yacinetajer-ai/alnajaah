import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const ORIGIN = 'https://alnajaah.vercel.app';
const SUPABASE_URL = 'https://znmlvcgtjnafnzditbhn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_p8QetbIsUsedUl8QYJjjaA_u0JeBjK-';
const OUT = 'dist';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const slug = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,70) || 'lesson';
const subjectSlug = s => slug(s.code || s.name);
const request = async (table, query) => {
  const response = await fetch(SUPABASE_URL + '/rest/v1/' + table + '?' + query, {
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }
  });
  if (!response.ok) throw new Error('SEO build could not read ' + table + ': HTTP ' + response.status);
  return response.json();
};
const page = ({title,description,path,body,structured}) => `<!doctype html>
<html lang="ar-DZ" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow">
<link rel="canonical" href="${ORIGIN}${path}"><meta property="og:type" content="article"><meta property="og:site_name" content="منصة النجاح"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${ORIGIN}${path}"><meta name="twitter:card" content="summary">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><style>
*{box-sizing:border-box}body{margin:0;background:#f4f7fc;color:#17233e;font-family:Tahoma,Arial,sans-serif;line-height:1.9}header{background:#073765;color:#fff;padding:16px max(18px,calc((100% - 1080px)/2))}header a{color:white;text-decoration:none;font-weight:bold}main{max-width:1000px;margin:28px auto;padding:0 18px}.paper{background:white;border:1px solid #dce6f4;border-radius:18px;padding:clamp(18px,4vw,36px);box-shadow:0 8px 30px #123d7a0c}h1{font-size:clamp(24px,4vw,36px);line-height:1.4;color:#073765}h2{font-size:22px;color:#0b477e;margin-top:28px}p,li{overflow-wrap:anywhere}.muted{color:#61718d;font-size:13px}.links a{display:inline-block;margin:5px;padding:8px 14px;border-radius:10px;background:#eaf1ff;color:#1556a7;text-decoration:none;font-weight:bold}article{padding:12px 0;border-bottom:1px solid #e7edf7}footer{max-width:1000px;margin:24px auto;padding:0 18px 30px;color:#61718d;font-size:13px}a{color:#1556a7}
</style></head><body><header><a href="/">✦ النجاح | المنصة التعليمية الجزائرية</a><nav class="links"><a href="/lessons">الدروس</a><a href="/exams">الامتحانات</a><a href="/about">من نحن</a></nav></header><main><div class="paper">${body}</div></main><footer>منصة النجاح التعليمية · السنة الرابعة متوسط · الجزائر</footer>${structured ? '<script type="application/ld+json">'+JSON.stringify(structured).replace(/</g,'\\u003c')+'<\\/script>' : ''}</body></html>`;
const writePage = async (path, html) => { const file=join(OUT,path,'index.html'); await mkdir(dirname(file),{recursive:true}); await writeFile(file,html,'utf8'); };
const urls = new Map();
const addUrl = (path,priority='0.7') => urls.set(path,priority);
const staticPages = [
  ['/about','من نحن | منصة النجاح','منصة النجاح فضاء تعليمي جزائري مخصص لتلاميذ السنة الرابعة متوسط، يجمع الدروس والتمارين والامتحانات.','<h1>من نحن</h1><p>منصة النجاح منصة تعليمية جزائرية موجهة أساسًا لتلاميذ السنة الرابعة متوسط، وتهدف إلى تسهيل الوصول إلى الدروس والتمارين والامتحانات والمراجعة في فضاء واحد.</p><h2>أهداف المنصة</h2><ul><li>تنظيم الدروس وفق المواد والفصول.</li><li>توفير موارد وتمارين تساعد على الفهم والتدرب.</li><li>تيسير الوصول إلى امتحانات شهادة التعليم المتوسط وتصحيحاتها عند توفرها.</li><li>دعم التواصل التعليمي بين التلاميذ والأساتذة.</li></ul>'],
  ['/contact','اتصل بنا | منصة النجاح','معلومات التواصل والاستفسارات المتعلقة بمنصة النجاح التعليمية.','<h1>اتصل بنا</h1><p>للاستفسارات أو الإبلاغ عن خطأ في درس أو ملف امتحان، يرجى التواصل مع إدارة المنصة من خلال قنوات التواصل المعتمدة داخل المنصة.</p>'],
  ['/privacy','سياسة الخصوصية | منصة النجاح','توضح سياسة الخصوصية طبيعة البيانات التي تستخدمها منصة النجاح وكيفية حماية الحسابات والمحادثات.','<h1>سياسة الخصوصية</h1><p>تستخدم منصة النجاح بيانات الحساب اللازمة لتسجيل الدخول وإدارة الصلاحيات وحفظ تقدم التعلم. وتُحفظ المحادثات الشخصية والبيانات المرتبطة بالحساب ضمن صلاحيات الوصول المخصصة لها.</p><p>لا تنشر المنصة بيانات التلاميذ أو الأساتذة أو المحادثات الخاصة في الصفحات العامة أو خريطة الموقع. يجب على المستخدم عدم مشاركة كلمات المرور أو مفاتيح الوصول مع الآخرين.</p><p>يمكن طلب الاستفسار عن البيانات أو تصحيحها عبر إدارة المنصة.</p>'],
  ['/terms','شروط الاستخدام | منصة النجاح','شروط استخدام الموارد التعليمية والحسابات في منصة النجاح.','<h1>شروط الاستخدام</h1><ul><li>تستخدم المنصة لأغراض التعلم والمراجعة والتواصل التعليمي المشروع.</li><li>يجب تقديم معلومات حساب صحيحة وعدم مشاركة بيانات الدخول.</li><li>تحترم حقوق مؤلفي ومصادر الدروس والامتحانات، وتستخدم الملفات وفق الأذونات المتاحة.</li><li>يمنع إساءة استخدام المحادثات أو محاولة الوصول إلى حسابات أو بيانات الغير.</li><li>قد تُحدّث هذه الشروط عند تطوير المنصة.</li></ul>']
];
for (const [path,title,description,body] of staticPages) { await writePage(path.slice(1),page({title,description,path,body})); addUrl(path); }
addUrl('/','1.0'); addUrl('/lessons','0.9'); addUrl('/exams','0.8');
const [subjects, lessons, exams] = await Promise.all([
  request('subjects','select=id,name,code,is_active&is_active=eq.true&order=sort_order.asc'),
  request('lessons','select=id,subject_id,title,unit,term,content,detailed_content,examples,exercises,youtube_url,lesson_order,is_published&is_published=eq.true&order=lesson_order.asc'),
  request('exam_papers','select=id,subject_id,year,exam_type,title,image_paths,solution_paths,is_published&is_published=eq.true&order=year.desc')
]);
const byId = new Map(subjects.map(s=>[s.id,s]));
const indexLinks = [];
let lessonPages = 0;
for (const subject of subjects) {
  const rows = lessons.filter(l=>l.subject_id===subject.id && String(l.detailed_content||l.content||'').trim().length>=120);
  if (!rows.length) continue;
  const sSlug=subjectSlug(subject), path='/lessons/'+sSlug;
  const items=rows.map(l=>{const p=path+'/'+slug(l.title)+'-'+l.id;const summary=String(l.detailed_content||l.content).slice(0,360);return '<article><h2><a href="'+p+'">'+esc(l.title)+'</a></h2><p>'+esc(summary)+'</p></article>'}).join('');
  await writePage(path.slice(1),page({title:'دروس '+subject.name+' للسنة الرابعة متوسط | النجاح',description:'دروس '+subject.name+' للسنة الرابعة متوسط في الجزائر، مع الشرح والأمثلة والتمارين.',path,body:'<h1>دروس '+esc(subject.name)+' للسنة الرابعة متوسط</h1><p>اختر الدرس لقراءة الشرح والأمثلة والتمارين.</p>'+items,structured:{'@context':'https://schema.org','@type':'CollectionPage',name:'دروس '+subject.name+' للسنة الرابعة متوسط',url:ORIGIN+path,inLanguage:'ar-DZ'}}));
  addUrl(path);
  indexLinks.push('<article><h2><a href="'+path+'">'+esc(subject.name)+'</a></h2><p>'+rows.length+' درسًا منشورًا ذا محتوى تفصيلي.</p></article>');
  for (const lesson of rows) {
    const lessonPath=path+'/'+slug(lesson.title)+'-'+lesson.id;
    const detail=String(lesson.detailed_content||lesson.content||'').trim();
    const examples=Array.isArray(lesson.examples)?lesson.examples:[];
    const exercises=Array.isArray(lesson.exercises)?lesson.exercises:[];
    const body='<h1>'+esc(lesson.title)+'</h1><p class="muted">المادة: '+esc(subject.name)+' · المستوى: السنة الرابعة متوسط · '+esc(lesson.term||'')+'</p><h2>شرح الدرس</h2><p>'+esc(detail).replace(/\n/g,'<br>')+'</p>'+
      (examples.length?'<h2>أمثلة تطبيقية</h2>'+examples.map(e=>'<article><b>'+esc(e.title||'مثال')+'</b><p>'+esc(e.prompt||'')+'</p><p>'+esc(e.solution||'')+'</p></article>').join(''):'')+
      (exercises.length?'<h2>تمارين وتطبيقات</h2>'+exercises.map(e=>'<article><p>'+esc(e.prompt||'')+'</p>'+(e.solution?'<p><b>الحل:</b> '+esc(e.solution)+'</p>':'')+'</article>').join(''):'')+
      (lesson.youtube_url&&/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(lesson.youtube_url)?'<p><a rel="nofollow noopener" href="'+esc(lesson.youtube_url)+'">فيديو شرح الدرس</a></p>':'')+
      '<p><a href="'+path+'">العودة إلى دروس '+esc(subject.name)+'</a></p>';
    await writePage(lessonPath.slice(1),page({title:lesson.title+' | '+subject.name+' | السنة الرابعة متوسط - النجاح',description:detail.slice(0,155),path:lessonPath,body,structured:{'@context':'https://schema.org','@type':'LearningResource',name:lesson.title,description:detail.slice(0,300),learningResourceType:'درس تعليمي',educationalLevel:'السنة الرابعة متوسط',inLanguage:'ar-DZ',url:ORIGIN+lessonPath,about:subject.name}}));
    addUrl(lessonPath); lessonPages++;
  }
}
await writePage('lessons',page({title:'الدروس التعليمية للسنة الرابعة متوسط | النجاح',description:'تصفح الدروس المنشورة حسب المواد التسع للسنة الرابعة متوسط في الجزائر.',path:'/lessons',body:'<h1>الدروس التعليمية للسنة الرابعة متوسط</h1><p>اختر المادة للوصول إلى دروسها وشروحها وأمثلتها وتمارينها.</p>'+indexLinks.join(''),structured:{'@context':'https://schema.org','@type':'CollectionPage',name:'الدروس التعليمية للسنة الرابعة متوسط',url:ORIGIN+'/lessons',inLanguage:'ar-DZ'}}));
const examRows=exams.filter(e=>[...(e.image_paths||[]),...(e.solution_paths||[])].some(p=>typeof p==='string'&&!/^https?:\/\//i.test(p)&&/\.pdf$/i.test(p)));
const examLinks=[];
for(const exam of examRows){
  const subject=byId.get(exam.subject_id); if(!subject) continue;
  const path='/exams/bem/'+exam.year+'/'+subjectSlug(subject)+'/'+exam.id;
  const fileLinks=(paths,label)=>paths.filter(p=>typeof p==='string'&&!/^https?:\/\//i.test(p)&&/\.pdf$/i.test(p)).map((p,i)=>'<li><a href="'+SUPABASE_URL+'/storage/v1/object/public/learning-assets/'+p.split('/').map(encodeURIComponent).join('/')+'" type="application/pdf">'+label+' '+(i+1)+' PDF</a></li>').join('');
  const body='<h1>'+esc(exam.title)+'</h1><p class="muted">'+esc(subject.name)+' · '+exam.year+' · شهادة التعليم المتوسط</p><h2>ملف الامتحان</h2><ul>'+fileLinks(exam.image_paths||[],'الموضوع')+fileLinks(exam.solution_paths||[],'التصحيح')+'</ul><p><a href="/exams">العودة إلى أرشيف الامتحانات</a></p>';
  await writePage(path.slice(1),page({title:exam.title+' PDF | '+exam.year+' | النجاح',description:'ملف امتحان '+subject.name+' لشهادة التعليم المتوسط دورة '+exam.year+' بصيغة PDF.',path,body,structured:{'@context':'https://schema.org','@type':'LearningResource',name:exam.title,learningResourceType:'امتحان',educationalLevel:'شهادة التعليم المتوسط',inLanguage:'ar-DZ',url:ORIGIN+path}}));
  addUrl(path); examLinks.push('<article><h2><a href="'+path+'">'+esc(exam.title)+'</a></h2><p>'+esc(subject.name)+' · '+exam.year+'</p></article>');
}
await writePage('exams',page({title:'أرشيف الامتحانات | شهادة التعليم المتوسط | النجاح',description:'أرشيف امتحانات السنة الرابعة متوسط وشهادة التعليم المتوسط مع ملفات PDF والتصحيحات المنشورة.',path:'/exams',body:'<h1>أرشيف الامتحانات</h1><p>تُعرض هنا الامتحانات الفصلية ومواضيع شهادة التعليم المتوسط المتاحة بصيغة PDF والمحفوظة في تخزين المنصة.</p>'+(examLinks.join('')||'<p>لا توجد ملفات PDF منشورة في الأرشيف حتى الآن. لا تُعرض روابط خارجية أو ملفات غير متحقق منها.</p>'),structured:{'@context':'https://schema.org','@type':'CollectionPage',name:'أرشيف امتحانات شهادة التعليم المتوسط',url:ORIGIN+'/exams',inLanguage:'ar-DZ'}}));
const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...urls].map(([path,priority])=>'  <url><loc>'+ORIGIN+path+'</loc><changefreq>weekly</changefreq><priority>'+priority+'</priority></url>').join('\n')+'\n</urlset>\n';
await writeFile(join(OUT,'sitemap.xml'),xml,'utf8');
const robots='User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nSitemap: '+ORIGIN+'/sitemap.xml\n';
await writeFile(join(OUT,'robots.txt'),robots,'utf8');
console.log(JSON.stringify({subjects:subjects.length,publishedLessons:lessons.length,lessonPages,examPdfPages:examRows.length,sitemapUrls:urls.size},null,2));
