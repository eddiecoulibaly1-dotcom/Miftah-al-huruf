import { assessOCRQuality, classifyExtractedPage, extractPageText, detectTextDirection, extractUncertainWords, searchPages, offlineResourceReport, clonePdfBytesForWorker, projectStoredPdfPage, hasCachedTesseractCorePair, isOfflineAssetResponseUsable, highlightUncertainTokens, mergeOCRPageResult, mergePdfPageCheckpoint, mergeCorpusCorrectionMetadata, isValidCorpusOCRTarget, sanitizeCorpusOCRRecord, sanitizeCorrectionHistory, appendCorrectionHistory, isValidPdfPageNumber, computeOcrRenderScale, preflightPdfImport, validatePdfPageCount, hasPdfMagicHeader, normalizeOCRConfidence, getPdfOCRBatchTargets, getPdfPageProvenance, createSerialTaskQueue, notifyProgressSafely, cleanupPdfPageSafely, safelyDestroyPdfResource, openPdfDocumentSafely, normalizeOcrWordGeometry, isCurrentPdfRenderRequest, findExactOCRTokenRange, mapOcrGeometryToTextRanges } from './pdf-reader-core.js';

const DB_NAME = 'miftah-pdf-reader';
const DB_VERSION = 1;
const STORE = 'documents';
const PDF_FILE_SUFFIX = '::pdf-file-bytes';
const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs';
const PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/+esm';
const TESSERACT_WORKER = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js';
const TESSERACT_LANG = 'https://tessdata.projectnaptha.com/4.0.0';
const TESSERACT_CORE = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1';
const OCR_ASSET_CACHE = 'miftah-offline-ocr-v1';

let pdfjsPromise = null;
let tesseractWorkerPromise = null;
let ocrProgressListener = () => {};
const enqueueOcrTask = createSerialTaskQueue();

/** UI progress callbacks must never interrupt a recognition or persistence task. */
function reportOcrProgress(onProgress, update) {
  notifyProgressSafely(onProgress, update);
}

/** Keep the shared Tesseract worker and its global logger scoped to one caller at a time. */
function runOcrTask(onProgress, task, fallbackStatus = 'OCR') {
  return enqueueOcrTask(async () => {
    ocrProgressListener = message => reportOcrProgress(onProgress, {
      status: message.status || fallbackStatus,
      progress: Number(message.progress || 0)
    });
    try {
      return await task();
    } finally {
      ocrProgressListener = () => {};
    }
  }, {
    onQueued: ({ position }) => reportOcrProgress(onProgress, {
      status: `En attente du moteur OCR (position ${position})…`,
      progress: 0
    }),
    onPositionChange: ({ position }) => reportOcrProgress(onProgress, {
      status: `En attente du moteur OCR (position ${position})…`,
      progress: 0
    }),
    onStart: () => reportOcrProgress(onProgress, {
      status: fallbackStatus === 'OCR' ? 'Démarrage du traitement OCR…' : `${fallbackStatus} — démarrage…`,
      progress: 0
    })
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function normalizeLocalStorageError(error) {
  if (error?.name === 'QuotaExceededError' || error?.code === 22 || error?.code === 1014 || /quota|storage full/i.test(String(error?.message || ''))) {
    return new Error('Stockage local insuffisant. Le document n’a pas été sauvegardé. Libérez de l’espace ou supprimez/exportez un PDF importé, puis réessayez.');
  }
  return error instanceof Error ? error : new Error(String(error || 'Écriture locale impossible.'));
}

function releasePdfBytes(doc) {
  if (doc) {
    delete doc.fileBytes;
    delete doc._pdfBytesStored;
  }
  return doc;
}

async function putDoc(doc) {
  const stored = { ...doc };
  const bytes = stored.fileBytes;
  const alreadyStored = stored._pdfBytesStored === true;
  delete stored.fileBytes;
  delete stored._pdfBytesStored;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const objectStore = tx.objectStore(STORE);
    const shouldStoreFile = Boolean(bytes?.byteLength && !alreadyStored);
    if (shouldStoreFile) objectStore.put({ id: stored.id + PDF_FILE_SUFFIX, type: 'pdf-file', bytes });
    objectStore.put(stored);
    tx.oncomplete = () => {
      db.close();
      if (shouldStoreFile) doc._pdfBytesStored = true;
      resolve(doc);
    };
    tx.onerror = () => { db.close(); reject(normalizeLocalStorageError(tx.error)); };
    tx.onabort = () => { db.close(); reject(normalizeLocalStorageError(tx.error || new Error('Écriture locale annulée.'))); };
  });
}

/**
 * Serialize corpus OCR/correction mutations against the latest IndexedDB value.
 * All writers for a book/page use one readwrite transaction, preventing stale
 * get-then-put snapshots from overwriting a concurrent correction or OCR result.
 */
async function updateCorpusOCRAtomically(book, page, update, { createIfMissing = true } = {}) {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  const id = 'corpus-ocr-' + book + '-' + page;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const request = store.get(id);
    let updated = null;
    let failure = null;
    request.onsuccess = () => {
      const existing = request.result;
      if (existing && (existing.type !== 'corpus-ocr' || existing.book !== book || existing.page !== page)) {
        failure = new Error('Enregistrement OCR local incohérent pour cette page.');
        try { tx.abort(); } catch {}
        return;
      }
      if (!existing && !createIfMissing) return;
      const current = existing || {
        id, type: 'corpus-ocr', book, page, text: '',
        confidence: null, quality: null, uncertainWords: [], source: 'local-ocr'
      };
      try {
        updated = update(current, Boolean(existing));
        if (updated == null) return;
        if (!updated || typeof updated !== 'object' || updated.id !== id || updated.type !== 'corpus-ocr') {
          throw new Error('Mise à jour OCR locale invalide.');
        }
        store.put(updated);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
      }
    };
    request.onerror = () => {
      failure = request.error || new Error('Lecture OCR locale impossible.');
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => { db.close(); resolve(updated); };
    tx.onerror = () => { db.close(); reject(normalizeLocalStorageError(failure || tx.error)); };
    tx.onabort = () => { db.close(); reject(normalizeLocalStorageError(failure || tx.error || new Error('Mise à jour OCR locale annulée.'))); };
  });
}

