const test = require("node:test");
const assert = require("node:assert/strict");
const OCR = require("../ocr-status.js");

test("distinguishes absent entries from image-only pages", () => {
  assert.equal(OCR.classify(null), "missing");
  assert.equal(OCR.classify({ book: "bourda", page: 87, text: "  " }), "image-only");
  assert.equal(OCR.label({ text: "" }), "Image source — sans transcription");
});

test("marks extracted text unverified unless an explicit human validation exists", () => {
  const candidate = { text: "نص عربي", source: "OCR" };
  assert.equal(OCR.classify(candidate), "unverified");
  assert.equal(OCR.classify({ ...candidate, verified: true }), "verified");
  assert.equal(OCR.classify({ ...candidate, verificationStatus: "verified" }), "verified");
});

test("does not modify OCR source text", () => {
  const source = "  مُحَمَّدٌ\n";
  const record = { text: source };
  OCR.classify(record);
  assert.equal(record.text, source);
});

test("summarizes the three corpus sizes and empty transcription records", () => {
  const rows = [
    { book: "bourda", page: 1, text: "نص" },
    { book: "bourda", page: 2, text: "" },
    { book: "idrissiya", page: 1, text: "نص", verified: true },
    { book: "barhout", page: 34, text: "" }
  ];
  const summary = OCR.summarize(rows);
  assert.deepEqual(
    Object.fromEntries(Object.entries(summary).map(([key, value]) => [key, value.total])),
    { bourda: 87, idrissiya: 66, barhout: 34 }
  );
  assert.equal(summary.bourda.text, 1);
  assert.equal(summary.bourda.imageOnly, 1);
  assert.equal(summary.idrissiya.verified, 1);
  assert.equal(summary.barhout.imageOnly, 1);
});

test("reports duplicate and out-of-range page records without silently dropping them", () => {
  const summary = OCR.summarize([
    { book: "bourda", page: 1, text: "a" },
    { book: "bourda", page: 1, text: "b" },
    { book: "bourda", page: 88, text: "c" }
  ]);
  assert.equal(summary.bourda.duplicates, 1);
  assert.equal(summary.bourda.outOfRange, 1);
});

test("distinguishes an analyzed empty page from a scan that needs OCR", () => {
  assert.equal(OCR.classify({ book: "barhout", page: 1, extractionStatus: "empty", text: "" }), "empty");
  assert.equal(OCR.label({ extractionStatus: "scanned" }), "Page scannée — OCR requis");
  assert.equal(OCR.classify({ ocrStatus: "processing" }), "processing");
  assert.equal(OCR.classify({ status: "error" }), "error");
  assert.equal(OCR.classify({ text: "" }), "image-only");
});

test("summarizes extraction states without treating them as verified text", () => {
  const summary = OCR.summarize([
    { book: "barhout", page: 1, extractionStatus: "empty", text: "" },
    { book: "barhout", page: 2, extractionStatus: "scanned", text: "" },
    { book: "barhout", page: 3, extractionStatus: "error", text: "" },
    { book: "barhout", page: 4, text: "نص غير محقق" }
  ]);
  assert.equal(summary.barhout.empty, 1);
  assert.equal(summary.barhout.scanned, 1);
  assert.equal(summary.barhout.errors, 1);
  assert.equal(summary.barhout.unverified, 1);
  assert.equal(summary.barhout.text, 1);
});
