import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));
const expected = { bourda: 87, idrissiya: 66, barhout: 34 };

test('OCR index covers every source page exactly once and preserves page order', () => {
  for (const [book, pageCount] of Object.entries(expected)) {
    const pages = index.filter(entry => entry.book === book).sort((a, b) => a.page - b.page);
    assert.equal(pages.length, pageCount, book + ' page count');
    assert.deepEqual(pages.map(entry => entry.page), Array.from({ length: pageCount }, (_, i) => i + 1),
      book + ' must have one ordered index record per source page');
  }
  assert.equal(index.length, Object.values(expected).reduce((sum, count) => sum + count, 0));
});

test('OCR coverage gaps are explicit and never silently represented as recognized text', () => {
  const gaps = Object.fromEntries(Object.keys(expected).map(book => [
    book,
    index.filter(entry => entry.book === book && !(typeof entry.text === 'string' && entry.text.trim())).map(entry => entry.page)
  ]));
  assert.deepEqual(gaps, { bourda: [78, 87], idrissiya: [66], barhout: [] });
  for (const entry of index) {
    if (typeof entry.text !== 'string' || !entry.text.trim()) {
      assert.ok(entry.extraction === 'image-only' || entry.status === 'scanned' || entry.source === 'image-only',
        'empty page must remain visibly classified as untranscribed: ' + entry.book + '/' + entry.page);
    }
  }
});

test('native PDF text-layer records remain distinguishable from OCR and manual transcription', () => {
  const barhout = index.filter(entry => entry.book === 'barhout');
  assert.equal(barhout.filter(entry => entry.extraction === 'pdf-text-layer').length, 33);
  assert.equal(barhout.find(entry => entry.page === 1)?.extraction, 'manual-cover-transcription');
  assert.ok(barhout.slice(1).every(entry => typeof entry.text === 'string' && entry.text.trim()));
});