/**
 * Mutate the latest persisted PDF metadata in a single IndexedDB read/write transaction.
 * The binary PDF is stored under a separate key and is never rewritten by page checkpoints.
 */
async function updatePdfDocumentAtomically(id, update) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const request = store.get(id);
    let updated = null;
    let failure = null;
    request.onsuccess = () => {
      const current = request.result;
      if (!current || current.type === 'corpus-ocr') {
        failure = new Error('PDF importé introuvable dans le stockage local.');
        try { tx.abort(); } catch {}
        return;
      }
      try {
        updated = update(current);
        if (!updated || typeof updated !== 'object') throw new Error('Mise à jour PDF invalide.');
        store.put(updated);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
      }
    };
    request.onerror = () => {
      failure = request.error || new Error('Lecture du PDF local impossible.');
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => { db.close(); resolve(updated); };
    tx.onerror = () => { db.close(); reject(normalizeLocalStorageError(failure || tx.error)); };
    tx.onabort = () => { db.close(); reject(normalizeLocalStorageError(failure || tx.error || new Error('Mise à jour PDF annulée.'))); };
  });
}

async function updatePdfPageAtomically(id, pageNo, updatePage, { markExtracting = false } = {}) {
  const updated = await updatePdfDocumentAtomically(id, current => {
    const pageCount = Number.isInteger(current.pageCount) ? current.pageCount : current.pages?.length;
    if (!Array.isArray(current.pages) || !isValidPdfPageNumber(pageNo, pageCount) || !current.pages[pageNo - 1]) {
      throw new Error('Numéro de page PDF invalide ou page non initialisée.');
    }
    const wasExtracting = current.importStatus === 'extracting';
    const pages = current.pages.slice();
    pages[pageNo - 1] = updatePage(pages[pageNo - 1], current);
    current.pages = pages;
    updatePdfExtractionStatus(current);
    if ((markExtracting || wasExtracting) && pages.some(page => page.status === 'pending')) {
      current.importStatus = 'extracting';
    }
    return current;
  });
  // Legacy records may still carry PDF bytes in the metadata row; never return them to UI state.
  releasePdfBytes(updated);
  return updated;
}

export async function listDocuments() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => {
      db.close();
      const docs = (req.result || []).filter(d => d.type !== 'corpus-ocr' && d.type !== 'pdf-file');
      docs.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      resolve(docs.map(d => ({
        id: d.id, name: d.name, fileName: d.fileName, pageCount: d.pageCount,
        size: d.size, createdAt: d.createdAt,
        importStatus: d.importStatus || 'complete', importProgress: Number.isFinite(Number(d.extractionProgress)) ? Number(d.extractionProgress) : 1,
        importError: d.importError || null, extractionErrors: Array.isArray(d.extractionErrors) ? d.extractionErrors.slice() : [],
        pages: (d.pages || []).map(projectStoredPdfPage)
      })));
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function listCorpusOCR() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result || []).filter(d => d.type === 'corpus-ocr').map(d => ({
        book: d.book, page: d.page, text: d.text, confidence: d.confidence,
        quality: d.quality, uncertainWords: d.uncertainWords || [], wordGeometry: Array.isArray(d.wordGeometry) ? d.wordGeometry : [], correction: d.correction ?? null,
        correctionBaseText: d.correctionBaseText ?? null, correctionNeedsReview: d.correctionNeedsReview === true,
        correctionUpdatedAt: d.correctionUpdatedAt ?? null,
        ...(sanitizeCorrectionHistory(d.correctionHistory).length
          ? { correctionHistory: sanitizeCorrectionHistory(d.correctionHistory) } : {}),
        ocrError: d.ocrError ?? null,
        lastOcrAttemptAt: d.lastOcrAttemptAt ?? null, source: 'local-ocr'
      })));
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function saveCorpusOCR(book, page, result = {}) {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  const incoming = result && typeof result === 'object' && !Array.isArray(result) ? result : {};
  const rawText = typeof incoming.text === 'string' ? incoming.text : '';
  const sanitized = sanitizeCorpusOCRRecord({
    text: rawText, confidence: incoming.confidence, quality: incoming.quality,
    uncertainWords: incoming.uncertainWords, wordGeometry: incoming.wordGeometry, correction: incoming.correction,
    correctionBaseText: incoming.correctionBaseText, correctionUpdatedAt: incoming.correctionUpdatedAt,
    correctionHistory: incoming.correctionHistory,
    ocrError: incoming.ocrError, lastOcrAttemptAt: incoming.lastOcrAttemptAt
  });
  if (!sanitized) throw new Error('Résultat OCR invalide ou trop volumineux.');
  const timestamp = new Date().toISOString();
  return updateCorpusOCRAtomically(book, page, current => {
    const record = {
      ...current,
      id: 'corpus-ocr-' + book + '-' + page, type: 'corpus-ocr', book, page,
      ...sanitized, ocrError: null,
      lastOcrAttemptAt: timestamp, updatedAt: timestamp
    };
    Object.assign(record, mergeCorpusCorrectionMetadata(current, record.text, sanitized));
    return record;
  });
}

