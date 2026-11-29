const CACHE='miftah-reader-1.1.0';
const CORE=['./','./index.html','./app.js','./pdf-reader.js','./pdf-reader-core.js','./manifest.webmanifest','./data/ocr-index.json','./data/technical-text.txt','./assets/technique.pdf'];
const EXTERNAL=['cdn.jsdelivr.net','cdnjs.cloudflare.com','tessdata.projectnaptha.com'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const url=new URL(e.request.url);if(url.origin!==location.origin&&EXTERNAL.includes(url.hostname)){e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{if(r.ok&&r.type!=='opaque')caches.open(CACHE).then(cache=>cache.put(e.request,r.clone()));return r})));return}e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{if(r.ok&&url.origin===location.origin)caches.open(CACHE).then(cache=>cache.put(e.request,r.clone()));return r}).catch(()=>caches.match('./index.html'))))});
