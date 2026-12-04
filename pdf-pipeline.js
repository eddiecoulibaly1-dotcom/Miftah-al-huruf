/* Page-by-page PDF extraction orchestration.
 * Inject PDF.js and OCR adapters so this core remains testable and offline-capable.
 * Source text is never normalized, corrected, or paraphrased here.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MiftahPdfPipeline = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const MIN_NATIVE_CHARS = 8;

  function rawTextFromContent(content) {
    const items = content && Array.isArray(content.items) ? content.items : [];
    return items.map(item => typeof item.str === "string" ? item.str : "").join("");
  }

  function classifyText(text) {
    if (typeof text !== "string" || text.trim().length === 0) return "empty";
    return text.trim().length < MIN_NATIVE_CHARS ? "scanned" : "text";
  }

  async function extractDocument(pdf, options = {}) {
    if (!pdf || !Number.isInteger(pdf.numPages) || typeof pdf.getPage !== "function") {
      throw new TypeError("Document PDF.js invalide");
    }
    const ocr = options.ocr;
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
    const pages = [];
    const total = pdf.numPages;

    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      let result = { page: pageNumber, status: "processing", text: "", origin: "none", confidence: null, error: null };
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const nativeText = rawTextFromContent(content);
        const nativeStatus = classifyText(nativeText);
        if (nativeStatus === "text") {
          result = { ...result, status: "text", text: nativeText, origin: "pdf-text-layer" };
        } else if (typeof ocr === "function") {
          const recognized = await ocr(page, { pageNumber, total, languages: options.languages || ["ara", "fra"] });
          const recognizedText = recognized && typeof recognized.text === "string" ? recognized.text : "";
          result = {
            ...result,
            status: recognizedText.trim() ? "ocr-unverified" : "empty",
            text: recognizedText,
            origin: recognizedText.trim() ? "ocr" : "none",
            confidence: Number.isFinite(recognized && recognized.confidence) ? recognized.confidence : null
          };
        } else {
          result = { ...result, status: nativeStatus, text: nativeText, origin: nativeText.trim() ? "pdf-text-layer" : "none" };
        }
      } catch (error) {
        result = { ...result, status: "error", error: String(error && error.message ? error.message : error) };
      }
      pages.push(Object.freeze(result));
      onProgress(Object.freeze({ completed: pageNumber, total, page: pageNumber, status: result.status }));
    }
    return Object.freeze({ total, pages: Object.freeze(pages) });
  }

  return Object.freeze({ rawTextFromContent, classifyText, extractDocument });
});
