// Wafid booking: reads only what Wafid's booking form needs from the passport's data page, with Google
// Gemini (vision). Separate from the MiGRAMS reader (geminiPassport.js): nothing here is shared with it.
// Does nothing without GEMINI_API_KEY (the client then reads the MRZ in the browser).

const MODEL = () => process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
export const wafidAiEnabled = () => Boolean(process.env.GEMINI_API_KEY);

const FIELDS = {
  surname: 'The "Surname" field exactly as printed, e.g. "RAHIM"',
  givenNames: 'The "Given Name(s)" field exactly as printed, e.g. "MD ABDUR"',
  passportNumber: 'Passport number, e.g. "A12345678"',
  dateOfBirth: 'Date of birth converted to DD/MM/YYYY',
  sex: '"M" or "F"',
  dateOfIssue: 'Date of issue converted to DD/MM/YYYY (printed like "05 MAY 2021" -> "05/05/2021")',
  dateOfExpiry: 'Date of expiry converted to DD/MM/YYYY',
  placeOfIssue: 'Issuing authority / place of issue as printed, e.g. "DIP/DHAKA"',
  personalNumber: '"Personal No." (the National ID number), digits only, or ""',
  mrzLine1: 'First MRZ line at the bottom exactly as printed (44 chars, with < fillers), or ""',
  mrzLine2: 'Second MRZ line exactly as printed (44 chars), or ""',
};

const PROMPT = `This is the data page of a passport (photo, details and 2 MRZ lines at the bottom).
Return JSON with only these fields. Copy the text exactly as printed, in CAPITAL letters, English only.
Use "" for anything not visible. Do not guess or invent anything.
${Object.entries(FIELDS)
  .map(([k, v]) => `- ${k}: ${v}`)
  .join('\n')}`;

/* ---- MRZ: check digits confirm the passport number, dates and personal number ---- */
const val = (c) => (c >= '0' && c <= '9' ? c.charCodeAt(0) - 48 : c >= 'A' && c <= 'Z' ? c.charCodeAt(0) - 55 : 0);
const checkDigit = (s) => String([...s].reduce((n, c, i) => n + val(c) * [7, 3, 1][i % 3], 0) % 10);
const mrzDay = (s, future) => {
  const yy = Number(s.slice(0, 2));
  const year = future ? 2000 + yy : yy > new Date().getFullYear() % 100 ? 1900 + yy : 2000 + yy;
  return `${s.slice(4, 6)}/${s.slice(2, 4)}/${year}`;
};

function fromLine2(line2) {
  const l = String(line2 || '').toUpperCase().replace(/[^A-Z0-9<]/g, '');
  if (l.length < 28) return {};
  const out = {};
  const pn = l.slice(0, 9);
  if (checkDigit(pn) === l[9]) out.passportNumber = pn.replace(/</g, '');
  const dob = l.slice(13, 19);
  if (/^\d{6}$/.test(dob) && checkDigit(dob) === l[19]) out.dateOfBirth = mrzDay(dob, false);
  if (l[20] === 'M' || l[20] === 'F') out.sex = l[20];
  const exp = l.slice(21, 27);
  if (/^\d{6}$/.test(exp) && checkDigit(exp) === l[27]) out.dateOfExpiry = mrzDay(exp, true);
  // Positions 29-42: personal number (the NID number in Bangladeshi passports), 43: its check digit
  const pno = l.slice(28, 42).replace(/</g, '');
  if (/^\d{10,14}$/.test(pno) && checkDigit(l.slice(28, 42)) === l[42]) out.personalNumber = pno;
  return out;
}

/** MRZ line 1 "P<BGDRAHIM<<MD<ABDUR<<<<" -> { surname: 'RAHIM', givenNames: 'MD ABDUR' } (the passport's own split) */
function fromLine1(line1) {
  const l = String(line1 || '').toUpperCase().replace(/[^A-Z<]/g, '');
  if (!/^P.[A-Z]{3}/.test(l) || l.length < 10) return {};
  const [surname = '', ...given] = l.slice(5).replace(/<+$/, '').split('<<');
  const tidy = (s) => s.replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  // No "<" filler at the end of a full line: the name was too long and is cut short
  return { surname: tidy(surname), givenNames: tidy(given.join(' ')), cut: l.length >= 44 && !l.endsWith('<') };
}

