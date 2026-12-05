import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Service Worker and PDF reader share the dedicated offline OCR cache', async () => {
  const sw = await read('../sw.js');
  const reader = await read('../pdf-reader.js');
  const swCache = sw.match(/const OCR_CACHE='([^']+)'/)?.[1];
  const readerCache = reader.match(/const OCR_ASSET_CACHE = '([^']+)'/)?.[1];
  assert.ok(swCache, 'Service Worker must declare the OCR cache');
  assert.ok(readerCache, 'PDF reader must declare the OCR asset cache');
  assert.equal(swCache, readerCache, 'preloaded OCR assets must live in the cache preserved during activation');
  assert.match(sw, /key!==OCR_CACHE/, 'activation must preserve the OCR cache');
});

test('offline shell precaches all embedded corpora required by the library', async () => {
  const sw = await read('../sw.js');
  const required = sw.match(/const CORE_REQUIRED=\[([^\]]+)\]/)?.[1] || '';
  for (const asset of [
    './data/three-qasidas-manual-transcription.json',
    './data/idrissiya-manual-transcription.json',
    './data/djaldjaloutiya-manual-transcription.json'
  ]) {
    assert.ok(required.includes(asset), 'missing required offline corpus: ' + asset);
  }
});

test('PDF and OCR CDN hosts are explicitly eligible for runtime caching', async () => {
  const sw = await read('../sw.js');
  const hosts = sw.match(/const EXTERNAL_HOSTS=new Set\(\[([^\]]+)\]\)/)?.[1] || '';
  for (const host of ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'tessdata.projectnaptha.com']) {
    assert.ok(hosts.includes(host), 'runtime cache host is not allowlisted: ' + host);
  }
});
