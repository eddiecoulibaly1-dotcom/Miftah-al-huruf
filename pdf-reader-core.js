/** Validates a cached/fetched offline asset without consuming the original response body. */
export async function isOfflineAssetResponseUsable(response, url = '') {
  if (!response || response.ok !== true || response.type === 'opaque') return false;
  const status = Number(response.status);
  if (!Number.isInteger(status) || status < 200 || status >= 300) return false;
  const length = response.headers?.get?.('content-length');
  if (length != null && Number(length) === 0) return false;

  const cleanUrl = String(url).split(/[?#]/, 1)[0].toLowerCase();
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) return false;
  const isScript = /\.(?:mjs|js)$/.test(cleanUrl) || cleanUrl.endsWith('+esm');
  const isWasm = cleanUrl.endsWith('.wasm');
  const isGzipModel = cleanUrl.endsWith('.traineddata.gz');
  if (isScript && contentType && !/(?:javascript|ecmascript|text\/plain)/.test(contentType)) return false;
  if (isWasm && contentType && !/(?:wasm|octet-stream)/.test(contentType)) return false;
  if (isGzipModel && contentType && !/(?:gzip|octet-stream)/.test(contentType)) return false;

  try {
    const reader = response.clone().body?.getReader();
    if (!reader) return false;
    const sample = [];
    let done = false;
    while (sample.length < 64 && !done) {
      const next = await reader.read();
      done = next.done === true;
      if (next.value?.byteLength) {
        const remaining = 64 - sample.length;
        sample.push(...next.value.subarray(0, remaining));
      }
    }
    reader.cancel().catch(() => {});
    if (!sample.length) return false;
    if (isGzipModel && (sample.length < 2 || sample[0] !== 0x1f || sample[1] !== 0x8b)) return false;
    if (isWasm && (sample.length < 4 || sample[0] !== 0x00 || sample[1] !== 0x61 || sample[2] !== 0x73 || sample[3] !== 0x6d)) return false;
    const preview = new TextDecoder().decode(new Uint8Array(sample)).trimStart().toLowerCase();
    if (preview.startsWith('<!doctype html') || preview.startsWith('<html')) return false;
    return true;
  } catch {
    return false;
  }
}