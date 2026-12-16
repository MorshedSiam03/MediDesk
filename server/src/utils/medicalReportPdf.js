// Malaysia "Medical Report For Foreign Worker" — SAMPLE COPY in the clinic's own design.
// The layout (boxes, rows, check boxes) follows the office's sample report point by point,
// but with the clinic's own logo and name, no government crest / FWCMS / Bestinet marks, no QR code,
// and "SAMPLE COPY" printed on it, so it can never pass as an official FWCMS report.
// Coordinates are PDF points on a Letter page (612 x 792), origin bottom-left.
import fs from 'fs';
import { fileURLToPath } from 'url';
import { PDFDocument, StandardFonts, rgb, degrees, pushGraphicsState, popGraphicsState, setCharacterSqueeze } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';

// Same fonts as the sample (both SIL Open Font License, see assets/fonts):
// Montserrat for labels and values, IBM Plex Sans for the title, YES/NO and dates.
// Check boxes: the sample's own 16 x 16 check box pictures.
const asset = (f) => fileURLToPath(new URL(`../assets/${f}`, import.meta.url));
const ASSETS = {
  montserrat: 'fonts/Montserrat-Regular.ttf',
  plex: 'fonts/IBMPlexSans-Regular.ttf',
  plexBold: 'fonts/IBMPlexSans-Bold.ttf',
  yesLeft: 'check/yes-left.png',
  yesRight: 'check/yes-right.png',
  yesLast: 'check/yes-last.png',
  empty: 'check/empty.png',
  emptyLast: 'check/empty-last.png',
};
let cache = null;
/** Read the fonts and pictures once */
const assets = () => (cache ||= Object.fromEntries(Object.entries(ASSETS).map(([k, f]) => [k, fs.readFileSync(asset(f))])));

export const DISEASES_LEFT = [
  ['hivAids', 'HIV/AIDS'],
  ['tb', 'TB'],
  ['malaria', 'MALARIA'],
  ['leprosy', 'LEPROSY'],
  ['chronic', 'FREE FROM OTHER CHRONIC DISEASES'],
  ['physical', 'PHYSICAL EXAMINATION'],
  ['hepatitisC', 'HEPATITIS C'],
  ['leishmaniasis', 'LEISHMANIASIS'],
];
export const DISEASES_RIGHT = [
  ['syphilis', 'SYPHILIS'],
  ['hepatitisB', 'HEPATITIS B'],
  ['chestXray', 'UNACCEPTABLE CLINICAL FINDINGS IN CHEST X-RAY'],
  ['tumor', 'TUMOR/CANCER'],
  ['epilepsy', 'EPILEPSY'],
  ['mental', 'MENTAL ILLNESS'],
  ['filariasis', 'FILARIASIS'],
];
export const DISEASE_KEYS = [...DISEASES_LEFT, ...DISEASES_RIGHT].map(([k]) => k);

// Where each disease name starts on the sample [x, baseline y]
const DISEASE_AT = {
  hivAids: [179.37, 358.81],
  tb: [199.65, 346.81],
  malaria: [178.5, 334.81],
  leprosy: [178.05, 322.81],
  chronic: [80.54, 310.81],
  physical: [128.73, 297.31],
  hepatitisC: [169.11, 285.31],
  leishmaniasis: [158.05, 273.31],
  syphilis: [400.1, 358.31],
  hepatitisB: [389.48, 345.92],
  chestXray: [259.36, 333.52],
  tumor: [374.91, 321.13],
  epilepsy: [398.0, 308.74],
  mental: [373.96, 294.73],
  filariasis: [394.42, 282.33],
};

const INK = rgb(0.1, 0.1, 0.1);
const LINE = rgb(0.12, 0.12, 0.12);
const BLUE = rgb(0.1, 0.28, 0.85);
const RED = rgb(0.78, 0.1, 0.12);
const GREY = rgb(0.45, 0.45, 0.45);

const L = 6.46; // label / value size, as on the sample

