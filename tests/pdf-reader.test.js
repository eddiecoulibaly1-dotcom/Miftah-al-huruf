const test = require("node:test");
const assert = require("node:assert/strict");
const reader = require("../pdf-reader.js");

test("extrait le texte PDF sans altérer les caractères ni les retours de ligne", () => {
  const input = [{str:"بِسْمِ اللهِ",hasEOL:true},{str:"Texte français",hasEOL:false}];
  assert.equal(reader.pageText(input), "بِسْمِ اللهِ\nTexte français");
});
test("reconnaît le script arabe pour le sens RTL", () => {
  assert.equal(reader.isArabic("بسم الله"), true);
  assert.equal(reader.isArabic("Document français"), false);
});
test("ne prétend pas qu'une page image a été OCRisée", () => {
  assert.equal(reader.statusFor("   "), "scanned");
  assert.equal(reader.statusFor("النص الأصلي"), "pdf-text-layer");
});
