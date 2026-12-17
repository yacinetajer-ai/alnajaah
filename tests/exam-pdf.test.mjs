import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/exam-pdf.js';

test('PDF endpoint serves only stored exam files as same-site inline previews and explicit downloads', async () => {
  const originalFetch=globalThis.fetch;
  let requested='';
  globalThis.fetch=async url=>{
    requested=String(url);
    return new Response(Buffer.from('%PDF-1.7\\nexam content'),{status:200,headers:{'content-type':'application/pdf'}});
  };
  const headers={};let body;
  const res={setHeader:(k,v)=>headers[k]=v,end:value=>body=value,statusCode:0};
  try{
    await handler({query:{path:'papers/bem/2025/math.pdf'}},res);
    assert.equal(res.statusCode,200);
    assert.match(requested,/storage\/v1\/object\/public\/learning-assets\/papers\/bem\/2025\/math\.pdf$/);
    assert.equal(headers['Content-Type'],'application/pdf');
    assert.match(headers['Content-Disposition'],/^inline;/);
    const downloadHeaders={};
    const downloadRes={setHeader:(k,v)=>downloadHeaders[k]=v,end:()=>{},statusCode:0};
    await handler({query:{path:'papers/bem/2025/math.pdf',download:'1'}},downloadRes);
    assert.equal(downloadRes.statusCode,200);
    assert.match(downloadHeaders['Content-Disposition'],/^attachment;/);
    assert.match(headers['Cache-Control'],/s-maxage=3600/);
    assert.ok(Buffer.isBuffer(body));
  }finally{globalThis.fetch=originalFetch;}
});

test('PDF endpoint rejects external, traversal, and non-PDF paths without fetching', async()=>{
  const originalFetch=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('must not fetch invalid paths')};
  try{
    for(const path of ['https://external.example/paper.pdf','papers/../../secrets.pdf','papers/2025/image.png']){
      const res={setHeader:()=>{},end:()=>{},statusCode:0};
      await handler({query:{path}},res);
      assert.equal(res.statusCode,404);
    }
    assert.equal(calls,0);
  }finally{globalThis.fetch=originalFetch;}
});

test('missing objects in public storage return 404', async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response('Object not found',{status:400,headers:{'content-type':'application/json'}});
  const res={setHeader:()=>{},end:()=>{},statusCode:0};
  try{
    await handler({query:{path:'papers/bem/2025/missing.pdf'}},res);
    assert.equal(res.statusCode,404);
  }finally{globalThis.fetch=originalFetch;}
});

test('PDF endpoint forwards valid byte ranges for the embedded PDF reader', async()=>{
  const originalFetch=globalThis.fetch;let receivedRange='';
  globalThis.fetch=async(_url,options)=>{receivedRange=options?.headers?.Range||'';return new Response(Buffer.from('%PDF-partial'),{status:206,headers:{'content-type':'application/pdf','content-range':'bytes 0-11/100','accept-ranges':'bytes'}})};
  const headers={},res={setHeader:(k,v)=>headers[k]=v,end:value=>{res.body=value},statusCode:0};
  try{await handler({headers:{range:'bytes=0-11'},query:{path:'papers/bem/2025/math.pdf'}},res);assert.equal(receivedRange,'bytes=0-11');assert.equal(res.statusCode,206);assert.equal(headers['Content-Range'],'bytes 0-11/100');assert.equal(headers['Accept-Ranges'],'bytes');assert.ok(Buffer.isBuffer(res.body))}finally{globalThis.fetch=originalFetch}
});


test('PDF endpoint proxies only allowlisted external HTTPS PDFs and preserves ranges', async () => {
  const originalFetch=globalThis.fetch;let requested='',receivedRange='';
  globalThis.fetch=async(url,options)=>{
    requested=String(url);receivedRange=options?.headers?.Range||'';
    return new Response(Buffer.from('%PDF-1.7\nverified paper'),{status:206,headers:{'content-type':'application/pdf','content-range':'bytes 0-23/100','accept-ranges':'bytes'}});
  };
  const headers={},res={setHeader:(k,v)=>headers[k]=v,end:value=>{res.body=value},statusCode:0};
  try{
    await handler({query:{url:'https://www.onec-dz.net/sujets/bem/2025/sujet-bem-math-2025.pdf#page=1'},headers:{range:'bytes=0-23'}},res);
    assert.equal(res.statusCode,206);
    assert.equal(requested,'https://www.onec-dz.net/sujets/bem/2025/sujet-bem-math-2025.pdf');
    assert.equal(receivedRange,'bytes=0-23');
    assert.equal(headers['Content-Type'],'application/pdf');
    assert.match(headers['Content-Disposition'],/^inline; filename="sujet-bem-math-2025\.pdf"/);
    assert.equal(headers['Content-Range'],'bytes 0-23/100');
    assert.ok(Buffer.isBuffer(res.body));
  }finally{globalThis.fetch=originalFetch;}
});

