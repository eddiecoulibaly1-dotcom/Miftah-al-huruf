/** Local OCR corpus search. Normalization is lookup-only; source transcription is never rewritten. */
export function normalizeLookup(value = '') {
  return String(value).normalize('NFKC')
    .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200C-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[ک]/g, 'ك').replace(/[ی]/g, 'ي')
    .normalize('NFD').replace(/[\p{M}]/gu, '').toLocaleLowerCase()
    .replace(/\s+/g, ' ').trim();
}

/**
 * Search exact phrases or all query words within individual OCR lines.
 * Each returned line is a navigable verse/passage candidate, not a verified verse boundary.
 */
export function searchCorpusPages(pages = [], query = '', mode = 'phrase') {
  const normalizedQuery = normalizeLookup(query);
  if (!normalizedQuery) return [];
  const terms = normalizedQuery.split(' ').filter(Boolean);
  const results = [];
  for (const page of Array.isArray(pages) ? pages : []) {
    if (!page || typeof page.text !== 'string' || !page.text.trim()) continue;
    const lines = page.text.split(/\r?\n/);
    let pageMatched = false;
    lines.forEach((rawLine, lineIndex) => {
      const line = rawLine.trim();
      if (!line) return;
      const normalizedLine = normalizeLookup(line);
      const matched = mode === 'words'
        ? terms.every(term => normalizedLine.includes(term))
        : normalizedLine.includes(normalizedQuery);
      if (!matched) return;
      pageMatched = true;
      results.push({
        book: page.book, page: Number(page.page), lineIndex,
        text: line, direction: /[\u0600-\u08FF]/u.test(line) ? 'rtl' : 'ltr',
        matchMode: mode, provenance: page.provenance || page.source || 'OCR'
      });
    });
    // Multi-line exact phrases are still discoverable; route to the page and label the passage as multi-line.
    if (!pageMatched && mode === 'phrase' && normalizeLookup(page.text).includes(normalizedQuery)) {
      results.push({
        book: page.book, page: Number(page.page), lineIndex: -1,
        text: page.text.trim().slice(0, 500), direction: /[\u0600-\u08FF]/u.test(page.text) ? 'rtl' : 'ltr',
        matchMode: 'phrase-page', provenance: page.provenance || page.source || 'OCR'
      });
    }
  }
  return results.sort((a, b) => String(a.book).localeCompare(String(b.book)) || a.page - b.page || a.lineIndex - b.lineIndex);
}
