// MiGRAMS form: PDF download/preview, and filling the form from a passport scan.
import api, { getPrivateFile } from './api';
import { genderOfRelation, similarity } from './passportPersonal';

export const EMPTY_FORM = {
  name: '',
  passportNumber: '',
  dateOfBirth: '',
  gender: 'MALE', // most workers are male; can be changed
  address: '',
  phone: '',
  fatherName: '',
  kinName: '',
  kinRelationship: '',
  kinPhone: '',
  kinGender: '',
  kinAddress: '',
  kinDobEnglish: '',
  kinDobLocal: '',
};

/** A. Recruitment agency: the office's own (printed on the PDF template), used until a user saves their own */
export const OFFICE_AGENCY = {
  agencyName: 'MANGROVE CAREER LINK',
  agencyRegNo: 'RL1756',
  agencyInCharge: 'SABIHA SULTANA',
  agencyContact: '01901441551',
};
export const AGENCY_KEYS = Object.keys(OFFICE_AGENCY);

/** The agency a new form starts with: the one this user saved last, otherwise the office's */
export function agencyFor(user) {
  const a = user?.agency || {};
  if (!a.name) return { ...OFFICE_AGENCY };
  return { agencyName: a.name, agencyRegNo: a.regNo || '', agencyInCharge: a.inCharge || '', agencyContact: a.contact || '' };
}

/**
 * Phone: "+88" + 11 digits (01XXXXXXXXX), no more can be typed.
 * "01712345678", "8801712345678", "+880 1712-345678" all become "+8801712345678".
 */
export function formatBdPhone(v) {
  let s = String(v || '').trim();
  if (s && '+88'.startsWith(s)) return s; // "+" / "+8" still being typed
  if (s.startsWith('+88')) s = s.slice(3);
  else {
    const d = s.replace(/\D/g, '');
    if (d.startsWith('880') && d.length >= 12) s = d.slice(2);
  }
  let digits = s.replace(/\D/g, '');
  if (/^1\d{9}$/.test(digits)) digits = `0${digits}`; // 1712345678 -> 01712345678
  digits = digits.slice(0, 11);
  return digits ? `+88${digits}` : '';
}
export const BD_PHONE_RE = /^\+8801\d{9}$/;

/** Opening a saved form: format it, but do not cut extra digits (that would make a wrong number) — Save shows the error */
export function loadBdPhone(v) {
  const d = String(v || '').replace(/\D/g, '').replace(/^88(?=0)/, '');
  return d.length <= 11 ? formatBdPhone(v) : String(v || '');
}

/** Emergency contact relationship: only these 3 (Father = MALE, Mother / Spouse = FEMALE) */
export const RELATIONSHIPS = ['FATHER', 'MOTHER', 'SPOUSE'];

