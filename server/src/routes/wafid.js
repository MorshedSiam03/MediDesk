import mongoose from 'mongoose';
import { Router } from 'express';
import WafidCandidate from '../models/WafidCandidate.js';
import { protect, ownFilter } from '../middleware/auth.js';
import { asyncHandler, HttpError, escapeRegex, isImageData } from '../utils/helpers.js';
import { spendCredit } from '../utils/credits.js';
import { aiBurstLimit, aiDailyLimit, logAiUse } from '../middleware/security.js';
import { logActivity } from '../utils/activity.js';
import User from '../models/User.js';
import { needModule } from '../utils/modules.js';
import { wafidAiEnabled, readWafidPassport, readWafidPassportStrong } from '../utils/wafidPassport.js';

// Wafid (GCC medical) booking helper: the candidate details MediDesk fills into Wafid's booking form.
const router = Router();
router.use(protect, needModule('wafid'));

const FIELDS = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'maritalStatus', 'passportIssueDate', 'passportIssuePlace', 'passportExpiryDate', 'nationalId', 'profession', 'visaType', 'payLink', 'reference'];
const cleanPassport = (v) => String(v || '').replace(/\s/g, '').toUpperCase().slice(0, 20);
// Wafid's pay link is open this long; not paid by then, it expires
const LINK_LIFE_MS = 10 * 60 * 1000;

// A medical center's name as read from Wafid's page: one line, no markup, at most 200 letters
const cleanCenter = (v) => String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);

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
// -> { candidate, verified, model, sure }. Not sure: the page asks again with strong: true and the first reading
// ({ first: { candidate, verified } }), and a stronger model reads it (two requests: each under 60 s).
// Without a key: 503 + code NO_AI, and the client reads the MRZ in the browser.
router.post(
  '/scan',
  aiBurstLimit,
  aiDailyLimit,
  logAiUse,
  asyncHandler(async (req, res) => {
    if (!wafidAiEnabled()) return res.status(503).json({ code: 'NO_AI', message: 'AI passport reading is not set up' });
    const images = (Array.isArray(req.body?.images) ? req.body.images : [])
      .slice(0, 2)
      .filter((i) => ['image/jpeg', 'image/png', 'image/webp'].includes(i?.mimeType) && typeof i.data === 'string' && i.data.length > 100 && isImageData(i.data, i.mimeType));
    if (!images.length) throw new HttpError(400, 'No passport image');
    try {
      if (!req.body?.strong) return res.json(await readWafidPassport(images));
      // The first reading, as the page got it: only text fields and true/false
      const f = req.body.first || {};
      const first = {
        candidate: Object.fromEntries(Object.entries(f.candidate || {}).filter(([k, v]) => /^[a-zA-Z]{2,30}$/.test(k) && typeof v === 'string' && v.length <= 60)),
        verified: Object.fromEntries(Object.entries(f.verified || {}).filter(([k, v]) => /^[a-zA-Z]{2,30}$/.test(k) && v === true)),
      };
      res.json(await readWafidPassportStrong(images, first));
    } catch (e) {
      console.error('[wafid scan]', e.status || '', e.message);
      const limit = e.status === 429;
      res.status(limit ? 429 : 502).json({ code: limit ? 'AI_LIMIT' : 'AI_FAILED', message: limit ? 'AI daily limit reached' : String(e.message || 'AI error').slice(0, 200) });
    }
  })
);

// Credits: "Fill on Wafid" and "Create Pay Link" use 1 credit each (admins: free).
// { passport, kind: 'fill' | 'link' } -> { credits } (402 when there is none left).
// A pay link's credit is given back (POST /refund) if no link comes within 15 minutes of taking it.
const LINK_REFUND_MS = 15 * 60 * 1000;
router.post(
  '/charge',
  asyncHandler(async (req, res) => {
    const passportNumber = cleanPassport(req.body?.passport);
    if (passportNumber.length < 5) throw new HttpError(400, 'Enter the passport number');
    const kind = req.body?.kind === 'link' ? 'link' : 'fill';
    const credit = await spendCredit(req);
    if (kind === 'link' && credit.credits !== null) {
      await WafidCandidate.updateOne({ createdBy: req.user._id, passportNumber }, { $set: { linkCharge: new Date() } }, { upsert: true });
    }
    logActivity(req, kind === 'link' ? 'wafid.link' : 'wafid.fill', { type: 'wafid', label: passportNumber }, credit.credits === null ? 'Admin: free' : `1 coin · Balance: ${credit.credits}`);
    res.json({ credits: credit.credits });
  })
);