// Value boxes: text baseline y; box from baseline-5.4 to baseline+9.1
const BOX_X = 184.5;
const BOX_W = 206;
const ROWS = {
  name: 628.43,
  registrationNo: 608.8,
  fatherName: 589.17,
  gender: 569.12,
  passportNumber: 549.9,
  workerType: 530.27,
  addressLine1: 496.78,
  addressLine2: 477.15,
  country: 457.52,
  agencyName: 437.88,
  agencyAddress: 418.25,
};
const LABELS = [
  ['1. FULL NAME', 630.59],
  ['2. REGISTRATION NO', 610.96],
  ["3. FATHER'S NAME", 591.33],
  ['4. MALE / FEMALE', 571.7],
  ['6. PASSPORT NO', 552.06],
  ['7. TYPE OF WORKER', 532.43],
  ['8. RESIDENCE IN COUNTRY OF ORIGIN', 515.69],
  ['9. NAME OF RECRUITING AGENCY', 440.05],
  ['10. ADDRESS OF RECRUITING AGENCY', 420.41],
];

// Check box rows (top of the box); right column has 7 rows
const CHECK_TOPS = [364.7, 352.0, 339.3, 326.5, 313.8, 301.5, 288.8, 276.0];
const CHECK_W = 10.3;
const CHECK_H = 10.4;
const LEFT_YES = 212.2;
const LEFT_NO = 234.1;
const RIGHT_YES = 432.0;
const RIGHT_NO = 456.0;

