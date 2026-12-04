import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const corpus = JSON.parse(readFileSync(new URL('../data/three-qasidas-manual-transcription.json', import.meta.url), 'utf8'));
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('the three requested qasidas are preserved as three Arabic RTL text sections', () => {
  assert.equal(corpus.book, 'qasidas');
  assert.equal(corpus.language, 'ar');
  assert.equal(corpus.direction, 'rtl');
  assert.equal(corpus.pageCount, 3);
  assert.equal(corpus.pages.length, 3);
  assert.deepEqual(corpus.pages.map(page => page.page), [1, 2, 3]);
  assert.match(corpus.pages[0].text, /^بُرْدَةُ المديح/);
  assert.match(corpus.pages[0].text, /١٦١\./);
  assert.match(corpus.pages[0].text, /الأبيات الملحقة في بعض النسخ/);
  assert.match(corpus.pages[1].text, /٤١\. وَالآلِ وَالصَّحْبِ/);
  assert.match(corpus.pages[2].text, /١٦\. مُحَمَّدٌ قَائِمٌ/);
  assert.deepEqual(corpus.pages.map(page => page.sourceLabel), [
    'قصيدة البردة — ١٦١ بيتاً والأبيات الملحقة',
    'القصيدة المضرية — ٤١ بيتاً',
    'القصيدة المحمدية — ١٦ بيتاً'
  ]);
  assert.equal(corpus.transcriptionStatus, 'user-supplied-unverified');
  assert.match(corpus.provenance, /Al Bourda\.docx/);
});

test('the three qasidas are registered as a text-only book and included in search', () => {
  assert.match(app, /qasidas:\{name:'Les trois Qasidas — Al-Burda, Al-Mudariyya et Al-Muhammadiyya'/);
  assert.match(app, /MANUAL_QASIDAS/);
  assert.match(app, /data\/three-qasidas-manual-transcription\.json/);
  assert.match(app, /book:'qasidas'.*extraction:'manual-full-transcription'/);
  assert.match(app, /const mode=b\.textOnly\?'text':state\.readerMode/);
});

test('the qasida transcription is included in the offline cache shell', () => {
  assert.match(serviceWorker, /miftah-reader-1\.2\.0/);
  assert.match(serviceWorker, /'\.\/data\/three-qasidas-manual-transcription\.json'/);
});
