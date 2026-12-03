const CACHE='miftah-reader-1.2.1';
const OCR_CACHE='miftah-offline-ocr-v1';
// The shell must be complete before activation; the large source PDF is opportunistic.
const CORE_REQUIRED=['./','./index.html','./app.js','./library-search.js','./pdf-reader.js','./pdf-reader-core.js','./manifest.webmanifest','./data/ocr-index.json','./data/technical-text.txt','./data/three-qasidas-manual-transcription.json','./data/idrissiya-manual-transcription.json','./data/djaldjaloutiya-manual-transcription.json'];
const CORE_OPTIONAL=['./assets/technique.pdf'];
const EXTERNAL_HOSTS=new Set(['cdn.jsdelivr.net','cdnjs.cloudflare.com','tessdata.projectnaptha.com']);

async function isCompleteExternalAsset(response,requestUrl){
  if(!response||response.status!==200||!response.ok||response.type==='opaque')return false;
  const expected=Number(response.headers?.get('content-length'));
  if(Number.isFinite(expected)&&expected===0)return false;
  try{
    const reader=response.clone().body?.getReader();
    if(!reader)return false;
    let received=0;
    const sample=[];
    while(true){
      const part=await reader.read();
      if(part.done)break;
      if(!part.value?.byteLength)continue;
      received+=part.value.byteLength;
      if(sample.length<64)sample.push(...part.value.subarray(0,64-sample.length));
    }
    if(received===0||(Number.isFinite(expected)&&expected>0&&received!==expected))return false;
    const url=String(requestUrl).split(/[?#]/,1)[0].toLowerCase();
    if(url.endsWith('.traineddata.gz')&&(sample[0]!==0x1f||sample[1]!==0x8b))return false;
    if(url.endsWith('.wasm')&&(sample[0]!==0||sample[1]!==0x61||sample[2]!==0x73||sample[3]!==0x6d))return false;
    const preview=new TextDecoder().decode(new Uint8Array(sample)).trimStart().toLowerCase();
    if(preview.startsWith('<!doctype html')||preview.startsWith('<html')||/^\\{\\s*["']?(?:error|message|status|code)\\b/.test(preview))return false;
    return true;
  }catch{return false;}
}

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const required=await Promise.allSettled(CORE_REQUIRED.map(url=>cache.add(url)));
  const failures=required.map((result,index)=>result.status==='rejected'?CORE_REQUIRED[index]:null).filter(Boolean);
  if(failures.length)throw new Error('Service worker install failed: required offline shell assets unavailable: '+failures.join(', '));
  const optional=await Promise.allSettled(CORE_OPTIONAL.map(url=>cache.add(url)));
  optional.forEach((result,index)=>{if(result.status==='rejected')console.warn('Optional offline asset not cached; it can be fetched on demand:',CORE_OPTIONAL[index]);});
  await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&key!==OCR_CACHE).map(key=>caches.delete(key))))
  .then(()=>self.clients.claim())));

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const isExternal=url.origin!==location.origin&&EXTERNAL_HOSTS.has(url.hostname);
  const isLocal=url.origin===location.origin;
  if(!isExternal&&!isLocal)return;

  const responsePromise=(async()=>{
    // OCR/PDF engines and language models have a separate, explicitly validated cache.
    // Never let an arbitrary CDN response enter the app-shell cache or poison that cache
    // with a partial (206), opaque, empty, or error response.
    if(isExternal){
      const cache=await caches.open(OCR_CACHE);
      const cached=await cache.match(event.request);
      if(cached)return cached;
      const response=await fetch(event.request);
      if(await isCompleteExternalAsset(response,event.request.url)){
        await cache.put(event.request,response.clone());
      }
      return response;
    }

    const cache=await caches.open(CACHE);
    const cached=await cache.match(event.request);
    if(cached)return cached;
    const response=await fetch(event.request);
    if(response.status===200&&response.ok&&response.type!=='opaque'){
      await cache.put(event.request,response.clone());
    }
    return response;
  })();
  event.respondWith(responsePromise.catch(()=>event.request.mode==='navigate'
    ?caches.open(CACHE).then(cache=>cache.match('./index.html'))
    :Response.error()));
  event.waitUntil(responsePromise.then(()=>undefined).catch(()=>undefined));
});
