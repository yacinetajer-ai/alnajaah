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
