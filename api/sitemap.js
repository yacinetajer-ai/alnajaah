const ORIGIN = 'https://alnajaah-git.vercel.app';
const SUPABASE_URL = 'https://znmlvcgtjnafnzditbhn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_p8QetbIsUsedUl8QYJjjaA_u0JeBjK-';
const slug = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,70) || 'lesson';
const subjectSlug = subject => slug(subject.code || subject.name);
const xmlEscape = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
async function read(table, query) {
  const response = await fetch(SUPABASE_URL + '/rest/v1/' + table + '?' + query, {
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }
  });
  if (!response.ok) throw new Error('Supabase ' + table + ' returned HTTP ' + response.status);
  return response.json();
}
export default async function handler(req, res) {
  res.setHeader('Content-Type','application/xml; charset=utf-8');
  res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=86400');
  try {
    const [subjects, lessons, exams] = await Promise.all([
      read('subjects','select=id,name,code,is_active&is_active=eq.true&order=sort_order.asc'),
      read('lessons','select=id,subject_id,title,content,detailed_content,is_published,updated_at&is_published=eq.true&institution_id=is.null&order=updated_at.desc'),
      read('exam_papers','select=id,subject_id,year,title,exam_type,image_paths,solution_paths,is_published,created_at&is_published=eq.true&order=year.desc')
    ]);
    const subjectMap = new Map(subjects.map(s=>[s.id,s]));
    const urls = new Map();
    const add = (path,date) => urls.set(path,date ? String(date).slice(0,10) : null);
    add('/'); add('/lessons'); add('/about'); add('/contact'); add('/privacy'); add('/terms');
    let lessonCount=0;
    for (const subject of subjects) {
      const rows=lessons.filter(l=>l.subject_id===subject.id && String(l.detailed_content||l.content||'').trim().length>=120);
      if (!rows.length) continue;
      const base='/lessons/'+subjectSlug(subject);
      add(base);
      for (const lesson of rows) {
        add(base+'/'+slug(lesson.title)+'-'+lesson.id,lesson.updated_at);
        lessonCount++;
      }
    }
    let examCount=0;
    for (const exam of exams) {
      const files=[...(exam.image_paths||[]),...(exam.solution_paths||[])];
      if (!files.some(p=>typeof p==='string'&&!p.startsWith('http://')&&!p.startsWith('https://')&&p.toLowerCase().endsWith('.pdf'))) continue;
      const subject=subjectMap.get(exam.subject_id); if(!subject) continue;
      const examType=String(exam.exam_type||'BEM')==='BEM'?'bem':'term-exams';
      add('/exams/'+examType+'/'+exam.year+'/'+subjectSlug(subject)+'/'+exam.id,exam.created_at);
      examCount++;
    }
    if (examCount) add('/exams');
    const body='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
      [...urls].map(([path,date])=>'  <url><loc>'+xmlEscape(ORIGIN+path)+'</loc>'+(date?'<lastmod>'+xmlEscape(date)+'</lastmod>':'')+'<changefreq>weekly</changefreq></url>').join('\n')+
      '\n</urlset>\n';
    res.statusCode=200;
    res.end(body);
    console.info('sitemap served', {urls:urls.size,lessonPages:lessonCount,examPdfPages:examCount});
  } catch (error) {
    console.error('sitemap generation failed',error);
    res.statusCode=503;
    res.end('<?xml version="1.0" encoding="UTF-8"?><error>Temporarily unavailable</error>');
  }
}
