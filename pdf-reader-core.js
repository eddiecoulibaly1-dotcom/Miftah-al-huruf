/**
 * Notify a progress listener without allowing a detached or failing UI to abort document work.
 * Promise rejections from asynchronous listeners are consumed as well.
 * @param {Function} callback
 * @param {any} update
 * @returns {boolean} Whether a listener was invoked.
 */
export function notifyProgressSafely(callback, update) {
  if (typeof callback !== 'function') return false;
  try {
    const result = callback(update);
    if (result && typeof result.then === 'function') Promise.resolve(result).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a FIFO queue for asynchronous work that shares a single non-reentrant worker.
 * Rejected tasks do not poison the queue; later tasks still execute in order.
 * Waiting tasks receive updated positions whenever an earlier task starts.
 * Lifecycle callbacks are isolated so UI failures cannot block queued work.
 * @returns {(task: () => any, hooks?: {onQueued?: Function, onStart?: Function, onPositionChange?: Function}) => Promise<any>}
 */
export function createSerialTaskQueue() {
  let active = false;
  const waiting = [];
  const notify = (callback, details) => notifyProgressSafely(callback, details);
  const refreshWaitingPositions = () => {
    waiting.forEach((entry, index) => {
      const position = index + (active ? 2 : 1);
      if (entry.position !== position) {
        entry.position = position;
        notify(entry.hooks?.onPositionChange, { position });
      }
    });
  };
  const startNext = () => {
    if (active) return;
    const entry = waiting.shift();
    if (!entry) return;
    active = true;
    entry.position = 1;
    notify(entry.hooks?.onStart, { position: 1 });
    refreshWaitingPositions();
    Promise.resolve()
      .then(() => entry.task())
      .then(entry.resolve, entry.reject)
      .finally(() => {
        active = false;
        startNext();
      });
  };
  /**
   * @param {() => any} task
   * @param {{onQueued?: Function, onStart?: Function, onPositionChange?: Function}} [hooks]
   * @returns {Promise<any>}
   */
  function enqueue(task, hooks = {}) {
    if (typeof task !== 'function') throw new TypeError('Une tâche asynchrone est requise.');
    return new Promise((resolve, reject) => {
      const entry = { task, hooks, resolve, reject, position: null };
      waiting.push(entry);
      const position = waiting.length + (active ? 1 : 0);
      if (position > 1) {
        entry.position = position;
        notify(hooks?.onQueued, { position });
      } else {
        entry.position = 1;
      }
      refreshWaitingPositions();
      startNext();
    });
  }
  return enqueue;
}

/** Copy PDF bytes before passing them to PDF.js; its worker may transfer/detach the typed array. */
export function clonePdfBytesForWorker(value) {
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  if (Array.isArray(value)) return Uint8Array.from(value);
  throw new TypeError('Données PDF invalides : octets attendus.');
}

/**
 * Check the PDF magic header in the first 1,024 bytes without parsing or rewriting the file.
 * Leading bytes are tolerated for compatibility with readers that accept producer preambles.
 * @param {Uint8Array|ArrayBuffer|ArrayBufferView|number[]} value
 */
export function hasPdfMagicHeader(value) {
  let bytes = null;
  if (value instanceof Uint8Array) bytes = value;
  else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
  else if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  else if (Array.isArray(value)) bytes = Uint8Array.from(value);
  if (!bytes || bytes.length < 5) return false;
  const limit = Math.min(bytes.length, 1024);
  for (let offset = 0; offset <= limit - 5; offset++) {
    if (bytes[offset] === 0x25 && bytes[offset + 1] === 0x50 &&
        bytes[offset + 2] === 0x44 && bytes[offset + 3] === 0x46 &&
        bytes[offset + 4] === 0x2D) return true;
  }
  return false;
}

/** Conservative import guard for mobile memory and local-storage capacity. */
export const MAX_PDF_IMPORT_BYTES = 32 * 1024 * 1024;
export const PDF_IMPORT_STORAGE_RESERVE_BYTES = 8 * 1024 * 1024;

/** Mobile guard against pathological page trees before allocating page metadata. */
export const MAX_PDF_PAGE_COUNT = 500;
export function validatePdfPageCount(pageCount) {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { ok: false, code: 'invalid-page-count', message: 'Le PDF ne contient aucune page exploitable.' };
  }
  if (pageCount > MAX_PDF_PAGE_COUNT) {
    return {
      ok: false, code: 'page-limit', maxPages: MAX_PDF_PAGE_COUNT,
      message: 'PDF trop long pour un traitement fiable sur mobile (limite ' + MAX_PDF_PAGE_COUNT + ' pages). Découpez le document en plusieurs PDFs. Le fichier original reste conservé localement.'
    };
  }
  return { ok: true, code: null, maxPages: MAX_PDF_PAGE_COUNT };
}

export function preflightPdfImport(fileSize, storageEstimate = null) {
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { ok: false, code: 'invalid-size', message: 'Le fichier PDF est vide ou sa taille est invalide.' };
  }
  if (fileSize > MAX_PDF_IMPORT_BYTES) {
    return {
      ok: false, code: 'size-limit',
      message: 'PDF trop volumineux pour un import fiable sur mobile (limite 32 Mio). Compressez le fichier ou importez-le en plusieurs parties.'
    };
  }
  const quota = Number(storageEstimate?.quota);
  const usage = Number(storageEstimate?.usage);
  if (Number.isFinite(quota) && quota > 0 && Number.isFinite(usage) && usage >= 0 && usage <= quota) {
    const available = quota - usage;
    const required = fileSize + PDF_IMPORT_STORAGE_RESERVE_BYTES;
    if (available < required) {
      return {
        ok: false, code: 'storage-low', available, required,
        message: 'Espace local estimé insuffisant pour ce PDF et la marge de sécurité de 8 Mio. Libérez de l’espace ou exportez/supprimez un PDF importé avant de réessayer.'
      };
    }
  }
  return {
    ok: true, code: null, maxBytes: MAX_PDF_IMPORT_BYTES,
    estimatedRequiredBytes: fileSize + PDF_IMPORT_STORAGE_RESERVE_BYTES
  };
}

