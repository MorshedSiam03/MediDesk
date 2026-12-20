// Wafid booking: reads only what Wafid's booking form needs from the passport's data page, with Google
// Gemini (vision). Separate from the MiGRAMS reader (geminiPassport.js): only the Gemini call (gemini.js) is shared.
// Does nothing without GEMINI_API_KEY (the client then reads the MRZ in the browser).

import { askGeminiJson, geminiKeySet, STRONG_MODELS } from './gemini.js';
export const wafidAiEnabled = geminiKeySet;

const FIELDS = {
  surname: 'The "Surname" field exactly as printed, e.g. "RAHIM". "" if the passport has no surname',
  givenNames: 'The "Given Name(s)" field exactly as printed, e.g. "MD ABDUR". "" if that field is empty or missing: many passports have only one name. Never copy the surname here',
  passportNumber: 'Passport number, e.g. "A12345678"',
  dateOfBirth: 'Date of birth converted to DD/MM/YYYY',
  sex: '"M" or "F"',
  dateOfIssue: 'Date of issue converted to DD/MM/YYYY (printed like "05 MAY 2021" -> "05/05/2021")',
  dateOfExpiry: 'Date of expiry converted to DD/MM/YYYY',
  placeOfIssue: 'Issuing authority / place of issue as printed, e.g. "DIP/DHAKA"',
  personalNumber: '"Personal No." (the National ID number), digits only, or ""',
  mrzLine1: 'First MRZ line at the bottom exactly as printed, every character (44 chars, with all < fillers), or "". With no given names it is the surname followed only by < fillers',
  mrzLine2: 'Second MRZ line exactly as printed (44 chars), or ""',
};

