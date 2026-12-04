const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyText, rawTextFromContent, extractDocument } = require("../pdf-pipeline.js");

test("preserves Arabic, French, item order and PDF.js line endings", () => {
  const source = "بِسْمِ اللَّهِ\nAl-Burda";
  assert.equal(rawTextFromContent({ items: [{ str: "بِسْمِ اللَّهِ", hasEOL: true }, { str: "Al-Burda" }] }), source);
});

test("classifies empty, short scanned candidate and usable native text", () => {
  assert.equal(classifyText("  \n "), "empty");
  assert.equal(classifyText("abc"), "scanned");
  assert.equal(classifyText("This is native PDF text"), "text");
});

test("processes pages sequentially, invokes OCR only when native text is insufficient and preserves order", async () => {
  const calls = [], progress = [];
  const pdf = {
    numPages: 3,
    async getPage(n) {
      calls.push("page:" + n);
      return { async getTextContent() { return { items: [{ str: n === 1 ? "Native searchable page text" : n === 2 ? "" : "Third page text is here" }] }; } };
    }
  };
  const result = await extractDocument(pdf, {
    ocr: async (_page, meta) => { calls.push("ocr:" + meta.pageNumber); return { text: "نص تجريبي", confidence: 71 }; },
    onProgress: item => progress.push(item.completed)
  });
  assert.deepEqual(calls, ["page:1", "page:2", "ocr:2", "page:3"]);
  assert.deepEqual(result.pages.map(p => p.page), [1, 2, 3]);
  assert.deepEqual(result.pages.map(p => p.status), ["text", "ocr-unverified", "text"]);
  assert.deepEqual(progress, [1, 2, 3]);
  assert.equal(result.pages[1].confidence, 71);
});

test("marks low-confidence OCR explicitly without altering its text", async () => {
  const text = "نَصٌّ أَصْلِيّ";
  const pdf = { numPages: 1, async getPage() { return { async getTextContent() { return { items: [] }; } }; } };
  const result = await extractDocument(pdf, { ocr: async () => ({ text, confidence: 22 }) });
  assert.equal(result.pages[0].status, "ocr-low-confidence");
  assert.equal(result.pages[0].text, text);
});

test("records a page failure and continues with later pages", async () => {
  const pdf = {
    numPages: 2,
    async getPage(n) {
      if (n === 1) throw new Error("corrupt page");
      return { async getTextContent() { return { items: [{ str: "A valid second page text" }] }; } };
    }
  };
  const result = await extractDocument(pdf);
  assert.equal(result.pages[0].status, "error");
  assert.equal(result.pages[1].status, "text");
});

test("isolates progress callback failures from extraction", async () => {
  const pdf = { numPages: 1, async getPage() { return { async getTextContent() { return { items: [{ str: "A valid text page" }] }; } }; } };
  const result = await extractDocument(pdf, { onProgress() { throw new Error("UI disposed"); } });
  assert.equal(result.pages[0].status, "text");
  assert.equal(result.progressCallbackErrors, 1);
});

test("rejects invalid documents and supports cancellation before the next page", async () => {
  await assert.rejects(() => extractDocument({ numPages: 0, getPage() {} }), TypeError);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => extractDocument({ numPages: 1, getPage() {} }, { signal: controller.signal }), { name: "AbortError" });
});
