const CACHE='deal-hunter-shell-v8';
const SHELL=['/','/app.css','/app.js','/guide.js','/match-candidate.js','/manifest.webmanifest','/icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('deal-hunter-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==self.location.origin||u.search||r.headers.has('authorization')||!SHELL.includes(u.pathname))return;
 event.respondWith(fetch(r).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(r,copy)));}return response;}).catch(async()=>await caches.match(r)||Response.error()));
});