/** Persist a user correction beside the OCR source in IndexedDB, independent of localStorage quota. */
export async function saveCorpusCorrection(book, page, correction, originalText = '') {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  const timestamp = new Date().toISOString();
  return updateCorpusOCRAtomically(book, page, current => {
    const history = typeof current.correction === 'string'
      ? appendCorrectionHistory(current.correctionHistory, {
          text: current.correction,
          baseText: typeof current.correctionBaseText === 'string' ? current.correctionBaseText : String(current.text || ''),
          updatedAt: typeof current.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(current.correctionUpdatedAt))
            ? current.correctionUpdatedAt : timestamp,
          action: 'saved'
        })
      : sanitizeCorrectionHistory(current.correctionHistory);
    const text = current.text || String(originalText || '');
    return {
      ...current,
      correction: String(correction ?? ''),
      correctionHistory: history,
      text,
      correctionBaseText: text,
      correctionNeedsReview: false,
      correctionUpdatedAt: timestamp,
      updatedAt: timestamp
    };
  });
}

export async function clearCorpusCorrection(book, page) {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  return updateCorpusOCRAtomically(book, page, record => {
    const timestamp = new Date().toISOString();
    const history = typeof record.correction === 'string'
      ? appendCorrectionHistory(record.correctionHistory, {
          text: record.correction,
          baseText: typeof record.correctionBaseText === 'string' ? record.correctionBaseText : String(record.text || ''),
          updatedAt: typeof record.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(record.correctionUpdatedAt))
            ? record.correctionUpdatedAt : timestamp,
          action: 'cleared'
        })
      : sanitizeCorrectionHistory(record.correctionHistory);
    const updated = { ...record, correction: null, correctionHistory: history, correctionNeedsReview: false, updatedAt: timestamp };
    delete updated.correctionBaseText;
    delete updated.correctionUpdatedAt;
    return updated;
  }, { createIfMissing: false });
}

/** Restore one earlier manual correction without changing the raw OCR source text. */
export async function restoreCorpusCorrectionVersion(book, page, historyIndex) {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  if (!Number.isInteger(historyIndex) || historyIndex < 0) throw new Error('Version de correction invalide.');
  const timestamp = new Date().toISOString();
  return updateCorpusOCRAtomically(book, page, record => {
    const history = sanitizeCorrectionHistory(record.correctionHistory);
    const selected = history[historyIndex];
    if (!selected) throw new Error('Version de correction introuvable.');
    const nextHistory = typeof record.correction === 'string'
      ? appendCorrectionHistory(history, {
          text: record.correction,
          baseText: typeof record.correctionBaseText === 'string' ? record.correctionBaseText : String(record.text || ''),
          updatedAt: typeof record.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(record.correctionUpdatedAt))
            ? record.correctionUpdatedAt : timestamp,
          action: 'restored'
        })
      : history;
    return {
      ...record,
      correction: selected.text,
      correctionHistory: nextHistory,
      correctionBaseText: selected.baseText,
      correctionNeedsReview: selected.baseText !== String(record.text || ''),
      correctionUpdatedAt: timestamp,
      updatedAt: timestamp
    };
  }, { createIfMissing: false });
}

/** Persist page OCR failures without discarding previous text or manual corrections. */
export async function saveCorpusOCRFailure(book, page, error) {
  if (!isValidCorpusOCRTarget(book, page)) throw new Error('Page OCR hors corpus autorisé.');
  const message = String(error?.message || error || 'Échec OCR').slice(0, 240);
  const timestamp = new Date().toISOString();
  return updateCorpusOCRAtomically(book, page, record => ({
    ...record,
    ocrError: message,
    lastOcrAttemptAt: timestamp,
    updatedAt: timestamp
  }));
}

export async function clearDocuments() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

/** Delete one imported PDF only; corpus OCR records are protected from this action. */
export async function deletePdfDocument(id) {
  if (typeof id !== 'string' || !id || id.startsWith('corpus-ocr-')) throw new Error('Identifiant de PDF importé invalide.');
  const doc = await getDocument(id);
  if (!doc) return false;
  if (doc.type === 'corpus-ocr' || !doc.fileBytes?.byteLength || !Array.isArray(doc.pages)) {
    throw new Error('Ce record n’est pas un PDF importé. Le corpus OCR est protégé.');
  }
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.objectStore(STORE).delete(id + PDF_FILE_SUFFIX);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(normalizeLocalStorageError(tx.error)); };
    tx.onabort = () => { db.close(); reject(normalizeLocalStorageError(tx.error || new Error('Suppression annulée.'))); };
  });
}

