import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('corpus page navigation renders the requested page before persisting visit history', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('function navigateCorpusPage(delta)');
  const end = app.indexOf('\n', start);
  assert.ok(start >= 0, 'explicit corpus pagination handler exists');
  const handler = app.slice(start, end);
  const renderAt = handler.indexOf('render()');
  const historyAt = handler.indexOf('rememberVisit()');
  assert.ok(renderAt >= 0 && historyAt > renderAt,
    'rendering the new page must not wait for local history persistence');
  assert.match(handler, /Math\.max\(1,Math\.min\(book\.pages,state\.p\+delta\)\)/,
    'page number is clamped to the actual book bounds');
});

test('a local-storage failure cannot prevent corpus reader history from being saved best-effort', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('function rememberVisit()');
  const end = app.indexOf('\n', start);
  const fn = app.slice(start, end);
  assert.match(fn, /try\{save\(\)\}catch\(error\)/,
    'history persistence errors are contained instead of escaping the click handler');
});

test('corpus reader exposes previous and next page controls above and below the source page', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('function reader()');
  const end = app.indexOf('function abjad()', start);
  const reader = app.slice(start, end);
  assert.ok(reader.includes('onclick="navigateCorpusPage(-1)"'), 'previous-page controls call the explicit handler');
  assert.ok(reader.includes('onclick="navigateCorpusPage(1)"'), 'next-page controls call the explicit handler');
  assert.ok(reader.includes('corpus-page-nav'), 'a second pagination control is available after the page content');
  assert.ok(reader.includes('aria-label="Navigation entre les pages du livre"'), 'bottom controls have an accessible group label');
});
