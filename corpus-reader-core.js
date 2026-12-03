/** Return every scanned corpus page in its canonical one-based order. */
export function buildCorpusPageSequence(pageCount) {
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 10000) {
    throw new RangeError('Page count must be an integer between 1 and 10000.');
  }
  return Array.from({ length: pageCount }, (_, index) => index + 1);
}
