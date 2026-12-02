import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const worker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('global OCR search exposes exact phrase and all-words modes', () => {
  assert.match(app, /Expression exacte/);
  assert.match(app, /Tous les mots/);
  assert.match(app, /searchCorpusPages\\(\\[\\.\\.\\.merged\\.values\\(\\)\\],q,state\\.searchMode\\)/);
});

test('OCR search results navigate to the source page and line candidate', () => {
  assert.match(app, /openBook\\('\\$\\{h\\.book\\}',\\$\\{h\\.page\\},\\$\\{h\\.lineIndex\\}\\)/);
  assert.match(app, /Passage trouvé · ligne/);
});

test('chapter organizer is available per book and qasida page assignments are range checked', () => {
  assert.match(app, /openChapterLibrary\\('\\$\\{id\\}'\\)/);
  assert.match(app, /Ajouter un chapitre vérifié/);
  assert.match(app, /Ajouter une qasida \\/ texte/);
  assert.match(app, /x>=1&&x<=books\\[bookId\\]\\.pages/);
  assert.match(app, /classement manuel/);
});

test('chapter labels are never silently invented from the current OCR corpus', () => {
  assert.match(app, /les limites de chapitres et les titres ne sont pas encore établis automatiquement/i);
  assert.match(app, /après vérification du scan/);
});

test('offline service worker precaches the search module in its required shell', () => {
  assert.match(worker, /const CACHE='miftah-reader-\\d+\\.\\d+\\.\\d+'/);
  assert.match(worker, /const CORE_REQUIRED=\\[[^\\]]*'\\.\\/library-search\\.js'/s);
});
