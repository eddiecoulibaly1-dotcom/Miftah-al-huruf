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
    assert.doesNotMatch(entry.text, /[\\u0600-\\u06FF]/u);
  }
  assert.match(app, /const arabicEntries=textEntries\.filter\(item=>item\.language==='ara'&&item\.direction==='rtl'/);
  assert.match(app, /const translatedEntries=textEntries\.filter\(item=>item\.language==='tr-Latn'\|\|item\.extraction==='pdf-text-layer'\)/);
  assert.match(app, /pages de traduction séparée/);
});
