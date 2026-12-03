import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('service worker preserves the dedicated OCR cache during activation', () => {
  assert.match(serviceWorker, /const CACHE\s*=\s*['"]miftah-reader-[^'"]+['"]/);
  assert.match(serviceWorker, /const OCR_CACHE\s*=\s*['"]miftah-offline-ocr-v1['"]/);
  assert.match(serviceWorker, /keys\.filter\(key\s*=>\s*key\s*!==\s*CACHE\s*&&\s*key\s*!==\s*OCR_CACHE\)/);
});

test('all supplied corpora remain required offline assets', () => {
  for (const path of [
    './data/three-qasidas-manual-transcription.json',
    './data/idrissiya-manual-transcription.json',
    './data/djaldjaloutiya-manual-transcription.json'
  ]) assert.ok(serviceWorker.includes(path), 'missing required offline corpus: ' + path);
  assert.match(serviceWorker, /CORE_REQUIRED\.map\(url\s*=>\s*cache\.add\(url\)\)/);
});

test('external resources use only the dedicated OCR cache and validated responses', () => {
  const externalBranch = serviceWorker.split('if(isExternal){')[1]?.split('const cache=await caches.open(CACHE)')[0] || '';
  assert.ok(externalBranch.includes('caches.open(OCR_CACHE)'));
  assert.ok(!externalBranch.includes('caches.open(CACHE)'));
  assert.match(externalBranch, /isCompleteExternalAsset\(response,event\.request\.url\)/);
});

test('external asset validator rejects incomplete and unsafe responses', () => {
  assert.match(serviceWorker, /response\.status!==200/);
  assert.match(serviceWorker, /response\.type==='opaque'/);
  assert.match(serviceWorker, /received===0/);
  assert.match(serviceWorker, /received!==expected/);
  assert.match(serviceWorker, /url\.endsWith\('\.traineddata\.gz'\)/);
  assert.match(serviceWorker, /url\.endsWith\('\.wasm'\)/);
});

test('JSON error response detector uses a literal opening brace pattern', () => {
  assert.ok(serviceWorker.includes('/^\\\\{\\\\s*'), 'JSON prefix detector must match an opening brace');
});

test('unapproved external hosts are not intercepted', () => {
  assert.match(serviceWorker, /const EXTERNAL_HOSTS=new Set/);
  assert.match(serviceWorker, /if\(!isExternal&&!isLocal\)return/);
});
