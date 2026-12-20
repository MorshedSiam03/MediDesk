import { Router } from 'express';
import mongoose from 'mongoose';
import CoinSettings from '../models/CoinSettings.js';
import CoinOrder from '../models/CoinOrder.js';
import User from '../models/User.js';
import { protect, isAdmin, adminOnly } from '../middleware/auth.js';
import { asyncHandler, HttpError, escapeRegex } from '../utils/helpers.js';
import { logActivity } from '../utils/activity.js';
import { bdMonthStart } from '../utils/bdTime.js';

// Buying coins: a user sends the money (bKash, Nagad, Rocket, Upay) to the admin's number and gives the
// transaction ID; an admin checks it and approves (the coins are added at once) or rejects it.
const router = Router();
router.use(protect);

const METHODS = ['bkash', 'nagad', 'rocket', 'upay'];
const MAX_PENDING = 3; // a user's unanswered orders at one time
const MAX_PER_DAY = 10;
const PHONE = /^01[3-9]\d{8}$/;
const TRX = /^[A-Z0-9]{6,20}$/;

const BONUS_DEFAULT = { bonusOn: true, bonusMin: 1000, bonusPercent: 10 }; // for settings saved before the bonus

async function getSettings() {
  const s = (await CoinSettings.findOne({ key: 'main' }).lean()) || (await CoinSettings.create({ key: 'main' })).toObject();
  return { ...BONUS_DEFAULT, ...s };
}

/** The price per coin now: the offer price while the offer is on (and not past its end) */
function priceNow(s, now = Date.now()) {
  const offer = s.offerOn && s.offerPrice < s.regularPrice && (!s.offerEnds || new Date(s.offerEnds).getTime() > now);
  return { unitPrice: offer ? s.offerPrice : s.regularPrice, regularPrice: s.regularPrice, offer };
}

/** Free extra coins for an order of this size (the server decides, never the page) */
function bonusFor(s, coins, amount) {
  if (!s.bonusOn || !(amount >= s.bonusMin)) return 0;
  return Math.floor((coins * s.bonusPercent) / 100);
}

/** What every user sees: prices, packages and the payment numbers that are turned on */
function publicSettings(s) {
  return {
    ...priceNow(s),
    offerLabel: s.offerLabel,
    offerEnds: s.offerEnds,
    minCoins: s.minCoins,
    maxCoins: s.maxCoins,
    packages: [...new Set(s.packages)].filter((n) => n >= s.minCoins && n <= s.maxCoins).sort((a, b) => a - b),
    methods: (s.methods || []).filter((m) => m.on && m.number).map(({ key, number, type }) => ({ key, number, type })),
    bonus: s.bonusOn ? { min: s.bonusMin, percent: s.bonusPercent } : null,
    note: s.note,
  };
}

const orderOut = (o) => {
  const { __v, ...rest } = o;
  return rest;
};

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const s = await getSettings();
    res.json({ settings: publicSettings(s), ...(isAdmin(req) && { admin: s }) });
  })
);

