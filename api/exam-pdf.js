import { createHash } from 'node:crypto';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const SUPABASE_URL = 'https://znmlvcgtjnafnzditbhn.supabase.co';
const ALLOWED_PREFIXES = ['papers/','solutions/'];
const EXTERNAL_PDF_HOSTS = new Set([
  'onec-dz.net','www.onec-dz.net',
  'bem-algerie.net','www.bem-algerie.net',
  'dzeducative.com','www.dzeducative.com',
  'ency-education.net','www.ency-education.net',
  'etudook.com','www.etudook.com',
  'eddirasa.com','www.eddirasa.com'
]);
const MAX_PDF_BYTES = 20 * 1024 * 1024;

function parseExternalPdf(raw) {
  let url;
  try { url = new URL(String(raw || '')); } catch { return null; }
  if (url.protocol !== 'https:' || !EXTERNAL_PDF_HOSTS.has(url.hostname.toLowerCase()) ||
      (url.port && url.port !== '443') || url.username || url.password ||
      !url.pathname.toLowerCase().endsWith('.pdf')) return null;
  url.hash = '';
  return url;
}

async function fetchAllowedExternalPdf(initialUrl, range) {
  let url = initialUrl;
  for (let attempt = 0; attempt < 4; attempt++) {
    const upstream = await fetch(url.toString(), {
      headers: range ? { Range: range } : {},
      redirect: 'manual'
    });
    if (![301,302,303,307,308].includes(upstream.status)) return { upstream, url };
    const location = upstream.headers.get('location');
    if (!location) throw new Error('PDF source redirect missing location');
    const next = parseExternalPdf(new URL(location, url).toString());
    if (!next) throw new Error('PDF source redirected outside the allowlist');
    url = next;
  }
  throw new Error('Too many PDF source redirects');
}

export default async function handler(req,res) {
  const rawPath = String(req.query?.path || '');
  const rawUrl = String(req.query?.url || '');
  let storagePath = '';
  let externalUrl = null;
  if (rawUrl) {
    externalUrl = parseExternalPdf(rawUrl);
    if (!externalUrl) { res.statusCode=404; return res.end('PDF source not allowed'); }
  } else {
    try { storagePath = decodeURIComponent(rawPath); } catch { res.statusCode=400; return res.end('Invalid file path'); }
    if (!storagePath || storagePath.includes('..') || storagePath.includes('\\') || storagePath.startsWith('/') || storagePath.includes('\0') ||
        !ALLOWED_PREFIXES.some(prefix=>storagePath.startsWith(prefix)) || !storagePath.toLowerCase().endsWith('.pdf')) {
      res.statusCode=404; return res.end('PDF not found');
    }
  }
  try {
    const range = String(req.headers?.range || '');
    if (range && !/^bytes=\d*-\d*(,\d*-\d*)*$/.test(range)) { res.statusCode=416; return res.end('Invalid byte range'); }
    if (String(req.query?.inspect||'')==='1' && range) { res.statusCode=400; return res.end('Inspection requires a full PDF response'); }
    let upstream, filename;
    if (externalUrl) {
      const result = await fetchAllowedExternalPdf(externalUrl, range);
      upstream = result.upstream;
      filename = decodeURIComponent(result.url.pathname.split('/').pop() || 'exam.pdf');
    } else {
      upstream = await fetch(SUPABASE_URL + '/storage/v1/object/public/learning-assets/' + storagePath.split('/').map(encodeURIComponent).join('/'), { headers: range ? { Range: range } : {} });
      filename = storagePath.split('/').pop();
    }
    if (!upstream.ok && upstream.status!==206) {
      res.statusCode=(upstream.status===404||upstream.status===400)?404:(upstream.status===416?416:502);
      return res.end('PDF unavailable');
    }
    const type = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!type.includes('pdf') && !type.includes('octet-stream')) { res.statusCode=415; return res.end('File is not a PDF'); }
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > MAX_PDF_BYTES) { res.statusCode=413; return res.end('PDF chunk too large'); }
    const rangeStartsAtZero = !range || /^bytes=0-/.test(range);
    if (rangeStartsAtZero && bytes.length >= 5 && bytes.subarray(0,5).toString('ascii') !== '%PDF-') {
      res.statusCode=415; return res.end('File signature is not PDF');
    }
    if (type.includes('octet-stream') && !rangeStartsAtZero) { res.statusCode=415; return res.end('Unverified PDF content type'); }
    if (String(req.query?.inspect||'')==='1') {
      try {
        const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true,disableFontFace:true,verbosity:0});
        const pdf=await task.promise;
        const pageCount=pdf.numPages;
        await pdf.destroy();
        const metadata={ok:true,filename,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),pageCount,sourceUrl:externalUrl?.toString()||null,pdfSignature:true};
        res.setHeader('Content-Type','application/json; charset=utf-8');
        res.setHeader('Cache-Control','no-store');
        res.statusCode=200;return res.end(JSON.stringify(metadata));
      } catch (error) {
        console.error('exam PDF inspection failed',error?.message||error);
        res.statusCode=415;return res.end('PDF structure could not be verified');
      }
    }
    const asciiFilename = filename.replace(/[^\x20-\x7E]/g,'_').replace(/[\r\n"]/g,'_');
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Length',String(bytes.length));
    res.setHeader('Content-Disposition',(String(req.query?.download||'')==='1'?'attachment':'inline')+'; filename="'+asciiFilename+'"; filename*=UTF-8\'\''+encodeURIComponent(filename));
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Accept-Ranges',upstream.headers.get('accept-ranges') || (upstream.status===206?'bytes':'none'));
    const contentRange=upstream.headers.get('content-range');if(contentRange)res.setHeader('Content-Range',contentRange);
    res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=86400');
    res.statusCode=upstream.status; return res.end(bytes);
  } catch (error) {
    console.error('exam PDF proxy failed',error?.message||error);
    res.statusCode=502; return res.end('PDF unavailable');
  }
}
