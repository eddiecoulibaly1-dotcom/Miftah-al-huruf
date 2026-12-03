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

test('service worker never treats opaque cross-origin responses as durable cached assets', () => {
  assert.match(serviceWorker, /response\.ok\s*&&\s*response\.type\s*!==\s*['"]opaque['"]/);
  assert.match(serviceWorker, /if\(!cacheable\)return/);
});
