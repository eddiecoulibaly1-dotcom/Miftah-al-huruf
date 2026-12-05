import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('mobile PDF canvas viewport remains touch-scrollable inside Android WebView', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const match = html.match(/\.pdf-canvas-wrap\{([^}]*)\}/);
  assert.ok(match, 'PDF canvas viewport CSS exists');
  const css = match[1];
  assert.match(css, /overflow:auto/, 'viewport can scroll in both axes when needed');
  assert.match(css, /max-height:min\(72vh,760px\)/, 'viewport is bounded by the visible mobile screen');
  assert.match(css, /-webkit-overflow-scrolling:touch/, 'iOS-style momentum scrolling is enabled where supported');
  assert.match(css, /touch-action:pan-x pan-y/, 'native touch gestures are not swallowed');
  assert.match(css, /overscroll-behavior:contain/, 'nested scrolling does not chain unexpectedly');
});