export async function getDocument(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const req = store.get(id);
    const fileReq = store.get(id + PDF_FILE_SUFFIX);
    tx.oncomplete = () => {
      db.close();
      const doc = req.result || null;
      if (!doc || doc.type === 'corpus-ocr') return resolve(doc);
      if (doc.fileBytes?.byteLength) {
        doc._pdfBytesStored = false; // legacy record; migrate lazily on its next write
        return resolve(doc);
      }
      const file = fileReq.result;
      if (file?.bytes?.byteLength) {
        doc.fileBytes = file.bytes;
        doc._pdfBytesStored = true;
      }
      resolve(doc);
    };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Lecture locale annulée.')); };
  });
}

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS_URL).then(m => {
      m.GlobalWorkerOptions.workerSrc = PDF_WORKER;
      return m;
    }).catch(error => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

async function extractPdfTextPages(doc, pdf, onProgress = () => {}) {
  const todo = doc.pages.map((page, index) =>
    page.status === 'pending' || ((page.status === 'error' || page.extractionError) && page.correction == null && page.source !== 'manual') ? index + 1 : null
  ).filter(Boolean);
  for (let index = 0; index < todo.length; index++) {
    const pageNo = todo[index];
    let page = null;
    let extractionError = null;
    let text = '';
    try {
      page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      text = extractPageText(content.items || []);
    } catch (error) {
      extractionError = String(error?.message || error || 'Erreur inconnue').slice(0, 240);
    } finally {
      cleanupPdfPageSafely(page);
    }
    const extractedPage = extractionError
      ? {
          page: pageNo, text: '', source: 'none', status: 'error',
          error: extractionError, extractionError, confidence: null, correction: null
        }
      : {
          page: pageNo, ...classifyExtractedPage(text),
          confidence: null, correction: null, extractionError: null
        };
    // Read/merge/write the latest page atomically: another tab may have corrected or OCR'd it.
    const checkpoint = await updatePdfPageAtomically(
      doc.id,
      pageNo,
      currentPage => mergePdfPageCheckpoint(currentPage, extractedPage),
      { markExtracting: true }
    );
    Object.assign(doc, checkpoint);
    reportOcrProgress(onProgress, {
      percent: Math.round(doc.extractionProgress * 100),
      message: extractionError
        ? 'Extraction échouée · page ' + pageNo + '/' + doc.pageCount + ' (import poursuivi)'
        : 'Extraction du texte · page ' + pageNo + '/' + doc.pageCount
    });
  }
  const completed = await updatePdfDocumentAtomically(doc.id, current => {
    updatePdfExtractionStatus(current);
    if (current.pages.some(page => page.status === 'pending')) {
      current.importStatus = 'interrupted';
    } else {
      current.importStatus = current.extractionErrors.length ? 'complete-with-errors' : 'complete';
      current.importCompletedAt = new Date().toISOString();
    }
    current.importError = null;
    current.updatedAt = new Date().toISOString();
    return current;
  });
  Object.assign(doc, completed);
  reportOcrProgress(onProgress, {
    percent: Math.round(doc.extractionProgress * 100),
    message: doc.importStatus === 'interrupted'
      ? 'Extraction incomplète; les pages restantes peuvent être reprises.'
      : doc.extractionErrors.length
        ? 'Extraction terminée avec des erreurs de page; vous pouvez relancer les pages en échec.'
        : 'Document sauvegardé localement.'
  });
  return doc;
}

export async function importPdfDocument(file, onProgress = () => {}) {
  if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
    throw new Error('Sélectionnez un fichier PDF.');
  }
  let storageEstimate = null;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) storageEstimate = await navigator.storage.estimate();
  } catch {}
  const preflight = preflightPdfImport(Number(file.size), storageEstimate);
  if (!preflight.ok) throw new Error(preflight.message);
  reportOcrProgress(onProgress, { percent: 0, message: 'Vérification de la taille et du stockage local…' });
  let bytes;
  try {
    let headerBytes;
    if (typeof file.slice === 'function') {
      headerBytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    } else {
      bytes = new Uint8Array(await file.arrayBuffer());
      headerBytes = bytes.subarray(0, 1024);
    }
    if (!hasPdfMagicHeader(headerBytes)) {
      const error = new Error('Le fichier ne contient pas une signature PDF valide (%PDF- dans les 1 024 premiers octets). Sélectionnez le document PDF original.');
      error.code = 'invalid-pdf-header';
      throw error;
    }
    if (!bytes) bytes = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    bytes = null;
    if (error?.code === 'invalid-pdf-header') throw error;
    throw new Error('Lecture du PDF impossible (mémoire ou accès fichier). Essayez un PDF plus petit. ' + String(error?.message || error));
  }
  const doc = {
    id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36),
    name: file.name.replace(/\.pdf$/i, ''), fileName: file.name,
    mime: file.type || 'application/pdf', size: file.size, pageCount: 0,
    pages: [], createdAt: new Date().toISOString(), fileBytes: bytes,
    importStatus: 'initializing', extractionProgress: 0, extractionErrors: [], importError: null
  };
  let persisted = false;
  let pdf = null;
  try {
    // Save the original file before PDF.js parsing so parse/network failures are recoverable.
    await putDoc(doc);
    persisted = true;
    releasePdfBytes(doc);
    reportOcrProgress(onProgress, { percent: 0, message: 'PDF sauvegardé · analyse du document…' });
    const pdfjs = await loadPdfJs();
    pdf = await openPdfDocumentSafely(pdfjs, clonePdfBytesForWorker(bytes));
    const pageValidation = validatePdfPageCount(pdf.numPages);
    if (!pageValidation.ok) {
      doc.pageCount = Number.isInteger(pdf.numPages) ? pdf.numPages : 0;
      const error = new Error(pageValidation.message);
      error.code = pageValidation.code;
      throw error;
    }
    doc.pageCount = pdf.numPages;
    doc.pages = Array.from({ length: pdf.numPages }, (_, index) => ({
      page: index + 1, text: '', source: 'none', status: 'pending', confidence: null, correction: null
    }));
    doc.importStatus = 'extracting';
    doc.importError = null;
    doc.updatedAt = new Date().toISOString();
    await putDoc(doc);
    return await extractPdfTextPages(doc, pdf, onProgress);
  } catch (error) {
    const unsupported = error?.code === 'page-limit' || error?.code === 'invalid-page-count';
    doc.importStatus = unsupported ? 'unsupported' : 'interrupted';
    doc.importError = String(error?.message || error || 'Import interrompu').slice(0, 240);
    doc.updatedAt = new Date().toISOString();
    if (persisted) {
      try {
        const saved = await updatePdfDocumentAtomically(doc.id, current => ({
          ...current,
          pageCount: Number.isInteger(doc.pageCount) ? doc.pageCount : current.pageCount,
          importStatus: unsupported ? 'unsupported' : 'interrupted',
          importError: String(error?.message || error || 'Import interrompu').slice(0, 240),
          updatedAt: new Date().toISOString()
        }));
        Object.assign(doc, saved);
      } catch {}
      if (error && typeof error === 'object') error.documentId = doc.id;
    }
    throw error;
  } finally {
    bytes = null;
    await safelyDestroyPdfResource(pdf);
  }
}

