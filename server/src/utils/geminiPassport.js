// Read passport images with Google Gemini (vision): all MiGRAMS form fields.
// Does nothing without GEMINI_API_KEY (the client then runs the browser Tesseract OCR).
// Free key: https://aistudio.google.com/apikey  (on the free tier Google may use the data to improve its products)

// Lite: answers in 1-2 seconds on the free tier; "gemini-flash-latest" took 1-2+ minutes there (queue)
const MODEL = () => process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
export const geminiEnabled = () => Boolean(process.env.GEMINI_API_KEY);

const FIELDS = {
  name: 'Full name as printed on the data page (given names then surname), e.g. "MD ABDUR RAHIM"',
  passportNumber: 'Passport number, e.g. "A12345678"',
  dateOfBirth: 'Date of birth as DD/MM/YYYY',
  sex: '"M" or "F"',
  mrzLine1: 'First MRZ line at the bottom of the data page exactly as printed (44 chars, with < fillers), or ""',
  mrzLine2: 'Second MRZ line exactly as printed (44 chars), or ""',
  fatherName: "Father's name (from the Personal Data page)",
  motherName: "Mother's name",
  spouseName: "Spouse's name, or \"\"",
  permanentAddress: 'Permanent address, one line, comma separated (village/house, post office - post code, upazila/police station, district)',
  emergencyName: 'Emergency contact: name',
  emergencyRelationship: 'Emergency contact: relationship (e.g. FATHER, MOTHER, WIFE, BROTHER)',
  emergencyAddress: 'Emergency contact: address, one line',
  emergencyPhone: 'Emergency contact: telephone number, digits only',
};

const PROMPT = `These images are pages of a Bangladeshi passport: the data page (photo + 2 MRZ lines at the bottom)
and/or the "PERSONAL DATA AND EMERGENCY CONTACT" page. Read them carefully and return JSON with these fields.
Copy the text exactly as printed, in CAPITAL letters, English only (ignore Bangla). Use "" for anything not visible.
Do not guess or invent anything.
${Object.entries(FIELDS)
  .map(([k, v]) => `- ${k}: ${v}`)
  .join('\n')}`;

/* ---- MRZ check digits: verify the passport number and date of birth ---- */
const val = (c) => (c >= '0' && c <= '9' ? c.charCodeAt(0) - 48 : c >= 'A' && c <= 'Z' ? c.charCodeAt(0) - 55 : 0);
const checkDigit = (s) => String([...s].reduce((n, c, i) => n + val(c) * [7, 3, 1][i % 3], 0) % 10);

function fromMrz(line2) {
  const l = String(line2 || '').toUpperCase().replace(/[^A-Z0-9<]/g, '');
  if (l.length < 28) return {};
  const out = {};
  const pn = l.slice(0, 9);
  if (checkDigit(pn) === l[9]) out.passportNumber = pn.replace(/</g, '');
  const dob = l.slice(13, 19);
  if (/^\d{6}$/.test(dob) && checkDigit(dob) === l[19]) {
    const yy = Number(dob.slice(0, 2));
    const year = yy > new Date().getFullYear() % 100 ? 1900 + yy : 2000 + yy;
    out.dateOfBirth = `${dob.slice(4, 6)}/${dob.slice(2, 4)}/${year}`;
  }
  if (l[20] === 'M' || l[20] === 'F') out.sex = l[20];
  return out;
}

const up = (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();

/** Gemini answer -> MiGRAMS form fields (only those found) */
function toForm(r) {
  const mrz = fromMrz(r.mrzLine2);
  const out = {};
  const set = (k, v) => {
    const t = up(v);
    if (t) out[k] = t;
  };
  set('name', r.name);
  // When the MRZ check digit matches, that value is right (more reliable than the AI's reading)
  set('passportNumber', mrz.passportNumber || String(r.passportNumber || '').replace(/\s/g, ''));
  const dob = mrz.dateOfBirth || (/^\d{2}\/\d{2}\/\d{4}$/.test(up(r.dateOfBirth)) ? up(r.dateOfBirth) : '');
  set('dateOfBirth', dob);
  set('gender', { M: 'MALE', F: 'FEMALE' }[mrz.sex || up(r.sex).slice(0, 1)]);
  set('fatherName', r.fatherName);
  set('address', r.permanentAddress);
  // The worker's own phone is not in the passport; the office form uses the emergency contact's number
  set('phone', r.emergencyPhone);

  // Next of kin = Emergency Contact; otherwise the mother
  let kinName = up(r.emergencyName);
  let rel = up(r.emergencyRelationship);
  if (rel === 'FATHER' && !kinName) kinName = up(r.fatherName);
  if (rel === 'MOTHER' && !kinName) kinName = up(r.motherName);
  if (!kinName && up(r.motherName)) [kinName, rel] = [up(r.motherName), 'MOTHER'];
  if (['WIFE', 'HUSBAND', 'SPOUSE'].includes(rel)) rel = 'SPOUSE';
  set('kinName', kinName);
  set('kinRelationship', rel);
  set('kinGender', { FATHER: 'MALE', MOTHER: 'FEMALE', SPOUSE: out.gender === 'FEMALE' ? 'MALE' : 'FEMALE' }[rel]);
  set('kinAddress', r.emergencyAddress || r.permanentAddress);
  set('kinPhone', r.emergencyPhone);
  return { form: out, verified: { passportNumber: Boolean(mrz.passportNumber), dateOfBirth: Boolean(mrz.dateOfBirth) } };
}

/**
 * images: [{ mimeType: 'image/jpeg', data: <base64> }, ...]
 * -> { form, verified }   (throws on error: err.status 429 = limit reached)
 */
export async function readPassportWithGemini(images) {
  const schema = { type: 'OBJECT', properties: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, { type: 'STRING' }])) };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: PROMPT }, ...images.map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message || `Gemini error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini did not return the passport details');
  }
  return toForm(parsed);
}
