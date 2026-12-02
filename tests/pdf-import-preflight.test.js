import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hasPdfMagicHeader } from '../pdf-reader-core.js';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

test('PDF import runs the size and storage preflight before reading file bytes', () => {
  const start = reader.indexOf('export async function importPdfDocument');
  const end = reader.indexOf('async function loadPdfPage', start);
  assert.ok(start >= 0 && end > start, 'import function boundaries exist');
  const body = reader.slice(start, end);
  assert.ok(body.includes('preflightPdfImport(Number(file.size), storageEstimate)'));
  assert.ok(body.indexOf('preflightPdfImport') < body.indexOf('file.arrayBuffer()'), 'reject before allocating the file buffer');
  assert.ok(body.includes('navigator.storage?.estimate'), 'storage estimate is optional and guarded');
});

test('IndexedDB quota errors are converted into a recovery message', () => {
  assert.match(reader, /QuotaExceededError/);
  assert.match(reader, /Stockage local insuffisant/);
  assert.match(reader, /supprimez\/exportez un PDF importé/);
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
  assert.match(app, /deleteImportedPdf/);
});

test('PDF magic-header validation accepts valid headers at the start or within the first 1,024 bytes', () => {
  const start = new TextEncoder().encode('%PDF-1.7\\n');
  const prefixed = new Uint8Array(520);
  prefixed.set(new TextEncoder().encode('producer preamble '), 0);
  prefixed.set(new TextEncoder().encode('%PDF-2.0'), 512);
  assert.equal(hasPdfMagicHeader(start), true);
  assert.equal(hasPdfMagicHeader(prefixed), true);
  assert.equal(hasPdfMagicHeader(start.buffer), true);
  assert.equal(hasPdfMagicHeader(new DataView(start.buffer)), true);
});

test('PDF magic-header validation rejects non-PDF, truncated, and out-of-window signatures', () => {
  assert.equal(hasPdfMagicHeader(new TextEncoder().encode('not a PDF document')), false);
  assert.equal(hasPdfMagicHeader(new Uint8Array([0x25, 0x50, 0x44, 0x46])), false);
  const late = new Uint8Array(1030);
  late.set(new TextEncoder().encode('%PDF-1.7'), 1025);
  assert.equal(hasPdfMagicHeader(late), false);
});

test('PDF import validates a small header before allocating and persisting the full file', () => {
  const start = reader.indexOf('export async function importPdfDocument');
  const end = reader.indexOf('async function loadPdfPage', start);
  const body = reader.slice(start, end);
  const headerCheck = body.indexOf('hasPdfMagicHeader(headerBytes)');
  const slicedHeader = body.indexOf('file.slice(0, 1024)');
  const fullRead = body.lastIndexOf('file.arrayBuffer()');
  const persist = body.indexOf('await putDoc(doc)');
  assert.ok(slicedHeader >= 0 && headerCheck > slicedHeader && fullRead > headerCheck && persist > fullRead);
  assert.match(body, /file\\.slice\\(0, 1024\\)/);
  assert.match(body, /error\\.code = 'invalid-pdf-header'/);
  assert.match(app, /unsupported:e\\.code==='page-limit'\\|\\|e\\.code==='invalid-page-count'\\|\\|e\\.code==='invalid-pdf-header'/);
});
