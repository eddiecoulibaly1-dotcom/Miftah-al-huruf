const CACHE='miftah-reader-1.1.1';
const CORE=['./','./index.html','./app.js','./pdf-reader.js','./pdf-reader-core.js','./manifest.webmanifest','./data/ocr-index.json','./data/technical-text.txt','./assets/technique.pdf'];
const EXTERNAL_HOSTS=new Set(['cdn.jsdelivr.net','cdnjs.cloudflare.com','tessdata.projectnaptha.com']);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const isExternal=url.origin!==location.origin&&EXTERNAL_HOSTS.has(url.hostname);
  if(isExternal){
    event.respondWith((async()=>{
      const cached=await caches.match(event.request);
      if(cached)return cached;
      const response=await fetch(event.request);
      if(response.ok&&response.type!=='opaque'){
        event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,response.clone())));
      }
      return response;
    })());
    return;
  }
  event.respondWith((async()=>{
    const cached=await caches.match(event.request);
    if(cached)return cached;
    try{
      const response=await fetch(event.request);
      if(response.ok&&url.origin===location.origin){
        event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,response.clone())));
      }
      return response;
    }catch(error){
      return caches.match('./index.html');
    }
  })());
});
