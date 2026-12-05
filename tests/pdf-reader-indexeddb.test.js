import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { replaceExactWordRange } from '../pdf-reader-core.js';

globalThis.indexedDB = indexedDB;
const reader = await import('../pdf-reader.js');

beforeEach(async () => {
  await reader.clearDocuments();
});

async function findPage(book, page) {
  return (await reader.listCorpusOCR()).find(record => record.book === book && record.page === page);
}

async function seedImportedPdf(id = 'pdf-correction-history') {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('miftah-pdf-reader', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('documents')) {
        request.result.createObjectStore('documents', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction('documents', 'readwrite');
    tx.objectStore('documents').put({
      id,
      type: 'pdf-document',
      name: 'Test source.pdf',
      fileName: 'test-source.pdf',
      pageCount: 1,
      importStatus: 'complete',
      createdAt: '2026-12-02T17:00:00.000Z',
      pages: [{ page: 1, text: 'OCR source original', source: 'ocr', status: 'ocr', confidence: 86, direction: 'ltr' }]
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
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


test('OCR backup import retains sanitized manual correction history', async () => {
  const history = [{
    text: '  التصحيح السابق  ',
    baseText: 'النص الخام',
    updatedAt: '2026-12-02T17:00:00.000Z',
    action: 'saved'
  }];
  await reader.saveCorpusOCR('idrissiya', 48, {
    text: 'النص الخام',
    correction: 'التصحيح الحالي',
    correctionBaseText: 'النص الخام',
    correctionUpdatedAt: '2026-12-02T17:01:00.000Z',
    correctionHistory: history
  });
  const page = await findPage('idrissiya', 48);
  assert.equal(page.correction, 'التصحيح الحالي');
  assert.equal(page.correctionHistory.length, 1);
  assert.equal(page.correctionHistory[0].text, '  التصحيح السابق  ');
});

test('imported PDF corrections keep the original OCR base across edits and restore exact versions', async () => {
  const id = 'pdf-correction-history';
  await seedImportedPdf(id);
  await reader.savePageText(id, 1, 'Première correction');
  await reader.savePageText(id, 1, 'Deuxième correction');

  let doc = await reader.getDocument(id);
  assert.equal(doc.pages[0].text, 'Deuxième correction');
  assert.equal(doc.pages[0].correctionBaseText, 'OCR source original');
  assert.equal(doc.pages[0].correctionHistory.length, 1);
  assert.equal(doc.pages[0].correctionHistory[0].text, 'Première correction');

  doc = await reader.restorePageCorrectionVersion(id, 1, 0);
  assert.equal(doc.pages[0].text, 'Première correction');
  assert.equal(doc.pages[0].originalText, 'OCR source original');
  assert.equal(doc.pages[0].correctionNeedsReview, false);

  doc = await reader.restorePageSource(id, 1);
  assert.equal(doc.pages[0].text, 'OCR source original');
  assert.equal(doc.pages[0].correction, null);
  assert.equal(doc.pages[0].correctionHistory.at(-1).text, 'Première correction');
});


test('successive single-word corrections persist while the original OCR page and revision history remain intact', async () => {
  const id = 'pdf-word-correction-history';
  await seedImportedPdf(id);
  const original = 'OCR source original';
  const firstStart = original.indexOf('source');
  const first = replaceExactWordRange(original, firstStart, firstStart + 6, 'source', 'texte');
  assert.ok(first);
  await reader.savePageText(id, 1, first.text);

  const second = replaceExactWordRange(first.text, first.start, first.end, 'texte', 'texte-fr');
  assert.ok(second);
  await reader.savePageText(id, 1, second.text);

  let doc = await reader.getDocument(id);
  assert.equal(doc.pages[0].text, 'OCR texte-fr original');
  assert.equal(doc.pages[0].originalText, original);
  assert.equal(doc.pages[0].correctionBaseText, original);
  assert.equal(doc.pages[0].correctionHistory.length, 1);
  assert.equal(doc.pages[0].correctionHistory[0].text, 'OCR texte original');

  doc = await reader.restorePageSource(id, 1);
  assert.equal(doc.pages[0].text, original);
  assert.equal(doc.pages[0].correction, null);
  assert.equal(doc.pages[0].correctionHistory.at(-1).text, 'OCR texte-fr original');
});
