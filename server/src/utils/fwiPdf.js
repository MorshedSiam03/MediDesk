// "FOREIGN WORKERS INFORMATION FOR MALAYSIA" (MiGRAMS) form PDF.
// assets/fwi-template.pdf = the office's real PDF with only the worker and next-of-kin text removed
// (table, logo, agency info, remarks all unchanged). New text is placed on that template at the same spots, in the same font
// (the template's own Arial) and size (9pt) — so the design does not change at all.
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFRawStream,
  PDFHexString,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  beginText,
  endText,
  setFontAndSize,
  moveText,
  showText,
  setFillingRgbColor,
  rgb,
} from 'pdf-lib';

const TEMPLATE = fileURLToPath(new URL('../assets/fwi-template.pdf', import.meta.url));

/*
 * Where each value goes: x, y = text baseline on the original PDF (points), w = width available in the box.
 * Like the original, 9pt; long text gets a smaller font, and 2 lines if it still does not fit.
 */
const SLOTS = {
  name: { x: 123.3, y: 629.49, w: 232 },
  passportNumber: { x: 473.53, y: 629.49, w: 100 },
  dateOfBirth: { x: 123.3, y: 596.66, w: 232 },
  gender: { x: 473.53, y: 595.86, w: 100 },
  address: { x: 123.1, y: 565.29, w: 450 },
  phone: { x: 123.3, y: 528.83, w: 150 },
  fatherName: { x: 363.47, y: 528.83, w: 210 },
  kinName: { x: 125.57, y: 456.38, w: 230 },
  kinRelationship: { x: 473.53, y: 456.38, w: 100 },
  kinPhone: { x: 123.1, y: 408.23, w: 232 },
  kinGender: { x: 473.53, y: 407.36, w: 100 },
  kinAddress: { x: 121.39, y: 370.84, w: 452 },
  kinDobEnglish: { x: 123.3, y: 326.5, w: 232 },
  kinDobLocal: { x: 473.53, y: 326.5, w: 100 },
};
// A. Agency: the template already has the office's agency printed; a form with its own agency
// covers those 4 values with white (inside the table cells, the lines stay) and prints its own.
const AGENCY_SLOTS = {
  agencyName: { x: 123.3, y: 715.0, w: 228 },
  agencyRegNo: { x: 473.53, y: 715.0, w: 94 },
  agencyInCharge: { x: 123.3, y: 681.5, w: 228 },
  agencyContact: { x: 473.53, y: 681.5, w: 94 },
};
// The white patches: [x, y, w, h], just inside the cells. Cell lines (measured; the page's MediaBox starts at y 7.83):
// x 116.4-116.5 / 356.5-356.9 / 466.5-466.9 / 570.5-570.9, y 670.3-670.7 / 703.9-704.1 / 737.3-737.7
const AGENCY_COVER = [
  [117.5, 705.1, 238, 31.2],
  [467.9, 705.1, 101.6, 31.2],
  [117.5, 671.7, 238, 31.2],
  [467.9, 671.7, 101.6, 31.2],
];
export const FWI_FIELDS = [...Object.keys(AGENCY_SLOTS), ...Object.keys(SLOTS)];

const SIZE = 9;
const MIN_SIZE = 6.5;

let cached = null;
/** Read the template once; each PDF starts from a copy of it */
function templateBytes() {
  if (!cached) cached = fs.readFileSync(TEMPLATE);
  return cached;
}

/** From the font's ToUnicode CMap: character -> glyph code (the characters in the template's Arial) */
function readCmap(doc, fontDict) {
  const map = new Map();
  const tu = doc.context.lookup(fontDict.get(PDFName.of('ToUnicode')));
  if (!(tu instanceof PDFRawStream)) return map;
  let text = Buffer.from(tu.contents);
  try {
    text = zlib.inflateSync(text);
  } catch {
    /* not compressed */
  }
  const src = text.toString('latin1');
  const hex = (h) => parseInt(h, 16);
  for (const block of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, code, uni] of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(String.fromCharCode(hex(uni)), hex(code));
  }
  for (const block of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, lo, hi, uni] of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      for (let c = hex(lo); c <= hex(hi); c++) map.set(String.fromCharCode(hex(uni) + c - hex(lo)), c);
    }
  }
  return map;
}