// Admin: change prices, offer, packages and payment numbers
router.put(
  '/settings',
  adminOnly,
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const num = (v, min, max, name) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${name}: enter a number from ${min} to ${max}`);
      return Math.round(n * 100) / 100;
    };
    const set = {
      regularPrice: num(b.regularPrice, 1, 10000, 'Regular price'),
      offerOn: Boolean(b.offerOn),
      offerPrice: num(b.offerPrice, 1, 10000, 'Offer price'),
      offerLabel: String(b.offerLabel ?? '').replace(/[<>]/g, '').trim().slice(0, 40),
      offerEnds: b.offerEnds ? new Date(b.offerEnds) : null,
      minCoins: Math.round(num(b.minCoins, 1, 100000, 'Least coins')),
      maxCoins: Math.round(num(b.maxCoins, 1, 100000, 'Most coins')),
      packages: [...new Set((Array.isArray(b.packages) ? b.packages : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 100000))].sort((x, y) => x - y).slice(0, 8),
      bonusOn: Boolean(b.bonusOn),
      bonusMin: num(b.bonusMin ?? 1000, 1, 1000000, 'Bonus from'),
      bonusPercent: Math.round(num(b.bonusPercent ?? 10, 1, 100, 'Bonus %')),
      note: String(b.note ?? '').replace(/[<>]/g, '').trim().slice(0, 300),
      methods: METHODS.map((key) => {
        const m = (Array.isArray(b.methods) ? b.methods : []).find((x) => x?.key === key) || {};
        const number = String(m.number ?? '').replace(/[^\d]/g, '').slice(0, 11);
        if (m.on && !PHONE.test(number)) throw new HttpError(400, `${key}: enter an 11-digit number (01...)`);
        return { key, on: Boolean(m.on) && PHONE.test(number), number, type: ['personal', 'agent', 'merchant'].includes(m.type) ? m.type : 'personal' };
      }),
    };
    if (set.offerEnds && Number.isNaN(set.offerEnds.getTime())) throw new HttpError(400, 'Offer end: not a date');
    if (set.offerOn && set.offerPrice >= set.regularPrice) throw new HttpError(400, 'The offer price must be less than the regular price');
    if (set.minCoins > set.maxCoins) throw new HttpError(400, 'Least coins must not be more than most coins');
    const s = await CoinSettings.findOneAndUpdate({ key: 'main' }, { $set: set }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean();
    logActivity(req, 'coins.settings', { type: 'coins', label: 'Coin price' }, `৳${s.regularPrice}/coin${s.offerOn ? ` · Offer ৳${s.offerPrice}` : ''}${s.bonusOn ? ` · +${s.bonusPercent}% from ৳${s.bonusMin}` : ''} · ${s.methods.filter((m) => m.on).map((m) => m.key).join(', ') || 'no payment number'}`);
    res.json({ settings: publicSettings(s), admin: s });
  })
);

// A user's order: { coins, method, senderNumber, trxId, note }. The price is the server's, never the page's.
router.post(
  '/orders',
  asyncHandler(async (req, res) => {
    if (isAdmin(req)) throw new HttpError(400, 'Admins do not need coins');
    const s = await getSettings();
    const pub = publicSettings(s);
    const coins = Number(req.body?.coins);
    if (!Number.isInteger(coins) || coins < s.minCoins || coins > s.maxCoins) throw new HttpError(400, `কমপক্ষে ${s.minCoins} এবং সর্বোচ্চ ${s.maxCoins} কয়েন কেনা যাবে`);
    const method = pub.methods.find((m) => m.key === req.body?.method);
    if (!method) throw new HttpError(400, 'Choose how you paid');
    const senderNumber = String(req.body?.senderNumber ?? '').replace(/[^\d]/g, '');
    if (!PHONE.test(senderNumber)) throw new HttpError(400, 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি ১১ সংখ্যায় লিখুন (01...)');
    const trxId = String(req.body?.trxId ?? '').replace(/\s/g, '').toUpperCase();
    if (!TRX.test(trxId)) throw new HttpError(400, 'Transaction ID (TrxID) সঠিকভাবে লিখুন — শুধু ইংরেজি অক্ষর ও সংখ্যা');
    const [pending, today, used] = await Promise.all([
      CoinOrder.countDocuments({ user: req.user._id, status: 'pending' }),
      CoinOrder.countDocuments({ user: req.user._id, createdAt: { $gte: new Date(Date.now() - 864e5) } }),
      CoinOrder.exists({ method: method.key, trxId, status: { $in: ['pending', 'approved'] } }),
    ]);
    if (used) throw new HttpError(409, 'এই Transaction ID দিয়ে আগেই অর্ডার করা হয়েছে');
    if (pending >= MAX_PENDING) throw new HttpError(429, `আপনার ${pending}টি অর্ডার এখনো অপেক্ষায় আছে। অ্যাডমিন কনফার্ম করলে আবার অর্ডার করুন।`);
    if (today >= MAX_PER_DAY) throw new HttpError(429, 'আজ অনেকগুলো অর্ডার হয়েছে, কাল আবার চেষ্টা করুন');
    const { unitPrice, regularPrice, offer } = pub;
    const amount = Math.round(coins * unitPrice * 100) / 100;
    const bonus = bonusFor(s, coins, amount);
    const order = await CoinOrder.create({
      user: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      coins,
      unitPrice,
      regularPrice,
      amount,
      bonus,
      offer,
      method: method.key,
      payTo: method.number,
      senderNumber,
      trxId,
      note: String(req.body?.note ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200),
    });
    logActivity(req, 'coins.order', { type: 'coins', id: order._id, label: req.user.email }, `${coins}${bonus ? ` + ${bonus} bonus` : ''} coins · ৳${order.amount} · ${method.key} ${trxId} from ${senderNumber}`);
    res.status(201).json({ order: orderOut(order.toObject()) });
  })
);

// My orders, newest first
router.get(
  '/orders/mine',
  asyncHandler(async (req, res) => {
    const orders = await CoinOrder.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).select('-userEmail -decidedBy').lean();
    res.json({ orders: orders.map(orderOut) });
  })
);

// Take back my order while it is still waiting
router.post(
  '/orders/:id/cancel',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Order not found');
    const o = await CoinOrder.findOneAndUpdate({ _id: req.params.id, user: req.user._id, status: 'pending' }, { $set: { status: 'cancelled', decidedAt: new Date() } }, { new: true }).lean();
    if (!o) throw new HttpError(409, 'This order is no longer waiting');
    logActivity(req, 'coins.cancel', { type: 'coins', id: o._id, label: req.user.email }, `${o.coins} coins · ৳${o.amount}`);
    res.json({ order: orderOut(o) });
  })
);

// ---- Admin

// How many wait (for the menu's badge)
router.get(
  '/orders/pending-count',
  adminOnly,
  asyncHandler(async (_req, res) => {
    res.json({ pending: await CoinOrder.countDocuments({ status: 'pending' }) });
  })
);

// Every order: ?status= pending|approved|rejected|cancelled|all, ?q= name / email / TrxID / number, ?page=
router.get(
  '/orders',
  adminOnly,
  asyncHandler(async (req, res) => {
    const limit = 20;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const status = ['pending', 'approved', 'rejected', 'cancelled'].includes(req.query.status) ? req.query.status : null;
    const filter = status ? { status } : {};
    const q = String(req.query.q || '').trim().slice(0, 60);
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ userName: re }, { userEmail: re }, { trxId: re }, { senderNumber: re }];
    }
    const month = bdMonthStart();
    const [items, total, counts, sold] = await Promise.all([
      CoinOrder.find(filter).sort(status === 'pending' ? { createdAt: 1 } : { createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      CoinOrder.countDocuments(filter),
      CoinOrder.aggregate([{ $group: { _id: '$status', n: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
      CoinOrder.aggregate([{ $match: { status: 'approved', decidedAt: { $gte: month } } }, { $group: { _id: null, coins: { $sum: '$coinsGiven' }, amount: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    ]);
    const by = Object.fromEntries(counts.map((c) => [c._id, { n: c.n, amount: c.amount }]));
    res.json({
      items: items.map(orderOut),
      total,
      page,
      pages: Math.max(Math.ceil(total / limit), 1),
      counts: { pending: by.pending?.n || 0, approved: by.approved?.n || 0, rejected: by.rejected?.n || 0, cancelled: by.cancelled?.n || 0 },
      pendingAmount: by.pending?.amount || 0,
      month: sold[0] ? { coins: sold[0].coins, amount: sold[0].amount, orders: sold[0].n } : { coins: 0, amount: 0, orders: 0 },
    });
  })
);

async function pendingOrder(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Order not found');
  const o = await CoinOrder.findById(req.params.id).lean();
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.status !== 'pending') throw new HttpError(409, `This order is already ${o.status}`);
  return o;
}

// The payment came: add the coins and any bonus. { coins } (optional: a different number, e.g. a different amount was paid)
router.post(
  '/orders/:id/approve',
  adminOnly,
  asyncHandler(async (req, res) => {
    const o = await pendingOrder(req);
    const coins = req.body?.coins === undefined ? o.coins + (o.bonus || 0) : Number(req.body.coins);
    if (!Number.isInteger(coins) || coins < 1 || coins > 100000) throw new HttpError(400, 'Enter a whole number of coins');
    if (!(await User.exists({ _id: o.user }))) throw new HttpError(404, 'This user was deleted');
    // Taken first (only one admin can approve it, once), then the coins are added
    const taken = await CoinOrder.findOneAndUpdate(
      { _id: o._id, status: 'pending' },
      { $set: { status: 'approved', coinsGiven: coins, decidedBy: req.user._id, decidedByName: req.user.name, decidedAt: new Date() } },
      { new: true }
    );
    if (!taken) throw new HttpError(409, 'Another admin answered this order just now');
    const user = await User.findByIdAndUpdate(o.user, { $inc: { credits: coins } }, { new: true });
    if (!user) {
      await CoinOrder.updateOne({ _id: o._id }, { $set: { status: 'pending', coinsGiven: 0, decidedBy: null, decidedByName: '', decidedAt: null } });
      throw new HttpError(404, 'This user was deleted');
    }
    taken.balanceAfter = user.credits;
    await taken.save();
    logActivity(req, 'coins.sold', { type: 'user', id: user._id, label: user.email }, `${coins} coins · ৳${o.amount} · ${o.method} ${o.trxId} · Balance: ${user.credits - coins} → ${user.credits}`);
    res.json({ order: orderOut(taken.toObject()) });
  })
);

// The payment did not come (or was wrong): { reason } (shown to the user)
router.post(
  '/orders/:id/reject',
  adminOnly,
  asyncHandler(async (req, res) => {
    const o = await pendingOrder(req);
    const reason = String(req.body?.reason ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!reason) throw new HttpError(400, 'Write why, so the user knows');
    const done = await CoinOrder.findOneAndUpdate(
      { _id: o._id, status: 'pending' },
      { $set: { status: 'rejected', reason, decidedBy: req.user._id, decidedByName: req.user.name, decidedAt: new Date() } },
      { new: true }
    ).lean();
    if (!done) throw new HttpError(409, 'Another admin answered this order just now');
    logActivity(req, 'coins.reject', { type: 'coins', id: o._id, label: o.userEmail }, `${o.coins} coins · ৳${o.amount} · ${o.method} ${o.trxId} · ${reason}`);
    res.json({ order: orderOut(done) });
  })
);

export default router;
