/* Page-by-page PDF extraction orchestration.
 * PDF.js and OCR engines are injected by the host application.
 * Source text is preserved verbatim; this module never repairs or paraphrases it.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MiftahPdfPipeline = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const MIN_NATIVE_CHARS = 8;

  function rawTextFromContent(content) {
    const items = content && Array.isArray(content.items) ? content.items : [];
    return items.map(item => {
      const value = item && typeof item.str === "string" ? item.str : "";
      return value + (item && item.hasEOL ? "\n" : "");
    }).join("");
  }

  function classifyText(text) {
    if (typeof text !== "string" || text.trim().length === 0) return "empty";
    return text.trim().length < MIN_NATIVE_CHARS ? "scanned" : "text";
  }

  function abortError() {
    const error = new Error("Extraction PDF interrompue");
    error.name = "AbortError";
    return error;
  }

  async function extractDocument(pdf, options = {}) {
    if (!pdf || !Number.isInteger(pdf.numPages) || pdf.numPages < 1 || typeof pdf.getPage !== "function") {
      throw new TypeError("Document PDF.js invalide");
    }
    const ocr = options.ocr;
    if (ocr != null && typeof ocr !== "function") throw new TypeError("Adaptateur OCR invalide");
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
    const minConfidence = Number.isFinite(options.minConfidence) ? options.minConfidence : 70;
    const languages = Array.isArray(options.languages) ? options.languages.slice() : ["ara", "fra"];
    const pages = [];
    const total = pdf.numPages;
    let progressCallbackErrors = 0;

    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      if (options.signal && options.signal.aborted) throw abortError();
      let result = { page: pageNumber, status: "processing", text: "", origin: "none", confidence: null, error: null };
      try {
        const page = await pdf.getPage(pageNumber);
        if (!page || typeof page.getTextContent !== "function") throw new TypeError("Page PDF invalide");
        const content = await page.getTextContent();
        const nativeText = rawTextFromContent(content);
        const nativeStatus = classifyText(nativeText);
        if (nativeStatus === "text") {
          result = { ...result, status: "text", text: nativeText, origin: "pdf-text-layer" };
        } else if (typeof ocr === "function") {
          const recognized = await ocr(page, { pageNumber, total, languages: languages.slice(), signal: options.signal });
          const recognizedText = recognized && typeof recognized.text === "string" ? recognized.text : "";
          const confidence = Number.isFinite(recognized && recognized.confidence) ? recognized.confidence : null;
          const hasText = recognizedText.trim().length > 0;
          const status = !hasText ? "empty" : confidence !== null && confidence < minConfidence ? "ocr-low-confidence" : "ocr-unverified";
          result = { ...result, status, text: recognizedText, origin: hasText ? "ocr" : "none", confidence };
        } else {
          result = { ...result, status: nativeStatus, text: nativeText, origin: nativeText.trim() ? "pdf-text-layer" : "none" };
        }
      } catch (error) {
        if (error && error.name === "AbortError") throw error;
        result = { ...result, status: "error", error: String(error && error.message ? error.message : error) };
      }
      pages.push(Object.freeze(result));
      try {
        onProgress(Object.freeze({ completed: pageNumber, total, page: pageNumber, status: result.status }));
      } catch (_) {
        progressCallbackErrors += 1;
      }
    }
    return Object.freeze({ total, pages: Object.freeze(pages), progressCallbackErrors });
  }

  return Object.freeze({ rawTextFromContent, classifyText, extractDocument });
});