export async function resumePdfTextExtraction(id, onProgress = () => {}) {
  let doc = null;
  let pdf = null;
  try {
    doc = await getDocument(id);
    if (!doc?.fileBytes?.byteLength) throw new Error('PDF incomplet ou fichier original absent du stockage local.');
    const bytes = doc.fileBytes;
    const pdfjs = await loadPdfJs();
    pdf = await openPdfDocumentSafely(pdfjs, clonePdfBytesForWorker(bytes));
    const pageValidation = validatePdfPageCount(pdf.numPages);
    if (!pageValidation.ok) {
      doc.pageCount = Number.isInteger(pdf.numPages) ? pdf.numPages : doc.pageCount;
      const error = new Error(pageValidation.message);
      error.code = pageValidation.code;
      throw error;
    }
    const refreshed = await updatePdfDocumentAtomically(id, current => {
      const existingPages = Array.isArray(current.pages) ? current.pages : [];
      if (existingPages.length !== pdf.numPages) {
        const byPage = new Map(existingPages
          .filter(page => Number.isInteger(page?.page) && page.page >= 1 && page.page <= pdf.numPages)
          .map(page => [page.page, page]));
        current.pages = Array.from({ length: pdf.numPages }, (_, index) => byPage.get(index + 1) || ({
          page: index + 1, text: '', source: 'none', status: 'pending', confidence: null, correction: null
        }));
      }
      current.pageCount = pdf.numPages;
      current.importStatus = 'extracting';
      current.importError = null;
      current.updatedAt = new Date().toISOString();
      return current;
    });
    Object.assign(doc, refreshed);
    releasePdfBytes(doc);
    return await extractPdfTextPages(doc, pdf, onProgress);
  } catch (error) {
    if (doc) {
      const unsupported = error?.code === 'page-limit' || error?.code === 'invalid-page-count';
      try {
        const saved = await updatePdfDocumentAtomically(doc.id, current => ({
          ...current,
          pageCount: Number.isInteger(doc.pageCount) ? doc.pageCount : current.pageCount,
          importStatus: unsupported ? 'unsupported' : 'interrupted',
          importError: String(error?.message || error || 'Reprise interrompue').slice(0, 240),
          updatedAt: new Date().toISOString()
        }));
        Object.assign(doc, saved);
      } catch {}
      if (error && typeof error === 'object') error.documentId = doc.id;
    }
    throw error;
  } finally {
    releasePdfBytes(doc);
    await safelyDestroyPdfResource(pdf);
  }
}

async function loadPdfPage(id, pageNo) {
  const doc = await getDocument(id);
  if (!doc) throw new Error('PDF non trouvé dans le stockage local.');
  const pageCount = Number.isInteger(doc.pageCount) ? doc.pageCount : doc.pages?.length;
  if (!isValidPdfPageNumber(pageNo, pageCount)) throw new Error('Numéro de page PDF invalide.');
  const pdfjs = await loadPdfJs();
  const pdf = await openPdfDocumentSafely(pdfjs, clonePdfBytesForWorker(doc.fileBytes));
  try {
    const page = await pdf.getPage(pageNo);
    return { doc, pdf, page, pdfjs };
  } catch (error) {
    await safelyDestroyPdfResource(pdf);
    throw error;
  }
}