/** Strict 1-based page bounds for PDF operations and persisted edits. */
export function isValidPdfPageNumber(pageNo, pageCount) {
  return Number.isInteger(pageNo) && Number.isInteger(pageCount) && pageCount > 0 && pageNo >= 1 && pageNo <= pageCount;
}

/** Compute a bounded OCR render scale to limit mobile canvas memory use. */
export function computeOcrRenderScale(width, height, preferredScale = 2, maxDimension = 1800) {
  const values = [width, height, preferredScale, maxDimension];
  if (values.some(value => typeof value !== 'number' || !Number.isFinite(value) || value <= 0)) {
    throw new RangeError('Dimensions et paramètres OCR doivent être positifs et finis.');
  }
  return Math.min(preferredScale, maxDimension / Math.max(width, height));
}

/** Count Unicode letters belonging to the selected script, including its extension blocks. */
function countScriptLetters(text, script) {
  const pattern = script === 'Arabic' ? /\p{Script=Arabic}/u : /\p{Script=Latin}/u;
  return Array.from(text).filter(character => /\p{L}/u.test(character) && pattern.test(character)).length;
}

/** Dominant-letter direction for Arabic/Latin text, including Unicode script extensions. */
export function detectTextDirection(value='') {
  const text=String(value||'');
  const arabic=countScriptLetters(text, 'Arabic');
  const latin=countScriptLetters(text, 'Latin');
  if(arabic>latin)return 'rtl';
  if(latin>arabic)return 'ltr';
  return 'auto';
}

export function normalizeSearchText(value = '') {
  return String(value)
    .normalize('NFKC')
    // Compatibility normalization also expands Arabic presentation-form ligatures for lookup only.
    // Ignore Arabic elongation, joining controls and bidi formatting marks for search only.
    .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200C\u200D\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    // Normalize Persian keyboard variants for Arabic search only; stored/displayed text is untouched.
    .replace(/[ک]/g, 'ك')
    .replace(/[ی]/g, 'ي')
    .replace(/[ة]/g, 'ه')
    .normalize('NFD')
    .replace(/[\p{M}]/gu, '')
    .replace(/[ı]/g, 'i')
    .toLocaleLowerCase();
}
/**
 * Build a search snippet around the first normalized query term while mapping
 * normalized positions back to the original code-point offsets. Source text is
 * never rewritten; diacritics, bidi controls, and variant letters are ignored
 * only when locating the hit for the preview.
 */
function createSearchPreview(text = '', query = '', maxLength = 180) {
  const source = String(text ?? '');
  const characters = Array.from(source);
  const limit = Math.max(1, Math.floor(maxLength));
  if (characters.length <= limit) return source;

  const term = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean)[0] || '';
  let normalizedSource = '';
  const sourceOffsets = [];
  let sourceOffset = 0;
  for (const character of source) {
    const normalized = normalizeSearchText(character);
    for (const normalizedCharacter of normalized) {
      normalizedSource += normalizedCharacter;
      sourceOffsets.push(sourceOffset);
    }
    sourceOffset += 1;
  }
  const normalizedMatch = term ? normalizedSource.indexOf(term) : -1;
  const matchOffset = normalizedMatch >= 0 ? sourceOffsets[normalizedMatch] ?? 0 : 0;
  let start = Math.max(0, Math.min(characters.length - limit, matchOffset - Math.floor(limit / 3)));
  const prefix = start > 0;
  let end = Math.min(characters.length, start + limit - (prefix ? 1 : 0) - 1);
  if (end >= characters.length) {
    const payload = limit - (prefix ? 1 : 0);
    start = Math.max(0, characters.length - payload);
    end = characters.length;
    return (start > 0 ? '…' : '') + characters.slice(start, end).join('');
  }
  return (prefix ? '…' : '') + characters.slice(start, end).join('') + '…';
}

/** Normalize OCR confidence to a finite percentage; unknown values stay unknown, not zero. */
export function normalizeOCRConfidence(value) {
  if (value == null || value === '' || typeof value === 'boolean') return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.round(Math.max(0, Math.min(100, numeric)) * 10) / 10;
}

export const MAX_OCR_WORD_GEOMETRY = 5000;

/** Convert Tesseract boxes into bounded page-relative coordinates without changing word order or text. */
export function normalizeOcrWordGeometry(words = [], width, height) {
  const sourceWidth = Number(width);
  const sourceHeight = Number(height);
  if (!Array.isArray(words) || !Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) ||
      sourceWidth <= 0 || sourceHeight <= 0) return [];
  const result = [];
  for (const word of words) {
    if (!word || typeof word !== 'object' || Array.isArray(word)) continue;
    const text = typeof word.text === 'string' ? word.text.trim() : '';
    if (!text || text.length > 256) continue;
    const raw = word.bbox && typeof word.bbox === 'object' ? word.bbox : word;
    let x0 = Number(raw.x0 ?? raw.left);
    let y0 = Number(raw.y0 ?? raw.top);
    let x1 = Number(raw.x1 ?? (Number(raw.left) + Number(raw.width)));
    let y1 = Number(raw.y1 ?? (Number(raw.top) + Number(raw.height)));
    if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
    x0 = Math.max(0, Math.min(sourceWidth, x0));
    y0 = Math.max(0, Math.min(sourceHeight, y0));
    x1 = Math.max(0, Math.min(sourceWidth, x1));
    y1 = Math.max(0, Math.min(sourceHeight, y1));
    if (x1 <= x0 || y1 <= y0) continue;
    const bbox = {
      x: Number((x0 / sourceWidth).toFixed(6)),
      y: Number((y0 / sourceHeight).toFixed(6)),
      width: Number(((x1 - x0) / sourceWidth).toFixed(6)),
      height: Number(((y1 - y0) / sourceHeight).toFixed(6))
    };
    const item = { text, confidence: normalizeOCRConfidence(word.confidence), bbox };
    const layout = {};
    for (const [target, source] of [['block', 'block_num'], ['paragraph', 'par_num'], ['line', 'line_num'], ['word', 'word_num']]) {
      const value = Number(word[target] ?? word[source]);
      if (Number.isInteger(value) && value >= 0 && value <= 1000000) layout[target] = value;
    }
    if (Object.keys(layout).length) item.layout = layout;
    result.push(item);
    if (result.length >= MAX_OCR_WORD_GEOMETRY) break;
  }
  return result;
}