test('external PDF proxy rejects non-allowlisted hosts, HTTP URLs and non-PDF paths', async()=>{
  const originalFetch=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('must not fetch invalid source')};
  try{
    for(const url of ['http://www.onec-dz.net/paper.pdf','https://evil.example/paper.pdf','https://www.onec-dz.net/paper.html','https://user:pass@www.onec-dz.net/paper.pdf']){
      const res={setHeader:()=>{},end:()=>{},statusCode:0};
      await handler({query:{url}},res);
      assert.equal(res.statusCode,404);
    }
    assert.equal(calls,0);
  }finally{globalThis.fetch=originalFetch;}
});

test('external PDF proxy refuses redirects outside its host allowlist', async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response('',{status:302,headers:{location:'https://evil.example/steal.pdf'}});
  const res={setHeader:()=>{},end:()=>{},statusCode:0};
  try{
    await handler({query:{url:'https://www.onec-dz.net/paper.pdf'}},res);
    assert.equal(res.statusCode,502);
  }finally{globalThis.fetch=originalFetch;}
});

test('external PDF proxy checks the PDF signature before serving a full document', async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response('not a PDF',{status:200,headers:{'content-type':'application/pdf'}});
  const res={setHeader:()=>{},end:()=>{},statusCode:0};
  try{
    await handler({query:{url:'https://www.onec-dz.net/paper.pdf'}},res);
    assert.equal(res.statusCode,415);
  }finally{globalThis.fetch=originalFetch;}
});


test('PDF inspection returns a verified SHA-256, byte size and parsed page count', async()=>{
  const {createHash}=await import('node:crypto');
  let pdf='%PDF-1.4\n';
  const objects=[
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> >>\nendobj\n'
  ];
  const offsets=[0];
  for(const object of objects){offsets.push(Buffer.byteLength(pdf,'ascii'));pdf+=object;}
  const xrefOffset=Buffer.byteLength(pdf,'ascii');
  pdf+='xref\n0 4\n0000000000 65535 f \n';
  for(let i=1;i<=3;i++)pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
  pdf+='trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xrefOffset+'\n%%EOF';
  const bytes=Buffer.from(pdf,'ascii'),originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(bytes,{status:200,headers:{'content-type':'application/pdf'}});
  const headers={},res={setHeader:(k,v)=>headers[k]=v,end:value=>{res.body=value},statusCode:0};
  try{
    await handler({query:{url:'https://www.onec-dz.net/sujets/bem/2025/sujet-bem-math-2025.pdf',inspect:'1'},headers:{}},res);
    assert.equal(res.statusCode,200);
    assert.equal(headers['Content-Type'],'application/json; charset=utf-8');
    const metadata=JSON.parse(res.body);
    assert.equal(metadata.size,bytes.length);
    assert.equal(metadata.sha256,createHash('sha256').update(bytes).digest('hex'));
    assert.equal(metadata.pageCount,1);
    assert.equal(metadata.pdfSignature,true);
  }finally{globalThis.fetch=originalFetch;}
});


test('PDF metadata inspection rejects partial byte-range requests', async()=>{
  const originalFetch=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response('%PDF-1.4',{status:200,headers:{'content-type':'application/pdf'}})};
  const res={setHeader:()=>{},end:()=>{},statusCode:0};
  try{
    await handler({query:{url:'https://www.onec-dz.net/paper.pdf',inspect:'1'},headers:{range:'bytes=0-5'}},res);
    assert.equal(res.statusCode,400);
    assert.equal(calls,0);
  }finally{globalThis.fetch=originalFetch;}
});
