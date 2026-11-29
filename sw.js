const CACHE='miftah-reader-1.1.4';
const OCR_CACHE='miftah-offline-ocr-v1';
const CORE=['./','./index.html','./app.js','./pdf-reader.js','./pdf-reader-core.js','./manifest.webmanifest','./data/ocr-index.json','./data/technical-text.txt','./assets/technique.pdf'];
const EXTERNAL_HOSTS=new Set(['cdn.jsdelivr.net','cdnjs.cloudflare.com','tessdata.projectnaptha.com']);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&key!==OCR_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const isExternal=url.origin!==location.origin&&EXTERNAL_HOSTS.has(url.hostname);
  const cacheable=isExternal||(url.origin===location.origin);
  if(!cacheable)return;
  const responsePromise=(async()=>{
    const cached=await caches.match(event.request);
    if(cached)return cached;
    const response=await fetch(event.request);
    if(response.ok&&response.type!=='opaque'){
      await caches.open(CACHE).then(cache=>cache.put(event.request,response.clone()));
    }
    return response;
  })();
  event.respondWith(responsePromise.catch(()=>event.request.mode==='navigate'?caches.match('./index.html'):Response.error()));
  event.waitUntil(responsePromise.then(()=>undefined).catch(()=>undefined));
});