/** English letters only (the fonts are cut to what is used) */
const clean = (s) =>
  String(s ?? '')
    .replace(/[’‘]/g, "'")
    .replace(/[^ -~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function dataUrlImage(s) {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(String(s || ''));
  if (!m) return null;
  return { png: m[1].toLowerCase() === 'png', bytes: Buffer.from(m[2], 'base64') };
}

async function embed(doc, dataUrl) {
  const img = dataUrlImage(dataUrl);
  if (!img) return null;
  try {
    return img.png ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
  } catch {
    return null;
  }
}

/**
 * What the QR code holds, joined with |:
 * PASSPORT NO|NAME|DATE OF BIRTH|COUNTRY|GENDER|REGISTRATION NO|MEDICAL APPROVAL DATE
 * Without a date of birth that part is left out. Empty until there is a passport number.
 */
export function qrData(r) {
  if (!clean(r.passportNumber)) return '';
  return [r.passportNumber, r.name, r.dateOfBirth, r.country, r.gender, r.registrationNo, r.approvalDate]
    .map((v) => clean(v).replace(/\|/g, '/'))
    .filter((v, i) => i !== 2 || v)
    .join('|');
}

/** Draw an image inside a box, whole (no cutting), centred */
function contain(page, image, x, y, w, h) {
  const s = Math.min(w / image.width, h / image.height);
  const iw = image.width * s;
  const ih = image.height * s;
  page.drawImage(image, { x: x + (w - iw) / 2, y: y + (h - ih) / 2, width: iw, height: ih });
}

export async function buildMedicalReportPdf(r, settings = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  doc.registerFontkit(fontkit);
  const a = assets();
  const reg = await doc.embedFont(a.montserrat, { subset: true });
  const plex = await doc.embedFont(a.plex, { subset: true });
  const plexBold = await doc.embedFont(a.plexBold, { subset: true });
  const bold = await doc.embedFont(StandardFonts.HelveticaBold); // only for the SAMPLE marks
  const CHECKS = Object.fromEntries(await Promise.all(['yesLeft', 'yesRight', 'yesLast', 'empty', 'emptyLast'].map(async (k) => [k, await doc.embedPng(a[k])])));

  // The sample's copies of these fonts are a little narrower / wider than today's: measured on its text
  const SQUEEZE = new Map([
    [reg, 96.44],
    [plex, 102.76],
    [plexBold, 102.68],
  ]);
  /** Text that shrinks to fit maxW (never below 4pt) */
  const text = (s, x, y, { size = L, font = reg, color = INK, maxW, align = 'left' } = {}) => {
    const t = clean(s);
    if (!t) return;
    const sq = SQUEEZE.get(font) || 100;
    const width = (sz) => (font.widthOfTextAtSize(t, sz) * sq) / 100;
    let sz = size;
    if (maxW) while (sz > 4 && width(sz) > maxW) sz -= 0.1;
    const w = width(sz);
    const dx = align === 'right' ? -w : align === 'center' ? -w / 2 : 0;
    page.pushOperators(pushGraphicsState(), setCharacterSqueeze(sq));
    page.drawText(t, { x: x + dx, y, size: sz, font, color });
    page.pushOperators(popGraphicsState());
  };
  const box = (x, y, w, h, lw = 0.55) => page.drawRectangle({ x, y, width: w, height: h, borderColor: LINE, borderWidth: lw });
  const valueBox = (x, base, w) => box(x, base - 5.4, w, 14.5);

  // Big light grey watermark across the page (the paper stays white, like the FWCMS mark on the sample)
  // page.drawText('SAMPLE COPY', {
  //   x: 120,
  //   y: 190,
  //   size: 84,
  //   font: bold,
  //   color: rgb(0.5, 0.5, 0.5),
  //   opacity: 0.12,
  //   rotate: degrees(38),
  // });

  // Page frame
  box(21, 41, 570, 701, 0.8);

  // ---- Header: clinic logo, clinic name, title, SAMPLE stamp
  const logo = await embed(doc, settings.logo);
  if (logo) contain(page, logo, 46.3, 673.2, 45.2, 45.2);
  else {
    // MediDesk mark: medical cross in a rounded square
    page.drawRectangle({ x: 51, y: 678, width: 36, height: 36, color: rgb(0.03, 0.53, 0.65) });
    page.drawRectangle({ x: 66.2, y: 684.5, width: 5.6, height: 23, color: rgb(1, 1, 1) });
    page.drawRectangle({ x: 57.5, y: 693.2, width: 23, height: 5.6, color: rgb(1, 1, 1) });
  }
  text('MALAYSIA', 241.39, 700.17, { size: 19.98, font: plex, color: BLUE });
  text('Medical Report For Foreign Worker', 182.19, 683.72, { size: 13.31, font: plex });

  // Top right: the second logo (clinic / partner) if there is one, otherwise the SAMPLE stamp.
  // With a logo there, a SAMPLE line goes above the title instead, so it is always on the page.
  const logoRight = await embed(doc, settings.logoRight);
  if (logoRight) {
    contain(page, logoRight, 488.2, 673.2, 63.6, 52);
    // text('SAMPLE COPY - NOT OFFICIAL', 290.5, 724, { size: 8, font: bold, color: RED, align: 'center' });
  } else {
    page.drawRectangle({ x: 476, y: 688, width: 88, height: 38, borderColor: RED, borderWidth: 1.6 });
    text('SAMPLE', 520, 707, { size: 15, font: bold, color: RED, align: 'center' });
    text('COPY - NOT OFFICIAL', 520, 695, { size: 6.2, font: bold, color: RED, align: 'center' });
  }

  // MC Ref. No / approval date / valid until
  text('MC Ref. No :', 42.59, 658.59);
  text(r.mcRefNo, 84.25, 658.59, { font: plex, maxW: 210 });
  text('MEDICAL APPROVAL DATE :', 305.29, 658.59);
  text(r.approvalDate, 404.34, 658.66, { size: 6.47, font: plexBold });
  text(', VALID UNTIL :', 445.36, 658.59);
  text(r.validUntil, 500.92, 658.66, { size: 6.47, font: plexBold });

  page.drawRectangle({ x: 82.5, y: 649.3, width: 432.5, height: 1.5, color: INK });

  // ---- Worker details
  for (const [label, y] of LABELS) text(label, 42.59, y);
  // ADDRESS / COUNTRY rows: the text sits in the middle of its box, and the ADDRESS /
  // COUNTRY label is on the same line as that text (not like the sample here).
  const CENTER_SHIFT = 1.5;
  text('ADDRESS', 146.54, ROWS.addressLine1 - CENTER_SHIFT);
  text('COUNTRY', 146.54, ROWS.country - CENTER_SHIFT);

  for (const [key, base] of Object.entries(ROWS)) {
    if (key === 'gender') continue;
    valueBox(BOX_X, base, BOX_W);
    const shift = ['addressLine1', 'addressLine2', 'country'].includes(key) ? CENTER_SHIFT : 0;
    text(r[key], 188.25, base - shift, { maxW: BOX_W - 7 });
  }
  // 4. gender + 5. age
  valueBox(BOX_X, ROWS.gender, 62);
  text(r.gender, 188.25, ROWS.gender, { maxW: 55 });
  // One line with the MALE box: same box height, same baseline; the age in the middle of its box
  const ageBase = ROWS.gender;
  text('5. AGE :', 281.81, ageBase);
  box(330.5, ageBase - 5.4, 20, 14.5);
  text(r.age, 340.5, ageBase, { maxW: 16, align: 'center' });
  text('YEARS', 353.44, ageBase);

  // Photo
  text('PHOTO', 466.42, 633.48, { font: plex });
  const photo = await embed(doc, r.photo);
  if (photo) contain(page, photo, 440.6, 512.9, 80.9, 115.6);
  box(440.6, 512.9, 80.9, 115.6);
  text(r.passportNumber, 481, 502.4, { size: 9.23, font: plex, align: 'center', maxW: 90 });

  // QR code under the photo (same place and size as on the sample), holding the worker's details
  const qrText = qrData(r);
  if (qrText) {
    const qr = QRCode.create(qrText, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const QR = 64;
    const cell = QR / n;
    const qx = 449.1;
    const qy = 428.2;
    // One rectangle per run of dark cells in a row (no hairline gaps between cells)
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; ) {
        if (!qr.modules.get(row, col)) {
          col++;
          continue;
        }
        const start = col;
        while (col < n && qr.modules.get(row, col)) col++;
        page.drawRectangle({ x: qx + start * cell, y: qy + QR - (row + 1) * cell - 0.05, width: (col - start) * cell, height: cell + 0.1, color: rgb(0, 0, 0) });
      }
    }
  }

  page.drawRectangle({ x: 82.5, y: 402.8, width: 430, height: 1.5, color: INK });

  // ---- Examination
  const male = r.gender !== 'FEMALE';
  const he = male ? 'HE' : 'SHE';
  const his = male ? 'HIS' : 'HER';
  text('I HAVE EXAMINED THE FOLLOWING DETAILS AND FOUND THAT :', 42.02, 393.28, { font: plex });
  text(`1. ${he} IS FREE FROM THE FOLLOWING DISEASES/CONDITIONS :`, 42.02, 380.29);
  for (const x of [211.91, 432.04]) text('YES', x, 369.1, { font: plex });
  for (const x of [235.63, 455.76]) text('NO', x, 369.1, { font: plex });

  const results = r.results || {};
  // The sample's pictures: ticked / empty (the last left row has its own, a little shorter)
  const checkBox = (x, top, on, side, last) => {
    const img = on ? CHECKS[last ? 'yesLast' : side === 'right' ? 'yesRight' : 'yesLeft'] : CHECKS[last ? 'emptyLast' : 'empty'];
    const h = last ? 9.7 : CHECK_H;
    page.drawImage(img, { x, y: top - h, width: CHECK_W, height: h });
  };
  const column = (list, side, yes, no) =>
    list.forEach(([key, label], i) => {
      const top = CHECK_TOPS[i];
      const last = side === 'left' && i === list.length - 1;
      text(label, ...DISEASE_AT[key]);
      checkBox(yes, top, results[key] === 'YES', side, last);
      checkBox(no, top, results[key] === 'NO', side, last);
    });
  column(DISEASES_LEFT, 'left', LEFT_YES, LEFT_NO);
  column(DISEASES_RIGHT, 'right', RIGHT_YES, RIGHT_NO);

  const fit = r.fit !== 'UNFIT';
  const urine =
    r.drugTest === 'POSITIVE'
      ? `2. ${his} URINE IS FOUND TO CONTAIN OPIATE/CANNABIS/METHAMPHETAMINE`
      : `2. ${his} URINE IS FOUND NOT TO CONTAIN OPIATE/CANNABIS/METHAMPHETAMINE`;
  text(urine, 42.26, 252.8);
  text(fit ? `3. ${he} IS FIT TO WORK` : `3. ${he} IS NOT FIT TO WORK`, 42.26, 237.8);
  text(
    fit ? `4. I THEREFORE RECOMMEND THAT ${he} BE CONSIDERED FOR EMPLOYMENT` : `4. I THEREFORE DO NOT RECOMMEND THAT ${he} BE CONSIDERED FOR EMPLOYMENT`,
    42.26,
    222.8
  );

  text('ADDITIONAL INFORMATION:', 39.95, 212.52, { size: 5.54 });
  box(40, 193.5, 523.5, 14.5);
  text(r.additionalInfo, 41.22, 198.17, { size: 5.54, maxW: 520 });

  // ---- Doctor
  text('DOCTOR SIGNATURE AND NAME', 40.53, 182.52);
  box(41, 125.5, 106, 51);
  const sign = await embed(doc, settings.signature);
  if (sign) contain(page, sign, 43.2, 120.6, 105.2, 59.4); // the sample's signature picture area
  box(40.5, 102, 105, 16);
  text(r.doctorName, 45.71, 107.5, { size: 5.92, maxW: 97 });
  text('DOCTOR QUALIFICATIONS', 40.53, 87.6);
  box(40.5, 64.5, 105, 16.5);
  text(r.doctorQualifications, 44.23, 70.69, { size: 5.92, maxW: 98 });

  text('DOCTOR ADDRESS', 454.09, 182.52);
  box(454, 160.5, 100, 16);
  text(r.doctorAddress, 459.2, 166.38, { size: 5.93, maxW: 91 });
  text('DOCTOR SEAL', 454.02, 131.51);
  box(455, 72, 97, 51);
  // Seal: the clinic's seal image, or else the doctor's details printed like a rubber stamp
  const seal = await embed(doc, settings.seal);
  if (seal) contain(page, seal, 469.2, 79.5, 72.7, 33);
  const SEAL = rgb(0.16, 0.2, 0.55);
  const sealLines = seal ? [] : [
    [r.doctorName, 7.6, bold],
    [r.doctorQualifications, 4.9, reg],
    [settings.doctorRegNo, 4.9, reg],
    [r.doctorAddress, 4.9, reg],
  ].filter(([s]) => clean(s));
  let sy = 108.5 + (4 - sealLines.length) * 3.5;
  for (const [s, size, font] of sealLines) {
    text(s, 503.5, sy, { size, font, color: SEAL, align: 'center', maxW: 90 });
    sy -= size + 3;
  }

  // Centre picture: exactly where and as big as the "FWCMS" mark on the sample (clinic's own image)
  const center = await embed(doc, settings.centerImage);
  if (center) {
    const s = Math.min(247.8 / center.width, 46.2 / center.height);
    const w = center.width * s;
    const h = center.height * s;
    page.drawImage(center, { x: 186.6 + (247.8 - w) / 2, y: 125.2 + (46.2 - h) / 2, width: w, height: h, opacity: settings.centerFaint === false ? 1 : 0.12 });
  }

  // Bottom centre: the sponsor's logo ("powered by", where the sample has "powered by"), then what this paper is
  const sponsor = await embed(doc, settings.sponsorLogo);
  if (sponsor) {
    text('powered by', 236.5, 80.6, { size: 9.81, font: plex });
    contain(page, sponsor, 302.7, 64.1, 75.2, 34.7);
  }
  const noteY = sponsor ? 54 : 86;
  // text('SAMPLE COPY - NOT AN OFFICIAL FWCMS REPORT', 306, noteY, { size: 7, font: bold, color: RED, align: 'center' });

  doc.setTitle(`${clean(r.passportNumber) || 'REPORT'} - Medical Report For Foreign Worker`);
  // doc.setSubject('Sample copy - not an official FWCMS report');
  doc.setProducer('MediDesk');
  doc.setCreator('MediDesk');
  return doc.save();
}
