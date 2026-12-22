import { Router } from 'express';
import MigramsForm from '../models/MigramsForm.js';
import { protect, adminOnly, isAdmin, ownFilter } from '../middleware/auth.js';
import { asyncHandler, HttpError, escapeRegex, isImageData } from '../utils/helpers.js';
import { logActivity, diffFields } from '../utils/activity.js';
import { spendCredit, needCoin } from '../utils/credits.js';
import { aiBurstLimit, aiDailyLimit, logAiUse, pdfLimit } from '../middleware/security.js';
import { rememberAgency } from '../utils/agency.js';
import { buildFwiPdf, FWI_FIELDS } from '../utils/fwiPdf.js';
import { needModule } from '../utils/modules.js';
import { geminiEnabled, readPassportWithGemini } from '../utils/geminiPassport.js';

const router = Router();
router.use(protect, needModule('migrams'));

const LABELS = {
  agencyName: 'Agency',
  agencyRegNo: 'Agency reg. no',
  agencyInCharge: 'Person in charge',
  agencyContact: 'Agency contact',
  name: 'Name',
  passportNumber: 'Passport',
  dateOfBirth: 'Date of birth',
  gender: 'Gender',
  address: 'Address',
  phone: 'Phone',
  fatherName: "Father's name",
  kinName: 'Kin name',
  kinRelationship: 'Relationship',
  kinPhone: 'Kin phone',
  kinGender: 'Kin gender',
  kinAddress: 'Kin address',
  kinDobEnglish: 'Kin DOB',
  kinDobLocal: 'Kin DOB (local)',
};

const label = (f) => `${f.name} (${f.passportNumber})`;

/** Only the form fields from the body, in CAPITALS */
function pick(body = {}) {
  const out = {};
  for (const k of FWI_FIELDS) {
    if (body[k] === undefined) continue;
    out[k] = String(body[k] ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }
  if (out.passportNumber !== undefined) out.passportNumber = out.passportNumber.replace(/\s/g, '');
  for (const p of ['phone', 'kinPhone']) if (out[p]) out[p] = out[p].replace(/[\s-]/g, '');
  for (const g of ['gender', 'kinGender']) if (out[g] !== undefined && !['MALE', 'FEMALE'].includes(out[g])) out[g] = '';
  return out;
}

function validate(data) {
  if (!data.name) throw new HttpError(400, 'Full name is required');
  if (!data.passportNumber) throw new HttpError(400, 'Passport number is required');
  if (!/^[A-Z0-9]{6,12}$/.test(data.passportNumber)) throw new HttpError(400, 'Passport number looks wrong');
  if (data.dateOfBirth && !/^\d{2}\/\d{2}\/\d{4}$/.test(data.dateOfBirth)) throw new HttpError(400, 'Date of birth must be DD/MM/YYYY');
  // +88 then 11 digits (01XXXXXXXXX)
  if (data.phone && !BD_PHONE.test(data.phone)) throw new HttpError(400, 'Phone number must be +88 and 11 digits (01XXXXXXXXX)');
  if (data.kinPhone && !BD_PHONE.test(data.kinPhone)) throw new HttpError(400, "Kin's phone number must be +88 and 11 digits (01XXXXXXXXX)");
}
const BD_PHONE = /^\+8801\d{9}$/;

const fileName = (f) => `${(f.passportNumber || 'FWI').replace(/[^A-Z0-9_-]/gi, '')}.pdf`;

async function sendPdf(res, form, inline) {
  const bytes = await buildFwiPdf(form);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${fileName(form)}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(bytes));
}

// List + search (name / passport / phone)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const q = String(req.query.q || '').trim();
    const filter = { ...ownFilter(req) };
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: re }, { passportNumber: re }, { phone: re }, { kinName: re }];
    }
    const [items, total] = await Promise.all([
      MigramsForm.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('createdBy', 'name').lean(),
      MigramsForm.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  })
);