const PROMPT = `This is the data page of a passport (photo, details and 2 MRZ lines at the bottom).
Return JSON with only these fields. Copy the text exactly as printed, in CAPITAL letters, English only.
Use "" for anything not visible. Do not guess or invent anything.
Names: read each field on its own. A passport with only one name has an empty "Given Name(s)" (or "Surname"):
return "" for the empty one. Never fill one name field with the other's text.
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
  // Positions 29-42: personal number (the NID number in Bangladeshi passports), 43: its check digit, 44: the
  // whole line's. The digits are read from where the field starts, not by counting the < fillers after them
  // (a reading often has one too many or too few), and the check digit is the one before the last.
  const pno = (/^(\d{10,14})/.exec(l.slice(28)) || [])[1];
  if (pno) {
    const field = (pno + '<'.repeat(14)).slice(0, 14);
    const ck = l.length === 44 ? l[42] : l[l.length - 2];
    if (checkDigit(field) === ck) out.personalNumber = pno;
    else out.personalNumberSeen = pno; // in the MRZ, check digit not confirmed
  }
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

/** "DD/MM/YYYY" issue and expiry dates 5 or 10 years apart (on the same day, or the day before) */
const parseDay = (v) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || '');
  return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
};
export function fitsTerm(issue, expiry) {
  const a = parseDay(issue), b = parseDay(expiry);
  if (!a || !b) return false;
  return [5, 10].some((y) => {
    const end = new Date(Date.UTC(a.getUTCFullYear() + y, a.getUTCMonth(), a.getUTCDate()));
    const diff = Math.round((b - end) / 86_400_000);
    return diff === 0 || diff === -1;
  });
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
  // Surname = last name, Given names = first name (never guessed from a full name).
  // MRZ line 1 read and not cut short: it decides both, and an empty part means the passport has no such
  // name (Wafid takes "." for it), even when the AI's printed reading put a name there (it sometimes
  // repeats the surname as the given names).
  const mrzNames = Boolean(names.surname || names.givenNames);
  const aiLast = up(r.surname), aiFirst = up(r.givenNames);
  if (mrzNames && !names.cut) {
    out.lastName = names.surname || '.';
    out.firstName = names.givenNames || '.';
  } else {
    set('lastName', pickName(aiLast, names.surname, names.cut));
    set('firstName', pickName(aiFirst, names.givenNames, names.cut));
    // No MRZ to go by, and the same text in both: the AI repeated the one name the passport has
    if (!mrzNames && out.lastName && out.lastName === out.firstName) out.firstName = '.';
    // A passport with only one name: Wafid takes "." for the one that is not there
    if (out.lastName || out.firstName) {
      out.lastName ||= '.';
      out.firstName ||= '.';
    }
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
  // Passport number and names must be right: "verified" only when two separate readings agree.
  // Passport number: the printed number = the MRZ's (and the MRZ check digit is right).
  const letters = (v) => up(v).replace(/[^A-Z]/g, '');
  const aiPn = String(r.passportNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const pnOk = Boolean(mrz.passportNumber) && aiPn === mrz.passportNumber && out.passportNumber === mrz.passportNumber;
  // Names: the printed name = the MRZ line's (no check digit there, so both must say the same).
  // A long name cut short in the MRZ: the printed one must start with it.
  const nameOk = (ai, m, other) => {
    if (!names.surname && !names.givenNames) return false; // no MRZ name read
    const a = letters(ai), b = letters(m);
    // The MRZ has no such name: right when the printed field is empty too, or only repeats the other name
    // (the AI's mistake, not a second name), and the other name checks out
    if (!b && !names.cut) return letters(other.ai) === letters(other.m) && letters(other.m).length > 0 && (!a || a === letters(other.m));
    return names.cut ? a.startsWith(b) && b.length > 0 : a === b;
  };
  // The other fields: the printed text and the MRZ (with its check digit) must say the same
  const aiSex = up(r.sex).slice(0, 1);
  const aiExp = toDdMmYyyy(r.dateOfExpiry);
  const expOk = Boolean(mrz.dateOfExpiry) && aiExp === mrz.dateOfExpiry;
  // Issue date (not in the MRZ): a passport runs 5 or 10 years, so it must fit the verified expiry date
  const issueOk = expOk && Boolean(out.passportIssueDate) && fitsTerm(out.passportIssueDate, out.passportExpiryDate);
  // National ID, verified when
  //  - the MRZ's personal number (check digit right) = the printed one (a 17-digit one starts with it), or
  //  - the MRZ's digits (check digit not confirmed) say exactly what is printed: two readings agree, or
  //  - a 17-digit NID (the old kind) starts with the birth year, and the date of birth is verified by the MRZ
  const seen = mrz.personalNumberSeen;
  const dobOk = Boolean(mrz.dateOfBirth) && toDdMmYyyy(r.dateOfBirth) === mrz.dateOfBirth;
  const nidOk =
    Boolean(out.nationalId) &&
    ((Boolean(m) && (aiNid === m || (aiNid.length > m.length && aiNid.startsWith(m) && out.nationalId === aiNid))) ||
      (Boolean(seen) && out.nationalId === aiNid && (aiNid === seen || (aiNid.length > seen.length && aiNid.startsWith(seen)))) ||
      (aiNid.length === 17 && out.nationalId === aiNid && dobOk && aiNid.startsWith(mrz.dateOfBirth.slice(6))));
  const verified = {
    passportNumber: pnOk,
    lastName: pnOk && nameOk(r.surname, names.surname, { ai: r.givenNames, m: names.givenNames }),
    firstName: pnOk && nameOk(r.givenNames, names.givenNames, { ai: r.surname, m: names.surname }),
    dateOfBirth: dobOk,
    gender: Boolean(mrz.sex) && aiSex === mrz.sex,
    passportExpiryDate: expOk,
    passportIssueDate: issueOk,
    nationalId: nidOk,
  };
  for (const k of Object.keys(verified)) if (!verified[k]) delete verified[k];
  return { candidate: out, verified };
}

/**
 * images: [{ mimeType: 'image/jpeg', data: <base64> }, ...]
 * -> { candidate, verified }   (throws on error: err.status 429 = limit reached)
 */
const SENSITIVE = ['passportNumber', 'lastName', 'firstName'];
// (not the issue place: MediDesk sets DHAKA, so a reading without it is not sent for a second, slower one)
const WANTED = ['lastName', 'firstName', 'passportNumber', 'dateOfBirth', 'gender', 'passportIssueDate', 'passportExpiryDate', 'nationalId'];
const sure = (r) => SENSITIVE.every((k) => r.verified[k]) && WANTED.every((k) => r.candidate[k]);

/**
 * First reading, with a fast model: images [{ mimeType, data: <base64> }] -> { candidate, verified, model, sure }.
 * sure = the passport number and both names verified and every field found; if not, the page asks for
 * readWafidPassportStrong. (Two requests, so each stays under the server's 60 s limit.)
 * Throws on error: err.status 429 = limit reached.
 */
export async function readWafidPassport(images) {
  const raw = await askGeminiJson(PROMPT, images, Object.keys(FIELDS), 'wafid scan', { budgetMs: 45_000, tryMs: 25_000 });
  const r = toCandidate(raw);
  return { ...r, model: raw.model, sure: sure(r) };
}

/**
 * Second look, when the first reading was not sure: more models read the page at the same time
 * (a stronger one and a different fast one; each within the server's 60 s), and all readings are put together.
 * The passport number or a name is verified when one reading's printed text matches its MRZ,
 * or two different readings say exactly the same.
 */
export async function readWafidPassportStrong(images, first) {
  const models = STRONG_MODELS();
  const got = await Promise.allSettled(
    models.map((m) => askGeminiJson(PROMPT, images, Object.keys(FIELDS), `wafid scan (${m})`, { models: [m], budgetMs: 50_000, tryMs: 50_000 }))
  );
  // Stronger first (the order of STRONG_MODELS), the first reading last
  const readings = got.filter((g) => g.status === 'fulfilled').map((g) => ({ ...toCandidate(g.value), model: g.value.model }));
  if (!readings.length) throw got[0].reason;
  if (first?.candidate && Object.keys(first.candidate).length) readings.push({ candidate: first.candidate, verified: first.verified || {}, model: 'first' });

  const candidate = {};
  const verified = {};
  for (const k of WANTED) {
    const values = readings.map((r) => r.candidate[k]).filter(Boolean);
    if (!values.length) continue;
    // A reading that checked itself (printed = MRZ), or two readings that say the same
    const self = readings.find((r) => r.candidate[k] && r.verified[k] && r.model !== 'first') || readings.find((r) => r.candidate[k] && r.verified[k]);
    const agreed = values.find((v, i) => values.indexOf(v) !== i); // said by two readings
    candidate[k] = self ? self.candidate[k] : agreed || values[0];
    if (self || agreed) verified[k] = true;
  }
  return {
    candidate,
    verified,
    model: readings.filter((r) => r.model !== 'first').map((r) => r.model).join(' + '),
    sure: SENSITIVE.every((k) => verified[k]) && WANTED.every((k) => candidate[k]),
  };
}
