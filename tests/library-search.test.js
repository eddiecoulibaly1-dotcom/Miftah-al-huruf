import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLookup, searchCorpusPages } from '../library-search.js';

const pages = [
  { book: 'bourda', page: 4, text: 'بسم الله الرحمن الرحيم\nالحمد لله رب العالمين\nيا رسول الله' },
  { book: 'idrissiya', page: 8, text: 'هذا نص عربي طويل\nإِنَّ اللهَ غفور رحيم\nنص آخر' },
  { book: 'barhout', page: 3, text: 'Birinci satır\nİkinci satır dua' }
];

test('phrase search requires a contiguous phrase on the same OCR line', () => {
  const hits = searchCorpusPages(pages, 'الحمد لله', 'phrase');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].book, 'bourda');
  assert.equal(hits[0].lineIndex, 1);
});

test('word search finds all query terms on a line without requiring adjacency', () => {
  const hits = searchCorpusPages(pages, 'الله الرحيم', 'words');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].book, 'bourda', 'the source line contains both exact terms; the Idrīsiyya line has رحيم without the query article ال');
});

test('Arabic lookup ignores harakat and alef variants but preserves source text', () => {
  const source = 'إِنَّ اللهَ غفور رحيم';
  assert.equal(normalizeLookup('ان الله'), 'ان الله');
  const hits = searchCorpusPages([{ book: 'idrissiya', page: 2, text: source }], 'ان الله', 'words');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].text, source);
});

test('Latin/Turkish OCR text is searchable without Arabic-only assumptions', () => {
  const hits = searchCorpusPages(pages, 'İkinci satır', 'phrase');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].book, 'barhout');
  assert.equal(hits[0].direction, 'ltr');
});

test('a phrase spanning OCR line breaks remains discoverable at page level', () => {
  const hits = searchCorpusPages([{ book: 'bourda', page: 1, text: 'عبارة طويلة\nفي سطر آخر' }], 'عبارة طويلة في سطر آخر', 'phrase');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].lineIndex, -1);
  assert.equal(hits[0].matchMode, 'phrase-page');
});

test('empty and whitespace-only searches return no results', () => {
  assert.deepEqual(searchCorpusPages(pages, '   ', 'phrase'), []);
});
