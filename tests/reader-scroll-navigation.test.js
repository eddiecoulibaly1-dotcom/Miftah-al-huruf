import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('corpus reader exposes a continuous vertical scroll mode with lazy page images', () => {
  assert.match(app, /mode==='scroll'/);
  assert.match(app, /reader-scroll-list/);
  assert.match(app, /reader-scroll-item/);
  assert.match(app, /loading="\x27\+\(pageNo===1\?\x27eager\x27:\x27lazy\x27\)\+\x27"/);
  assert.match(app, /openBook\(id,p=1,lineIndex=null\)/);
});

test('page controls navigate inside the continuous reader without replacing the whole document', () => {
  assert.match(app, /function scrollCorpusToPage\(pageNo\)/);
  assert.match(app, /scrollIntoView/);
  assert.match(app, /behavior:\x27smooth\x27/);
  assert.match(app, /block:\x27start\x27/);
  assert.match(app, /id="readerPageCounter"/);
  assert.match(app, /Défilement/);
  assert.match(app, /function observeCorpusScrollPages\(\)/);
  assert.match(app, /new IntersectionObserver/);
  assert.match(app, /data-corpus-page/);
  assert.match(app, /state\.p=pageNo/);
});

test('each continuous page can open its exact text or single-page original view', () => {
  assert.match(app, /function openBookTextFromScroll\(pageNo\)/);
  assert.match(app, /function openBookPageFromScroll\(pageNo\)/);
  assert.match(app, /Lire le texte/);
  assert.match(app, /Vue page/);
});

test('chapter catalog has a search field for chapter, qasida and source page labels', () => {
  assert.match(app, /chapterQuery/);
  assert.match(app, /chapterSearch/);
  assert.match(app, /Rechercher un chapitre, une qasida ou une page/);
  assert.match(app, /matchingChapters=list\.filter/);
  assert.match(app, /Aucun chapitre, qasida ou numéro de page ne correspond/);
});

test('mobile document reading keeps vertical touch scrolling enabled', () => {
  assert.match(html, /body\{overflow-y:auto/);
  assert.match(html, /touch-action:pan-y/);
  assert.match(html, /reader-scroll-list/);
  assert.match(html, /scroll-margin-top:132px/);
});