/** Find the Arial font (F9) in the template form (X10) and add it to the page as "FW" */
function attachTemplateFont(doc, page) {
  const resources = page.node.Resources();
  const xobjects = resources.lookup(PDFName.of('XObject'), PDFDict);
  for (const ref of xobjects.values()) {
    const form = doc.context.lookup(ref);
    const fonts = form?.dict?.lookup(PDFName.of('Resources'), PDFDict)?.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (!fonts) continue;
    const [fontRef] = fonts.values();
    if (!fontRef) continue;
    page.node.setFontDictionary(PDFName.of('FW'), fontRef);
    return { name: 'FW', cmap: readCmap(doc, doc.context.lookup(fontRef)) };
  }
  throw new Error('Template font not found');
}

/** The ' in "D'SOUZA" is not in the template, but ’ is */
const normalize = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/'/g, '’')
    .replace(/[^ -~’]/g, '') // the PDF font has English characters only
    .replace(/\s+/g, ' ')
    .trim();

/** Split text by character: in the template font (glyph code) or not (drawn with Helvetica) */
function runs(text, cmap) {
  const out = [];
  for (const ch of text) {
    const code = cmap.get(ch);
    const inFont = code !== undefined;
    const last = out[out.length - 1];
    if (last && last.inFont === inFont) {
      last.text += ch;
      if (inFont) last.codes.push(code);
    } else out.push({ inFont, text: ch, codes: inFont ? [code] : [] });
  }
  return out;
}

/** Arial and Helvetica have the same character widths, so measure with Helvetica */
function wrap(text, width, helv, size) {
  const words = text.split(' ');
  const lines = [''];
  for (const w of words) {
    const tryLine = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${w}` : w;
    if (helv.widthOfTextAtSize(tryLine, size) <= width || !lines[lines.length - 1]) lines[lines.length - 1] = tryLine;
    else lines.push(w);
  }
  return lines;
}

/** Ghore dhorbe emon (size, lines) */
function fit(text, width, helv) {
  for (let size = SIZE; size >= MIN_SIZE; size -= 0.25) if (helv.widthOfTextAtSize(text, size) <= width) return { size, lines: [text] };
  for (let size = 8; size >= 5.5; size -= 0.25) {
    const lines = wrap(text, width, helv, size);
    if (lines.length <= 2 && lines.every((l) => helv.widthOfTextAtSize(l, size) <= width)) return { size, lines };
  }
  return { size: 5.5, lines: wrap(text, width, helv, 5.5).slice(0, 2) };
}

function draw(page, font, helv, slot, value) {
  const text = normalize(value);
  if (!text) return;
  const { size, lines } = fit(text, slot.w, helv);
  // Two lines are centred in the box: one above, one below
  const gap = size * 1.15;
  const ys = lines.length === 1 ? [slot.y] : [slot.y + gap / 2, slot.y - gap / 2];
  lines.forEach((line, i) => {
    let x = slot.x;
    for (const r of runs(line, font.cmap)) {
      if (r.inFont) {
        const hex = r.codes.map((c) => c.toString(16).padStart(4, '0')).join('');
        page.pushOperators(
          pushGraphicsState(),
          setFillingRgbColor(0, 0, 0),
          beginText(),
          setFontAndSize(font.name, size),
          moveText(x, ys[i]),
          showText(PDFHexString.of(hex)),
          endText(),
          popGraphicsState()
        );
      } else {
        page.drawText(r.text, { x, y: ys[i], size, font: helv });
      }
      x += helv.widthOfTextAtSize(r.text, size);
    }
  });
}

/** form ({ name, passportNumber, ... kinDobLocal }) -> PDF bytes (Uint8Array) */
export async function buildFwiPdf(form) {
  const doc = await PDFDocument.load(templateBytes());
  const page = doc.getPage(0);
  const font = attachTemplateFont(doc, page);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  if (Object.keys(AGENCY_SLOTS).some((k) => normalize(form[k]))) {
    for (const [x, y, w, h] of AGENCY_COVER) page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1) });
    for (const [key, slot] of Object.entries(AGENCY_SLOTS)) draw(page, font, helv, slot, form[key]);
  }
  for (const [key, slot] of Object.entries(SLOTS)) draw(page, font, helv, slot, form[key]);
  doc.setTitle(`${normalize(form.passportNumber) || 'FWI'} - Foreign Workers Information`);
  doc.setProducer('SVTC');
  doc.setCreator('SVTC');
  return doc.save();
}
