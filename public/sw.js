const CACHE='deal-hunter-shell-v10';
const SHELL=['/','/app.css','/app.js','/guide.js','/match-candidate.js','/manifest.webmanifest','/icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('deal-hunter-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==self.location.origin||u.search||r.headers.has('authorization')||!SHELL.includes(u.pathname))return;
 event.respondWith(fetch(r).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(r,copy)));}return response;}).catch(async()=>await caches.match(r)||Response.error()));
});

self.addEventListener('push',event=>{
 const data=event.data?.json();
 if(!data || !/^[a-z0-9]{32}$/.test(data.id))return;
 const listing=/^kleinanzeigen-\d{1,20}$/.test(data.listing)?data.listing:null;
 event.waitUntil(self.registration.showNotification(listing?'Nowa oferta w Deal Hunter':'Test powiadomień Deal Hunter',{
   body:listing?'Dotknij, aby otworzyć ofertę w prywatnej skrzynce.':'Powiadomienia na tym urządzeniu działają.',
   tag:data.id,data:{listing}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const listing=event.notification.data?.listing;
 const path=/^kleinanzeigen-\d{1,20}$/.test(listing)?'/#listing-'+listing:'/';
 event.waitUntil(clients.openWindow(path));
});
