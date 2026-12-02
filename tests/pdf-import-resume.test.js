import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
const core = await readFile(new URL('../pdf-reader-core.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');

function appFunctionBody(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  const end = app.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, 'app function boundaries must exist');
  return app.slice(start, end);
}


test('both OCR paths normalize confidence instead of coercing missing values to zero',()=>{
  assert.match(reader,/normalizeOCRConfidence/);
  assert.equal([...reader.matchAll(/const confidence = normalizeOCRConfidence\(result\?\.data\?\.confidence\);/g)].length,2);
  assert.doesNotMatch(reader,/const confidence = Number\(result\?\.data\?\.confidence \|\| 0\);/);
});
test('PDF binary is persisted separately from extraction metadata to avoid rewriting it at every checkpoint', () => {
  assert.match(reader, /const PDF_FILE_SUFFIX = '::pdf-file-bytes'/);
  assert.match(reader, /type: 'pdf-file', bytes/);
  assert.match(reader, /delete stored\.fileBytes/);
  assert.match(reader, /doc\._pdfBytesStored = true/);
  assert.match(reader, /store\.get\(id \+ PDF_FILE_SUFFIX\)/);
  assert.match(reader, /tx\.objectStore\(STORE\)\.delete\(id \+ PDF_FILE_SUFFIX\)/);
  assert.match(reader, /d\.type !== 'pdf-file'/);
});

test('PDF import saves the original before parsing and atomically checkpoints each extracted page', () => {
  const start = reader.indexOf('export async function importPdfDocument');
  const end = reader.indexOf('export async function resumePdfTextExtraction', start);
  assert.ok(start >= 0 && end > start);
  const body = reader.slice(start, end);
  const firstSave = body.indexOf('await putDoc(doc);');
  const extract = body.indexOf('return await extractPdfTextPages(doc, pdf, onProgress)');
  assert.ok(firstSave >= 0 && extract > firstSave, 'original PDF is persisted before extraction');
  const helperStart = reader.indexOf('async function extractPdfTextPages');
  const helperEnd = reader.indexOf('export async function importPdfDocument', helperStart);
  const helper = reader.slice(helperStart, helperEnd);
  const checkpoint = helper.indexOf('await updatePdfPageAtomically(');
  assert.ok(checkpoint >= 0, 'each page is persisted through an atomic IndexedDB update');
  assert.ok(checkpoint < helper.indexOf('reportOcrProgress(onProgress, {'), 'page checkpoint occurs before reporting progress');
  assert.match(helper, /mergePdfPageCheckpoint/);
  assert.match(helper, /page\.status === 'pending' \|\| \(\(page\.status === 'error' \|\| page\.extractionError\) && page\.correction == null && page\.source !== 'manual'\)/);
  assert.match(helper, /complete-with-errors/);
});

test('interrupted PDF text extraction can resume and retries only pending or failed extraction pages', () => {
  assert.match(reader, /export async function resumePdfTextExtraction\(id, onProgress = \(\) => \{\}\)/);
  assert.match(reader, /importStatus: unsupported \? 'unsupported' : 'interrupted'/);
  assert.match(reader, /current\.importStatus = 'extracting'/);
  assert.match(reader, /current\.importError = null/);
  assert.match(reader, /doc\.extractionProgress/);
  assert.match(reader, /doc\.extractionErrors/);
  assert.match(reader, /error\.documentId = doc\.id/);
});

test('reopened page summary exposes extraction failure detail without losing OCR failure metadata', () => {
  const start = core.indexOf('export function projectStoredPdfPage');
  const end = core.indexOf('/** Validates a cached/fetched offline asset', start);
  assert.ok(start >= 0 && end > start);
  const projection = core.slice(start, end);
  assert.match(projection, /extractionError: page\.extractionError \?\? null/);
  assert.match(projection, /error: page\.error \?\? null/);
  assert.match(projection, /ocrError: page\.ocrError \?\? null/);
});

