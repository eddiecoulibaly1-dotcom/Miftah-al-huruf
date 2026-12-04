import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const androidWorkflow = await readFile(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8');
const readerWorkflow = await readFile(new URL('../.github/workflows/reader-ci.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('PDF.js, Tesseract and language models resolve to packaged local assets', () => {
  for (const path of [
    "./vendor/pdfjs/pdf.min.mjs",
    "./vendor/pdfjs/pdf.worker.min.mjs",
    "./vendor/tesseract/tesseract.esm.min.js",
    "./vendor/tesseract/worker.min.js",
    "./vendor/tessdata"
  ]) assert.ok(reader.includes(path), 'reader does not use local asset path: ' + path);
  assert.ok(!reader.includes('https://tessdata.projectnaptha.com/4.0.0'));
});

test('runtime versions are pinned to the versions expected by the reader', () => {
  assert.equal(packageJson.dependencies['pdfjs-dist'], '4.10.38');
  assert.equal(packageJson.dependencies['tesseract.js'], '5.1.1');
  assert.equal(packageJson.dependencies['tesseract.js-core'], '5.1.1');
});

for (const [name, workflow] of [['Android', androidWorkflow], ['Reader CI', readerWorkflow]]) {
  test(name + ' workflow verifies both bundled language models', () => {
    assert.ok(workflow.includes('test -s www/vendor/tessdata/ara.traineddata.gz'));
    assert.ok(workflow.includes('test -s www/vendor/tessdata/fra.traineddata.gz'));
  });
}

test('service worker cache version and optional precache include both language models', () => {
  assert.ok(serviceWorker.includes("miftah-reader-1.2.4"));
  for (const path of [
    './vendor/tessdata/ara.traineddata.gz',
    './vendor/tessdata/fra.traineddata.gz'
  ]) assert.ok(serviceWorker.includes(path), 'missing precache entry: ' + path);
});

test('static PWA preparation downloads and validates Arabic and French gzip models', async () => {
  const script = await readFile(new URL('../scripts/prepare-web-assets.js', import.meta.url), 'utf8');
  assert.ok(packageJson.scripts['prepare:web-assets'].includes('prepare-web-assets.js'));
  assert.ok(script.includes('ara.traineddata.gz'));
  assert.ok(script.includes('fra.traineddata.gz'));
  assert.ok(script.includes('0x1f') && script.includes('0x8b'));
  assert.ok(script.includes('AbortSignal.timeout'));
});

test('PWA installation remains possible when optional vendor assets are not prebuilt', () => {
  const required = serviceWorker.split('const CORE_REQUIRED=')[1]?.split(';')[0] || '';
  const optional = serviceWorker.split('const CORE_OPTIONAL=')[1]?.split(';')[0] || '';
  assert.ok(!required.includes('vendor/'));
  assert.ok(optional.includes('vendor/tessdata/ara.traineddata.gz'));
  assert.ok(optional.includes('vendor/tessdata/fra.traineddata.gz'));
});
