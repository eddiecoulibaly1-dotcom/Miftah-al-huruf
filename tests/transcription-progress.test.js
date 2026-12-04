import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const register = JSON.parse(fs.readFileSync(new URL('../data/transcription-progress.json', import.meta.url), 'utf8'));
test('registre couvre les trois ouvrages et toutes les images sources', () => {
  assert.deepEqual(register.books.map(b => b.id), ['bourda', 'idrissiya', 'barhout']);
  assert.equal(register.books.reduce((n, b) => n + b.pages.length, 0), 187);
  for (const book of register.books) {
    assert.equal(book.pages.length, book.imageCount, book.id);
    for (const page of book.pages) {
      assert.ok(page.image.endsWith('.jpg'));
      assert.equal(page.validationEvidence, null);
      assert.notEqual(page.comparisonStatus, 'validated');
    }
  }
});
test('aucune page ne peut être annoncée validée sans preuve', () => {
  assert.equal(register.summary.pagesVisuallyValidated, 0);
  for (const book of register.books) for (const page of book.pages) {
    if (page.comparisonStatus === 'validated') assert.ok(page.validationEvidence, book.id + ' page ' + page.page);
  }
});