test('PDF library and reader provide a resume action for incomplete or failed text extraction', () => {
  assert.match(app, /async function resumeImportedPdfExtraction\(id\)/);
  assert.match(app, /resumePdfTextExtraction\(id/);
  assert.match(app, /Reprendre \/ retenter/);
  assert.match(app, /Reprendre extraction texte/);
  assert.match(app, /Reprendre l’extraction sauvegardée/);
  assert.match(app, /importStatus&&d\.importStatus!=='complete'/);
});

test('resume extraction does not overwrite manually corrected pages even when the old extraction error remains', () => {
  const helperStart = reader.indexOf('async function extractPdfTextPages');
  const helperEnd = reader.indexOf('export async function importPdfDocument', helperStart);
  const helper = reader.slice(helperStart, helperEnd);
  assert.match(helper, /page\.correction == null && page\.source !== 'manual'/);
  const importStart = reader.indexOf('export async function importPdfDocument');
  const resumeStart = reader.indexOf('export async function resumePdfTextExtraction');
  const loadPageStart = reader.indexOf('async function loadPdfPage', resumeStart);
  assert.match(reader.slice(importStart, resumeStart), /releasePdfBytes\(doc\)/);
  assert.match(reader.slice(resumeStart, loadPageStart), /releasePdfBytes\(doc\)/);
});

test('PDF bytes are released from the reader state after local writes and reopening', () => {
  assert.match(reader, /function releasePdfBytes\(doc\)/);
  assert.match(reader, /releasePdfBytes\(doc\);/);
  assert.match(app, /delete doc\.fileBytes;delete doc\._pdfBytesStored;state\.pdfDocMeta=doc/);
});

test('manual transcription resolves the extraction error, while restoring source reinstates it for retry', () => {
  assert.match(reader, /function updatePdfExtractionStatus\(doc\)/);
  assert.match(reader, /originalExtractionError: previous\.originalExtractionError \?\? previous\.extractionError \?\? null/);
  assert.match(reader, /extractionError: null, error: null/);
  assert.match(reader, /page\.extractionError = page\.originalExtractionError \?\? null/);
  assert.match(reader, /updatePdfExtractionStatus\(doc\)/);
  assert.match(reader, /complete-with-errors/);
});


test('PDF original is durably stored before PDF.js parsing; parse failures retain a recoverable document record', () => {
  const start = reader.indexOf('export async function importPdfDocument');
  const end = reader.indexOf('export async function resumePdfTextExtraction', start);
  const body = reader.slice(start, end);
  const save = body.indexOf('await putDoc(doc)');
  const parse = body.indexOf('await loadPdfJs()');
  assert.ok(save >= 0 && parse > save, 'original bytes are persisted before PDF parsing');
  assert.ok(body.includes("name: file.name.replace(/\\.pdf$/i, '')"), 'PDF extension is stripped using a correctly escaped regex');
  assert.match(body, /importStatus: 'initializing'/);
  assert.match(body, /pageCount: 0/);
  assert.match(body, /importStatus: unsupported \? 'unsupported' : 'interrupted'/);
  assert.match(body, /error\.documentId = doc\.id/);
});

test('resume catches PDF parse errors and saves recovery metadata without replacing newer page records', () => {
  const start = reader.indexOf('export async function resumePdfTextExtraction');
  const end = reader.indexOf('async function loadPdfPage', start);
  const body = reader.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(body, /try \{[\s\S]*await loadPdfJs\(\)[\s\S]*\} catch \(error\)/);
  assert.match(body, /importStatus: unsupported \? 'unsupported' : 'interrupted'/);
  assert.match(body, /importError: String/);
  assert.match(body, /await updatePdfDocumentAtomically\(doc\.id/);
  assert.match(body, /await safelyDestroyPdfResource\(pdf\)/);
});

test('zero extraction progress is displayed as zero, not coerced to complete', () => {
  assert.match(reader, /importProgress: Number\.isFinite\(Number\(d\.extractionProgress\)\) \? Number\(d\.extractionProgress\) : 1/);
});


test('reader refuses to open a PDF whose parsing has not created page records', () => {
  assert.match(app, /doc\.pageCount<1\|\|!Array\.isArray\(doc\.pages\)\|\|!doc\.pages\.length/);
  assert.match(app, /pages are not yet analyzed|pages ne sont pas encore analysées/);
});


test('corpus OCR remains bound to the launching book/page if navigation occurs while it runs', () => {
  const body = appFunctionBody('async function runCorpusOCR()', 'async function prepareOCROffline()');
  const firstAwait = body.indexOf('await import(');
  assert.ok(body.indexOf('const bookId = state.book;') < firstAwait);
  assert.ok(body.indexOf('const pageNo = state.p;') < firstAwait);
  assert.match(body, /const pageKey = bookId \+ '-' \+ pageNo/);
  assert.match(body, /saveCorpusOCR\(bookId, pageNo, result\)/);
  assert.match(body, /saveCorpusOCRFailure\(bookId, pageNo, error\)/);
  assert.match(body, /state\.pageOCR\[pageKey\]/);
  assert.match(body, /if \(!targetVisible\(\)\) return/);
});

test('single-page PDF OCR persists to the document/page captured before async module loading', () => {
  const body = appFunctionBody('async function runPdfOCR()', 'async function runAllPdfOCR()');
  const firstAwait = body.indexOf('await import(');
  assert.ok(body.indexOf('const docId = state.pdfDocMeta?.id;') < firstAwait);
  assert.ok(body.indexOf('const pageNo = state.importedPdfPage;') < firstAwait);
  assert.match(body, /ocrPage\(docId, pageNo, updateProgress\)/);
  assert.match(body, /savePageOCRFailure\(docId, pageNo, error\)/);
  assert.match(body, /state\.pdfDocMeta\?\.id === docId/);
});

test('batch PDF OCR snapshots its document and page targets before asynchronous work', () => {
  const body = appFunctionBody('async function runAllPdfOCR()', 'async function saveImportedPdfCorrection()');
  const firstAwait = body.indexOf('await import(');
  assert.ok(body.indexOf('const docId = state.pdfDocMeta?.id;') < firstAwait);
  assert.ok(body.indexOf('const initialPages = Array.isArray(state.pdfDocMeta.pages)') < firstAwait);
  assert.match(body, /getPdfOCRBatchTargets\(initialPages\)/);
  assert.match(body, /ocrPage\(docId, pageNo,/);
  assert.match(body, /savePageOCRFailure\(docId, pageNo, error\)/);
  assert.match(body, /if \(!documentVisible\(\)\) return/);
});

test('manual PDF correction and source restore keep their original document/page target across awaits', () => {
  const saveBody = appFunctionBody('async function saveImportedPdfCorrection()', 'async function restoreImportedPdfSource()');
  const restoreBody = appFunctionBody('async function restoreImportedPdfSource()', 'function searchImportedPdf()');
  for (const [body, operation] of [[saveBody, 'savePageText'], [restoreBody, 'restorePageSource']]) {
    const firstAwait = body.indexOf('await import(');
    assert.ok(body.indexOf('const docId = state.pdfDocMeta?.id;') < firstAwait);
    assert.ok(body.indexOf('const pageNo = state.importedPdfPage;') < firstAwait);
    assert.match(body, new RegExp(operation + '\\(docId, pageNo'));
    assert.match(body, /state\.pdfDocMeta\?\.id === docId/);
  }
});

test('PDF canvas rendering and search discard stale async results after navigation', () => {
  const renderBody = appFunctionBody('async function renderImportedPdfCanvas()', 'async function runPdfOCR()');
  const searchBody = appFunctionBody('function searchImportedPdf()', 'function exportImportedPdfText()');
  assert.match(renderBody, /const docId = state\.pdfDocMeta\?\.id/);
  assert.match(renderBody, /state\.importedPdfPage !== pageNo/);
  assert.match(renderBody, /canvas\.isConnected/);
  assert.match(searchBody, /const doc = state\.pdfDocMeta/);
  assert.match(searchBody, /state\.pdfDocMeta\?\.id !== doc\.id/);
});


test('PDF page-count validation runs before allocating page metadata on import and resume',()=>{
  assert.equal((reader.match(/const pageValidation = validatePdfPageCount\(pdf\.numPages\);/g)||[]).length,2);
  assert.match(reader,/importStatus: unsupported \? 'unsupported' : 'interrupted'/);
});


test('PDF.js loading tasks are cleaned on parse failure and page/document cleanup is awaited', () => {
  assert.match(core, /export async function openPdfDocumentSafely\(pdfjs, data\)/);
  assert.match(core, /await safelyDestroyPdfResource\(loadingTask\)/);
  assert.match(reader, /openPdfDocumentSafely\(pdfjs, clonePdfBytesForWorker/);
  assert.match(reader, /cleanupPdfPageSafely\(page\)/);
  assert.match(reader, /await safelyDestroyPdfResource\(pdf\)/);
  assert.doesNotMatch(reader, /pdf\??\.destroy\?\.\(\)/);
  assert.doesNotMatch(reader, /page\??\.cleanup\?\.\(\)/);
});


test('mobile PDF OCR persists normalized word geometry and the original-page viewer overlays uncertain boxes', () => {
  assert.match(reader, /normalizeOcrWordGeometry\(result\?\.data\?\.words, canvas\.width, canvas\.height\)/);
  assert.match(core, /wordGeometry: Array\.isArray\(result\.wordGeometry\) \? sanitizeOcrWordGeometry/);
  assert.match(core, /wordGeometry: sanitizeOcrWordGeometry\(page\.wordGeometry\)/);
  assert.match(app, /function renderPdfWordOverlay\(pageNo\)/);
  assert.match(app, /renderPdfWordOverlay\(pageNo\)/);
  assert.match(app, /pdfWordOverlay/);
  assert.match(app, /pdf-word-uncertain/);
  assert.match(app, /word\.confidence == null \|\| word\.confidence < 55/);
});