export async function renderPage(canvas, id, pageNo, scale = 1.35, isCurrent = () => true) {
  const requestIsCurrent = () => typeof isCurrent !== 'function' || isCurrent();
  if (!requestIsCurrent()) return { stale: true };
  const { pdf, page } = await loadPdfPage(id, pageNo);
  let stagingCanvas = null;
  try {
    if (!requestIsCurrent()) return { stale: true };
    const viewport = page.getViewport({ scale });
    stagingCanvas = document.createElement('canvas');
    stagingCanvas.width = Math.ceil(viewport.width);
    stagingCanvas.height = Math.ceil(viewport.height);
    const stagingContext = stagingCanvas.getContext('2d');
    if (!stagingContext) throw new Error('Contexte graphique PDF indisponible.');
    await page.render({ canvasContext: stagingContext, viewport }).promise;

    // Never let an older page render paint over the canvas now owned by a newer request.
    if (!requestIsCurrent()) return { stale: true, width: stagingCanvas.width, height: stagingCanvas.height };
    canvas.width = stagingCanvas.width;
    canvas.height = stagingCanvas.height;
    const targetContext = canvas.getContext('2d');
    if (!targetContext) throw new Error('Contexte graphique du lecteur indisponible.');
    targetContext.drawImage(stagingCanvas, 0, 0);
    return { width: canvas.width, height: canvas.height, rendered: true };
  } finally {
    if (stagingCanvas) {
      stagingCanvas.width = 0;
      stagingCanvas.height = 0;
    }
    cleanupPdfPageSafely(page);
    await safelyDestroyPdfResource(pdf);
  }
}

async function loadTesseract() {
  if (!tesseractWorkerPromise) {
    tesseractWorkerPromise = import(TESSERACT_URL).then(T => T.createWorker('ara+fra', 1, {
      workerPath: TESSERACT_WORKER,
      langPath: TESSERACT_LANG,
      corePath: TESSERACT_CORE,
      cacheMethod: 'write',
      logger: message => ocrProgressListener(message)
    })).catch(error => {
      // Allow a retry after network, cache, or language-model failures.
      tesseractWorkerPromise = null;
      throw error;
    });
  }
  return tesseractWorkerPromise;
}

async function preloadOfflineAsset(url, label, cache) {
  try {
    const cached = await cache.match(url);
    if (cached && await isOfflineAssetResponseUsable(cached, url)) return true;
    if (cached) await cache.delete(url);
    const response = await fetch(url, { cache: 'reload' });
    if (!await isOfflineAssetResponseUsable(response, url)) return false;
    await cache.put(url, response.clone());
    return true;
  } catch {
    return false;
  }
}

async function cachedTesseractCore() {
  if (!globalThis.caches) return false;
  try {
    const exactPrefix = TESSERACT_CORE.endsWith('/') ? TESSERACT_CORE : TESSERACT_CORE + '/';
    const names = await caches.keys();
    for (const name of names) {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      const urls = keys.map(key => key.url);
      const wrappers = urls.filter(url => url.startsWith(exactPrefix) && /tesseract-core(?:-[a-z0-9-]+)?\.wasm\.js$/.test(url));
      for (const wrapper of wrappers) {
        const wasm = wrapper.replace(/\.js$/, '');
        const wrapperResponse = await cache.match(wrapper);
        const wasmResponse = await cache.match(wasm);
        if (await isOfflineAssetResponseUsable(wrapperResponse, wrapper) && await isOfflineAssetResponseUsable(wasmResponse, wasm)) return true;
        await cache.delete(wrapper);
        await cache.delete(wasm);
      }
    }
  } catch {}
  return false;
}

