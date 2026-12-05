import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const serviceWorkerSource=await readFile(new URL('../sw.js',import.meta.url),'utf8');

function runInstall(failingUrls=[]){
  const listeners={};
  const attempted=[];
  let skipWaitingCalled=false;
  const cache={
    add:async url=>{
      attempted.push(url);
      if(failingUrls.includes(url))throw new Error('simulated offline cache failure');
    },
    put:async()=>{},
    match:async()=>null,
    keys:async()=>[]
  };
  const context={
    self:{
      addEventListener:(name,callback)=>{listeners[name]=callback;},
      skipWaiting:async()=>{skipWaitingCalled=true;},
      clients:{claim:async()=>{}}
    },
    caches:{
      open:async()=>cache,
      keys:async()=>[],
      delete:async()=>true,
      match:async()=>null
    },
    location:{origin:'https://miftah.example'},
    URL,
    fetch:async()=>new Response(''),
    Response,
    console:{warn:()=>{}}
  };
  vm.runInNewContext(serviceWorkerSource,context);
  let installPromise;
  listeners.install({waitUntil:promise=>{installPromise=promise;}});
  return {installPromise,attempted,get skipWaitingCalled(){return skipWaitingCalled;}};
}

test('service worker install survives failure of the optional large PDF',async()=>{
  const run=runInstall(['./assets/technique.pdf']);
  await run.installPromise;
  assert.ok(run.attempted.includes('./index.html'));
  assert.ok(run.attempted.includes('./data/ocr-index.json'));
  assert.ok(run.attempted.includes('./assets/technique.pdf'));
  assert.equal(run.skipWaitingCalled,true);
});

test('service worker install rejects when a required offline shell asset is missing',async()=>{
  const run=runInstall(['./app.js']);
  await assert.rejects(run.installPromise,/required offline shell assets unavailable/i);
  assert.equal(run.skipWaitingCalled,false,'an incomplete shell must not replace the active worker');
});
