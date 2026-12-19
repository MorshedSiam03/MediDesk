// Malaysia medical report (sample copy, clinic's own design): defaults, filling from MiGRAMS, photo, PDF.
import api, { getPrivateFile } from './api';
import { ddmmyyyy } from './migrams';

// Same order as on the paper: left column, then right column
export const DISEASES_LEFT = [
  ['hivAids', 'HIV/AIDS'],
  ['tb', 'TB'],
  ['malaria', 'Malaria'],
  ['leprosy', 'Leprosy'],
  ['chronic', 'Free from other chronic diseases'],
  ['physical', 'Physical examination'],
  ['hepatitisC', 'Hepatitis C'],
  ['leishmaniasis', 'Leishmaniasis'],
];
export const DISEASES_RIGHT = [
  ['syphilis', 'Syphilis'],
  ['hepatitisB', 'Hepatitis B'],
  ['chestXray', 'Unacceptable clinical findings in chest X-ray'],
  ['tumor', 'Tumor/Cancer'],
  ['epilepsy', 'Epilepsy'],
  ['mental', 'Mental illness'],
  ['filariasis', 'Filariasis'],
];
export const DISEASES = [...DISEASES_LEFT, ...DISEASES_RIGHT];

export const EMPTY_REPORT = {
  mcRefNo: '',
  approvalDate: '',
  validUntil: '',
  name: '',
  registrationNo: '',
  fatherName: '',
  gender: 'MALE',
  dateOfBirth: '', // optional, goes into the QR code
  age: '',
  passportNumber: '',
  workerType: 'FOREIGN WORKER',
  addressLine1: '',
  addressLine2: '',
  country: 'BANGLADESH',
  agencyName: '',
  agencyAddress: '',
  photo: '',
  results: Object.fromEntries(DISEASES.map(([k]) => [k, ''])),
  drugTest: '',
  fit: '',
  additionalInfo: '',
  doctorName: '',
  doctorQualifications: '',
  doctorAddress: '',
  migramsForm: null,
};

/** "06/12/2026" -> Date (local), or null */
export function parseDmy(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return d.getDate() === Number(m[1]) ? d : null;
}

/** Valid until: approval date + N months - 1 day (06/12/2026 + 3 -> 05/03/2027) */
export function validUntilFrom(approval, months = 3) {
  const d = parseDmy(approval);
  if (!d) return '';
  const day = d.getDate();
  const end = new Date(d.getFullYear(), d.getMonth() + Number(months || 3), 1);
  end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
  end.setDate(end.getDate() - 1);
  return ddmmyyyy(end);
}

/** Full years between date of birth and the approval date */
export function ageOn(dob, on) {
  const b = parseDmy(dob);
  const d = parseDmy(on) || new Date();
  if (!b) return '';
  let age = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age--;
  return age >= 0 && age < 120 ? String(age) : '';
}

/** Home address -> 2 lines like the sample: everything but the last part, then the district */
export function splitAddress(address) {
  const parts = String(address || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return { addressLine1: parts[0] || '', addressLine2: '' };
  return { addressLine1: `${parts.slice(0, -1).join(',')},`, addressLine2: parts[parts.length - 1] };
}

/** "MD ABDUR RAHIM" (first names then last name) -> "RAHIM MD ABDUR": the report shows the last name first */
export function lastNameFirst(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  return words.length < 2 ? words.join('') : [words.at(-1), ...words.slice(0, -1)].join(' ');
}

/** MiGRAMS form (saved or scanned from a passport) -> report fields that it has */
export function reportFromMigrams(m, approvalDate) {
  const out = {};
  const set = (k, v) => {
    if (v) out[k] = String(v).toUpperCase().trim();
  };
  set('name', lastNameFirst(m.name));
  set('passportNumber', m.passportNumber);
  set('fatherName', m.fatherName);
  set('gender', m.gender);
  if (parseDmy(m.dateOfBirth)) out.dateOfBirth = m.dateOfBirth;
  set('age', ageOn(m.dateOfBirth, approvalDate));
  if (m.address) Object.assign(out, splitAddress(m.address.toUpperCase()));
  if (m._id) out.migramsForm = m._id;
  return out;
}

/**
 * Photo for the report: cut to the photo box (80.9 x 115.6 points, about 7:10), at most 600px high, JPEG.
 * (x, y, zoom) choose which part of the image to keep — default the middle.
 */
export async function photoDataUrl(file, { zoom = 1, x = 0.5, y = 0.5 } = {}) {
  const bmp = await createImageBitmap(file);
  const ratio = 80.9 / 115.6;
  let w = bmp.width;
  let h = w / ratio;
  if (h > bmp.height) {
    h = bmp.height;
    w = h * ratio;
  }
  w /= zoom;
  h /= zoom;
  const sx = Math.min(Math.max((bmp.width - w) * x, 0), bmp.width - w);
  const sy = Math.min(Math.max((bmp.height - h) * y, 0), bmp.height - h);
  const outH = Math.min(600, Math.round(h));
  const outW = Math.round(outH * ratio);
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(bmp, sx, sy, w, h, 0, 0, outW, outH);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.88);
}

/** Logo / signature: whole image, at most `max` px wide/high, PNG (keeps the see-through background) */
export async function smallPngDataUrl(file, max = 500) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/png');
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const pdfName = (r) => `${(r.passportNumber || 'REPORT').replace(/[^A-Z0-9_-]/gi, '')}-medical-report-sample.pdf`;

export async function downloadReportPdf(report) {
  const blob = await getPrivateFile(`/reports/${report._id}/pdf`);
  saveBlob(new Blob([blob], { type: 'application/pdf' }), pdfName(report));
}

/** A saved report's PDF in a new browser tab (the tab must open right on click, or the popup is blocked) */
export async function viewReportPdf(report) {
  const win = window.open('', '_blank');
  try {
    const blob = await getPrivateFile(`/reports/${report._id}/pdf?inline=1`);
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    if (win) win.location.href = url;
    else saveBlob(blob, pdfName(report));
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** PDF of an unsaved report in a new tab (the tab must open right on click, or the popup is blocked) */
export async function previewReportPdf(report) {
  const win = window.open('', '_blank');
  try {
    const { data } = await api.post('/reports/preview', report, { responseType: 'blob', timeout: 60000 });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (win) win.location.href = url;
    else saveBlob(data, pdfName(report));
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}