/**
 * Check whether an asynchronous PDF canvas render still belongs to the visible page.
 * The generation token also invalidates a render when the user leaves and quickly
 * reopens the same document/page, which a document/page comparison alone cannot detect.
 * @param {Record<string, any>} request
 * @param {Record<string, any>} active
 * @returns {boolean}
 */
export function isCurrentPdfRenderRequest(request = {}, active = {}) {
  return Number.isInteger(request.generation) &&
    request.generation === active.generation &&
    request.documentId != null &&
    request.documentId === active.documentId &&
    Number.isInteger(request.pageNo) &&
    request.pageNo === active.pageNo &&
    request.mode === 'image' &&
    active.mode === 'image' &&
    active.view === 'pdfReader' &&
    active.canvasConnected === true;
}

/**
 * Find an exact OCR token occurrence in source text.
 * Matching is literal and case-sensitive: no normalization, correction, or rewriting is applied.
 * Occurrences are counted from zero and must not be embedded inside another letter/number token.
 * Offsets are JavaScript UTF-16 indices and are suitable for String.slice().
 * @param {string} text
 * @param {string} token
 * @param {number} [occurrenceIndex=0] Zero-based exact occurrence to return.
 * @returns {{start:number,end:number}|null}
 */
export function findExactOCRTokenRange(text = '', token = '', occurrenceIndex = 0) {
  const source = String(text ?? '');
  const target = typeof token === 'string' ? token : '';
  if (!target.trim()) return null;
  const wanted = Number.isInteger(occurrenceIndex) && occurrenceIndex >= 0 ? occurrenceIndex : 0;
  const isTokenCharacter = value => Boolean(value && /[\p{L}\p{M}\p{N}_]/u.test(value));
  const previousCharacter = index => {
    if (index <= 0) return '';
    let start = index - 1;
    const code = source.charCodeAt(start);
    if (code >= 0xDC00 && code <= 0xDFFF && start > 0) start -= 1;
    return source.slice(start, index);
  };
  const nextCharacter = index => {
    if (index >= source.length) return '';
    const codePoint = source.codePointAt(index);
    return codePoint == null ? '' : String.fromCodePoint(codePoint);
  };
  let cursor = 0;
  let matched = 0;
  while (cursor <= source.length - target.length) {
    const start = source.indexOf(target, cursor);
    if (start < 0) return null;
    const end = start + target.length;
    const bounded = !isTokenCharacter(previousCharacter(start)) && !isTokenCharacter(nextCharacter(end));
    if (bounded) {
      if (matched === wanted) return { start, end };
      matched += 1;
    }
    cursor = start + Math.max(1, target.length);
  }
  return null;
}

/**
 * Replace one explicitly selected word range without normalizing or changing adjacent source text.
 * Offsets are UTF-16 indices, matching HTMLTextAreaElement.selectionStart/selectionEnd.
 * The selected source token and replacement must each be one literal Unicode word.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {string} expected
 * @param {string} replacement
 * @returns {{text:string,start:number,end:number,original:string,replacement:string}|null}
 */
export function replaceExactWordRange(text = '', start = 0, end = 0, expected = '', replacement = '') {
  const source = String(text ?? '');
  const original = typeof expected === 'string' ? expected : '';
  const next = typeof replacement === 'string' ? replacement : '';
  const singleWord = /^[\p{L}\p{M}\p{N}_'’\-]+$/u;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start ||
      end > source.length || !singleWord.test(original) || !singleWord.test(next) ||
      source.slice(start, end) !== original) return null;
  return {
    text: source.slice(0, start) + next + source.slice(end),
    start,
    end: start + next.length,
    original,
    replacement: next
  };
}

/**
 * Map OCR word geometry back to exact ranges in the unmodified page text.
 * Occurrences are counted in Tesseract output order per exact token; no fuzzy
 * matching, Unicode normalization, or correction is performed.
 * @param {string} text
 * @param {Array<Record<string, any>>} wordGeometry
 * @returns {Array<{start:number,end:number,wordIndex:number,token:string,occurrenceIndex:number,confidence:number|null,bbox:{x:number,y:number,width:number,height:number}}>}
 */
