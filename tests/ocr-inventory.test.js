import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const expected = {
  bourda: { pages: 87, indexed: 85, missing: [78, 87] },
  idrissiya: { pages: 66, indexed: 65, missing: [66] },
  barhout: { pages: 34, indexed: 34, missing: [] }
};

test('OCR inventory preserves unique in-range pages and reports the known gaps', async () => {
  const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));

  for (const [book, spec] of Object.entries(expected)) {
    const entries = index.filter(item => item?.book === book);
    const pageNumbers = entries.map(item => item.page);
    assert.equal(new Set(pageNumbers).size, pageNumbers.length, book + ': duplicate page records');
    assert.ok(pageNumbers.every(page => Number.isInteger(page) && page >= 1 && page <= spec.pages),
      book + ': page outside the source corpus');

    const indexedPages = [...new Set(entries
      .filter(item => typeof item.text === 'string' && item.text.trim().length > 0)
      .map(item => item.page))].sort((a, b) => a - b);
    const missingPages = Array.from({ length: spec.pages }, (_, index) => index + 1)
      .filter(page => !indexedPages.includes(page));

    assert.equal(indexedPages.length, spec.indexed, book + ': indexed-page count changed');
    assert.deepEqual(missingPages, spec.missing, book + ': missing-page inventory changed');
  }
});

test('every scanned corpus page remains packaged and OCR text hashes match the raw text', async () => {
  const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));

  for (const [book, spec] of Object.entries(expected)) {
    for (let page = 1; page <= spec.pages; page += 1) {
      const imagePath = new URL('../assets/' + book + '/' + String(page).padStart(3, '0') + '.jpg', import.meta.url);
      const imageStats = await stat(imagePath);
      assert.ok(imageStats.isFile() && imageStats.size > 0, book + ' page ' + page + ': source scan missing');
    }
  }

  for (const item of index) {
    if (!expected[item?.book] || typeof item.text !== 'string' || !item.textSha256) continue;
    const actual = createHash('sha256').update(item.text, 'utf8').digest('hex');
    assert.equal(actual, item.textSha256, item.book + ' page ' + item.page + ': OCR source text hash mismatch');
  }
});
