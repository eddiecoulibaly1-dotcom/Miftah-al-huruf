import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const progress = JSON.parse(
  await readFile(new URL('../data/transcription-progress.json', import.meta.url), 'utf8')
);

test('The three-book register inventories every expected source image exactly once', () => {
  const expected = [
    { id: 'bourda', count: 87, prefix: 'assets/bourda/' },
    { id: 'idrissiya', count: 66, prefix: 'assets/idrissiya/' },
    { id: 'barhout', count: 34, prefix: 'assets/barhout/' }
  ];

  assert.equal(progress.books.length, 3);
  const allPaths = [];

  for (const spec of expected) {
    const book = progress.books.find(entry => entry.id === spec.id);
    assert.ok(book, `Missing book register: ${spec.id}`);
    assert.equal(book.imageCount, spec.count);
    assert.equal(book.pages.length, spec.count);

    const pageNumbers = book.pages.map(page => page.page);
    assert.deepEqual(pageNumbers, Array.from({ length: spec.count }, (_, i) => i + 1));

    for (const page of book.pages) {
      assert.equal(page.image, `${spec.prefix}${String(page.page).padStart(3, '0')}.jpg`);
      allPaths.push(page.image);
    }
  }

  assert.equal(new Set(allPaths).size, 187, 'Every source image path must be unique');
  assert.equal(progress.summary.sourceImages, 187);
});

test('The aggregate validation counter agrees with page-level evidence', () => {
  const validated = progress.books.flatMap(book => book.pages)
    .filter(page => page.transcriptionStatus === 'validated');

  assert.equal(progress.summary.pagesVisuallyValidated, validated.length);
  for (const page of validated) {
    assert.equal(page.comparisonStatus, 'compared');
    assert.ok(page.validationEvidence);
  }
});

test('The first scanned image of each volume is classified as a cover, not a validated poem page', () => {
  for (const id of ['bourda', 'idrissiya', 'barhout']) {
    const book = progress.books.find(entry => entry.id === id);
    const first = book.pages.find(page => page.page === 1);
    assert.equal(first.pageType, 'cover', `Page 1 of ${id} must be classified as a cover`);
    assert.notEqual(first.transcriptionStatus, 'validated');
    assert.notEqual(first.comparisonStatus, 'compared');
    assert.equal(first.validationEvidence ?? null, null);
    assert.ok(first.coverReview?.sourceImageGitBlobSha);
  }
});
