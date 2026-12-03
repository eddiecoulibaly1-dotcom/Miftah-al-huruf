import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildCorpusPageSequence } from '../corpus-reader-core.js';

test('continuous corpus reader includes all 87 Bourdah pages in source order', () => {
  const pages = buildCorpusPageSequence(87);
  assert.equal(pages.length, 87);
  assert.deepEqual(pages.slice(0, 3), [1, 2, 3]);
  assert.deepEqual(pages.slice(-3), [85, 86, 87]);
  assert.equal(new Set(pages).size, 87);
});

test('continuous corpus reader includes all 66 Idrissiyya pages and 34 Barhout pages', () => {
  assert.equal(buildCorpusPageSequence(66).at(-1), 66);
  assert.equal(buildCorpusPageSequence(34).at(-1), 34);
});

test('invalid page counts are rejected instead of silently truncating a source', () => {
  for (const count of [0, -1, 1.5, NaN, 10001]) {
    assert.throws(() => buildCorpusPageSequence(count), RangeError);
  }
});

test('single-page OCR reader exposes a clear action to return to continuous scrolling', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /Lecture d’une seule page/);
  assert.match(app, /Afficher les '\+b\.pages\+' pages en continu/);
  assert.match(app, /Voir toutes les pages \('\+b\.pages\+'\)/);
  assert.match(app, /state\.readerContinuous=true;state\.corpusScrollPending=true;render\(\)/);
});
