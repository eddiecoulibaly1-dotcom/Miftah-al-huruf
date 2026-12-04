const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyText, rawTextFromContent, extractDocument } = require("../pdf-pipeline.js");

test("keeps PDF text-layer characters byte-for-byte at JS string level", () => {
  const source = "بِسْمِ اللَّهِ\nAl-Burda";
  assert.equal(rawTextFromContent({ items: [{ str: "بِسْمِ اللَّهِ" }, { str: "\nAl-Burda" }] }), source);
});

test("classifies empty, short scanned candidate and usable native text", () => {
  assert.equal(classifyText("  \n "), "empty");
  assert.equal(classifyText("abc"), "scanned");
  assert.equal(classifyText("This is native PDF text"), "text");
});

test("processes pages sequentially, invokes OCR only when native text is insufficient and preserves order", async () => {
  const calls = [];
  const progress = [];
  const pdf = {
    numPages: 3,
    async getPage(n) {
      calls.push("page:" + n);
      return {
        async getTextContent() {
          return { items: [{ str: n === 1 ? "Native searchable page text" : n === 2 ? "" : "Third page text is here" }] };
        }
      };
    }
  };
  const result = await extractDocument(pdf, {
    ocr: async (_page, meta) => {
      calls.push("ocr:" + meta.pageNumber);
      return { text: "نص تجريبي", confidence: 71 };
    },
    onProgress: item => progress.push(item.completed)
  });
  assert.deepEqual(calls, ["page:1", "page:2", "page:3", "ocr:2"]);
  assert.deepEqual(result.pages.map(p => p.page), [1, 2, 3]);
  assert.deepEqual(result.pages.map(p => p.status), ["text", "ocr-unverified", "text"]);
  assert.deepEqual(progress, [1, 2, 3]);
  assert.equal(result.pages[1].confidence, 71);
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
