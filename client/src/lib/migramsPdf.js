// Read the worker details from a MiGRAMS "Foreign Workers Information for Malaysia" PDF.
// The values sit at fixed spots on the form (the same spots server/src/utils/fwiPdf.js writes them to),
// so the text that pdf.js finds in each box is that box's value. Works for PDFs with text in them
// (the ones MediDesk makes, or the office's own); a scan or photo of the form has no text to read.

// x, y = text baseline (points), w = width of the box — same numbers as SLOTS in fwiPdf.js
const SLOTS = {
  name: { x: 123.3, y: 629.49, w: 232 },
  passportNumber: { x: 473.53, y: 629.49, w: 100 },
  dateOfBirth: { x: 123.3, y: 596.66, w: 232 },
  gender: { x: 473.53, y: 595.86, w: 100 },
  address: { x: 123.1, y: 565.29, w: 450 },
  phone: { x: 123.3, y: 528.83, w: 150 },
  fatherName: { x: 363.47, y: 528.83, w: 210 },
};

/** Text pieces of one box, in reading order, joined into one line (a 2-line value becomes one line) */
function boxText(items, { x, y, w }) {
  const inBox = items.filter((it) => it.x >= x - 4 && it.x <= x + w && Math.abs(it.y - y) <= 6);
  inBox.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
  let out = '';
  let prev = null;
  for (const it of inBox) {
    const sameLine = prev && Math.abs(prev.y - it.y) <= 2;
    // Pieces of one word come out apart ("TE" + "X" + "T"): no space when they touch
    if (out && !(sameLine && it.x - (prev.x + prev.w) < 1)) out += ' ';
    out += it.str;
    prev = it;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** MiGRAMS PDF (File) -> { name, passportNumber, dateOfBirth, gender, fatherName, address, phone } */
export async function readMigramsPdf(file) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  try {
    const page = await doc.getPage(1);
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width }));
    if (!items.length) throw new Error('This PDF has no text in it (a scan or photo). Use the passport scan instead.');
    const all = items.map((it) => it.str).join(' ').toUpperCase();
    if (!all.includes('FOREIGN WORKERS INFORMATION')) throw new Error('This is not a MiGRAMS "Foreign Workers Information" form');
    const out = Object.fromEntries(Object.entries(SLOTS).map(([k, slot]) => [k, boxText(items, slot).toUpperCase()]));
    if (!out.name && !out.passportNumber) throw new Error('No worker details found on this MiGRAMS form');
    out.passportNumber = out.passportNumber.replace(/\s/g, '');
    if (!['MALE', 'FEMALE'].includes(out.gender)) out.gender = '';
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(out.dateOfBirth)) out.dateOfBirth = '';
    return out;
  } finally {
    doc.destroy();
  }
}
