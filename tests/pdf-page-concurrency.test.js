import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSerialTaskQueue, mergePdfPageCheckpoint } from '../pdf-reader-core.js';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');

test('a stale text extraction checkpoint cannot overwrite a concurrent manual correction', () => {
  const current = {
    page: 3, text: 'Transcription validée', source: 'manual', status: 'text',
    correction: 'Transcription validée', correctionBaseText: 'Ancien OCR'
  };
  const stale = { page: 3, text: 'Texte natif ancien', source: 'pdf-text', status: 'text' };
  assert.deepEqual(mergePdfPageCheckpoint(current, stale), current);
});

test('a fresh OCR result refreshes raw text but preserves a concurrent correction for review', () => {
  const current = {
    page: 4, text: 'Ancien OCR', source: 'manual', status: 'text',
    correction: 'Correction humaine', correctionBaseText: 'Ancien OCR',
    correctionUpdatedAt: '2026-12-01T12:00:00.000Z'
  };
  const fresh = {
    page: 4, text: 'Nouvel OCR', source: 'ocr', status: 'ocr', confidence: 72,
    direction: 'rtl', quality: { needsReview: true }, uncertainWords: []
  };
  const merged = mergePdfPageCheckpoint(current, fresh);
  assert.equal(merged.text, 'Nouvel OCR');
  assert.equal(merged.correction, 'Correction humaine');
  assert.equal(merged.correctionBaseText, 'Ancien OCR');
  assert.equal(merged.correctionNeedsReview, true);
  assert.equal(merged.correctionUpdatedAt, current.correctionUpdatedAt);
});

test('a stale extraction error cannot replace a page that already has usable text', () => {
  const current = { page: 5, text: 'Texte déjà extrait', source: 'pdf-text', status: 'text' };
  const staleError = { page: 5, text: '', source: 'none', status: 'error', extractionError: 'temporary failure' };
  assert.deepEqual(mergePdfPageCheckpoint(current, staleError), current);
});

test('an extraction retry replaces an earlier failed page with the new source result', () => {
  const current = { page: 6, text: '', source: 'none', status: 'error', extractionError: 'previous failure' };
  const retry = { page: 6, text: 'Nouvelle extraction', source: 'pdf-text', status: 'text' };
  assert.deepEqual(mergePdfPageCheckpoint(current, retry), retry);
});

