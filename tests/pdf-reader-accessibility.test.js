import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

test('PDF and OCR status messages announce progress politely', () => {
  for (const id of ['ocrPrepareProgress', 'corpusOcrProgress', 'pdfImportStatus', 'pdfOcrProgress']) {
    const markup = [...app.matchAll(new RegExp('<p id="' + id + '"[^>]*>', 'g'))];
    assert.ok(markup.length > 0, 'status element ' + id + ' exists');
    for (const element of markup) {
      assert.match(element[0], /role="status"/, id + ' has status role');
      assert.match(element[0], /aria-live="polite"/, id + ' announces updates politely');
      assert.match(element[0], /aria-atomic="true"/, id + ' announces complete status message');
    }
  }
});

test('all OCR and PDF progress bars have accessible localized labels', () => {
  const expected = {
    ocrPrepareBar: 'Préparation du moteur OCR et des modèles hors connexion',
    corpusOcrBar: 'Progression OCR de la page du livre',
    pdfImportBar: 'Progression de l’import et extraction des pages PDF',
    pdfOcrBar: 'Progression OCR de la page ou du lot PDF'
  };
  for (const [id, label] of Object.entries(expected)) {
    const markup = [...app.matchAll(new RegExp('<progress id="' + id + '"[^>]*>', 'g'))];
    assert.ok(markup.length > 0, 'progress bar ' + id + ' exists');
    for (const element of markup) {
      assert.ok(element[0].includes('aria-label="' + label + '"'), id + ' has an accessible label');
      assert.match(element[0], /max="100"/, id + ' retains a 0-100 scale');
    }
  }
});
test('legacy indexed transcriptions expose provenance-unknown warning and review label',()=>{
  assert.match(app,/meta\?\.extraction==='legacy-indexed-text'\?'Transcription historique · provenance inconnue'/);
  assert.match(app,/meta\?\.extraction==='legacy-indexed-text'\?'Transcription historique non documentée'/);
  assert.match(app,/Transcription historique sans provenance technique ni score de confiance : comparez intégralement à l’image originale/);
  assert.match(app,/Transcription historique conservée sans modification; moteur, méthode et confiance inconnus/);
  assert.match(app,/meta\?\.extraction==='legacy-indexed-text'/);
});

test('OCR pages with missing confidence visibly require source comparison in both readers',()=>{
  assert.match(app,/confiance indisponible · à vérifier/);
  assert.match(app,/Score de confiance indisponible : vérification manuelle requise/);
  assert.match(app,/Confiance OCR indisponible : comparez la transcription à l’image originale/);
  assert.match(app,/txt&&isOCRSource&&confidence==null/);
  assert.match(app,/p\.quality\?\.flags\?\.length/);
});

test('PDF search previews use detected text direction and controls have accessible labels',()=>{
  assert.ok(app.includes('aria-label="Rechercher dans le texte du PDF"'));
  assert.ok(app.includes('aria-label="Correction manuelle de la page courante"'));
  assert.ok(app.includes('role="document" aria-label="Transcription de la page '));
  assert.ok(app.includes("r.direction==='rtl'?'rtl':r.direction==='ltr'?'ltr':'auto'"));
});

test('batch PDF OCR uses a stable document snapshot, ordered targets and empty-result warnings',()=>{
  const start=app.indexOf('async function runAllPdfOCR()');
  const end=app.indexOf('async function saveImportedPdfCorrection()',start);
  assert.ok(start>=0&&end>start);
  const batch=app.slice(start,end);
  assert.match(batch,/const initialPages = Array\.isArray\(state\.pdfDocMeta\.pages\)/);
  assert.match(batch,/mod\.getPdfOCRBatchTargets\(initialPages\)/);
  assert.match(batch,/const failures = \[\]/);
  assert.match(batch,/const emptyResults = \[\]/);
  assert.match(batch,/if \(!String\(page\?\.text \|\| ''\)\.trim\(\)\) emptyResults\.push\(pageNo\)/);
  assert.match(batch,/mod\.ocrPage\(docId, pageNo/);
  assert.match(batch,/ne seront pas relancées automatiquement/);
  assert.match(app,/OCR pages à traiter/);
});


test('PDF page navigation and text-size icon controls have explicit accessible names', () => {
  assert.ok(app.includes('aria-label="Page précédente"'));
  assert.ok(app.includes('aria-label="Page suivante"'));
  assert.ok(app.includes('aria-live="polite" aria-atomic="true" aria-label="Page courante '));
  assert.equal((app.match(/aria-label="Réduire la taille du texte"/g) || []).length, 2);
  assert.equal((app.match(/aria-label="Augmenter la taille du texte"/g) || []).length, 2);
});


test('unsupported oversized PDFs explain the limit and do not offer endless resume actions',()=>{
  assert.ok(app.includes("unsupported:e.code==='page-limit'||e.code==='invalid-page-count'"));
  assert.ok(app.includes("p.documentId&&!p.unsupported"));
  assert.ok(app.includes("d.importStatus==='unsupported'"));
  assert.ok(app.includes("doc.importStatus==='unsupported'"));
});


test('OCR overlay maps repeated tokens to distinct text occurrences and scrolls to the selected match', () => {
  assert.match(app, /const occurrenceByToken = new Map\(\)/);
  assert.match(app, /openOcrWordInText\(word\.text, occurrenceIndex, wordIndex\)/);
  assert.match(app, /function openOcrWordInText\(wordText, occurrenceIndex = 0, geometryIndex = null\)/);
  assert.match(app, /findExactOCRTokenRange\(source,selectedWord,selectedOccurrence\)/);
  assert.match(app, /function scrollToSelectedOcrMatch\(/);
  assert.match(app, /match\.scrollIntoView\(\{block:'center',behavior:'smooth'\}\)/);
  assert.match(app, /id="pdfSelectedOcrMatch"/);
  assert.match(app, /id="pdfSelectedOcrStatus"/);
  assert.match(app, /Aucune correspondance littérale dans le texte affiché/);
  assert.match(app, /pdfSelectedOcrOccurrence=0/);
});


test('PDF reader re-exports the exact OCR lookup used by the application after startup', async () => {
  const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
  assert.match(reader, /findExactOCRTokenRange.*from '\.\/pdf-reader-core\.js'/);
  assert.match(reader, /export \{[^}]*findExactOCRTokenRange[^}]*\}/);
  assert.match(app, /state\.findExactOCRTokenRange=mod\.findExactOCRTokenRange/);
});
