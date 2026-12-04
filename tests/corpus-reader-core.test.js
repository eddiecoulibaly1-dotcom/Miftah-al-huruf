import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorpusPageSequence } from '../corpus-reader-core.js';

test('builds a complete one-based page sequence without gaps', () => {
  assert.deepEqual(buildCorpusPageSequence(1), [1]);
  assert.deepEqual(buildCorpusPageSequence(4), [1, 2, 3, 4]);
  assert.deepEqual(buildCorpusPageSequence(87).slice(-3), [85, 86, 87]);
});

test('rejects empty, fractional, negative and excessive page counts', () => {
  for (const value of [0, -1, 1.5, NaN, Infinity, 10001, '87', null]) {
    assert.throws(() => buildCorpusPageSequence(value), RangeError);
  }
});

test('returns a fresh sequence so callers cannot mutate later results', () => {
  const first = buildCorpusPageSequence(3);
  first.pop();
  assert.deepEqual(buildCorpusPageSequence(3), [1, 2, 3]);
});