export function mapOcrGeometryToTextRanges(text = '', wordGeometry = []) {
  const source = String(text ?? '');
  if (!source || !Array.isArray(wordGeometry)) return [];
  const occurrenceByToken = new Map();
  const ranges = [];
  wordGeometry.forEach((word, wordIndex) => {
    const token = typeof word?.text === 'string' ? word.text.trim() : '';
    if (!token) return;
    const occurrenceIndex = occurrenceByToken.get(token) || 0;
    occurrenceByToken.set(token, occurrenceIndex + 1);
    const sanitized = sanitizeOcrWordGeometry([word])[0];
    if (!sanitized) return;
    const range = findExactOCRTokenRange(source, token, occurrenceIndex);
    if (!range) return;
    ranges.push({
      ...range,
      wordIndex,
      token,
      occurrenceIndex,
      confidence: sanitized.confidence,
      bbox: sanitized.bbox
    });
  });
  ranges.sort((a, b) => a.start - b.start || a.wordIndex - b.wordIndex);
  const nonOverlapping = [];
  for (const range of ranges) {
    if (nonOverlapping.length && range.start < nonOverlapping[nonOverlapping.length - 1].end) continue;
    nonOverlapping.push(range);
  }
  return nonOverlapping;
}

/** Validate persisted page-relative OCR geometry before it reaches the reader UI or backup. */
export function sanitizeOcrWordGeometry(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const word of value.slice(0, MAX_OCR_WORD_GEOMETRY)) {
    if (!isPlainRecord(word) || typeof word.text !== 'string' || !word.text.trim() || word.text.length > 256 ||
        !isPlainRecord(word.bbox)) continue;
    const { x, y, width, height } = word.bbox;
    if (![x, y, width, height].every(n => typeof n === 'number' && Number.isFinite(n)) ||
        x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1.000001 || y + height > 1.000001) continue;
    const confidence = word.confidence == null ? null : normalizeOCRConfidence(word.confidence);
    const item = { text: word.text, confidence, bbox: { x, y, width, height } };
    if (isPlainRecord(word.layout)) {
      const layout = {};
      for (const key of ['block', 'paragraph', 'line', 'word']) {
        const number = word.layout[key];
        if (Number.isInteger(number) && number >= 0 && number <= 1000000) layout[key] = number;
      }
      if (Object.keys(layout).length) item.layout = layout;
    }
    result.push(item);
  }
  return result;
}

/**
 * Release a PDF.js page without allowing cleanup failures to mask extraction errors.
 * PDFPageProxy.cleanup() is synchronous and returns false when resources are still in use.
 * @param {{cleanup?: () => boolean|void}|null|undefined} page
 * @returns {boolean} Whether cleanup ran without throwing and was not deferred.
 */
export function cleanupPdfPageSafely(page) {
  if (!page || typeof page.cleanup !== 'function') return false;
  try {
    return page.cleanup() !== false;
  } catch {
    return false;
  }
}

/**
 * Await PDF.js loading-task or document-proxy destruction before continuing.
 * Both destroy methods may return promises; rejected cleanup is contained.
 * @param {{destroy?: () => any}|null|undefined} resource
 * @returns {Promise<boolean>} Whether the resource was destroyed successfully.
 */
export async function safelyDestroyPdfResource(resource) {
  if (!resource || typeof resource.destroy !== 'function') return false;
  try {
    await resource.destroy();
    return true;
  } catch {
    return false;
  }
}

/**
 * Open a PDF.js document and destroy its loading task when parsing fails.
 * The returned document proxy remains owned by the caller.
 * @param {{getDocument: (options: {data: Uint8Array}) => {promise: Promise<any>, destroy?: () => any}}} pdfjs
 * @param {Uint8Array} data
 * @returns {Promise<any>}
 */
export async function openPdfDocumentSafely(pdfjs, data) {
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    throw new TypeError('Moteur PDF.js invalide.');
  }
  const loadingTask = pdfjs.getDocument({ data });
  try {
    if (!loadingTask?.promise || typeof loadingTask.promise.then !== 'function') {
      throw new TypeError('Tâche de chargement PDF.js invalide.');
    }
    return await loadingTask.promise;
  } catch (error) {
    await safelyDestroyPdfResource(loadingTask);
    throw error;
  }
}

/** Indicative multilingual OCR quality checks; never rewrite the supplied text. */
export function assessOCRQuality(text='',confidence=null){
  confidence = normalizeOCRConfidence(confidence);
  const value=String(text||'');
  const codePoints=Array.from(value);
  const arabic=countScriptLetters(value, 'Arabic');
  const latin=countScriptLetters(value, 'Latin');
  const digits=(value.match(/[0-9\u0660-\u0669\u06F0-\u06F9]/g)||[]).length;
  const letters=arabic+latin;
  const visible=codePoints.filter(char=>!/\s/u.test(char)).length;
  const letterRatio=visible?letters/visible:0;
  const arabicRatio=codePoints.length?arabic/codePoints.length:0;
  const latinRatio=letters?latin/letters:0;
  const replacements=(value.match(/\uFFFD/g)||[]).length;
  const controls=codePoints.filter(char=>/\p{Cc}/u.test(char)&&!/[\r\n\t]/u.test(char)).length;
  const flags=[];
  if(value.trim().length<20)flags.push('texte très court');
  if(visible>=20&&letterRatio<0.3)flags.push('faible densité de caractères alphabétiques');
  // French/Latin pages are valid output from ara+fra; Arabic-script extension letters are counted too.
  if(letters>=12&&arabicRatio<0.25&&latinRatio<0.5)flags.push('faible présence de scripts linguistiques attendus');
  if(digits>=5&&digits>letters*.35)flags.push('beaucoup de chiffres parasites');
  if(replacements)flags.push('caractères de remplacement');
  if(controls)flags.push('caractères de contrôle');
  if(confidence!=null&&Number.isFinite(Number(confidence))&&Number(confidence)<55)flags.push('confiance OCR basse');
  if(confidence==null)flags.push('confiance OCR indisponible');
  return {arabic,latin,digits,letters,arabicRatio,latinRatio,letterRatio,confidence,needsReview:flags.length>0,flags};
}

