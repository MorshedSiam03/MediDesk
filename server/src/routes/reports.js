import { Router } from 'express';
import mongoose from 'mongoose';
import MedicalReport from '../models/MedicalReport.js';
import ReportSettings from '../models/ReportSettings.js';
import { protect, adminOnly, ownFilter } from '../middleware/auth.js';
import { asyncHandler, HttpError, escapeRegex, isImageData } from '../utils/helpers.js';
import { logActivity, diffFields } from '../utils/activity.js';
import { spendCredit } from '../utils/credits.js';
import { pdfLimit } from '../middleware/security.js';
import { rememberAgency } from '../utils/agency.js';
import { buildMedicalReportPdf, DISEASE_KEYS } from '../utils/medicalReportPdf.js';
import { bdParts } from '../utils/bdTime.js';
import { needModule } from '../utils/modules.js';

// Malaysia medical report — SAMPLE COPY in the clinic's own design (see utils/medicalReportPdf.js)
const router = Router();
router.use(protect, needModule('reports'));

const TEXT_FIELDS = [
  'mcRefNo',
  'approvalDate',
  'validUntil',
  'name',
  'registrationNo',
  'fatherName',
  'gender',
  'dateOfBirth',
  'age',
  'passportNumber',
  'workerType',
  'addressLine1',
  'addressLine2',
  'country',
  'agencyName',
  'agencyAddress',
  'drugTest',
  'fit',
  'additionalInfo',
  'doctorName',
  'doctorQualifications',
  'doctorAddress',
];

const LABELS = {
  mcRefNo: 'MC Ref. No',
  approvalDate: 'Approval date',
  validUntil: 'Valid until',
  name: 'Name',
  registrationNo: 'Registration no',
  fatherName: "Father's name",
  gender: 'Gender',
  dateOfBirth: 'Date of birth',
  age: 'Age',
  passportNumber: 'Passport',
  workerType: 'Type of worker',
  addressLine1: 'Address',
  addressLine2: 'Address (line 2)',
  country: 'Country',
  agencyName: 'Agency',
  agencyAddress: 'Agency address',
  drugTest: 'Urine test',
  fit: 'Fit to work',
  additionalInfo: 'Additional information',
  doctorName: 'Doctor',
  doctorQualifications: 'Qualifications',
  doctorAddress: 'Doctor address',
};

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const IMAGE_RE = /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE = 1_500_000; // characters of base64 (~1.1 MB)

const label = (r) => `${r.name} (${r.passportNumber})`;

function image(v, what) {
  const s = String(v ?? '');
  if (!s) return '';
  const m = IMAGE_RE.exec(s);
  if (!m || !isImageData(s.slice(s.indexOf(',') + 1), m[1])) throw new HttpError(400, `${what} must be a JPG or PNG image`);
  if (s.length > MAX_IMAGE) throw new HttpError(400, `${what} is too large`);
  return s;
}

