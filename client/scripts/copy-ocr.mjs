// OCR engine (tesseract.js worker + WebAssembly core) ke public/tessdata e copy kore,
// jate passport scan nijer site thekei chole. Website er security header (CSP)
// bahirer CDN theke script / worker load korte dey na.
// "npm run dev" ar "npm run build" er age nijei chole (predev / prebuild).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, '..', 'public', 'tessdata');
const mod = (p) => path.join(root, '..', 'node_modules', p);

const files = [
  [mod('tesseract.js/dist/worker.min.js'), 'worker.min.js'],
  [mod('tesseract.js-core/tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  [mod('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
];

fs.mkdirSync(out, { recursive: true });
for (const [from, name] of files) {
  const to = path.join(out, name);
  const same = fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size;
  if (!same) fs.copyFileSync(from, to);
}
console.log('OCR files ready in public/tessdata');
