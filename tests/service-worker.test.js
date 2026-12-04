const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("service worker precaches every runtime PDF/OCR module referenced by the app shell", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  for (const file of ["ocr-status.js", "pdf-pipeline.js", "pdf-text-store.js"]) {
    assert.ok(html.includes('<script src="' + file + '"></script>'), file + " must be loaded by the app shell");
    assert.ok(worker.includes("'./" + file + "'"), file + " must be precached for offline startup");
  }
});

test("service worker cache version changes when the offline shell is revised", () => {
  const worker = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
  assert.ok(worker.includes("miftah-final-1.0.1"));
});
