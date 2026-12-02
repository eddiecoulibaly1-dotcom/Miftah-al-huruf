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

test('batch PDF OCR uses resumable ordered targets and explains empty OCR results',()=>{
  assert.match(app,/mod\.getPdfOCRBatchTargets\(state\.pdfDocMeta\.pages\)/);
  assert.match(app,/const failures=\[\],emptyResults=\[\]/);
  assert.match(app,/if\(!String\(p\?\.text\|\|''\)\.trim\(\)\)emptyResults\.push\(pageNo\)/);
  assert.match(app,/ne seront pas relancées automatiquement/);
  assert.match(app,/OCR pages à traiter/);
});


test('PDF page navigation and text-size icon controls have explicit accessible names', () => {
  assert.ok(app.includes('aria-label="Page précédente"'));
  assert.ok(app.includes('aria-label="Page suivante"'));
  assert.ok(app.includes('aria-live="polite" aria-atomic="true" aria-label="Page courante '));
  assert.equal((app.match(/aria-label="Réduire la taille du texte"/g) || []).length, 2);
  assert.equal((app.match(/aria-label="Augmenter la taille du texte"/g) || []).length, 2);
});
