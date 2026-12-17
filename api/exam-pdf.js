const SUPABASE_URL = 'https://znmlvcgtjnafnzditbhn.supabase.co';
const ALLOWED_PREFIXES = ['papers/','solutions/'];
export default async function handler(req,res) {
  const raw = String(req.query?.path || '');
  let path;
  try { path = decodeURIComponent(raw); } catch { res.statusCode=400; return res.end('Invalid file path'); }
  if (!path || path.includes('..') || path.includes('\\') || path.startsWith('/') || path.includes('\0') ||
      !ALLOWED_PREFIXES.some(prefix=>path.startsWith(prefix)) || !path.toLowerCase().endsWith('.pdf')) {
    res.statusCode=404; return res.end('PDF not found');
  }
  try {
    const range = String(req.headers?.range || '');
    if (range && !/^bytes=\d*-\d*(,\d*-\d*)*$/.test(range)) { res.statusCode=416; return res.end('Invalid byte range'); }
    const upstream = await fetch(SUPABASE_URL + '/storage/v1/object/public/learning-assets/' + path.split('/').map(encodeURIComponent).join('/'), { headers: range ? { Range: range } : {} });
    if (!upstream.ok && upstream.status!==206) { res.statusCode=(upstream.status===404||upstream.status===400)?404:502; return res.end('PDF unavailable'); }
    const type = upstream.headers.get('content-type') || '';
    if (!type.toLowerCase().includes('pdf')) { res.statusCode=415; return res.end('File is not a PDF'); }
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 20 * 1024 * 1024) { res.statusCode=413; return res.end('PDF too large'); }
    const filename = path.split('/').pop();
    const asciiFilename = filename.replace(/[^\x20-\x7E]/g,'_').replace(/[\r\n"]/g,'_');
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Length',String(bytes.length));
    res.setHeader('Content-Disposition',(String(req.query?.download||'')==='1'?'attachment':'inline')+'; filename="'+asciiFilename+'"; filename*=UTF-8\'\''+encodeURIComponent(filename));
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Accept-Ranges',upstream.headers.get('accept-ranges')||'bytes');
    const contentRange=upstream.headers.get('content-range');if(contentRange)res.setHeader('Content-Range',contentRange);
    res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=86400');
    res.statusCode=upstream.status; return res.end(bytes);
  } catch (error) {
    console.error('exam PDF proxy failed',error);
    res.statusCode=502; return res.end('PDF unavailable');
  }
}
