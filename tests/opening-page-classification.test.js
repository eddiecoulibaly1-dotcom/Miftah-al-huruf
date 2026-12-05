import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const progress = JSON.parse(
  await readFile(new URL('../data/transcription-progress.json', import.meta.url), 'utf8')
);

const page = (bookId, number) => progress.books
  .find(book => book.id === bookId)?.pages.find(item => item.page === number);

test('Opening pages distinguish front matter from actual literary content', () => {
  for (const [book, number] of [['bourda', 2], ['bourda', 3], ['idrissiya', 2], ['idrissiya', 3]]) {
    const item = page(book, number);
    assert.equal(item.pageType, 'front_matter', `${book} page ${number}`);
    assert.equal(item.transcriptionStatus, 'unverified');
    assert.equal(item.comparisonStatus, 'not_compared');
    assert.equal(item.validationEvidence ?? null, null);
    assert.ok(item.sourceImageGitBlobSha);
    assert.ok(item.reviewDocument);
  }
});

test('First content pages are classified without being falsely marked as transcribed', () => {
  for (const [book, number, expectedType] of [
    ['bourda', 4, 'poetry'],
    ['idrissiya', 4, 'prose']
  ]) {
    const item = page(book, number);
    assert.equal(item.pageType, expectedType);
    assert.equal(item.transcriptionStatus, 'unverified');
    assert.equal(item.comparisonStatus, 'not_compared');
    assert.equal(item.validationEvidence ?? null, null);
    assert.ok(item.sourceImageGitBlobSha);
    assert.ok(item.reviewDocument);
  }
});

test('Barhout pages 9 and 10 record source pairs without claiming word-level comparison', () => {
  const item = page('barhout', 9);
  assert.equal(item.transcriptionStatus, 'in_progress');
  assert.equal(item.comparisonStatus, 'not_compared');
  assert.equal(item.validationEvidence ?? null, null);
  assert.ok(item.sourceImageGitBlobSha);
  assert.ok(item.highResolutionImageGitBlobSha);
  assert.equal(item.reviewDocument, 'docs/reviews/barhout-page-009-review.md');

  const next = page('barhout', 10);
  assert.equal(next.transcriptionStatus, 'in_progress');
  assert.equal(next.comparisonStatus, 'not_compared');
  assert.equal(next.validationEvidence ?? null, null);
  assert.ok(next.sourceImageGitBlobSha);
  assert.ok(next.highResolutionImageGitBlobSha);
  assert.equal(next.reviewDocument, 'docs/reviews/barhout-page-010-review.md');
});
