import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

test('PDF and OCR status messages announce progress politely', () => {
  for (const id of ['ocrPrepareProgress', 'corpusOcrProgress', 'pdfImportStatus', 'pdfOcrProgress']) {
    const markup = app.match(new RegExp('<p id="' + id + '"[^>]*>'));
    assert.ok(markup, 'status element ' + id + ' exists');
    assert.match(markup[0], /role="status"/, id + ' has status role');
    assert.match(markup[0], /aria-live="polite"/, id + ' announces updates politely');
    assert.match(markup[0], /aria-atomic="true"/, id + ' announces complete status message');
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
    const markup = app.match(new RegExp('<progress id="' + id + '"[^>]*>'));
    assert.ok(markup, 'progress bar ' + id + ' exists');
    assert.ok(markup[0].includes('aria-label="' + label + '"'), id + ' has an accessible label');
    assert.match(markup[0], /max="100"/, id + ' retains a 0-100 scale');
  }
});