export function searchPages(pages = [], query = '') {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return pages
    .map((page, index) => ({ ...page, page: page.page ?? index + 1 }))
    .map(page => {
      const text = String(page.correction != null ? page.correction : page.text || '');
      return { page: page.page, text, direction: detectTextDirection(text) };
    })
    .filter(page => terms.every(term => normalizeSearchText(page.text).includes(term)))
    .map(page => ({
      page: page.page,
      preview: createSearchPreview(page.text, query, 180),
      direction: page.direction
    }));
}
export function extractPageText(items=[]){let out='';for(const item of items){const text=String(item?.str||'');if(!text)continue;out+=text+(item.hasEOL?'\n':' ');}return out.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();}

/** Returns OCR tokens below the review-confidence threshold. Never changes recognized text. */
export function extractUncertainWords(words = [], threshold = 55) {
  return (Array.isArray(words) ? words : []).map(word => {
    const text = String(word?.text || '').trim();
    const confidence = normalizeOCRConfidence(word?.confidence);
    return { text, confidence };
  }).filter(word => word.text && word.confidence != null && word.confidence < threshold)
    .map(word => ({ text: word.text, confidence: Math.round(word.confidence * 10) / 10 }));
}

/** Evaluate the extracted text layer conservatively. Flags are diagnostic only and never alter text. */
export function assessTextLayerQuality(text='') {
  const value=String(text||'');
  const visible=[...value].filter(char=>!/\s/u.test(char));
  const letters=[...value].filter(char=>/\p{L}/u.test(char)).length;
  const replacements=[...value].filter(char=>char==='\uFFFD').length;
  const controls=[...value].filter(char=>/\p{Cc}/u.test(char)&&!/[\r\n\t]/u.test(char)).length;
  const alphaRatio=visible.length?letters/visible.length:0;
  const flags=[];
  if(value.trim().length<20)flags.push('couche texte courte');
  if(letters<8)flags.push('peu de lettres');
  if(alphaRatio<0.3)flags.push('faible densité de lettres');
  if(replacements)flags.push('caractères de remplacement');
  if(controls)flags.push('caractères de contrôle');
  return {needsReview:flags.length>0,flags,length:value.length,letterCount:letters,alphaRatio:Number(alphaRatio.toFixed(3))};
}

/** Human-readable source/status for PDF search results. Labels are diagnostic and never alter text.
 * @param {Record<string, any>} page
 */
export function getPdfPageProvenance(page = {}) {
  const record = page && typeof page === 'object' && !Array.isArray(page) ? page : {};
  const hasText = typeof record.text === 'string' && record.text.trim().length > 0;
  if (record.correction != null) {
    const needsReview = Boolean(record.correctionNeedsReview);
    return {
      kind: 'manual-correction',
      label: needsReview ? 'Correction manuelle · base à vérifier' : 'Correction manuelle',
      needsReview
    };
  }
  if (record.status === 'error' || record.extractionError) {
    return {
      kind: 'error',
      label: hasText ? 'Extraction en échec · texte conservé' : 'Extraction en échec · OCR possible',
      needsReview: true
    };
  }
  if (record.ocrError) {
    return {
      kind: 'ocr-error',
      label: hasText ? 'OCR en échec · texte conservé' : 'OCR en échec · réessayer',
      needsReview: true
    };
  }
  if (record.source === 'ocr') {
    const confidence = normalizeOCRConfidence(record.confidence);
    return {
      kind: 'ocr',
      confidence,
      label: confidence == null ? 'OCR · confiance inconnue · à vérifier' : 'OCR · ' + confidence + '% · à vérifier',
      needsReview: true
    };
  }
  if (record.source === 'pdf-text') {
    const quality = record.quality && typeof record.quality.needsReview === 'boolean'
      ? record.quality
      : assessTextLayerQuality(record.text);
    const needsReview = Boolean(quality.needsReview || record.status === 'scanned');
    return {
      kind: 'pdf-text',
      label: needsReview ? 'Couche PDF faible · OCR conseillé' : 'Texte natif PDF',
      needsReview
    };
  }
  if (record.source === 'manual') {
    return { kind: 'manual', label: 'Transcription manuelle', needsReview: false };
  }
  if (record.status === 'scanned') {
    return { kind: 'scanned', label: 'Scan · OCR requis', needsReview: true };
  }
  if (!hasText) {
    return { kind: 'empty', label: 'Aucun texte', needsReview: true };
  }
  return { kind: 'unknown', label: 'Provenance inconnue · à vérifier', needsReview: true };
}

/** Classify extracted text without rewriting it; weak layers remain visible and can be OCR-reviewed. */
export function classifyExtractedPage(text='') {
  const value=String(text||'').trim();
  const quality=assessTextLayerQuality(value);
  return {text:value,source:value?'pdf-text':'none',status:value.length>=20&&!quality.needsReview?'text':'scanned',direction:detectTextDirection(value),quality};
}

/**
 * Return the 1-based pages that still need a batch OCR pass.
 * A successful empty OCR result is not retried forever; failed attempts remain retryable.
 * Page order is preserved and manual-only pages are never overwritten by a batch.
 */
export function getPdfOCRBatchTargets(pages = []) {
  if (!Array.isArray(pages)) return [];
  const targets = [];
  pages.forEach((page, index) => {
    const record = page && typeof page === 'object' ? page : {};
    if (record.source === 'manual') return;
    const failed = Boolean(record.ocrError) || record.status === 'error';
    const notYetRecognized = record.status === 'scanned' ||
      (record.status === 'empty' && !record.lastOcrAttemptAt);
    if (failed || notYetRecognized) targets.push(index + 1);
  });
  return targets;
}