const up = (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
/** The MRZ's name is exact unless it was cut short; then the AI's longer reading, if it starts the same */
const pickName = (ai, mrz, cut) => (!mrz ? ai : !cut ? mrz : ai && ai.replace(/[^A-Z]/g, '').startsWith(mrz.replace(/[^A-Z]/g, '')) ? ai : mrz);

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** Any date the AI gives ("05 MAY 2021", "05-MAY-21", "5/5/2021", "2021-05-05") -> "05/05/2021", else "" */
export function toDdMmYyyy(v) {
  const t = up(v).replace(/[^A-Z0-9]+/g, ' ').trim();
  let d, m, y, r;
  if ((r = t.match(/^(\d{4}) (\d{1,2}) (\d{1,2})$/))) [, y, m, d] = r;
  else if ((r = t.match(/^(\d{1,2}) (\d{1,2}) (\d{2}|\d{4})$/))) [, d, m, y] = r;
  else if ((r = t.match(/^(\d{1,2}) ?([A-Z]{3})[A-Z]* ?(?:[A-Z]+ )?(\d{2}|\d{4})$/))) {
    [, d, , y] = r;
    m = MONTHS.indexOf(r[2]) + 1;
    if (!m) return '';
  } else return '';
  y = Number(y);
  if (y < 100) y += y > (new Date().getFullYear() % 100) + 15 ? 1900 : 2000;
  [d, m] = [Number(d), Number(m)];
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

/** Gemini answer -> Wafid candidate fields (only those found) */
export function toCandidate(r) {
  const mrz = fromLine2(r.mrzLine2);
  const names = fromLine1(r.mrzLine1);
  const out = {};
  const set = (k, v) => {
    const t = up(v);
    if (t) out[k] = t;
  };
  // Surname = last name, Given names = first name (never guessed from a full name)
  set('lastName', pickName(up(r.surname), names.surname, names.cut));
  set('firstName', pickName(up(r.givenNames), names.givenNames, names.cut));
  // A passport with only one name: Wafid takes "." for the one that is not there
  if (out.lastName || out.firstName) {
    out.lastName ||= '.';
    out.firstName ||= '.';
  }
  // A value the MRZ check digit confirms is right (more reliable than the AI's reading)
  set('passportNumber', mrz.passportNumber || String(r.passportNumber || '').replace(/\s/g, ''));
  set('dateOfBirth', mrz.dateOfBirth || toDdMmYyyy(r.dateOfBirth));
  const sex = mrz.sex || up(r.sex).slice(0, 1);
  if (sex === 'M' || sex === 'F') out.gender = sex === 'M' ? 'male' : 'female';
  set('passportIssueDate', toDdMmYyyy(r.dateOfIssue));
  set('passportExpiryDate', mrz.dateOfExpiry || toDdMmYyyy(r.dateOfExpiry));
  set('passportIssuePlace', up(r.placeOfIssue).replace(/^DIP\s*\/\s*/, ''));
  // National ID: the AI reads all of it (17-digit NIDs do not fit the MRZ); the MRZ one is checked
  const aiNid = String(r.personalNumber || '').replace(/\D/g, '');
  const m = mrz.personalNumber;
  set('nationalId', m && !(aiNid.length > m.length && aiNid.startsWith(m)) ? m : /^\d{10,17}$/.test(aiNid) ? aiNid : '');
  return { candidate: out, verified: { passportNumber: Boolean(mrz.passportNumber), dateOfBirth: Boolean(mrz.dateOfBirth) } };
}

/**
 * images: [{ mimeType: 'image/jpeg', data: <base64> }, ...]
 * -> { candidate, verified }   (throws on error: err.status 429 = limit reached)
 */
export async function readWafidPassport(images) {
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
  try {
    return toCandidate(JSON.parse(text));
  } catch {
    throw new Error('Gemini did not return the passport details');
  }
}
