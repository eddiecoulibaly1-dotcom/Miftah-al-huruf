import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));
const expectedPages = { bourda: 87, idrissiya: 66, barhout: 34 };
const expectedTextPages = { bourda: 85, idrissiya: 51, barhout: 33 };

test('OCR corpus inventory is complete and page records are unique', () => {
  assert.equal(index.length, 187);
  for (const [book, pageCount] of Object.entries(expectedPages)) {
    const entries = index.filter(entry => entry.book === book);
    assert.equal(entries.length, pageCount, book);
    assert.deepEqual(entries.map(entry => entry.page).sort((a, b) => a - b), Array.from({ length: pageCount }, (_, i) => i + 1), book);
    assert.equal(entries.filter(entry => String(entry.text || '').trim()).length, expectedTextPages[book], book);
  }
  const keys = index.map(entry => `${entry.book}:${entry.page}`);
  assert.equal(new Set(keys).size, keys.length, 'book/page key duplicate');
});

test('Idrissiyya page 52 candidate has source, RTL, and review metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 52);
  assert.ok(entry);
  assert.ok(entry.text.length > 1000);
  assert.ok(entry.text.includes('خاصية هذا الاسم الشريف'));
  assert.ok(entry.text.includes('الاسم الثانى والثلاثون'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.quality.needsReview, true);
  assert.equal(entry.confidence, 82.9);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 242);
  assert.equal(entry.quality.lowConfidence55, 25);
  assert.equal(entry.quality.lowConfidence40, 13);
  assert.equal(entry.uncertainWords.length, 25);
  assert.ok(entry.source.includes('assets/idrissiya/052.jpg'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.equal(entry.sourceImageSha256, '2e1f29e404c29404da9318c1326e075a7f919b4b47b45baf4f9436895371d7f8');
  assert.equal(entry.ocrTextSha256, '63b243ed003943154d65108280e3cdcd1c748ea909ed754509827f9a682653a7');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 52 OCR confidence counts agree with stored uncertainty markers', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 52);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 25);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 13);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('unprocessed neighboring page 53 remains blank instead of receiving guessed text', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 53);
  assert.ok(entry);
  assert.equal(entry.text, '');
});