/** Merge a new OCR result without discarding the original PDF layer or a saved manual correction. */
export function mergeOCRPageResult(previousPage = {}, result = {}) {
  const previous = previousPage || {};
  const text = String(result.text || '').trim();
  const hasCorrection = previous.correction != null;
  const correction = hasCorrection ? String(previous.correction) : null;
  const correctionBaseText = hasCorrection ? String(previous.correctionBaseText ?? previous.text ?? '') : null;
  const confidence = result.confidence ?? null;
  return {
    ...previous,
    text, source: 'ocr', status: text ? 'ocr' : 'empty', confidence,
    direction: result.direction ?? detectTextDirection(text),
    correction, correctionBaseText,
    correctionNeedsReview: hasCorrection && correctionBaseText !== text,
    correctionUpdatedAt: hasCorrection ? previous.correctionUpdatedAt ?? null : null,
    lastOcrAttemptAt: typeof result.lastOcrAttemptAt === 'string' ? result.lastOcrAttemptAt : previous.lastOcrAttemptAt ?? null,
    ocrError: null,
    quality: result.quality ?? assessOCRQuality(text, confidence),
    uncertainWords: Array.isArray(result.uncertainWords) ? result.uncertainWords : [],
    wordGeometry: Array.isArray(result.wordGeometry) ? sanitizeOcrWordGeometry(result.wordGeometry) : sanitizeOcrWordGeometry(previous.wordGeometry),
    originalText: previous.originalText ?? previous.text ?? '',
    originalSource: previous.originalSource ?? previous.source ?? 'none',
    originalStatus: previous.originalStatus ?? previous.status ?? 'empty',
    originalConfidence: previous.originalConfidence ?? previous.confidence ?? null,
    originalDirection: previous.originalDirection ?? previous.direction ?? 'auto'
  };
}

/** Preserve the corpus correction separately and flag when a refreshed OCR no longer matches its saved base. */
/**
 * Merge a page checkpoint against the latest IndexedDB page.
 * Text extraction must never overwrite a concurrent manual correction or OCR result.
 * A new OCR result may refresh its raw text, but keeps the latest correction for review.
 */
export function mergePdfPageCheckpoint(currentPage = {}, incomingPage = {}) {
  const current = /** @type {Record<string, any>} */ (isPlainRecord(currentPage) ? currentPage : {});
  const incoming = /** @type {Record<string, any>} */ (isPlainRecord(incomingPage) ? incomingPage : {});
  if (!Object.keys(current).length) return { ...incoming };
  if (incoming.source === 'ocr') return mergeOCRPageResult(current, incoming);
  if (current.source === 'manual' || current.correction != null || current.source === 'ocr') return { ...current };
  if (incoming.status === 'error' && current.status !== 'pending' && current.status !== 'error') return { ...current };
  if (current.status === 'text' && incoming.source !== 'ocr') return { ...current };
  return { ...incoming };
}

export function mergeCorpusCorrectionMetadata(previous = {}, newOCRText = '', incoming = {}) {
  // Imported backups are untrusted: only a non-empty string is a correction.
  // A blank editor value is not a deletion; the explicit clear action stores null.
  const previousRecord = /** @type {Record<string, any>} */ (previous && typeof previous === 'object' && !Array.isArray(previous) ? previous : {});
  const incomingRecord = /** @type {Record<string, any>} */ (incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? incoming : {});
  const hasIncomingCorrection = typeof incomingRecord.correction === 'string' && incomingRecord.correction.trim().length > 0;
  const hasPreviousCorrection = typeof previousRecord.correction === 'string' && previousRecord.correction.trim().length > 0;
  const source = hasIncomingCorrection ? incomingRecord : hasPreviousCorrection ? previousRecord : null;
  if (!source) {
    return { correction: null, correctionBaseText: null, correctionUpdatedAt: null, correctionNeedsReview: false };
  }
  const candidateBase = source.correctionBaseText ?? source.text ?? (hasIncomingCorrection ? newOCRText : previousRecord.text ?? '');
  const baseText = typeof candidateBase === 'string' ? candidateBase : typeof source.text === 'string' ? source.text : String(newOCRText ?? '');
  const timestamp = typeof source.correctionUpdatedAt === 'string' ? source.correctionUpdatedAt : null;
  return {
    correction: source.correction,
    correctionBaseText: baseText,
    correctionUpdatedAt: timestamp,
    correctionNeedsReview: baseText !== String(newOCRText ?? '')
  };
}

/** Reports whether the required OCR/PDF runtime resources are confirmed cached for offline use. */
export function offlineResourceReport(resources = {}) {
  const required = ['pdfjs', 'pdfWorker', 'tesseractApi', 'tesseractWorker', 'arabicData', 'frenchData', 'tesseractCore'];
  const missing = required.filter(name => resources[name] !== true);
  return { ready: missing.length === 0, missing };
}


/** Valid corpus OCR targets: strict book/page bounds prevent malformed backup keys. */
const CORPUS_PAGE_LIMITS = Object.freeze({ bourda: 87, idrissiya: 66, barhout: 34 });

export function isValidCorpusOCRTarget(book, page) {
  return Object.prototype.hasOwnProperty.call(CORPUS_PAGE_LIMITS, book) &&
    Number.isInteger(page) && page >= 1 && page <= CORPUS_PAGE_LIMITS[book];
}

export function parseCorpusOCRKey(key) {
  if (typeof key !== 'string') return null;
  const match = key.match(/^(bourda|idrissiya|barhout)-([1-9]\d{0,2})$/);
  if (!match) return null;
  const book = match[1];
  const page = Number(match[2]);
  return isValidCorpusOCRTarget(book, page) ? { book, page } : null;
}

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export const MAX_CORRECTION_HISTORY_ENTRIES = 20;

/**
 * Sanitize immutable snapshots of earlier user corrections.
 * Text is preserved exactly: no trimming, Unicode normalization, spelling
 * correction, or OCR rewrite is performed.
 */
