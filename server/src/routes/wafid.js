import { Router } from 'express';
import WafidCandidate from '../models/WafidCandidate.js';
import { protect } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';
import { needModule } from '../utils/modules.js';
import { wafidAiEnabled, readWafidPassport } from '../utils/wafidPassport.js';

// Wafid (GCC medical) booking helper: the candidate details MediDesk fills into Wafid's booking form.
const router = Router();
router.use(protect, needModule('wafid'));

const FIELDS = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'maritalStatus', 'passportIssueDate', 'passportIssuePlace', 'passportExpiryDate', 'nationalId', 'profession', 'visaType', 'payLink'];
const cleanPassport = (v) => String(v || '').replace(/\s/g, '').toUpperCase().slice(0, 20);

// A candidate saved here before (Wafid keeps its own details: names are the passport's Surname / Given names,
// never taken from MiGRAMS forms or reports)
router.get(
  '/lookup',
  asyncHandler(async (req, res) => {
    const passportNumber = cleanPassport(req.query.passport);
    if (passportNumber.length < 5) throw new HttpError(400, 'Enter the passport number');
    const saved = await WafidCandidate.findOne({ createdBy: req.user._id, passportNumber }).lean();
    if (!saved) throw new HttpError(404, 'Nothing saved for this passport yet');
    const candidate = { passportNumber };
    for (const k of FIELDS) candidate[k] = saved[k] || '';
    res.json({ candidate, found: { saved: true } });
  })
);

// Read the passport's data page with AI: only what Wafid's form needs. { images: [{ mimeType, data: base64 }] } (max 2)
// Without a key: 503 + code NO_AI, and the client reads the MRZ in the browser.
router.post(
  '/scan',
  asyncHandler(async (req, res) => {
    if (!wafidAiEnabled()) return res.status(503).json({ code: 'NO_AI', message: 'AI passport reading is not set up' });
    const images = (Array.isArray(req.body?.images) ? req.body.images : [])
      .slice(0, 2)
      .filter((i) => ['image/jpeg', 'image/png', 'image/webp'].includes(i?.mimeType) && typeof i.data === 'string' && i.data.length > 100);
    if (!images.length) throw new HttpError(400, 'No passport image');
    try {
      res.json(await readWafidPassport(images));
    } catch (e) {
      console.error('[wafid scan]', e.status || '', e.message);
      const limit = e.status === 429;
      res.status(limit ? 429 : 502).json({ code: limit ? 'AI_LIMIT' : 'AI_FAILED', message: limit ? 'AI daily limit reached' : String(e.message || 'AI error').slice(0, 200) });
    }
  })
);

// Save a candidate (the next lookup of this passport brings it back)
router.put(
  '/candidates/:passport',
  asyncHandler(async (req, res) => {
    const passportNumber = cleanPassport(req.params.passport);
    if (passportNumber.length < 5) throw new HttpError(400, 'Enter the passport number');
    const set = {};
    for (const k of FIELDS) if (req.body[k] !== undefined) set[k] = String(req.body[k] ?? '').trim();
    const candidate = await WafidCandidate.findOneAndUpdate(
      { createdBy: req.user._id, passportNumber },
      { $set: set },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ candidate });
  })
);

export default router;
