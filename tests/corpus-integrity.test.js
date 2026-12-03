import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const loadCorpus = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const hasArabic = (value) => /[\u0600-\u06FF]/u.test(value);

test('three-qasidas corpus keeps its three ordered, non-empty Arabic sections', async () => {
  const corpus = await loadCorpus('../data/three-qasidas-manual-transcription.json');
  assert.equal(corpus.book, 'qasidas');
  assert.equal(corpus.pageCount, 3);
  assert.equal(corpus.pages.length, 3);
  const labels = corpus.pages.map(page => page.sourceLabel);
  assert.match(labels[0], /البردة/u);
  assert.match(labels[1], /المدرية/u);
  assert.match(labels[2], /المحمدية/u);
  for (const [index, page] of corpus.pages.entries()) {
    assert.equal(page.page, index + 1, 'section order must remain stable');
    assert.ok(typeof page.text === 'string' && page.text.trim().length > 0);
    assert.ok(hasArabic(page.text), 'each qasida section must retain Arabic text');
  }
  assert.match(corpus.provenance || '', /utilisateur|transcription|source/i);
});

test('Sirr Idrissiya corpus retains all 66 ordered pages with source text', async () => {
  const corpus = await loadCorpus('../data/idrissiya-manual-transcription.json');
  assert.equal(corpus.book, 'idrissiya');
  assert.equal(corpus.pageCount, 66);
  assert.equal(corpus.pages.length, 66);
  for (const [index, page] of corpus.pages.entries()) {
    assert.equal(page.page, index + 1);
    assert.ok(typeof page.text === 'string' && page.text.trim().length > 0, 'page ' + (index + 1));
  }
});

test('Djaldjaloutiya corpus retains its supplied Arabic transcription', async () => {
  const corpus = await loadCorpus('../data/djaldjaloutiya-manual-transcription.json');
  assert.equal(corpus.book, 'djaldjaloutiya');
  assert.equal(corpus.pageCount, 1);
  assert.equal(corpus.pages.length, 1);
  assert.equal(corpus.pages[0].page, 1);
  assert.ok(hasArabic(corpus.pages[0].text));
  assert.match(corpus.provenance || '', /utilisateur|transcription|source/i);
});
