import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const androidWorkflow = await readFile(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8');
const readerWorkflow = await readFile(new URL('../.github/workflows/reader-ci.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('PDF.js and Tesseract browser entry points resolve to packaged local assets', () => {
  assert.match(reader, /PDFJS_URL\\s*=\\s*['"]\\.\\/vendor\\/pdfjs\\/pdf\\.min\\.mjs/);
  assert.match(reader, /PDF_WORKER\\s*=\\s*['"]\\.\\/vendor\\/pdfjs\\/pdf\\.worker\\.min\\.mjs/);
  assert.match(reader, /TESSERACT_URL\\s*=\\s*['"]\\.\\/vendor\\/tesseract\\/tesseract\\.esm\\.min\\.js/);
  assert.match(reader, /TESSERACT_WORKER\\s*=\\s*['"]\\.\\/vendor\\/tesseract\\/worker\\.min\\.js/);
  assert.match(reader, /TESSERACT_LANG\\s*=\\s*['"]\\.\\/vendor\\/tessdata/);
});

test('runtime versions are pinned to the versions expected by the reader', () => {
  assert.equal(packageJson.dependencies['pdfjs-dist'], '4.10.38');
  assert.equal(packageJson.dependencies['tesseract.js'], '5.1.1');
  assert.equal(packageJson.dependencies['tesseract.js-core'], '5.1.1');
});

for (const [name, workflow] of [['Android', androidWorkflow], ['Reader CI', readerWorkflow]]) {
  test(name + ' workflow copies and verifies local PDF/OCR runtime assets and both language models', () => {
    assert.match(workflow, /node_modules\\/pdfjs-dist\\/build\\/pdf\\.min\\.mjs/);
    assert.match(workflow, /node_modules\\/pdfjs-dist\\/build\\/pdf\\.worker\\.min\\.mjs/);
    assert.match(workflow, /node_modules\\/tesseract\\.js\\/dist\\/tesseract\\.esm\\.min\\.js/);
    assert.match(workflow, /node_modules\\/tesseract\\.js\\/dist\\/worker\\.min\\.js/);
    assert.match(workflow, /node_modules\\/tesseract\\.js-core/);
    assert.match(workflow, /test -s www\\/vendor\\/pdfjs\\/pdf\\.min\\.mjs/);
    assert.match(workflow, /test -s www\\/vendor\\/tessdata\\/ara\\.traineddata\\.gz/);
    assert.match(workflow, /test -s www\\/vendor\\/tessdata\\/fra\\.traineddata\\.gz/);
  });
}

test('service worker cache version and optional precache include local runtime and language assets', () => {
  assert.match(serviceWorker, /miftah-reader-1\\.2\\.4/);
  for (const path of [
    './vendor/pdfjs/pdf.min.mjs',
    './vendor/pdfjs/pdf.worker.min.mjs',
    './vendor/tesseract/tesseract.esm.min.js',
    './vendor/tesseract/worker.min.js',
    './vendor/tessdata/ara.traineddata.gz',
    './vendor/tessdata/fra.traineddata.gz'
  ]) assert.ok(serviceWorker.includes(path), 'missing precache entry: ' + path);
});

test('static PWA asset preparation packages and validates both OCR language models', async () => {
  const script = await readFile(new URL('../scripts/prepare-web-assets.js', import.meta.url), 'utf8');
  assert.match(packageJson.scripts['prepare:web-assets'], /prepare-web-assets\\.js/);
  assert.match(script, /pdfjs-dist\\/build\\/pdf\\.worker\\.min\\.mjs/);
  assert.match(script, /tesseract\\.js\\/dist\\/worker\\.min\\.js/);
  assert.match(script, /tesseract\\.js-core/);
  assert.match(script, /ara\\.traineddata\\.gz/);
  assert.match(script, /fra\\.traineddata\\.gz/);
  assert.match(script, /0x1f.*0x8b/);
});

test('PWA installation does not fail solely because a host has not run asset preparation', () => {
  assert.match(serviceWorker, /const CORE_OPTIONAL=\\[[^;]*vendor\\/pdfjs\\/pdf\\.min\\.mjs/);
  assert.doesNotMatch(serviceWorker.match(/const CORE_REQUIRED=\\[[^;]+/)?.[0] || '', /vendor\\//);
});
