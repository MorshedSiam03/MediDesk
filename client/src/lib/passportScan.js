// Read the MRZ (the 2 lines at the bottom of a passport) from a passport copy to get the name and passport number.
// OCR runs in the browser (tesseract.js) — no API key or server needed.
// Uses a model trained for passport MRZ (public/tessdata/mrz.traineddata, BSD-3,
// DoubangoTelecom/tesseractMRZ) — the normal English model reads '<' as K/L.
// The tesseract engine (~4MB) loads from our own site the first time, then stays cached.

const MRZ_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';

// OCR engine from our own site (public/tessdata, copied by scripts/copy-ocr.mjs). The website
// security header (CSP) does not allow loading workers / blob workers from a CDN.
const ocrFiles = () => ({
  workerPath: `${window.location.origin}/tessdata/worker.min.js`,
  corePath: `${window.location.origin}/tessdata`,
  workerBlobURL: false,
});

/* ---------------- MRZ parsing ---------------- */

const charValue = (c) => {
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55;
  return 0; // '<'
};

export const checkDigit = (s) => String([...s].reduce((sum, c, i) => sum + charValue(c) * [7, 3, 1][i % 3], 0) % 10);

const TO_DIGIT = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };
const TO_LETTER = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 6: 'G', 8: 'B' };

const digits = (s) => [...s].map((c) => TO_DIGIT[c] || c).join('');

/**
 * Fixes OCR O<->0, I<->1 mistakes. Trying many variations makes 1 in 10 match the
 * check digit by chance (false match), so only a few candidates are tried:
 * the first 2 characters of a passport number may be letters, the rest are normally digits.
 */
function fixPassportNumber(field, check) {
  const cd = TO_DIGIT[check] || check;
  if (!/^\d$/.test(cd)) return { value: field, valid: false };

  const head = field.slice(0, 2);
  const tail = digits(field.slice(2));
  const heads = new Set([head]);
  const h0 = TO_LETTER[head[0]] ?? head[0];
  const h1 = TO_LETTER[head[1]] ?? head[1];
  heads.add(h0 + head[1]).add(h0 + h1);
  heads.add(head[0] + (TO_DIGIT[head[1]] ?? head[1]));

  const candidates = [...[...heads].map((h) => h + tail), field];
  for (const c of new Set(candidates)) if (checkDigit(c) === cd) return { value: c, valid: true };
  return { value: head + tail, valid: false };
}

function mrzDate(yymmdd, isExpiry) {
  const s = digits(yymmdd);
  if (!/^\d{6}$/.test(s)) return null;
  const yy = Number(s.slice(0, 2));
  const nowYY = new Date().getFullYear() % 100;
  const year = isExpiry ? 2000 + yy : yy > nowYY ? 1900 + yy : 2000 + yy;
  const d = new Date(year, Number(s.slice(2, 4)) - 1, Number(s.slice(4, 6)));
  return Number.isNaN(d.getTime()) ? null : d;
}