export function sanitizeCorrectionHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_CORRECTION_HISTORY_ENTRIES).map(entry => {
    if (!isPlainRecord(entry) || typeof entry.text !== 'string' || entry.text.length > 120000) return null;
    const updatedAt = typeof entry.updatedAt === 'string' && Number.isFinite(Date.parse(entry.updatedAt))
      ? entry.updatedAt : null;
    if (!updatedAt) return null;
    const baseText = typeof entry.baseText === 'string' && entry.baseText.length <= 120000
      ? entry.baseText : '';
    const action = ['saved', 'cleared', 'restored'].includes(entry.action) ? entry.action : 'saved';
    return { text: entry.text, baseText, updatedAt, action };
  }).filter(Boolean);
}

/** Append one prior correction snapshot while enforcing the local history limit. */
export function appendCorrectionHistory(history, snapshot) {
  return sanitizeCorrectionHistory([...sanitizeCorrectionHistory(history), snapshot])
    .slice(-MAX_CORRECTION_HISTORY_ENTRIES);
}

/** Sanitizes a single backup OCR record; invalid/oversized text is rejected, never truncated. */
export function sanitizeCorpusOCRRecord(value) {
  if (!isPlainRecord(value) || typeof value.text !== 'string' || value.text.length > 120000) return null;
  const text = value.text;
  const record = { text };
  if (typeof value.confidence === 'number' && Number.isFinite(value.confidence) && value.confidence >= 0 && value.confidence <= 100) record.confidence = value.confidence;
  if (isPlainRecord(value.quality)) {
    const quality = {};
    for (const key of ['arabic','latin','digits','letters','visible','letterRatio','arabicRatio','latinRatio','confidence']) {
      const n = value.quality[key];
      if (typeof n === 'number' && Number.isFinite(n) && (key.endsWith('Ratio') ? n >= 0 && n <= 1 : n >= 0 && n <= 100000)) quality[key] = n;
    }
    if (typeof value.quality.needsReview === 'boolean') quality.needsReview = value.quality.needsReview;
    if (Array.isArray(value.quality.flags)) quality.flags = value.quality.flags.filter(flag => typeof flag === 'string').slice(0, 30);
    if (Object.keys(quality).length) record.quality = quality;
  }
  if (Array.isArray(value.uncertainWords)) {
    record.uncertainWords = value.uncertainWords.slice(0, 1000).filter(word => isPlainRecord(word) && typeof word.text === 'string' && word.text.length <= 1000 && typeof word.confidence === 'number' && Number.isFinite(word.confidence) && word.confidence >= 0 && word.confidence <= 100).map(word => ({ text: word.text, confidence: word.confidence }));
  }
  if (Array.isArray(value.wordGeometry)) record.wordGeometry = sanitizeOcrWordGeometry(value.wordGeometry);
  if (typeof value.correction === 'string' && value.correction.trim() && value.correction.length <= 120000) {
    record.correction = value.correction;
    record.correctionBaseText = typeof value.correctionBaseText === 'string' && value.correctionBaseText.length <= 120000 ? value.correctionBaseText : text;
    record.correctionNeedsReview = record.correctionBaseText !== text;
    if (typeof value.correctionUpdatedAt === 'string' && Number.isFinite(Date.parse(value.correctionUpdatedAt))) record.correctionUpdatedAt = value.correctionUpdatedAt;
  }
  const correctionHistory = sanitizeCorrectionHistory(value.correctionHistory);
  if (correctionHistory.length) record.correctionHistory = correctionHistory;
  if (typeof value.ocrError === 'string') record.ocrError = value.ocrError.slice(0, 240);
  if (typeof value.lastOcrAttemptAt === 'string' && Number.isFinite(Date.parse(value.lastOcrAttemptAt))) record.lastOcrAttemptAt = value.lastOcrAttemptAt;
  return record;
}

/** Import only known corpus keys and well-formed records; hostile/malformed entries are skipped. */
export function sanitizeCorpusOCRMap(value) {
  if (!isPlainRecord(value)) return {};
  const result = {};
  for (const [key, raw] of Object.entries(value)) {
    const target = parseCorpusOCRKey(key);
    if (!target) continue;
    const record = sanitizeCorpusOCRRecord(raw);
    if (!record) continue;
    result[key] = record;
    if (Object.keys(result).length >= 187) break;
  }
  return result;
}

/** Local correction backup projection accepts strings only and valid corpus page keys. */
export function sanitizeCorpusCorrectionMap(value) {
  if (!isPlainRecord(value)) return {};
  const result = {};
  for (const [key, text] of Object.entries(value)) {
    if (parseCorpusOCRKey(key) && typeof text === 'string' && text.length <= 120000) result[key] = text;
    if (Object.keys(result).length >= 187) break;
  }
  return result;
}

/** Safe library projection: keep page diagnostics visible after documents are reopened. */
export function projectStoredPdfPage(page = {}) {
  return {
    page: page.page ?? null,
    status: page.status ?? 'empty',
    source: page.source ?? 'none',
    direction: page.direction ?? detectTextDirection(page.text ?? ''),
    confidence: page.confidence ?? null,
    text: String(page.text ?? ''),
    correction: page.correction ?? null,
    correctionBaseText: page.correctionBaseText ?? null,
    correctionNeedsReview: page.correctionNeedsReview === true,
    correctionUpdatedAt: page.correctionUpdatedAt ?? null,
    ...(sanitizeCorrectionHistory(page.correctionHistory).length
      ? { correctionHistory: sanitizeCorrectionHistory(page.correctionHistory) } : {}),
    originalText: page.originalText ?? null,
    originalSource: page.originalSource ?? null,
    originalStatus: page.originalStatus ?? null,
    originalConfidence: page.originalConfidence ?? null,
    originalDirection: page.originalDirection ?? null,
    error: page.error ?? null,
    extractionError: page.extractionError ?? null,
    ocrError: page.ocrError ?? null,
    quality: page.quality ?? null,
    uncertainWords: Array.isArray(page.uncertainWords) ? page.uncertainWords.slice() : [],
    wordGeometry: sanitizeOcrWordGeometry(page.wordGeometry),
    lastOcrAttemptAt: page.lastOcrAttemptAt ?? null
  };
}

