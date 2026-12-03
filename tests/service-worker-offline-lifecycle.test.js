import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('service worker keeps the dedicated OCR cache when a new app shell activates', () => {
  assert.match(serviceWorker, /const CACHE\s*=\s*['"]miftah-reader-[^'"]+['"]/);
  assert.match(serviceWorker, /const OCR_CACHE\s*=\s*['"]miftah-offline-ocr-v1['"]/);
  assert.match(
    serviceWorker,
    /keys\.filter\(key\s*=>\s*key\s*!==\s*CACHE\s*&&\s*key\s*!==\s*OCR_CACHE\)/
  );
});

test('service worker installs the Arabic and French corpus files as required offline assets', () => {
  for (const path of [
    './data/three-qasidas-manual-transcription.json',
    './data/idrissiya-manual-transcription.json',
    './data/djaldjaloutiya-manual-transcription.json'
  ]) {
    assert.ok(serviceWorker.includes(path), 'missing required offline corpus: ' + path);
  }
  assert.match(serviceWorker, /CORE_REQUIRED\.map\(url\s*=>\s*cache\.add\(url\)\)/);
});

test('external PDF and OCR resources use the dedicated OCR cache, not the app-shell cache', () => {
  assert.match(serviceWorker, /if\(isExternal\)[\s\S]*?caches\.open\(OCR_CACHE\)/);
  assert.match(serviceWorker, /const cached=await cache\.match\(event\.request\)/);
  assert.match(serviceWorker, /if\(complete\)await cache\.put\(event\.request,response\.clone\(\)\)/);
  const externalBranch = serviceWorker.split('if(isExternal){')[1]?.split('const cache=await caches.open(CACHE)')[0] || '';
  assert.ok(externalBranch.includes('caches.open(OCR_CACHE)'));
  assert.ok(!externalBranch.includes('caches.open(CACHE)'));
});

test('external resources are cached only as complete HTTP 200 non-opaque responses', () => {
  assert.match(serviceWorker, /response\.status===200&&response\.ok&&response\.type!=='opaque'/);
  assert.match(serviceWorker, /received!==expected/);
  assert.match(serviceWorker, /url\.endsWith\('\.traineddata\.gz'\)/);
  assert.match(serviceWorker, /url\.endsWith\('\.wasm'\)/);
});

test('unapproved external hosts are not intercepted by the service worker', () => {
  assert.match(serviceWorker, /const EXTERNAL_HOSTS=new Set/);
  assert.match(serviceWorker, /if\(!isExternal&&!isLocal\)return/);
});
