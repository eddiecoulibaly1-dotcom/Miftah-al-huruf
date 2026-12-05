import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

test('Barhout Turkish PDF text is retained as translation, never counted as Arabic transcription', () => {
  const pages = index.filter(entry => entry.book === 'barhout');
  assert.equal(pages.length, 34);
  const cover = pages.find(entry => entry.page === 1);
  assert.equal(cover.extraction, 'manual-cover-transcription');
  const translated = pages.filter(entry => entry.extraction === 'pdf-text-layer');
  assert.equal(translated.length, 33);
  for (const entry of translated) {
    assert.equal(entry.language, 'tr-Latn');
    assert.equal(entry.direction, 'ltr');
    assert.ok(entry.text.trim());
    assert.doesNotMatch(entry.text, /[\u0600-\u06FF]/u);
  }
  assert.ok(app.includes(String.raw`/[\u0600-\u06FF]/u.test(item.text)`), 'Arabic detection must use the real Unicode range');
  assert.equal(/[\u0600-\u06FF]/u.test('ب'), true);
  assert.equal(/[\u0600-\u06FF]/u.test('A'), false);
});


const progress = JSON.parse(await readFile(new URL('../data/transcription-progress.json', import.meta.url), 'utf8'));

test('No page is validated without explicit visual evidence', () => {
  for (const book of progress.books) {
    for (const page of book.pages) {
      if (page.transcriptionStatus === 'validated') {
        assert.equal(page.comparisonStatus, 'compared');
        assert.ok(page.validationEvidence, `Missing validation evidence: ${book.id} page ${page.page}`);
      }
    }
  }
});

test('Barhout page review states remain conservative and consistent', () => {
  const barhout = progress.books.find(book => book.id === 'barhout');
  const page2 = barhout.pages.find(page => page.page === 2);
  const page3 = barhout.pages.find(page => page.page === 3);
  const page4 = barhout.pages.find(page => page.page === 4);
  assert.equal(page2.transcriptionStatus, 'transcribed');
  assert.equal(page2.comparisonStatus, 'compared');
  assert.ok(page2.validationEvidence, 'Page 2 has a documented first visual comparison');
  assert.notEqual(page2.transcriptionStatus, 'validated', 'Page 2 still awaits independent second review');
  assert.equal(page3.transcriptionStatus, 'in_progress');
  assert.equal(page3.comparisonStatus, 'not_compared');
  assert.equal(page4.transcriptionStatus, 'in_progress');
  assert.equal(page4.comparisonStatus, 'not_compared');
});

test('Barhout pages 6 and 7 retain distinct transcription and validation states', () => {
  const barhout = progress.books.find(book => book.id === 'barhout');
  const page6 = barhout.pages.find(page => page.page === 6);
  const page7 = barhout.pages.find(page => page.page === 7);
  assert.equal(page6.transcriptionStatus, 'transcribed');
  assert.equal(page6.comparisonStatus, 'compared');
  assert.ok(page6.validationEvidence?.sourceImageGitBlobSha);
  assert.ok(page6.validationEvidence?.enhancedImageGitBlobSha);
  assert.notEqual(page6.transcriptionStatus, 'validated');
  assert.equal(page7.transcriptionStatus, 'in_progress');
  assert.equal(page7.comparisonStatus, 'not_compared');
  assert.equal(page7.validationEvidence, null);
});

test('Sirr Idrissiya page 5 remains blocked pending script and pagination alignment', () => {
  const idrissiya = progress.books.find(book => book.id === 'idrissiya');
  const page5 = idrissiya.pages.find(page => page.page === 5);
  assert.equal(page5.transcriptionStatus, 'needs_revision');
  assert.equal(page5.comparisonStatus, 'not_compared');
  assert.ok(page5.review?.sourceImageGitBlobSha);
  assert.equal(page5.validationEvidence, null);
});
