import { cp, mkdir, access } from 'node:fs/promises';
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

for (const required of [
  'vendor/pdfjs/pdf.min.mjs',
  'vendor/pdfjs/pdf.worker.min.mjs',
  'vendor/tesseract/tesseract.esm.min.js',
  'vendor/tesseract/worker.min.js',
  'vendor/tesseract-core/tesseract-core.wasm.js'
]) {
  await access(resolve(root, required), constants.R_OK);
}
console.log('Local PDF.js and Tesseract runtime assets prepared. Language data is preloaded separately by the app.');
