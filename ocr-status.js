/* Pure OCR metadata helpers. They never alter or normalize source text. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MiftahOCRStatus = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PAGE_LIMITS = Object.freeze({ bourda: 87, idrissiya: 66, barhout: 34 });

  function classify(record) {
    if (!record || typeof record !== "object") return "missing";
    if (typeof record.text !== "string" || record.text.trim().length === 0) return "image-only";
    if (record.verified === true || record.verificationStatus === "verified") return "verified";
    return "unverified";
  }

  function label(record) {
    return ({
      missing: "Aucune entrée OCR",
      "image-only": "Image source — sans transcription",
      unverified: "OCR disponible — à vérifier",
      verified: "Transcription vérifiée"
    })[classify(record)];
  }

  function summarize(records) {
    const summary = {};
    Object.entries(PAGE_LIMITS).forEach(([book, total]) => {
      summary[book] = { total, entries: 0, text: 0, imageOnly: 0, verified: 0, unverified: 0, duplicates: 0, outOfRange: 0 };
    });
    const seen = new Set();
    (Array.isArray(records) ? records : []).forEach(record => {
      if (!record || typeof record !== "object" || !summary[record.book]) return;
      const item = summary[record.book];
      item.entries += 1;
      const key = record.book + ":" + record.page;
      if (seen.has(key)) item.duplicates += 1;
      seen.add(key);
      if (!Number.isInteger(record.page) || record.page < 1 || record.page > item.total) item.outOfRange += 1;
      const status = classify(record);
      if (status === "image-only") item.imageOnly += 1;
      if (status === "verified") item.verified += 1;
      if (status === "unverified") item.unverified += 1;
      if (status === "verified" || status === "unverified") item.text += 1;
    });
    return summary;
  }

  return Object.freeze({ PAGE_LIMITS, classify, label, summarize });
});