/** Preloads PDF.js and OCR resources; offline readiness is confirmed only if cache checks pass. */
export async function prepareOfflineOCR(onProgress = () => {}) {
  const resources = { pdfjs: false, pdfWorker: false, tesseractApi: false, tesseractWorker: false, arabicData: false, frenchData: false, tesseractCore: false };
  let cache = null;
  if (globalThis.caches) {
    try { cache = await caches.open(OCR_ASSET_CACHE); } catch {}
  }
  const items = [
    ['pdfjs', PDFJS_URL, 'PDF.js'],
    ['pdfWorker', PDF_WORKER, 'Worker PDF.js'],
    ['tesseractApi', TESSERACT_URL, 'API Tesseract'],
    ['tesseractWorker', TESSERACT_WORKER, 'Worker Tesseract'],
    ['arabicData', TESSERACT_LANG + '/ara.traineddata.gz', 'Modèle arabe'],
    ['frenchData', TESSERACT_LANG + '/fra.traineddata.gz', 'Modèle français']
  ];
  reportOcrProgress(onProgress, { status: 'Préchargement des ressources PDF et OCR…', progress: 0.02 });
  for (let i = 0; i < items.length; i++) {
    const [key, url, label] = items[i];
    resources[key] = cache ? await preloadOfflineAsset(url, label, cache) : false;
    reportOcrProgress(onProgress, { status: (resources[key] ? 'En cache : ' : 'Cache non confirmé : ') + label, progress: 0.08 + (i + 1) * 0.11 });
  }
  // Cache presence and runtime usability are separate checks: a failed CDN import
  // must be reported as a missing capability, not abort the diagnostic screen.
  const runtime = { pdfjs: false, tesseract: false };
  const errors = [];
  try {
    await loadPdfJs();
    runtime.pdfjs = true;
  } catch (error) {
    errors.push('PDF.js : ' + String(error?.message || error).slice(0, 180));
  }
  reportOcrProgress(onProgress, { status: 'Initialisation OCR et vérification des modèles arabe/français…', progress: 0.78 });
  try {
    await runOcrTask(onProgress, () => loadTesseract(), 'Préparation OCR');
    runtime.tesseract = true;
  } catch (error) {
    errors.push('Tesseract : ' + String(error?.message || error).slice(0, 180));
  }
  resources.tesseractCore = await cachedTesseractCore();
  const report = offlineResourceReport(resources);
  const missing = [...report.missing];
  if (!runtime.pdfjs) missing.push('pdfjs-runtime');
  if (!runtime.tesseract) missing.push('tesseract-runtime');
  const ready = report.ready && runtime.pdfjs && runtime.tesseract;
  reportOcrProgress(onProgress, {
    status: ready
      ? 'Ressources PDF et OCR vérifiées dans le cache hors connexion.'
      : 'Préparation incomplète : ' + missing.join(', ') + (errors.length ? ' · ' + errors.join(' | ') : ''),
    progress: 1
  });
  return { ready, initialized: runtime.pdfjs || runtime.tesseract, offlineReady: ready, missing, resources, runtime, errors, languages: ['ara', 'fra'] };
}

export async function ocrPage(id, pageNo, onProgress = () => {}) {
  return runOcrTask(onProgress, async () => {
    const { doc, pdf, page } = await loadPdfPage(id, pageNo);
    let canvas = null;
    try {
      reportOcrProgress(onProgress, { status: 'Rendu de la page', progress: 0.05 });
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = computeOcrRenderScale(baseViewport.width, baseViewport.height, 2, 1800);
      const viewport = page.getViewport({ scale });
      canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      reportOcrProgress(onProgress, { status: 'Chargement OCR arabe/français — première utilisation longue', progress: 0.25 });
      const worker = await loadTesseract();
      reportOcrProgress(onProgress, { status: 'Reconnaissance arabe + français', progress: 0.4 });
      const result = await worker.recognize(canvas);
      const text = String(result?.data?.text || '').trim();
      const confidence = normalizeOCRConfidence(result?.data?.confidence);
      const previous = doc.pages[pageNo - 1] || {};
      const updated = mergeOCRPageResult(previous, {
        text, confidence, direction: detectTextDirection(text),
        lastOcrAttemptAt: new Date().toISOString(),
        quality: assessOCRQuality(text, confidence),
        uncertainWords: extractUncertainWords(result?.data?.words),
        wordGeometry: normalizeOcrWordGeometry(result?.data?.words, canvas.width, canvas.height)
      });
      updated.page = pageNo;
      const persisted = await updatePdfPageAtomically(
        doc.id,
        pageNo,
        currentPage => mergePdfPageCheckpoint(currentPage, updated)
      );
      releasePdfBytes(doc);
      reportOcrProgress(onProgress, { status: text ? 'OCR terminé — vérifiez le texte' : 'Aucun texte reconnu', progress: 1 });
      return persisted.pages[pageNo - 1];
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      cleanupPdfPageSafely(page);
      await safelyDestroyPdfResource(pdf);
    }
  });
}

export async function ocrImage(imageUrl, onProgress = () => {}) {
  return runOcrTask(onProgress, async () => {
    reportOcrProgress(onProgress, { status: 'Chargement de l’image', progress: 0.05 });
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    let canvas = null;
    try {
      const scale = computeOcrRenderScale(image.naturalWidth, image.naturalHeight, 2, 1800);
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      reportOcrProgress(onProgress, { status: 'Chargement OCR arabe/français', progress: 0.15 });
      const worker = await loadTesseract();
      reportOcrProgress(onProgress, { status: 'Reconnaissance de la page', progress: 0.35 });
      const result = await worker.recognize(canvas);
      const text = String(result?.data?.text || '').trim();
      const confidence = normalizeOCRConfidence(result?.data?.confidence);
      const quality = assessOCRQuality(text, confidence);
      return { text, confidence, direction: detectTextDirection(text), quality, uncertainWords: extractUncertainWords(result?.data?.words), wordGeometry: normalizeOcrWordGeometry(result?.data?.words, canvas.width, canvas.height), source: 'local-ocr' };
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
    }
  });
}

function updatePdfExtractionStatus(doc) {
  const pending = doc.pages.filter(page => page.status === 'pending');
  const errors = doc.pages.filter(page => page.extractionError || page.status === 'error');
  doc.extractionErrors = errors.map(page => ({ page: page.page, message: page.extractionError || page.error || 'Extraction échouée' }));
  doc.extractionProgress = Math.min(1, (doc.pageCount - pending.length) / Math.max(doc.pageCount, 1));
  doc.importStatus = pending.length ? 'interrupted' : errors.length ? 'complete-with-errors' : 'complete';
  if (doc.importStatus === 'complete') doc.importCompletedAt = new Date().toISOString();
  doc.updatedAt = new Date().toISOString();
}