// "Create Pay Link" failed: give its credit back (only a credit taken for it in the last 15 minutes, and only once)
router.post(
  '/refund',
  asyncHandler(async (req, res) => {
    const passportNumber = cleanPassport(req.body?.passport);
    const c = await WafidCandidate.findOneAndUpdate(
      { createdBy: req.user._id, passportNumber, linkCharge: { $gte: new Date(Date.now() - LINK_REFUND_MS) } },
      { $set: { linkCharge: null } }
    );
    if (!c) return res.json({ refunded: false, credits: null });
    const user = await User.findByIdAndUpdate(req.user._id, { $inc: { credits: 1 } }, { new: true });
    logActivity(req, 'wafid.refund', { type: 'wafid', label: passportNumber }, `No link came: 1 coin back · Balance: ${user.credits}`);
    res.json({ refunded: true, credits: user.credits });
  })
);

// The booking list: every candidate with a pay link, newest first. Admin sees everyone's (with who made it),
// a user only their own. ?q= name / passport, ?user= one user's (admin), ?page=
router.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const q = String(req.query.q || '').trim();
    const filter = { ...ownFilter(req), payLink: { $gt: '' } };
    if (!filter.createdBy && /^[a-f0-9]{24}$/.test(String(req.query.user || ''))) filter.createdBy = req.query.user;
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ firstName: re }, { lastName: re }, { passportNumber: re }];
    }
    const [items, total, users] = await Promise.all([
      WafidCandidate.find(filter, 'passportNumber firstName lastName gender visaType payLink linkedAt linkCountry linkCity linkTravel linkCenter linkStatus linkCheckedAt reference createdAt updatedAt createdBy')
        .sort({ linkedAt: -1, updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('createdBy', 'name email')
        .lean(),
      WafidCandidate.countDocuments(filter),
      // Admin: who has made links (for the user filter)
      ownFilter(req).createdBy
        ? []
        : WafidCandidate.aggregate([
            { $match: { payLink: { $gt: '' } } },
            { $group: { _id: '$createdBy', count: { $sum: 1 } } },
            { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
            { $project: { _id: 1, count: 1, name: { $arrayElemAt: ['$u.name', 0] } } },
            { $sort: { name: 1 } },
          ]),
    ]);
    // now: the server's clock, so the page's 10-minute countdowns do not depend on the computer's own clock
    res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1), users, now: Date.now() });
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
    // A new pay link: note when, for the booking list
    if (set.payLink) {
      const before = await WafidCandidate.findOne({ createdBy: req.user._id, passportNumber }, 'payLink').lean();
      if (before?.payLink !== set.payLink) set.linkedAt = new Date();
      set.linkCharge = null; // the credit "Create Pay Link" took is used
      // The medical center on the new link's pay page (else read later from the link)
      set.linkCenter = cleanCenter(req.body.linkCenter);
      if (before?.payLink !== set.payLink) Object.assign(set, { linkStatus: '', linkCheckedAt: null });
      // Where the booking is for (the user's Settings when the link was made)
      const where = req.body.linkedFor || {};
      set.linkCountry = /^[A-Z]{2,3}$/.test(where.country) ? where.country : '';
      set.linkCity = /^\d{1,6}$/.test(String(where.city || '')) ? String(where.city) : '';
      set.linkTravel = /^[A-Z]{2,3}$/.test(where.traveledCountry) ? where.traveledCountry : '';
    }
    const candidate = await WafidCandidate.findOneAndUpdate(
      { createdBy: req.user._id, passportNumber },
      { $set: set },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ candidate });
  })
);

// The medical center read from a pay link (the extension opens it and reads the page; a paid link shows its slip).
// Also what Wafid said of it: status 'complete' (its slip or center) or 'expired' (no center then).
// Only for the link the booking has now: { link, center, status }
router.put(
  '/bookings/:passport/center',
  asyncHandler(async (req, res) => {
    const passportNumber = cleanPassport(req.params.passport);
    const center = cleanCenter(req.body.center);
    const link = String(req.body.link || '').trim();
    const status = ['complete', 'expired'].includes(req.body.status) ? req.body.status : '';
    if (!center && !status) throw new HttpError(400, 'No medical center was read');
    const filter = { ...ownFilter(req), passportNumber, payLink: link };
    const row = link ? await WafidCandidate.findOne(filter, 'linkedAt').lean() : null;
    if (!row) throw new HttpError(404, 'That pay link is not in the list');
    // A link is open for 10 minutes: "expired" before then is a misreading, not Wafid's answer
    if (status === 'expired' && row.linkedAt && Date.now() - new Date(row.linkedAt).getTime() < LINK_LIFE_MS)
      throw new HttpError(409, 'The pay link is still open');
    await WafidCandidate.updateOne(filter, {
      $set: { ...(center ? { linkCenter: center } : {}), ...(status ? { linkStatus: status, linkCheckedAt: new Date() } : {}) },
    });
    res.json({ center, status });
  })
);

// A booking's reference (who sent the candidate), changed from the list: { reference } ('' takes it off)
router.put(
  '/bookings/:id/reference',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'That booking is not in the list');
    const reference = String(req.body.reference ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const r = await WafidCandidate.updateOne({ ...ownFilter(req), _id: req.params.id }, { $set: { reference } });
    if (!r.matchedCount) throw new HttpError(404, 'That booking is not in the list');
    res.json({ reference });
  })
);

export default router;
