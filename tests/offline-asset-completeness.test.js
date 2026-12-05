import test from 'node:test';
import assert from 'node:assert/strict';
import { isOfflineAssetResponseUsable } from '../pdf-reader-core.js';

test('offline asset validation rejects a truncated 200 response when Content-Length is known', async () => {
  const truncated = new Response(new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 1, 2, 3, 4]), {
    status: 200,
    headers: { 'content-type': 'application/gzip', 'content-length': '64' }
  });
  assert.equal(await isOfflineAssetResponseUsable(truncated, 'https://example.test/ara.traineddata.gz'), false);
});

test('offline asset validation consumes and accepts a complete gzip model response', async () => {
  const bytes = new Uint8Array(96);
  bytes.set([0x1f, 0x8b, 0x08, 0x00]);
  const complete = new Response(bytes, {
    status: 200,
    headers: { 'content-type': 'application/gzip', 'content-length': String(bytes.byteLength) }
  });
  assert.equal(await isOfflineAssetResponseUsable(complete, 'https://example.test/fra.traineddata.gz'), true);
});

test('offline asset validation still rejects partial-content responses', async () => {
  const partial = new Response(new Uint8Array([0x1f, 0x8b, 0x08, 0x00]), {
    status: 206,
    headers: { 'content-type': 'application/gzip' }
  });
  assert.equal(await isOfflineAssetResponseUsable(partial, 'https://example.test/ara.traineddata.gz'), false);
});

test('offline asset validation rejects JSON error payloads served with a JavaScript MIME type', async () => {
  const response = new Response('{"error":"upstream unavailable"}', {
    status: 200,
    headers: { 'content-type': 'application/javascript', 'content-length': '31' }
  });
  assert.equal(await isOfflineAssetResponseUsable(response, 'https://example.test/pdf.worker.min.js'), false);
});

test('offline asset validation accepts a real JavaScript worker payload', async () => {
  const body = '(()=>{ self.pdfWorkerReady = true; })();';
  const response = new Response(body, {
    status: 200,
    headers: { 'content-type': 'application/javascript', 'content-length': String(new TextEncoder().encode(body).byteLength) }
  });
  assert.equal(await isOfflineAssetResponseUsable(response, 'https://example.test/pdf.worker.min.js'), true);
});

