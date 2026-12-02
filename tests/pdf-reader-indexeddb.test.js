import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';

globalThis.indexedDB = indexedDB;
const reader = await import('../pdf-reader.js');

beforeEach(async () => {
  await reader.clearDocuments();
});

async function findPage(book, page) {
  return (await reader.listCorpusOCR()).find(record => record.book === book && record.page === page);
}

test('simultaneous OCR and manual correction writes preserve both without stale overwrites', async () => {
  await reader.saveCorpusOCR('idrissiya', 41, { text: 'النص الأصلي', confidence: 82 });
  const correction = 'النص المصحح يدويا';

  await Promise.all([
    reader.saveCorpusCorrection('idrissiya', 41, correction, 'النص الأصلي'),
    reader.saveCorpusOCR('idrissiya', 41, { text: 'النص الأحدث', confidence: 79 })
  ]);

  const page = await findPage('idrissiya', 41);
  assert.equal(page.text, 'النص الأحدث');
  assert.equal(page.correction, correction);
  assert.ok(
    page.correctionBaseText === 'النص الأصلي' || page.correctionBaseText === 'النص الأحدث',
    'the correction base must be one of the committed source versions'
  );
  assert.equal(page.correctionNeedsReview, page.correctionBaseText !== page.text);
  assert.ok(page.correctionUpdatedAt);
});

test('a concurrent OCR failure never clears the source text or a manual correction', async () => {
  await reader.saveCorpusOCR('idrissiya', 42, { text: 'نص المصدر المحفوظ', confidence: 88 });
  const correction = 'تصحيح يدوي محفوظ';

  await Promise.all([
    reader.saveCorpusCorrection('idrissiya', 42, correction),
    reader.saveCorpusOCRFailure('idrissiya', 42, new Error('Moteur OCR temporairement indisponible'))
  ]);

  const page = await findPage('idrissiya', 42);
  assert.equal(page.text, 'نص المصدر المحفوظ');
  assert.equal(page.correction, correction);
  assert.equal(page.correctionBaseText, 'نص المصدر المحفوظ');
  assert.equal(page.correctionNeedsReview, false);
  assert.equal(page.ocrError, 'Moteur OCR temporairement indisponible');
});

test('concurrent writes to separate corpus pages both survive', async () => {
  await Promise.all([
    reader.saveCorpusOCR('idrissiya', 43, { text: 'النص في الصفحة 43', confidence: 80 }),
    reader.saveCorpusOCR('idrissiya', 44, { text: 'النص في الصفحة 44', confidence: 81 })
  ]);

  const records = await reader.listCorpusOCR();
  assert.equal(records.find(record => record.page === 43)?.text, 'النص في الصفحة 43');
  assert.equal(records.find(record => record.page === 44)?.text, 'النص في الصفحة 44');
});

test('clearing a missing correction does not create an empty corpus record', async () => {
  await reader.clearCorpusCorrection('idrissiya', 66);
  assert.deepEqual(await reader.listCorpusOCR(), []);
});

test('invalid corpus page targets are rejected before IndexedDB writes', async () => {
  await assert.rejects(
    reader.saveCorpusOCR('idrissiya', 999, { text: 'hors limites' }),
    /Page OCR hors corpus autorisé/
  );
  assert.deepEqual(await reader.listCorpusOCR(), []);
});


test('manual correction revisions are retained and an earlier version can be restored', async () => {
  await reader.saveCorpusOCR('idrissiya', 45, { text: 'النص الأصلي غير المعدل', confidence: 83 });
  await reader.saveCorpusCorrection('idrissiya', 45, 'التصحيح الأول');
  await reader.saveCorpusCorrection('idrissiya', 45, 'التصحيح الثاني');

  let page = await findPage('idrissiya', 45);
  assert.equal(page.text, 'النص الأصلي غير المعدل', 'the raw OCR source remains unchanged');
  assert.equal(page.correction, 'التصحيح الثاني');
  assert.equal(page.correctionHistory.length, 1);
  assert.equal(page.correctionHistory[0].text, 'التصحيح الأول');

  await reader.restoreCorpusCorrectionVersion('idrissiya', 45, 0);
  page = await findPage('idrissiya', 45);
  assert.equal(page.text, 'النص الأصلي غير المعدل');
  assert.equal(page.correction, 'التصحيح الأول');
  assert.equal(page.correctionHistory.at(-1).text, 'التصحيح الثاني');
  assert.equal(page.correctionNeedsReview, false);
});

test('clearing a manual correction archives it without deleting OCR source or history', async () => {
  await reader.saveCorpusOCR('idrissiya', 46, { text: 'النص الخام', confidence: 80 });
  await reader.saveCorpusCorrection('idrissiya', 46, 'تصحيح محفوظ');
  const cleared = await reader.clearCorpusCorrection('idrissiya', 46);
  assert.equal(cleared.text, 'النص الخام');
  assert.equal(cleared.correction, null);
  assert.equal(cleared.correctionHistory.length, 1);
  assert.equal(cleared.correctionHistory[0].text, 'تصحيح محفوظ');
  assert.equal(cleared.correctionHistory[0].action, 'cleared');
});

test('restoring an unknown correction revision fails without changing the record', async () => {
  await reader.saveCorpusOCR('idrissiya', 47, { text: 'نص المصدر', confidence: 75 });
  await reader.saveCorpusCorrection('idrissiya', 47, 'تصحيح واحد');
  await assert.rejects(reader.restoreCorpusCorrectionVersion('idrissiya', 47, 99), /Version de correction introuvable/);
  const page = await findPage('idrissiya', 47);
  assert.equal(page.correction, 'تصحيح واحد');
  assert.equal(page.text, 'نص المصدر');
});
