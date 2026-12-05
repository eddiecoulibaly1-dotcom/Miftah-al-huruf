import { cp, mkdir, access, readFile, rename, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const copies = [
  ['node_modules/pdfjs-dist/build/pdf.min.mjs', 'vendor/pdfjs/pdf.min.mjs'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs'],
  ['node_modules/tesseract.js/dist/tesseract.esm.min.js', 'vendor/tesseract/tesseract.esm.min.js'],
  ['node_modules/tesseract.js/dist/worker.min.js', 'vendor/tesseract/worker.min.js']
];

for (const [source, destination] of copies) {
  const from = resolve(root, source);
  const to = resolve(root, destination);
  await access(from, constants.R_OK);
  await mkdir(dirname(to), { recursive: true });
  await cp(from, to);
}

const coreSource = resolve(root, 'node_modules/tesseract.js-core');
const coreDestination = resolve(root, 'vendor/tesseract-core');
await access(resolve(coreSource, 'tesseract-core.wasm.js'), constants.R_OK);
await mkdir(coreDestination, { recursive: true });
await cp(coreSource, coreDestination, { recursive: true, force: true });

// Package both traineddata files with the app so the first OCR run works offline.
// Downloads are bounded and gzip-validated before replacing any existing asset.
const languageDestination = resolve(root, 'vendor/tessdata');
await mkdir(languageDestination, { recursive: true });
for (const language of ['ara', 'fra']) {
  const destination = resolve(languageDestination, language + '.traineddata.gz');
  let validExisting = false;
  try {
    const existing = await readFile(destination);
    validExisting = existing.length >= 100_000 && existing[0] === 0x1f && existing[1] === 0x8b;
  } catch {}
  if (validExisting) continue;

  const response = await fetch(
    'https://tessdata.projectnaptha.com/4.0.0/' + language + '.traineddata.gz',
    { signal: AbortSignal.timeout(120_000) }
  );
  if (!response.ok) throw new Error('Téléchargement du modèle OCR ' + language + ' impossible : HTTP ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 100_000 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw new Error('Modèle OCR ' + language + ' invalide ou incomplet (gzip attendu).');
  }
  const temporary = destination + '.tmp';
  await writeFile(temporary, bytes);
  await rename(temporary, destination);
}

for (const required of [
  'vendor/pdfjs/pdf.min.mjs',
  'vendor/pdfjs/pdf.worker.min.mjs',
  'vendor/tesseract/tesseract.esm.min.js',
  'vendor/tesseract/worker.min.js',
  'vendor/tesseract-core/tesseract-core.wasm.js',
  'vendor/tessdata/ara.traineddata.gz',
  'vendor/tessdata/fra.traineddata.gz'
]) {
  await access(resolve(root, required), constants.R_OK);
}
console.log('Local PDF.js, Tesseract runtime, Arabic and French language assets prepared.');