// Read passport images with AI (Gemini). { images: [{ mimeType, data: base64 }] } (max 4)
// Without a key: 503 + code NO_AI, and the client runs the browser OCR.
router.post(
  '/scan',
  needCoin,
  aiBurstLimit,
  aiDailyLimit,
  logAiUse,
  asyncHandler(async (req, res) => {
    if (!geminiEnabled()) return res.status(503).json({ code: 'NO_AI', message: 'AI passport reading is not set up' });
    const images = (Array.isArray(req.body?.images) ? req.body.images : [])
      .slice(0, 4)
      .filter((i) => ['image/jpeg', 'image/png', 'image/webp'].includes(i?.mimeType) && typeof i.data === 'string' && i.data.length > 100 && isImageData(i.data, i.mimeType));
    if (!images.length) throw new HttpError(400, 'No passport image');
    try {
      res.json(await readPassportWithGemini(images));
    } catch (e) {
      console.error('[migrams scan]', e.status || '', e.message);
      const limit = e.status === 429;
      res.status(limit ? 429 : 502).json({ code: limit ? 'AI_LIMIT' : 'AI_FAILED', message: limit ? 'AI daily limit reached' : String(e.message || 'AI error').slice(0, 200) });
    }
  })
);

// PDF of a form that is not saved yet (Preview button)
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
    const item = await MigramsForm.findOne({ _id: req.params.id, ...ownFilter(req) }).populate('createdBy updatedBy', 'name').lean();
    if (!item) throw new HttpError(404, 'Form not found');
    res.json({ item });
  })
);

router.get(
  '/:id/pdf',
  pdfLimit,
  asyncHandler(async (req, res) => {
    const item = await MigramsForm.findOne({ _id: req.params.id, ...ownFilter(req) }).lean();
    if (!item) throw new HttpError(404, 'Form not found');
    await sendPdf(res, item, req.query.inline === '1');
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = pick(req.body);
    validate(data);
    const dup = await MigramsForm.findOne({ passportNumber: data.passportNumber }).select('_id createdBy').lean();
    // Someone else's form: say so, but do not hand out its id (this user cannot open it)
    if (dup && !isAdmin(req) && String(dup.createdBy) !== String(req.user._id)) {
      throw new HttpError(409, `A form for passport ${data.passportNumber} is already saved by another user`);
    }
    if (dup) {
      return res.status(409).json({ message: `A form for passport ${data.passportNumber} is already saved`, id: dup._id });
    }
    const credit = await spendCredit(req);
    let item;
    try {
      item = await MigramsForm.create({ ...data, createdBy: req.user._id, updatedBy: req.user._id });
    } catch (e) {
      await credit.refund();
      throw e;
    }
    logActivity(req, 'migrams.create', { type: 'migrams', id: item._id, label: label(item) });
    if (String(item.createdBy) === String(req.user._id)) await rememberAgency(req, 'agency', { name: item.agencyName, regNo: item.agencyRegNo, inCharge: item.agencyInCharge, contact: item.agencyContact });
    res.status(201).json({ item, credits: credit.credits });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const item = await MigramsForm.findOne({ _id: req.params.id, ...ownFilter(req) });
    if (!item) throw new HttpError(404, 'Form not found');
    const data = pick(req.body);
    const before = item.toObject();
    Object.assign(item, data);
    validate(item);
    if (data.passportNumber && data.passportNumber !== before.passportNumber) {
      const dup = await MigramsForm.exists({ passportNumber: data.passportNumber, _id: { $ne: item._id } });
      if (dup) throw new HttpError(409, `A form for passport ${data.passportNumber} is already saved`);
    }
    item.updatedBy = req.user._id;
    await item.save();
    const changes = diffFields(before, item.toObject(), LABELS);
    if (changes) logActivity(req, 'migrams.update', { type: 'migrams', id: item._id, label: label(item) }, changes);
    if (String(item.createdBy) === String(req.user._id)) await rememberAgency(req, 'agency', { name: item.agencyName, regNo: item.agencyRegNo, inCharge: item.agencyInCharge, contact: item.agencyContact });
    res.json({ item });
  })
);

router.delete(
  '/:id',
  adminOnly,
  asyncHandler(async (req, res) => {
    const item = await MigramsForm.findByIdAndDelete(req.params.id);
    if (!item) throw new HttpError(404, 'Form not found');
    logActivity(req, 'migrams.delete', { type: 'migrams', id: item._id, label: label(item) });
    res.json({ message: 'Deleted' });
  })
);

export default router;