/** Only the report fields from the body, in CAPITALS */
function pick(body = {}) {
  const out = {};
  for (const k of TEXT_FIELDS) {
    if (body[k] === undefined) continue;
    out[k] = String(body[k] ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }
  if (out.passportNumber !== undefined) out.passportNumber = out.passportNumber.replace(/\s/g, '');
  if (out.gender !== undefined && !['MALE', 'FEMALE'].includes(out.gender)) out.gender = '';
  if (out.drugTest !== undefined && !['NEGATIVE', 'POSITIVE'].includes(out.drugTest)) out.drugTest = '';
  if (out.fit !== undefined && !['FIT', 'UNFIT'].includes(out.fit)) out.fit = '';
  if (body.results && typeof body.results === 'object') {
    out.results = Object.fromEntries(DISEASE_KEYS.map((k) => [k, ['YES', 'NO'].includes(body.results[k]) ? body.results[k] : '']));
  }
  if (body.photo !== undefined) out.photo = image(body.photo, 'Photo');
  if (body.migramsForm !== undefined) out.migramsForm = mongoose.isValidObjectId(body.migramsForm) ? body.migramsForm : null;
  return out;
}

/** Every box on the report must be filled */
function validate(r) {
  const need = (k, msg) => {
    if (!String(r[k] ?? '').trim()) throw new HttpError(400, msg || `${LABELS[k]} is required`);
  };
  for (const k of ['name', 'passportNumber', 'fatherName', 'gender', 'age', 'workerType', 'addressLine1', 'addressLine2', 'country', 'agencyName', 'agencyAddress']) need(k);
  if (!/^[A-Z0-9]{6,12}$/.test(r.passportNumber)) throw new HttpError(400, 'Passport number looks wrong');
  if (!/^\d{1,3}$/.test(r.age)) throw new HttpError(400, 'Age must be a number');
  if (r.dateOfBirth && !DATE_RE.test(r.dateOfBirth)) throw new HttpError(400, 'Date of birth must be DD/MM/YYYY');
  for (const k of ['approvalDate', 'validUntil']) {
    need(k);
    if (!DATE_RE.test(r[k])) throw new HttpError(400, `${LABELS[k]} must be DD/MM/YYYY`);
  }
  need('photo', 'Photo is required');
  const missing = DISEASE_KEYS.filter((k) => !['YES', 'NO'].includes(r.results?.[k]));
  if (missing.length) throw new HttpError(400, `Tick YES or NO for every disease (${missing.length} not ticked)`);
  need('drugTest', 'Choose the urine test result');
  need('fit', 'Choose fit / not fit to work');
  for (const k of ['additionalInfo', 'doctorName', 'doctorQualifications', 'doctorAddress']) need(k);
}

async function getSettings() {
  return (await ReportSettings.findOne({ key: 'main' }).lean()) || {};
}

/** Next MC Ref. No: year (2 digits) + ML + 6 digits, e.g. 26ML000001 */
function formatRefNo(approvalDate, seq) {
  const yy = (DATE_RE.test(approvalDate || '') ? approvalDate.slice(-4) : String(bdParts().year)).slice(-2);
  return `${yy}ML${String(seq).padStart(6, '0')}`;
}
async function nextRefNo(approvalDate) {
  const s = await ReportSettings.findOneAndUpdate({ key: 'main' }, { $inc: { seq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return formatRefNo(approvalDate, s.seq);
}

// Country of origin -> the 3-letter code at the start of the registration no
const COUNTRY_CODES = {
  BANGLADESH: 'BGD',
  NEPAL: 'NPL',
  INDIA: 'IND',
  PAKISTAN: 'PAK',
  'SRI LANKA': 'LKA',
  MYANMAR: 'MMR',
  INDONESIA: 'IDN',
  VIETNAM: 'VNM',
  'VIET NAM': 'VNM',
  PHILIPPINES: 'PHL',
  CAMBODIA: 'KHM',
  THAILAND: 'THA',
  LAOS: 'LAO',
  UZBEKISTAN: 'UZB',
  KAZAKHSTAN: 'KAZ',
  TURKMENISTAN: 'TKM',
};
const countryCode = (c) => {
  const name = String(c || '').toUpperCase().trim();
  return COUNTRY_CODES[name] || name.replace(/[^A-Z]/g, '').slice(0, 3) || 'BGD';
};

/**
 * Next registration no, like BGD/350/A09/20261206120811/114403:
 * country / code (settings) / first 3 of the passport no / approval date + time now (Bangladesh) / 6-digit serial
 */
async function nextRegNo(r) {
  const s = await ReportSettings.findOneAndUpdate({ key: 'main' }, { $inc: { regSeq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return formatRegNo(r, s.regCode, s.regSeq);
}
/** The date part is the medical approval date; the time is now (Bangladesh) */
function formatRegNo(r, regCode, regSeq) {
  const t = bdParts();
  const p2 = (n) => String(n).padStart(2, '0');
  const date = DATE_RE.test(r.approvalDate || '') ? r.approvalDate.split('/').reverse().join('') : `${t.year}${p2(t.month)}${p2(t.day)}`;
  const time = `${p2(t.hour)}${p2(t.minute)}${p2(t.second)}`;
  const pp = String(r.passportNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  return `${countryCode(r.country)}/${regCode || '350'}/${pp}/${date}${time}/${String(regSeq).padStart(6, '0')}`;
}

// Registration no without its time part (the time is when it was made, so a preview and the save differ there)
const regKey = (s) => String(s || '').replace(/(\/\d{8})\d{6}(\/)/, '$1$2');

/**
 * Give a new report its numbers. The form shows the next numbers before saving (auto = still the shown ones):
 * those are kept as shown when they are still the next ones, else new ones are made.
 */
async function giveNumbers(data, auto = {}) {
  if (!data.mcRefNo || auto.mcRefNo) data.mcRefNo = await nextRefNo(data.approvalDate);
  if (!data.registrationNo || auto.registrationNo) {
    const shown = data.registrationNo;
    const made = await nextRegNo(data);
    data.registrationNo = shown && regKey(shown) === regKey(made) ? shown : made;
  }
}

const fileName = (r) => `${(r.passportNumber || 'REPORT').replace(/[^A-Z0-9_-]/gi, '')}-medical-report-sample.pdf`;

async function sendPdf(res, report, inline) {
  const bytes = await buildMedicalReportPdf(report, await getSettings());
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${fileName(report)}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(bytes));
}

/* ---------------- Settings (clinic branding + defaults) ---------------- */

const SETTING_TEXT = ['clinicName', 'doctorName', 'doctorQualifications', 'doctorRegNo', 'doctorAddress', 'agencyName', 'agencyAddress'];

router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const { _id, __v, key, seq, regSeq, ...settings } = await getSettings();
    res.json({ settings: { validityMonths: 3, regCode: '350', ...settings, refSerial: seq || 0, regSerial: regSeq || 0 } });
  })
);

router.put(
  '/settings',
  adminOnly,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const set = {};
    for (const k of SETTING_TEXT) if (b[k] !== undefined) set[k] = String(b[k] ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (b.logo !== undefined) set.logo = image(b.logo, 'Logo');
    if (b.logoRight !== undefined) set.logoRight = image(b.logoRight, 'Right logo');
    if (b.centerImage !== undefined) set.centerImage = image(b.centerImage, 'Centre picture');
    if (b.centerFaint !== undefined) set.centerFaint = Boolean(b.centerFaint);
    if (b.sponsorLogo !== undefined) set.sponsorLogo = image(b.sponsorLogo, 'Sponsor logo');
    if (b.signature !== undefined) set.signature = image(b.signature, 'Signature');
    if (b.seal !== undefined) set.seal = image(b.seal, 'Seal');
    if (b.regCode !== undefined) set.regCode = String(b.regCode ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase() || '350';
    // Last serial used (the next report gets this + 1). Sent only when changed in the settings
    const serial = (v, label) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 999999) throw new HttpError(400, `${label} must be a whole number from 0 to 999999`);
      return n;
    };
    if (b.refSerial !== undefined) set.seq = serial(b.refSerial, 'MC Ref. No serial');
    if (b.regSerial !== undefined) set.regSeq = serial(b.regSerial, 'Registration no serial');
    if (b.validityMonths !== undefined) set.validityMonths = Math.min(Math.max(Math.round(Number(b.validityMonths) || 3), 1), 24);
    const s = await ReportSettings.findOneAndUpdate({ key: 'main' }, { $set: set }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    logActivity(req, 'report.settings', { type: 'report', label: 'Medical report settings' });
    const { _id, __v, key, seq, regSeq, ...settings } = s;
    res.json({ settings: { ...settings, refSerial: seq || 0, regSerial: regSeq || 0 } });
  })
);

/* ---------------- Reports ---------------- */

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const q = String(req.query.q || '').trim();
    const filter = { ...ownFilter(req) };
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: re }, { passportNumber: re }, { mcRefNo: re }, { registrationNo: re }];
    }
    const [items, total] = await Promise.all([
      MedicalReport.find(filter).select('-photo').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('createdBy', 'name').lean(),
      MedicalReport.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  })
);

