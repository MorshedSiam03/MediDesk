// "FOREIGN WORKERS INFORMATION FOR MALAYSIA" (MiGRAMS) form er PDF.
// assets/fwi-template.pdf = office er ashol PDF, shudhu worker ar next-of-kin er lekha muche dewa
// (table, logo, agency info, remarks sob hubohu). Ekhane oi template e same jaygay, same font
// (template er bhetorer Arial), same size (9pt) e notun lekha boshai — tai design ek chul o bodlay na.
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
} from 'pdf-lib';

const TEMPLATE = fileURLToPath(new URL('../assets/fwi-template.pdf', import.meta.url));

/*
 * Prottek value kothay boshe: x, y = original PDF e lekhar baseline (point), w = ghore koto choura jayga.
 * Original er moto 9pt; lekha boro hole font choto hoy, tao na dhorle 2 line.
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
export const FWI_FIELDS = Object.keys(SLOTS);

const SIZE = 9;
const MIN_SIZE = 6.5;

let cached = null;
/** Template ekbar pori; prottek PDF er jonno tar copy theke shuru */
function templateBytes() {
  if (!cached) cached = fs.readFileSync(TEMPLATE);
  return cached;
}

/** Font er ToUnicode CMap theke: okkhor -> glyph code (template er Arial e je okkhor gulo ache) */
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

/** Template er form (X10) theke Arial font (F9) ta khuje page e "FW" nam e lagai */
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

/** "D'SOUZA" er ' template e nei, kintu ’ ache */
const normalize = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/'/g, '’')
    .replace(/[^ -~’]/g, '') // PDF er font e shudhu English okkhor
    .replace(/\s+/g, ' ')
    .trim();

/** Lekha ke shob okkhor-wise bhag: template font e ache (glyph code) ar nei (Helvetica diye) */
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

/** Arial ar Helvetica er okkhor er choura hubohu ek, tai map Helvetica diye mapi */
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
  // 2 line hole ghorer majhkhane: ekta upore, ekta niche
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
  for (const [key, slot] of Object.entries(SLOTS)) draw(page, font, helv, slot, form[key]);
  doc.setTitle(`${normalize(form.passportNumber) || 'FWI'} - Foreign Workers Information`);
  doc.setProducer('SVTC');
  doc.setCreator('SVTC');
  return doc.save();
}
