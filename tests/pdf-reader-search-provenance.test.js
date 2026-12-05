import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getPdfPageProvenance } from '../pdf-reader-core.js';
import { searchDocument } from '../pdf-reader.js';

test('PDF search provenance distinguishes native text from weak text layers', () => {
  assert.deepEqual(getPdfPageProvenance({
    source: 'pdf-text', status: 'text', text: 'Texte natif suffisamment long pour cette page.',
    quality: { needsReview: false, flags: [] }
  }), { kind: 'pdf-text', label: 'Texte natif PDF', needsReview: false });
  assert.deepEqual(getPdfPageProvenance({
    source: 'pdf-text', status: 'scanned', text: 'Texte de couche PDF suspect.',
    quality: { needsReview: true, flags: ['couche texte courte'] }
  }), { kind: 'pdf-text', label: 'Couche PDF faible · OCR conseillé', needsReview: true });
});

test('OCR search provenance always requests source review and reports unknown confidence honestly', () => {
  assert.deepEqual(getPdfPageProvenance({ source: 'ocr', status: 'ocr', confidence: 73.4 }), {
    kind: 'ocr', confidence: 73.4, label: 'OCR · 73.4% · à vérifier', needsReview: true
  });
  assert.deepEqual(getPdfPageProvenance({ source: 'ocr', status: 'ocr', confidence: null }), {
    kind: 'ocr', confidence: null, label: 'OCR · confiance inconnue · à vérifier', needsReview: true
  });
});

test('manual correction and extraction failures remain explicit in search provenance', () => {
  assert.deepEqual(getPdfPageProvenance({
    source: 'ocr', correction: 'Correction humaine', correctionNeedsReview: true
  }), { kind: 'manual-correction', label: 'Correction manuelle · base à vérifier', needsReview: true });
  assert.deepEqual(getPdfPageProvenance({ status: 'error', text: 'Texte conservé', extractionError: 'bad pdf' }), {
    kind: 'error', label: 'Extraction en échec · texte conservé', needsReview: true
  });
  assert.deepEqual(getPdfPageProvenance({ source: 'manual', status: 'text', text: 'Transcription' }), {
    kind: 'manual', label: 'Transcription manuelle', needsReview: false
  });
});

test('PDF search results carry provenance metadata and the UI displays it accessibly', async () => {
  const doc = { pages: [
    { page: 1, text: 'الحمد لله', source: 'ocr', status: 'ocr', confidence: 42 },
    { page: 2, text: 'الحمد لله', source: 'pdf-text', status: 'text', quality: { needsReview: false, flags: [] } }
  ] };
  const results = searchDocument(doc, 'الحمد');
  assert.equal(results.length, 2);
  assert.equal(results[0].provenance.label, 'OCR · 42% · à vérifier');
  assert.equal(results[1].provenance.label, 'Texte natif PDF');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /class="search-hit"/);
  assert.match(app, /r\.provenance\?\.label/);
  assert.match(app, /aria-label="Ouvrir page/);
});