const clean = (line) => line.toUpperCase().replace(/[«‹(\[{]/g, '<').replace(/[^A-Z0-9<]/g, '');

/** Parses a TD3 (passport) MRZ from OCR text. null if none. */
export function parseMRZ(text) {
  const lines = text.split('\n').map(clean).filter((l) => l.length >= 28);
  // Line 2 starts: passport no(9) + check + nationality(3) + DOB(6).
  // Must match at the very start of the line — skipping characters lets a shifted line match
  // by chance and show a wrong number as "verified" (caught in tests).
  const line2Re = /^[A-Z0-9<]{9}[0-9OQDILZSGB][A-Z<]{3}[0-9OQDILZSGB]{6}/;
  const isLine1 = (l) => /^P[A-Z<]/.test(l) && l.includes('<<');

  let l1 = null;
  let l2 = null;
  for (let i = 0; i < lines.length; i++) {
    if (isLine1(lines[i])) {
      l1 = lines[i];
      continue;
    }
    if (line2Re.test(lines[i])) {
      l2 = lines[i];
      break;
    }
  }
  if (!l2) return l1 ? { name: parseName(l1), passportNumber: '', passportNumberValid: false } : null;

  const pn = fixPassportNumber(l2.slice(0, 9), l2[9]);
  // Check the line is in the right place: the DOB or expiry check digit must match too.
  // Otherwise the passport number check digit may match by chance and show "verified".
  const dateOk = (from) => {
    const d = digits(l2.slice(from, from + 6));
    return /^\d{6}$/.test(d) && checkDigit(d) === (TO_DIGIT[l2[from + 6]] || l2[from + 6]);
  };
  const aligned = dateOk(13) || dateOk(21);
  // Line 2 positions 29-42 = personal number (the NID number in Bangladeshi passports), 43 = check digit
  const nidRaw = digits(l2.slice(28, 42)).replace(/</g, '');
  const nidCheck = TO_DIGIT[l2[42]] || l2[42];
  const nidNumber = /^\d{10,14}$/.test(nidRaw) ? nidRaw : '';
  const result = {
    nidNumber,
    nidNumberValid: Boolean(nidNumber) && aligned && checkDigit(digits(l2.slice(28, 42))) === nidCheck,
    passportNumber: pn.value.replace(/</g, ''),
    passportNumberValid: pn.valid && aligned,
    nationality: l2.slice(10, 13).replace(/</g, ''),
    dateOfBirth: mrzDate(l2.slice(13, 19), false),
    sex: { M: 'Male', F: 'Female' }[l2[20]] || '',
    expiryDate: mrzDate(l2.slice(21, 27), true),
    name: parseName(l1),
    ...splitName(l1),
  };
  return result;
}

/** Line 1 (P<BGDSURNAME<<GIVEN<NAMES<<<<) -> "GIVEN NAMES SURNAME" */
function parseName(l1) {
  const n = splitName(l1);
  return [n.givenNames, n.surname].filter(Boolean).join(' ');
}

/** Line 1 -> { surname, givenNames }: the passport's own split (the Wafid booking needs them apart) */
function splitName(l1) {
  if (!l1) return {};
  let body = l1.slice(l1.indexOf('P') + 5); // the name starts after "P<BGD"
  // The end is '<<<<' filler; OCR sometimes reads '<' as K/L. The trailing part that starts with '<'
  // and is made only of <,K,L is filler — cut it off.
  const tail = body.match(/<[<KL]*$/);
  if (tail) body = body.slice(0, tail.index);
  const fillerAt = body.search(/<{3,}/);
  if (fillerAt > 0) body = body.slice(0, fillerAt);
  const [surname = '', ...given] = body.split('<<');
  const tidy = (s) => s.replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  return { surname: tidy(surname), givenNames: tidy(given.join(' ')) };
}

/* ---------------- Image -> OCR ---------------- */

async function toCanvas(file, { cropBottom = 0, rotate = 0 } = {}) {
  const bmp = await createImageBitmap(file);
  const srcY = cropBottom ? Math.round(bmp.height * (1 - cropBottom)) : 0;
  const srcH = bmp.height - srcY;
  const scale = Math.min(2400 / bmp.width, 3);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(srcH * scale);
  const c = document.createElement('canvas');
  const swap = rotate % 180 !== 0;
  c.width = swap ? h : w;
  c.height = swap ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'grayscale(1) contrast(1.6)';
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(bmp, 0, srcY, bmp.width, srcH, -w / 2, -h / 2, w, h);
  bmp.close?.();
  return c;
}

/**
 * Scans a passport image and returns { name, passportNumber, ... }, or null.
 * onProgress(0..100, message)
 */
export async function scanPassport(file, onProgress = () => {}) {
  if (!file?.type?.startsWith('image/')) return null;
  onProgress(2, 'Loading OCR...');
  const { createWorker, PSM } = await import('tesseract.js');

  let stage = 0;
  const attempts = [
    { cropBottom: 0.35, label: 'Reading MRZ lines' },
    { cropBottom: 0, label: 'Reading full page' },
    { cropBottom: 0, rotate: 180, label: 'Trying upside down' },
    { cropBottom: 0, rotate: 90, label: 'Trying rotated' },
    { cropBottom: 0, rotate: 270, label: 'Trying rotated' },
  ];

  const worker = await createWorker('mrz', 1, {
    ...ocrFiles(),
    langPath: `${window.location.origin}/tessdata`,
    gzip: false,
    logger: (m) => {
      if (m.status === 'recognizing text') {
        const base = (stage / attempts.length) * 100;
        onProgress(Math.min(99, Math.round(base + (m.progress * 100) / attempts.length)), attempts[stage]?.label);
      }
    },
  });
  try {
    await worker.setParameters({ tessedit_char_whitelist: MRZ_CHARS, tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '0' });
    let best = null;
    for (stage = 0; stage < attempts.length; stage++) {
      onProgress(Math.round((stage / attempts.length) * 100), attempts[stage].label);
      const canvas = await toCanvas(file, attempts[stage]);
      const { data } = await worker.recognize(canvas);
      const r = parseMRZ(data.text);
      if (r && r.passportNumberValid && r.name) return r;
      if (r && (!best || (r.passportNumberValid && !best.passportNumberValid))) best = r;
    }
    return best;
  } finally {
    await worker.terminate();
    onProgress(100, '');
  }
}

/* ---------------- Personal data page (baba, ma, address, emergency contact) ---------------- */

/** File/Blob -> gray image (imageOps), width <= 2400px, rotated by rotate degrees */
async function toGrayImage(file, rotate = 0) {
  const { toGray, resizeCubic } = await import('./imageOps.js');
  const bmp = await createImageBitmap(file);
  // Small screenshots (~500px) are scaled up to 2400px too, otherwise OCR cannot read the text
  const scale = Math.min(2400 / bmp.width, 5);
  // Upscale with bicubic (resizeCubic), not canvas — canvas upscaling blurs the text
  const up = scale > 1.2;
  const draw = up ? 1 : scale;
  const w = Math.round(bmp.width * draw);
  const h = Math.round(bmp.height * draw);
  const swap = rotate % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = swap ? h : w;
  c.height = swap ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close?.();
  let gray = toGray(ctx.getImageData(0, 0, c.width, c.height));
  if (up) gray = resizeCubic(gray, Math.round(c.width * scale), Math.round(c.height * scale));
  gray.scale = scale;
  return gray;
}

async function grayToCanvas(img) {
  const { toRGBA } = await import('./imageOps.js');
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d').putImageData(new ImageData(toRGBA(img), img.width, img.height), 0, 0);
  return c;
}

/** Reads the first MRZ line (P<BGDSURNAME<<GIVEN<NAMES<<<) with the MRZ model to get the name, or '' */
async function readMrzName(gray, lines) {
  const [{ createWorker, PSM }, { crop, pad, normalize, threshold }] = await Promise.all([import('tesseract.js'), import('./imageOps.js')]);
  const line2Re = /^[A-Z0-9<]{9}[0-9OQDILZSGB][A-Z<]{3}[0-9OQDILZSGB]{6}/;
  // Line 2 ends in "<" filler; a noise line may match the pattern by chance
  const j = lines.findLastIndex((l) => line2Re.test(clean(l.text)) && clean(l.text).includes("<<"));
  if (j < 0) return '';
  const boxOf = (l) => ({
    x0: Math.min(...l.words.map((w) => w.x0)),
    x1: Math.max(...l.words.map((w) => w.x1)),
    y0: Math.min(...l.words.map((w) => w.y0)),
    y1: Math.max(...l.words.map((w) => w.y1)),
  });
  const b2 = boxOf(lines[j]);
  const h = b2.y1 - b2.y0;
  // This measure does not work when the line is vertical (read from a rotated image)
  if (h * 3 > b2.x1 - b2.x0) return '';
  // Line 1 is right above line 2, the same width (the gap between MRZ lines is ~0.7 of the line height).
  // Line 1's own box gets enlarged by noise, so measure from line 2; read both lines together with the MRZ model.
  const area = crop(gray, b2.x0 - h * 0.6, b2.y0 - h * 2.3, b2.x1 + h * 0.6, b2.y1 + h * 0.5);
  if (area.width < 20 || area.height < 8) return '';

  const worker = await createWorker('mrz', 1, { ...ocrFiles(), langPath: `${window.location.origin}/tessdata`, gzip: false });
  try {
    await worker.setParameters({ tessedit_char_whitelist: MRZ_CHARS, tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    for (const make of [(i) => pad(normalize(i)), (i) => pad(i), (i) => pad(threshold(i, 130))]) {
      const { data } = await worker.recognize(await grayToCanvas(make(area)));
      const name = parseMRZ(data.text)?.name;
      if (name) return name;
    }
    return '';
  } finally {
    await worker.terminate();
  }
}

/**
 * Reads a passport image with English OCR and returns two things:
 *   personal: from the "PERSONAL DATA AND EMERGENCY CONTACT" page
 *             { name, fatherName, motherName, address, kinName, kinRelationship, kinAddress, kinPhone }, or null
 *   mrz:      if the same text has the 2 MRZ lines, the parseMRZ() result (passport no, name, date of birth, gender), or null
 * The English OCR model (public/tessdata/eng.traineddata.gz, ~3MB) loads the first time, then stays cached in the browser.
 */
export async function scanPassportDetails(file, onProgress = () => {}) {
  if (!file?.type?.startsWith('image/')) return { personal: null, mrz: null };
  onProgress(2, 'Loading OCR...');
  const [{ createWorker, PSM }, P, { threshold }] = await Promise.all([import('tesseract.js'), import('./passportPersonal.js'), import('./imageOps.js')]);

  let phase = 'Reading passport';
  let base = 0;
  let span = 50;
  const worker = await createWorker('eng', 1, {
    ...ocrFiles(),
    langPath: `${window.location.origin}/tessdata`, // eng.traineddata.gz
    logger: (m) => {
      if (m.status === 'recognizing text' && span) onProgress(Math.min(99, Math.round(base + m.progress * span)), phase);
    },
  });
  try {
    let raw = null;
    let gray = null;
    let mrz = null;
    let mrzAt = null; // the image/line where the MRZ was found (to read the name line again)
    const turns = [0, 180, 90, 270];
    for (let i = 0; i < turns.length; i++) {
      [base, span] = [i * 12, 12];
      phase = i ? 'Trying rotated' : 'Reading passport';
      onProgress(base, phase);
      gray = await toGrayImage(file, turns[i]);
      await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: PSM.AUTO });
      // Upscaled small images (screenshots) are blurry: a threshold erases the text, so read plain gray
      const small = gray.scale > 3.5;
      const { data } = await worker.recognize(await grayToCanvas(small ? gray : threshold(gray, 120)), {}, { blocks: true, text: true });
      const lines = P.linesFromTesseract(data);
      const m = parseMRZ(data.text);
      // English OCR reads "<" as L/K/C: drop names like "MD AL KAMINLLLLLL" (the next step reads it with the MRZ model)
      if (m?.name && /(.)\1{2,}|[^A-Z ]/.test(m.name)) m.name = '';
      if (m?.passportNumberValid && (!mrz || !mrz.passportNumberValid)) [mrz, mrzAt] = [m, { gray, lines }];
      raw = P.findPersonalFields(lines);
      if (raw && Object.keys(raw).length >= 2) break;
      raw = null;
      // If the MRZ reads straight the image is not upside down — only the details page is taken (photo page only)
      if (mrz?.passportNumberValid) break;
    }
    // English OCR reads MRZ "<" as "C"/"L", so the name (first line) is missing: read that line again with the MRZ model
    if (mrz && !mrz.name && mrzAt) {
      phase = 'Reading name';
      const name = await readMrzName(mrzAt.gray, mrzAt.lines).catch(() => '');
      if (name) mrz = { ...mrz, name };
    }
    if (!raw) return { personal: null, mrz };

    // If needed fields are missing, read the page again another way (gray / threshold 120/150) and add the missing fields
    const KEYS = ['fatherName', 'motherName', 'address', 'kinName', 'kinRelationship', 'kinAddress', 'kinPhone'];
    const has = (r, k) => r?.[k]?.some((p) => p.text);
    const small = gray.scale > 3.5;
    const passes = small ? [(g) => threshold(g, 150)] : [(g) => g, (g) => threshold(g, 150)];
    for (let i = 0; i < passes.length && KEYS.some((k) => !has(raw, k)); i++) {
      phase = 'Reading again';
      [base, span] = [38 + i * 6, 6];
      await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: PSM.AUTO });
      const { data } = await worker.recognize(await grayToCanvas(passes[i](gray)), {}, { blocks: true, text: true });
      const more = P.findPersonalFields(P.linesFromTesseract(data)) || {};
      for (const [k, parts] of Object.entries(more)) if (!has(raw, k) && parts.some((p) => p.text)) raw[k] = parts;
    }

    // Read each line again, cleaned
    span = 0;
    phase = 'Checking each line';
    await P.refineFields(
      raw,
      gray,
      async (img, whitelist) => {
        await worker.setParameters({ tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: PSM.SINGLE_LINE });
        const { data } = await worker.recognize(await grayToCanvas(img));
        return { text: data.text, confidence: data.confidence };
      },
      (done, total) => onProgress(Math.min(99, 50 + Math.round((done / total) * 49)), phase)
    );
    return { personal: P.cleanPersonalFields(raw), mrz };
  } finally {
    await worker.terminate();
    onProgress(100, '');
  }
}

/** PDF passport copy -> a PNG Blob per page (at most maxPages) */
export async function pdfToImages(file, maxPages = 4) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const out = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2400 / v1.width, 4) });
      const c = document.createElement('canvas');
      c.width = Math.round(viewport.width);
      c.height = Math.round(viewport.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      out.push(await new Promise((res) => c.toBlob(res, 'image/png')));
    }
  } finally {
    doc.destroy();
  }
  return out.filter(Boolean);
}
