/** Copy PDF bytes before passing them to PDF.js; its worker may transfer/detach the typed array. */
export function clonePdfBytesForWorker(value) {
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  if (Array.isArray(value)) return Uint8Array.from(value);
  throw new TypeError('Données PDF invalides : octets attendus.');
}

export function normalizeSearchText(value=''){return String(value).normalize('NFC').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[ى]/g,'ي').replace(/[ة]/g,'ه').toLocaleLowerCase();}
export function assessOCRQuality(text='',confidence=null){const value=String(text||'');const arabic=(value.match(/[\u0600-\u06FF]/g)||[]).length;const digits=(value.match(/[0-9٠-٩]/g)||[]).length;const letters=(value.match(/[A-Za-z\u0600-\u06FF]/g)||[]).length;const ratio=value.length?arabic/value.length:0;const flags=[];if(value.trim().length<20)flags.push('texte très court');if(ratio<0.25)flags.push('peu de caractères arabes');if(digits>=5&&digits>arabic*.35)flags.push('beaucoup de chiffres parasites');if(confidence!=null&&confidence<55)flags.push('confiance OCR basse');return {arabic,digits,letters,arabicRatio:ratio,confidence,needsReview:flags.length>0,flags};}
export function searchPages(pages=[],query=''){const q=normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);if(!q.length)return[];return pages.map((p,i)=>({...p,page:p.page??i+1})).filter(p=>q.every(term=>normalizeSearchText(p.text||'').includes(term))).map(p=>({page:p.page,preview:String(p.text||'').slice(0,180)}));}
export function extractPageText(items=[]){let out='';for(const item of items){const text=String(item?.str||'');if(!text)continue;out+=text+(item.hasEOL?'\n':' ');}return out.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();}

/** Returns OCR tokens below the review-confidence threshold. Never changes recognized text. */
export function extractUncertainWords(words = [], threshold = 55) {
  return (Array.isArray(words) ? words : []).map(word => {
    const text = String(word?.text || '').trim();
    const rawConfidence = word?.confidence;
    const confidence = rawConfidence == null || rawConfidence === '' ? NaN : Number(rawConfidence);
    return { text, confidence };
  }).filter(word => word.text && Number.isFinite(word.confidence) && word.confidence < threshold)
    .map(word => ({ text: word.text, confidence: Math.round(word.confidence) }));
}

/** Classify a page's extracted text without altering its source. Short text layers are treated as scan candidates. */
export function classifyExtractedPage(text='') {
  const value=String(text||'').trim();
  return { text:value, source:value?'pdf-text':'none', status:value.length>=8?'text':'scanned' };
}


/** Reports whether the required OCR/PDF runtime resources are confirmed cached for offline use. */
export function offlineResourceReport(resources = {}) {
  const required = ['pdfjs', 'pdfWorker', 'tesseractApi', 'tesseractWorker', 'arabicData', 'frenchData', 'tesseractCore'];
  const missing = required.filter(name => resources[name] !== true);
  return { ready: missing.length === 0, missing };
}


/** Safe library projection: keep page diagnostics visible after documents are reopened. */
export function projectStoredPdfPage(page = {}) {
  return {
    page: page.page ?? null,
    status: page.status ?? 'empty',
    source: page.source ?? 'none',
    confidence: page.confidence ?? null,
    text: String(page.text ?? ''),
    correction: page.correction ?? null,
    error: page.error ?? null,
    ocrError: page.ocrError ?? null,
    quality: page.quality ?? null,
    uncertainWords: Array.isArray(page.uncertainWords) ? page.uncertainWords.slice() : [],
    lastOcrAttemptAt: page.lastOcrAttemptAt ?? null
  };
}

/** Confirms a Tesseract core wrapper and its matching WASM binary are both cached. */
export function hasCachedTesseractCorePair(urls = [], prefix = '') {
  const entries = (Array.isArray(urls) ? urls : []).map(value => String(value).split(/[?#]/, 1)[0]);
  const wrappers = entries.filter(url => url.startsWith(prefix) && /tesseract-core(?:-[a-z0-9-]+)?\.wasm\.js$/.test(url));
  return wrappers.some(wrapper => entries.includes(wrapper.replace(/\.js$/, '')));
}

/** Token-level confidence map for OCR text. Source text and spacing are preserved. */
export function highlightUncertainTokens(text = '', words = []) {
  const source = String(text ?? '');
  const confidenceByToken = new Map();
  const keyOf = value => normalizeSearchText(value).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  for (const word of (Array.isArray(words) ? words : [])) {
    const key = keyOf(word?.text || '');
    const confidence = Number(word?.confidence);
    if (word?.confidence == null || word.confidence === '' || !key || !Number.isFinite(confidence) || confidence >= 55) continue;
    const previous = confidenceByToken.get(key);
    confidenceByToken.set(key, previous == null ? confidence : Math.min(previous, confidence));
  }
  const segments = [];
  const matcher = /[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+/gu;
  for (const match of source.matchAll(matcher)) {
    const value = match[0];
    const key = keyOf(value);
    const confidence = key ? confidenceByToken.get(key) : undefined;
    segments.push({ text: value, uncertain: confidence != null, confidence: confidence ?? null });
  }
  return segments;
}
