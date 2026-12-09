// MiGRAMS form: PDF download/preview, ar passport scan theke form puron.
import api, { getPrivateFile } from './api';
import { genderOfRelation, similarity } from './passportPersonal';

export const EMPTY_FORM = {
  name: '',
  passportNumber: '',
  dateOfBirth: '',
  gender: 'MALE', // beshir bhag worker purush; dorkar hole bodlano jay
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

/**
 * Phone: "+88" + 11 digit (01XXXXXXXXX), er beshi lekha jay na.
 * "01712345678", "8801712345678", "+880 1712-345678" shob "+8801712345678" hoy.
 */
export function formatBdPhone(v) {
  let s = String(v || '').trim();
  if (s && '+88'.startsWith(s)) return s; // "+" / "+8" type kora cholche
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

/** Saved form khulle: format kori, kintu 11 digit er beshi thakle kati na (bhul number hoye jabe) — Save e error dekhabe */
export function loadBdPhone(v) {
  const d = String(v || '').replace(/\D/g, '').replace(/^88(?=0)/, '');
  return d.length <= 11 ? formatBdPhone(v) : String(v || '');
}

/** Emergency contact er shomporko: shudhu ei 3 ta (Father = MALE, Mother / Spouse = FEMALE) */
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

/** Saved form er PDF download (file er nam = passport number, jemon office er PDF) */
export async function downloadMigramsPdf(form) {
  const blob = await getPrivateFile(`/migrams/${form._id}/pdf`);
  saveBlob(new Blob([blob], { type: 'application/pdf' }), pdfName(form));
}

/** Save na kora form er PDF notun tab e (click er shathe shathe tab khulte hoy, na hole popup block) */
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

/** Chobi -> JPEG base64 (choura/uchcho max 2000px, AI te pathanor jonno chhoto kore) */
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
 * Passport er chobi server e AI (Gemini) diye pora -> { form, verified }.
 * AI set up na thakle / limit shesh / fail hole throw kore (err.code: NO_AI | AI_LIMIT | AI_FAILED).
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
    // Server e /scan nai (purono server) ba server e pouchano gelo na: AI nai dhore ni
    err.code = e.response?.data?.code || (!e.response || e.response.status === 404 ? 'NO_AI' : 'AI_FAILED');
    throw err;
  }
}

/**
 * Passport scan er fol (MRZ + details page) -> form er je field gulo pawa gelo.
 *   mrz:      scanPassport() result { name, passportNumber, dateOfBirth, sex, ... } ba null
 *   personal: scanPersonalPage() result { fatherName, motherName, address, kinName, kinRelationship, kinAddress, kinPhone } ba null
 * Na pawa field return e thake na, tai form e ja lekha ache seta muche jay na.
 */
export function formFromScan(mrz, personal) {
  const out = {};
  const set = (k, v) => {
    if (v) out[k] = String(v).toUpperCase().trim();
  };

  // B. Worker — naam, passport, jonmo tarikh, gender MRZ theke (check digit mile gele shobcheye nirbhorjoggo).
  // Check digit na mille passport number / tarikh bhul hote pare, tai boshai na (naam ta details page theke).
  const ok = Boolean(mrz?.passportNumberValid);
  // Naam: details page er "Name:" (line ta alada kore pora, porishkar) age, na thakle MRZ er
  // Duitai thakle ar prae ek hole MRZ er ta (choto/jhapsa chobi te "MO ABDUR RAHM" vs MRZ "MD ABDUR RAHIM")
  const mrzName = ok && /^[A-Z ]+$/.test(mrz.name || '') ? mrz.name : '';
  const close = personal?.name && mrzName && similarity(personal.name, mrzName) >= 0.6;
  set('name', close ? mrzName : personal?.name || (ok && mrz.name) || mrz?.name);
  // Check digit na mille o, Bangladeshi passport er moto dekhte hole (A1234567 / AB1234567) boshai — user mile nibe
  if (mrz?.passportNumber && (ok || /^[A-Z]{1,2}\d{7}$/.test(mrz.passportNumber))) set('passportNumber', mrz.passportNumber);
  if (ok) {
    set('dateOfBirth', ddmmyyyy(mrz.dateOfBirth));
    set('gender', { Male: 'MALE', Female: 'FEMALE' }[mrz.sex]);
  }
  set('fatherName', personal?.fatherName);
  set('address', personal?.address);
  // Worker er nijer phone passport e thake na; office er form e emergency contact er number-i boshano hoy
  set('phone', formatBdPhone(personal?.kinPhone));

  // C. Next of kin = passport er Emergency Contact; na thakle ma
  if (personal) {
    let rel = personal.kinRelationship;
    let kinName = personal.kinName;
    if (!kinName && personal.motherName) {
      kinName = personal.motherName;
      rel = 'MOTHER';
    }
    // Form e shudhu FATHER / MOTHER / SPOUSE
    if (rel === 'WIFE' || rel === 'HUSBAND') rel = 'SPOUSE';
    set('kinName', kinName);
    set('kinRelationship', rel);
    set('kinGender', genderOfRelation(rel || ''));
    set('kinAddress', personal.kinAddress || personal.address);
    set('kinPhone', formatBdPhone(personal.kinPhone));
    // Baba hole naam ta worker er baba-r naam
    if (out.kinRelationship === 'FATHER' && out.fatherName && !out.kinName) out.kinName = out.fatherName;
  }
  return out;
}
