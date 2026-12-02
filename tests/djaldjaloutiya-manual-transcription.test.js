import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const corpus = JSON.parse(readFileSync(new URL('../data/djaldjaloutiya-manual-transcription.json', import.meta.url), 'utf8'));
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('Djaldjaloutiya Qassida is stored as a complete user-supplied Arabic text corpus', () => {
  assert.equal(corpus.book, 'djaldjaloutiya');
  assert.equal(corpus.language, 'ar');
  assert.equal(corpus.direction, 'rtl');
  assert.equal(corpus.pageCount, 1);
  assert.equal(corpus.pages.length, 1);
  assert.equal(corpus.pages[0].page, 1);
  assert.match(corpus.pages[0].text, /^الْقَصِيدَةُ الْجَلْجَلُوتِيَّةُ/);
  assert.match(corpus.pages[0].text, /مَقَالُ عَلِيٍّ/);
  assert.match(corpus.pages[0].text, /وَسِرُّ عُلُومٍ لِلْخَلَائِقِ جُمِّعَتْ$/);
  assert.ok(corpus.pages[0].text.split(/\r?\n/).filter(Boolean).length >= 200);
  assert.equal(corpus.transcriptionStatus, 'user-supplied-unverified');
});

test('Djaldjaloutiya is available as a text-only book and participates in global search', () => {
  assert.match(app, /djaldjaloutiya:\{name:'Qassida Djaldjaloutiya — Samsam Barhout'/);
  assert.match(app, /MANUAL_DJALDJALOUTIYA/);
  assert.match(app, /data\/djaldjaloutiya-manual-transcription\.json/);
  assert.match(app, /book:'djaldjaloutiya'.*extraction:'manual-full-transcription'/);
  assert.match(app, /const mode=b\.textOnly\?'text':state\.readerMode/);
});

test('Djaldjaloutiya transcription is cached in the required offline application shell', () => {
  assert.match(serviceWorker, /miftah-reader-1\.1\.9/);
  assert.match(serviceWorker, /'\.\/data\/djaldjaloutiya-manual-transcription\.json'/);
});