/** Validates a cached/fetched offline asset without consuming the original response body. */
export async function isOfflineAssetResponseUsable(response, url = '') {
  if (!response || response.ok !== true || response.type === 'opaque') return false;
  const status = Number(response.status);
  // Offline runtime assets must be complete responses; never persist a 206 partial body as a worker/model.
  if (status !== 200) return false;
  const length = response.headers?.get?.('content-length');
  if (length != null && Number(length) === 0) return false;

  const cleanUrl = String(url).split(/[?#]/, 1)[0].toLowerCase();
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) return false;
  const isScript = /\.(?:mjs|js)$/.test(cleanUrl) || cleanUrl.endsWith('+esm');
  const isWasm = cleanUrl.endsWith('.wasm');
  const isGzipModel = cleanUrl.endsWith('.traineddata.gz');
  if (isScript && contentType && !/(?:javascript|ecmascript|text\/plain)/.test(contentType)) return false;
  if (isWasm && contentType && !/(?:wasm|octet-stream)/.test(contentType)) return false;
  if (isGzipModel && contentType && !/(?:gzip|octet-stream)/.test(contentType)) return false;

  try {
    // Consume the complete cloned body before declaring an asset offline-ready.
    // A prefix-only probe can accept a truncated HTTP 200 response and cache a broken worker/model.
    const reader = response.clone().body?.getReader();
    if (!reader) return false;
    const sample = [];
    let byteCount = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      const chunk = next.value;
      if (!chunk?.byteLength) continue;
      byteCount += chunk.byteLength;
      if (sample.length < 64) {
        const remaining = 64 - sample.length;
        sample.push(...chunk.subarray(0, remaining));
      }
    }
    if (!sample.length) return false;
    const expectedLength = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(expectedLength) && expectedLength > 0 && byteCount !== expectedLength) return false;
    if (isGzipModel && (sample.length < 2 || sample[0] !== 0x1f || sample[1] !== 0x8b)) return false;
    if (isWasm && (sample.length < 4 || sample[0] !== 0x00 || sample[1] !== 0x61 || sample[2] !== 0x73 || sample[3] !== 0x6d)) return false;
    const preview = new TextDecoder().decode(new Uint8Array(sample)).trimStart().toLowerCase();
    if (preview.startsWith('<!doctype html') || preview.startsWith('<html')) return false;
    if (isScript) {
      // Some CDNs/proxies return short JSON/plain-text error payloads with a
      // JavaScript MIME type. Don't mark those as offline-ready scripts.
      const scriptPreview = preview.replace(/^\\uFEFF/, '').trimStart();
      if (/^(?:\\{\\s*["']?(?:error|errors|message|status|code|detail)\\b|\\[\\s*\\{)/.test(scriptPreview)) return false;
      if (/^(?:not found|forbidden|unauthorized|access denied|bad gateway|service unavailable|internal server error|too many requests|upstream error|error(?:\\b|:))/i.test(scriptPreview)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Confirms a Tesseract core wrapper and matching WASM are cached under the exact version prefix. */
export function hasCachedTesseractCorePair(urls = [], prefix = '') {
  const entries = (Array.isArray(urls) ? urls : []).map(value => String(value).split(/[?#]/, 1)[0]);
  const exactPrefix = String(prefix || '').replace(/\/?$/, '/');
  const wrappers = entries.filter(url => url.startsWith(exactPrefix) && /tesseract-core(?:-[a-z0-9-]+)?\.wasm\.js$/.test(url));
  return wrappers.some(wrapper => entries.includes(wrapper.replace(/\.js$/, '')));
}

/** Conservative confidence mapping. Align duplicate OCR tokens by occurrence; if counts differ, skip that token to avoid false highlights. Source text and spacing are preserved. */
export function highlightUncertainTokens(text = '', words = []) {
  const source = String(text ?? '');
  const keyOf = value => normalizeSearchText(value).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const confidenceByToken = new Map();
  for (const word of (Array.isArray(words) ? words : [])) {
    const key = keyOf(word?.text || '');
    if (!key) continue;
    const raw = word?.confidence;
    const confidence = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw);
    if (!confidenceByToken.has(key)) confidenceByToken.set(key, []);
    confidenceByToken.get(key).push(confidence);
  }
  const matcher = /[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+/gu;
  const tokens = [...source.matchAll(matcher)];
  const sourceCounts = new Map();
  for (const match of tokens) {
    const key = keyOf(match[0]);
    if (key) sourceCounts.set(key, (sourceCounts.get(key) || 0) + 1);
  }
  const seen = new Map();
  const segments = [];
  for (const match of tokens) {
    const value = match[0];
    const key = keyOf(value);
    let confidence = null;
    if (key) {
      const occurrence = seen.get(key) || 0;
      seen.set(key, occurrence + 1);
      const values = confidenceByToken.get(key) || [];
      // Exact counts allow occurrence-level alignment. When counts differ, the
      // OCR token list is incomplete/ambiguous: flag every matching occurrence
      // using the lowest known confidence rather than hiding possible errors.
      if (values.length === sourceCounts.get(key)) confidence = values[occurrence] ?? null;
      else {
        const known = values.filter(value => value != null);
        if (known.length) confidence = Math.min(...known);
      }
    }
    segments.push({ text: value, uncertain: confidence != null && confidence < 55, confidence: confidence ?? null });
  }
  return segments;
}
