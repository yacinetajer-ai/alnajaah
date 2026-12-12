const VERSION='alnajaah-shell-v3';
const SHELL=['/','/manifest.webmanifest','/icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==VERSION).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin===self.location.origin){
  event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(VERSION).then(cache=>cache.put(request,copy))}return response}).catch(()=>caches.match(request).then(hit=>hit||caches.match('/'))));return;
 }
 const publicTables=['subjects','lessons','exam_papers','announcements'];
 const isPublicRead=url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/rest/v1/')&&publicTables.some(name=>url.pathname.endsWith('/'+name))&&request.headers.get('authorization')==='Bearer '+request.headers.get('apikey');
 if(isPublicRead)event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(VERSION).then(cache=>cache.put(request,copy))}return response}).catch(()=>caches.match(request)));
});