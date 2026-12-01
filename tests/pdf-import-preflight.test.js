import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

test('PDF import runs the size and storage preflight before reading file bytes', () => {
  const start = reader.indexOf('export async function importPdfDocument');
  const end = reader.indexOf('async function loadPdfPage', start);
  assert.ok(start >= 0 && end > start, 'import function boundaries exist');
  const body = reader.slice(start, end);
  assert.ok(body.includes('preflightPdfImport(Number(file.size), storageEstimate)'));
  assert.ok(body.indexOf('preflightPdfImport') < body.indexOf('file.arrayBuffer()'), 'reject before allocating the file buffer');
  assert.ok(body.includes('navigator.storage.estimate'), 'storage estimate is optional and guarded');
});

test('IndexedDB quota errors are converted into a recovery message', () => {
  assert.match(reader, /QuotaExceededError/);
  assert.match(reader, /Stockage local insuffisant/);
  assert.match(reader, /exportez\/supprimez un PDF importé/);
});

test('import UI shows the 32 MiB cap and the actual failure cause', () => {
  assert.match(app, /limite d’import 32 Mio par PDF/);
  assert.match(app, /esc\(p.status\)/);
  assert.match(app, /Les documents déjà sauvegardés restent conservés/);
});

test('imported PDF deletion is guarded and available from the local library', () => {
  assert.match(reader, /export async function deletePdfDocument\(id\)/);
  assert.match(reader, /id\.startsWith\('corpus-ocr-'\)/);
  assert.match(reader, /Le corpus OCR est protégé/);
  assert.match(app, /Supprimer ce PDF importé/);
  assert.match(app, /deleteImportedPdf\('\\+d\.id\\+'/);
});