test('page mutations use a single IndexedDB read/write transaction and update only the target page', () => {
  assert.match(reader, /async function updatePdfDocumentAtomically\(id, update\)/);
  assert.match(reader, /db\.transaction\(STORE, 'readwrite'\)/);
  assert.match(reader, /const request = store\.get\(id\)/);
  assert.match(reader, /async function updatePdfPageAtomically\(id, pageNo, updatePage/);
  for (const name of ['extractPdfTextPages', 'ocrPage', 'savePageText', 'restorePageSource', 'savePageOCRFailure']) {
    const start = reader.indexOf(name === 'extractPdfTextPages' ? 'async function ' + name : 'export async function ' + name);
    assert.ok(start >= 0, name + ' exists');
    const next = reader.indexOf('\nexport async function ', start + 10);
    const section = reader.slice(start, next > start ? next : reader.length);
    assert.match(section, /updatePdfPageAtomically\(/, name + ' uses the atomic page writer');
  }
});

test('atomic page updates do not return legacy PDF binary bytes into UI state', () => {
  assert.match(reader, /releasePdfBytes\(updated\);\s*return updated;/);
});

test('corpus OCR, correction, clear and failure writes share one latest-record transaction', () => {
  const helperStart = reader.indexOf('async function updateCorpusOCRAtomically(');
  const helperEnd = reader.indexOf('async function updatePdfDocumentAtomically(', helperStart);
  assert.ok(helperStart >= 0, 'atomic corpus writer exists');
  assert.ok(helperEnd > helperStart, 'atomic corpus writer is bounded');
  const helper = reader.slice(helperStart, helperEnd);
  assert.ok(helper.includes("db.transaction(STORE, 'readwrite')"));
  assert.ok(helper.includes('store.get(id)'));
  assert.ok(helper.includes('store.put(updated)'));
  assert.ok(helper.includes('request.onsuccess'));
  assert.ok(helper.includes('createIfMissing = true'));

  for (const name of ['saveCorpusOCR', 'saveCorpusCorrection', 'clearCorpusCorrection', 'saveCorpusOCRFailure']) {
    const start = reader.indexOf('export async function ' + name + '(');
    assert.ok(start >= 0, name + ' exists');
    const next = reader.indexOf('\nexport async function ', start + 10);
    const section = reader.slice(start, next > start ? next : reader.length);
    assert.ok(section.includes('updateCorpusOCRAtomically('), name + ' uses the atomic corpus writer');
    assert.equal(section.includes('await getDocument('), false, name + ' does not use a stale read-before-write');
    assert.equal(section.includes('await putDoc('), false, name + ' does not use a separate write transaction');
  }
});


test('the shared OCR queue reports a waiting position before the task starts', async () => {
  const enqueue = createSerialTaskQueue();
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const events = [];
  const first = enqueue(async () => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
    return 'first';
  });
  const second = enqueue(async () => {
    events.push('second:start');
    return 'second';
  }, {
    onQueued: ({ position }) => events.push('second:queued:' + position),
    onStart: ({ position }) => events.push('second:started:' + position)
  });
  await Promise.resolve();
  assert.deepEqual(events, ['second:queued:2', 'first:start']);
  releaseFirst();
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second']);
  assert.deepEqual(events, [
    'second:queued:2',
    'first:start',
    'first:end',
    'second:started:1',
    'second:start'
  ]);
});

test('queue lifecycle callback failures cannot interrupt OCR tasks or later queued work', async () => {
  const enqueue = createSerialTaskQueue();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = enqueue(async () => {
    await gate;
    return 'first';
  });
  const second = enqueue(async () => 'second', {
    onQueued: () => { throw new Error('progress view unavailable'); },
    onStart: async () => { throw new Error('start view unavailable'); }
  });
  release();
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second']);
});

test('waiting OCR tasks receive updated queue positions as earlier tasks start', async () => {
  const enqueue = createSerialTaskQueue();
  let releaseFirst;
  let releaseSecond;
  let resolveSecondStarted;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const secondGate = new Promise(resolve => { releaseSecond = resolve; });
  const secondStarted = new Promise(resolve => { resolveSecondStarted = resolve; });
  const events = [];
  const first = enqueue(async () => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
  });
  const second = enqueue(async () => {
    events.push('second:start');
    resolveSecondStarted();
    await secondGate;
  }, {
    onQueued: ({ position }) => events.push('second:queued:' + position),
    onStart: ({ position }) => events.push('second:started:' + position)
  });
  const third = enqueue(async () => {
    events.push('third:start');
  }, {
    onQueued: ({ position }) => events.push('third:queued:' + position),
    onPositionChange: ({ position }) => events.push('third:position:' + position),
    onStart: ({ position }) => events.push('third:started:' + position)
  });
  await Promise.resolve();
  assert.deepEqual(events, ['second:queued:2', 'third:queued:3', 'first:start']);
  releaseFirst();
  await secondStarted;
  assert.deepEqual(events.slice(3), [
    'first:end',
    'second:started:1',
    'third:position:2',
    'second:start'
  ]);
  releaseSecond();
  await Promise.all([first, second, third]);
  assert.deepEqual(events.slice(-2), ['third:started:1', 'third:start']);
});

test('async queue lifecycle callback rejections are consumed without blocking later tasks', async () => {
  const enqueue = createSerialTaskQueue();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = enqueue(async () => {
    await gate;
    return 'first';
  });
  const second = enqueue(async () => 'second', {
    onQueued: async () => { throw new Error('async queue progress unavailable'); },
    onStart: async () => { throw new Error('async queue start unavailable'); }
  });
  release();
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second']);
});
