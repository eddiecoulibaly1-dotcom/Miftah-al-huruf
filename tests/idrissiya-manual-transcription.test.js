import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const transcription = JSON.parse(readFileSync(new URL('../data/idrissiya-manual-transcription.json', import.meta.url), 'utf8'));
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('Idrissiya user transcription contains all 66 ordered non-empty source pages', () => {
  assert.equal(transcription.book, 'idrissiya');
  assert.equal(transcription.pageCount, 66);
  assert.equal(transcription.pages.length, 66);
  assert.deepEqual(transcription.pages.map(page => page.page), Array.from({ length: 66 }, (_, index) => index + 1));
  assert.ok(transcription.pages.every(page => typeof page.text === 'string' && page.text.trim().length > 0));
  assert.ok(transcription.pages.every(page => typeof page.sourceLabel === 'string' && page.sourceLabel.includes('Page')));
  assert.ok(transcription.pages.every(page => !page.text.includes('<PARSED TEXT OF PAGE:')));
  assert.equal(transcription.transcriptionStatus, 'user-supplied-unverified');
});

test('reader gives manual transcription priority over OCR while preserving explicit local corrections', () => {
  assert.match(app, /MANUAL_IDRISSIYA=\[\]/);
  assert.match(app, /function getManualPage\(book,p\)/);
  assert.match(app, /if\(Object\.prototype\.hasOwnProperty\.call\(state\.pageCorrections,key\)\)return state\.pageCorrections\[key\]/);
  assert.match(app, /const manual=getManualPage\(book,p\);if\(manual&&String\(manual\.text\|\|'\'\)\.trim\(\)\)return manual\.text/);
  assert.match(app, /data\/idrissiya-manual-transcription\.json/);
  assert.match(app, /manual-full-transcription/);
});

test('manual transcription is part of the required offline application shell', () => {
  assert.match(serviceWorker, /miftah-reader-1\.1\.9/);
  assert.match(serviceWorker, /'\.\/data\/idrissiya-manual-transcription\.json'/);
});