/** Date -> "20/03/2002" */
export const ddmmyyyy = (d) => {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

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

const pdfName = (f) => `${(f.passportNumber || 'MiGRAMS').replace(/[^A-Z0-9_-]/gi, '')}.pdf`;

/** Download a saved form as PDF (file name = passport number, like the office PDFs) */
export async function downloadMigramsPdf(form) {
  const blob = await getPrivateFile(`/migrams/${form._id}/pdf`);
  saveBlob(new Blob([blob], { type: 'application/pdf' }), pdfName(form));
}

/** A saved form's PDF in a new tab, to look at without downloading (the tab opens right on click, or the popup is blocked) */
export async function viewMigramsPdf(form) {
  const win = window.open('', '_blank');
  try {
    const blob = await getPrivateFile(`/migrams/${form._id}/pdf`);
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    if (win) win.location.href = url;
    else saveBlob(blob, pdfName(form));
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** PDF of an unsaved form in a new tab (the tab must open right on click, or the popup is blocked) */
export async function previewMigramsPdf(form) {
  const win = window.open('', '_blank');
  try {
    const { data } = await api.post('/migrams/preview', form, { responseType: 'blob', timeout: 60000 });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (win) win.location.href = url;
    else saveBlob(data, pdfName(form));
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** Image -> JPEG base64 (max 2000px wide/high, made smaller to send to the AI) */
async function toJpegBase64(file, max = 2000) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const url = c.toDataURL('image/jpeg', 0.88);
  return url.slice(url.indexOf(',') + 1);
}

/**
 * Read passport images with AI (Gemini) on the server -> { form, verified }.
 * Throws when AI is not set up / the limit is reached / it fails (err.code: NO_AI | AI_LIMIT | AI_FAILED).
 */
export async function aiScanPassport(images) {
  const payload = { images: await Promise.all(images.slice(0, 4).map(async (img) => ({ mimeType: 'image/jpeg', data: await toJpegBase64(img) }))) };
  try {
    const { data } = await api.post('/migrams/scan', payload, { timeout: 120000 });
    const form = { ...data.form };
    if (form.phone) form.phone = formatBdPhone(form.phone);
    if (form.kinPhone) form.kinPhone = formatBdPhone(form.kinPhone);
    return { form, verified: data.verified || {} };
  } catch (e) {
    const err = new Error(e.response?.data?.message || e.message);
    // No /scan on the server (old server) or the server could not be reached: treat as no AI
    err.code = e.response?.data?.code || (!e.response || e.response.status === 404 ? 'NO_AI' : 'AI_FAILED');
    throw err;
  }
}

/**
 * Passport scan result (MRZ + details page) -> the form fields that were found.
 *   mrz:      scanPassport() result { name, passportNumber, dateOfBirth, sex, ... } or null
 *   personal: scanPersonalPage() result { fatherName, motherName, address, kinName, kinRelationship, kinAddress, kinPhone } or null
 * Fields not found are left out, so what is already typed in the form is not erased.
 */
export function formFromScan(mrz, personal) {
  const out = {};
  const set = (k, v) => {
    if (v) out[k] = String(v).toUpperCase().trim();
  };

  // B. Worker — name, passport, date of birth, gender from the MRZ (most reliable when the check digits match).
  // Without a matching check digit the passport number / date may be wrong, so they are not filled (the name comes from the details page).
  const ok = Boolean(mrz?.passportNumberValid);
  // Name: the details page "Name:" first (that line is read on its own, cleaner), otherwise the MRZ one
  // If both exist and are nearly the same, use the MRZ one (small/blurry image: "MO ABDUR RAHM" vs MRZ "MD ABDUR RAHIM")
  const mrzName = ok && /^[A-Z ]+$/.test(mrz.name || '') ? mrz.name : '';
  const close = personal?.name && mrzName && similarity(personal.name, mrzName) >= 0.6;
  set('name', close ? mrzName : personal?.name || (ok && mrz.name) || mrz?.name);
  // Even without a matching check digit, fill it if it looks like a Bangladeshi passport (A1234567 / AB1234567) — the user checks it
  if (mrz?.passportNumber && (ok || /^[A-Z]{1,2}\d{7}$/.test(mrz.passportNumber))) set('passportNumber', mrz.passportNumber);
  if (ok) {
    set('dateOfBirth', ddmmyyyy(mrz.dateOfBirth));
    set('gender', { Male: 'MALE', Female: 'FEMALE' }[mrz.sex]);
  }
  set('fatherName', personal?.fatherName);
  set('address', personal?.address);
  // The worker's own phone is not in the passport; the office form uses the emergency contact's number
  set('phone', formatBdPhone(personal?.kinPhone));

  // C. Next of kin = the passport's Emergency Contact; otherwise the mother
  if (personal) {
    let rel = personal.kinRelationship;
    let kinName = personal.kinName;
    if (!kinName && personal.motherName) {
      kinName = personal.motherName;
      rel = 'MOTHER';
    }
    // The form only has FATHER / MOTHER / SPOUSE
    if (rel === 'WIFE' || rel === 'HUSBAND') rel = 'SPOUSE';
    set('kinName', kinName);
    set('kinRelationship', rel);
    set('kinGender', genderOfRelation(rel || ''));
    set('kinAddress', personal.kinAddress || personal.address);
    set('kinPhone', formatBdPhone(personal.kinPhone));
    // For FATHER the name is the worker's father's name
    if (out.kinRelationship === 'FATHER' && out.fatherName && !out.kinName) out.kinName = out.fatherName;
  }
  return out;
}