// PDF of a report that is not saved yet (Preview button) — no checks, so a half-filled report can be looked at
// The numbers the next report will get (nothing is used up): for the form and the live preview
router.get(
  '/next-numbers',
  asyncHandler(async (req, res) => {
    const s = await getSettings();
    const q = req.query;
    const r = { approvalDate: String(q.approvalDate || ''), passportNumber: String(q.passportNumber || ''), country: String(q.country || '') };
    res.json({
      mcRefNo: formatRefNo(r.approvalDate, (s.seq || 0) + 1),
      registrationNo: r.passportNumber.trim() ? formatRegNo(r, s.regCode, (s.regSeq || 0) + 1) : '',
    });
  })
);

router.post(
  '/preview',
  pdfLimit,
  asyncHandler(async (req, res) => {
    await sendPdf(res, pick(req.body), true);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Report not found');
    const item = await MedicalReport.findOne({ _id: req.params.id, ...ownFilter(req) }).populate('createdBy updatedBy', 'name').lean();
    if (!item) throw new HttpError(404, 'Report not found');
    res.json({ item });
  })
);

router.get(
  '/:id/pdf',
  pdfLimit,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Report not found');
    const item = await MedicalReport.findOne({ _id: req.params.id, ...ownFilter(req) }).lean();
    if (!item) throw new HttpError(404, 'Report not found');
    await sendPdf(res, item, req.query.inline === '1');
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = pick(req.body);
    validate(data);
    const credit = await spendCredit(req);
    let item;
    try {
      await giveNumbers(data, req.body?.autoNumbers || {});
      item = await MedicalReport.create({ ...data, createdBy: req.user._id, updatedBy: req.user._id });
    } catch (e) {
      await credit.refund();
      throw e;
    }
    logActivity(req, 'report.create', { type: 'report', id: item._id, label: label(item) });
    if (String(item.createdBy) === String(req.user._id)) await rememberAgency(req, 'reportAgency', { name: item.agencyName, address: item.agencyAddress });
    const { photo, ...rest } = item.toObject();
    res.status(201).json({ item: rest, credits: credit.credits });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Report not found');
    const item = await MedicalReport.findOne({ _id: req.params.id, ...ownFilter(req) });
    if (!item) throw new HttpError(404, 'Report not found');
    const data = pick(req.body);
    const before = item.toObject();
    Object.assign(item, data);
    const now = item.toObject();
    validate(now);
    if (!item.mcRefNo) item.mcRefNo = await nextRefNo(item.approvalDate);
    if (!item.registrationNo) item.registrationNo = await nextRegNo(item);
    item.updatedBy = req.user._id;
    await item.save();
    const changes = [
      diffFields(before, item.toObject(), LABELS),
      DISEASE_KEYS.some((k) => before.results?.[k] !== item.results?.[k]) && 'Disease results changed',
      before.photo !== item.photo && 'Photo changed',
    ]
      .filter(Boolean)
      .join(' · ');
    if (changes) logActivity(req, 'report.update', { type: 'report', id: item._id, label: label(item) }, changes);
    if (String(item.createdBy) === String(req.user._id)) await rememberAgency(req, 'reportAgency', { name: item.agencyName, address: item.agencyAddress });
    const { photo, ...rest } = item.toObject();
    res.json({ item: rest });
  })
);

router.delete(
  '/:id',
  adminOnly,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Report not found');
    const item = await MedicalReport.findByIdAndDelete(req.params.id);
    if (!item) throw new HttpError(404, 'Report not found');
    logActivity(req, 'report.delete', { type: 'report', id: item._id, label: label(item) });
    res.json({ message: 'Deleted' });
  })
);

export default router;