export async function savePageText(id, pageNo, text) {
  const correction = String(text ?? '');
  const timestamp = new Date().toISOString();
  return updatePdfPageAtomically(id, pageNo, previous => {
    const history = previous.correction != null
      ? appendCorrectionHistory(previous.correctionHistory, {
          text: String(previous.correction),
          baseText: typeof previous.correctionBaseText === 'string' ? previous.correctionBaseText : String(previous.originalText ?? previous.text ?? ''),
          updatedAt: typeof previous.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(previous.correctionUpdatedAt))
            ? previous.correctionUpdatedAt : timestamp,
          action: 'saved'
        })
      : sanitizeCorrectionHistory(previous.correctionHistory);
    return {
      ...previous,
      originalText: previous.originalText ?? previous.text,
      originalSource: previous.originalSource ?? previous.source,
      originalStatus: previous.originalStatus ?? previous.status,
      originalConfidence: previous.originalConfidence ?? previous.confidence,
      originalDirection: previous.originalDirection ?? previous.direction ?? 'auto',
      originalExtractionError: previous.originalExtractionError ?? previous.extractionError ?? null,
      text: correction, direction: detectTextDirection(correction), correction,
      correctionHistory: history,
      correctionBaseText: previous.originalText ?? previous.text ?? '',
      correctionNeedsReview: false, correctionUpdatedAt: timestamp,
      extractionError: null, error: null,
      source: 'manual', status: correction.trim() ? 'text' : 'empty'
    };
  });
}

export async function restorePageSource(id, pageNo) {
  return updatePdfPageAtomically(id, pageNo, previous => {
    const timestamp = new Date().toISOString();
    const history = previous.correction != null
      ? appendCorrectionHistory(previous.correctionHistory, {
          text: String(previous.correction),
          baseText: typeof previous.correctionBaseText === 'string' ? previous.correctionBaseText : String(previous.originalText ?? previous.text ?? ''),
          updatedAt: typeof previous.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(previous.correctionUpdatedAt))
            ? previous.correctionUpdatedAt : timestamp,
          action: 'cleared'
        })
      : sanitizeCorrectionHistory(previous.correctionHistory);
    const page = { ...previous, correctionHistory: history };
    page.text = page.originalText ?? '';
    page.source = page.originalSource ?? 'pdf-text';
    page.status = page.originalStatus ?? (page.text ? 'text' : 'empty');
    page.confidence = page.originalConfidence ?? null;
    page.direction = page.originalDirection ?? detectTextDirection(page.text);
    page.correction = null;
    page.correctionBaseText = null;
    page.correctionNeedsReview = false;
    page.correctionUpdatedAt = null;
    page.extractionError = page.originalExtractionError ?? null;
    page.error = page.extractionError;
    delete page.originalExtractionError;
    return page;
  });
}

/** Restore an earlier imported-PDF correction while retaining the original extracted/OCR text. */
export async function restorePageCorrectionVersion(id, pageNo, historyIndex) {
  if (!Number.isInteger(historyIndex) || historyIndex < 0) throw new Error('Version de correction invalide.');
  return updatePdfPageAtomically(id, pageNo, previous => {
    const history = sanitizeCorrectionHistory(previous.correctionHistory);
    const selected = history[historyIndex];
    if (!selected) throw new Error('Version de correction introuvable.');
    const timestamp = new Date().toISOString();
    const nextHistory = previous.correction != null
      ? appendCorrectionHistory(history, {
          text: String(previous.correction),
          baseText: typeof previous.correctionBaseText === 'string' ? previous.correctionBaseText : String(previous.originalText ?? previous.text ?? ''),
          updatedAt: typeof previous.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(previous.correctionUpdatedAt))
            ? previous.correctionUpdatedAt : timestamp,
          action: 'restored'
        })
      : history;
    const rawText = String(previous.originalText ?? previous.correctionBaseText ?? previous.text ?? '');
    return {
      ...previous,
      text: selected.text,
      direction: detectTextDirection(selected.text),
      correction: selected.text,
      correctionHistory: nextHistory,
      correctionBaseText: selected.baseText,
      correctionNeedsReview: selected.baseText !== rawText,
      correctionUpdatedAt: timestamp,
      source: 'manual',
      status: selected.text.trim() ? 'text' : 'empty'
    };
  });
}


/** Persist a failed OCR attempt without replacing any existing page text. */
export async function savePageOCRFailure(id, pageNo, error) {
  return updatePdfPageAtomically(id, pageNo, previous => ({
    ...previous,
    ocrError: String(error?.message || error || 'Échec OCR').slice(0, 240),
    lastOcrAttemptAt: new Date().toISOString()
  }));
}

export function searchDocument(doc, query) {
  const pages = Array.isArray(doc?.pages) ? doc.pages : [];
  return searchPages(pages, query).map(result => {
    const page = pages.find((record, index) => (record?.page ?? index + 1) === result.page) || {};
    return { ...result, provenance: getPdfPageProvenance(page) };
  });
}
export { assessOCRQuality, extractPageText, highlightUncertainTokens, mergeOCRPageResult, getPdfOCRBatchTargets, isCurrentPdfRenderRequest, findExactOCRTokenRange, mapOcrGeometryToTextRanges };
