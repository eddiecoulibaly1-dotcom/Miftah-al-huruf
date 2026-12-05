import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const register = JSON.parse(fs.readFileSync(
  new URL('../data/transcription-progress.json', import.meta.url), 'utf8'
));

test('registre couvre les trois ouvrages et toutes les images sources', () => {
  assert.deepEqual(register.books.map(b => b.id), ['bourda', 'idrissiya', 'barhout']);
  assert.equal(register.books.reduce((n, b) => n + b.pages.length, 0), 187);
  for (const book of register.books) {
    assert.equal(book.pages.length, book.imageCount, book.id);
    for (const page of book.pages) {
      assert.ok(page.image.endsWith('.jpg'));
      assert.notEqual(page.comparisonStatus, 'validated');
      if (page.transcriptionStatus === 'unverified') {
        assert.equal(page.validationEvidence, null);
      }
    }
  }
});

test('aucune page ne peut être annoncée validée sans preuve', () => {
  assert.equal(register.summary.pagesVisuallyValidated, 0);
  for (const book of register.books) for (const page of book.pages) {
    if (page.transcriptionStatus === 'validated') {
      assert.equal(page.comparisonStatus, 'compared');
      assert.ok(page.validationEvidence, book.id + ' page ' + page.page);
    }
  }
});

test('Sirr Idrissiya page 5 remains blocked without claiming a completed comparison', () => {
  const page = register.books.find(b => b.id === 'idrissiya').pages.find(p => p.page === 5);
  assert.equal(page.transcriptionStatus, 'needs_revision');
  assert.equal(page.comparisonStatus, 'not_compared');
  assert.equal(page.validationEvidence, null);
  assert.equal(page.reviewNote.validation, 'not_validated');
  assert.match(page.reviewNote.sourceImageBlobSha, /^[a-f0-9]{40}$/);
  assert.match(page.reviewNote.visualInspectionUpdate.finding, /448×672/);
});
