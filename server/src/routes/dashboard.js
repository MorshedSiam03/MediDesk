import { Router } from 'express';
import MigramsForm from '../models/MigramsForm.js';
import MedicalReport from '../models/MedicalReport.js';
import WafidCandidate from '../models/WafidCandidate.js';
import ActivityLog from '../models/ActivityLog.js';
import User from '../models/User.js';
import { protect, isAdmin, ownFilter } from '../middleware/auth.js';
import { asyncHandler, escapeRegex, HttpError } from '../utils/helpers.js';
import { bdDayStart, bdMonthStart } from '../utils/bdTime.js';
import { userModules } from '../utils/modules.js';

const router = Router();
router.use(protect);

const DAYS = 14;
const DAY = 864e5;
const bdKey = (d) => new Date(d.getTime() + 6 * 3600e3).toISOString().slice(0, 10);

// What needs an admin's eye (same as the Activity log's Alerts)
const ALERT = { $or: [{ action: { $in: ['auth.login_failed', 'auth.login_blocked', 'auth.logout_all', 'auth.logout_device', 'auth.password_change', 'coins.low', 'coins.request'] } }, { action: /\.delete$/ }, { details: /^New IP/ }] };

/** Each module: its model, the date that counts, and what else must be true */
const MODS = {
  forms: { module: 'migrams', Model: MigramsForm, at: 'createdAt', where: {} },
  reports: { module: 'reports', Model: MedicalReport, at: 'createdAt', where: {} },
  bookings: { module: 'wafid', Model: WafidCandidate, at: 'linkedAt', where: { payLink: { $gt: '' } } },
};

/** today / this month / the same days of last month / all time, and per day for the last 14 days */
async function moduleStats({ Model, at, where }, own, t) {
  const base = { ...own, ...where };
  const range = (from, to) => ({ ...base, [at]: { $gte: from, ...(to && { $lt: to }) } });
  const [total, today, month, lastSame, daily] = await Promise.all([
    Model.countDocuments(base),
    Model.countDocuments(range(t.today)),
    Model.countDocuments(range(t.month)),
    // Last month from its 1st up to the same point of the month as now: a fair comparison mid-month
    Model.countDocuments(range(t.lastMonth, t.lastSameMoment)),
    Model.aggregate([
      { $match: range(t.from) },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${at}`, timezone: '+06:00' } }, n: { $sum: 1 } } },
    ]),
  ]);
  return { total, today, month, lastSame, byDay: Object.fromEntries(daily.map((d) => [d._id, d.n])) };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const today = bdDayStart(now);
    const month = bdMonthStart(now);
    const lastMonth = bdMonthStart(new Date(month.getTime() - DAY));
    const t = {
      today,
      month,
      lastMonth,
      lastSameMoment: new Date(Math.min(lastMonth.getTime() + (now - month), month.getTime())),
      from: new Date(today.getTime() - (DAYS - 1) * DAY),
    };
    const own = ownFilter(req); // a user's dashboard counts only their own work
    const admin = isAdmin(req);
    const can = new Set(userModules(req.user));
    const keys = Object.keys(MODS).filter((k) => admin || can.has(MODS[k].module));

    const stats = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await moduleStats(MODS[k], own, t)])));

    // The last 14 days, one entry a day (Bangladesh day)
    const days = [];
    for (let i = DAYS - 1; i >= 0; i--) {
      const key = bdKey(new Date(today.getTime() - i * DAY));
      const row = { date: key, label: new Date(`${key}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }) };
      for (const k of keys) row[k] = stats[k].byDay[key] || 0;
      days.push(row);
    }
    const modules = Object.fromEntries(keys.map((k) => [k, { total: stats[k].total, today: stats[k].today, month: stats[k].month, lastSame: stats[k].lastSame }]));

    // The newest work of every module together
    const pick = (kind) => (x) => ({ kind, id: x._id, name: x.name || [x.firstName, x.lastName].filter(Boolean).join(' '), passport: x.passportNumber, at: x.linkedAt || x.createdAt, by: x.createdBy?.name || '', center: x.linkCenter || '' });
    const recentQ = [];
    if (keys.includes('forms')) recentQ.push(MigramsForm.find(own).sort({ createdAt: -1 }).limit(6).select('name passportNumber createdAt createdBy').populate('createdBy', 'name').lean().then((r) => r.map(pick('forms'))));
    if (keys.includes('reports')) recentQ.push(MedicalReport.find(own).sort({ createdAt: -1 }).limit(6).select('name passportNumber createdAt createdBy').populate('createdBy', 'name').lean().then((r) => r.map(pick('reports'))));
    if (keys.includes('bookings'))
      recentQ.push(
        WafidCandidate.find({ ...own, payLink: { $gt: '' } })
          .sort({ linkedAt: -1 })
          .limit(6)
          .select('firstName lastName passportNumber linkedAt createdBy')
          .populate('createdBy', 'name')
          .lean()
          .then((r) => r.map(pick('bookings')))
      );
    const recent = (await Promise.all(recentQ))
      .flat()
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 8);

    // Wafid pay links still payable (Wafid keeps a link open 10 minutes), newest first
    const live = keys.includes('bookings')
      ? (
          await WafidCandidate.find({ ...own, payLink: { $gt: '' }, linkedAt: { $gte: new Date(now.getTime() - 10 * 60e3) } })
            .sort({ linkedAt: -1 })
            .limit(6)
            .select('firstName lastName passportNumber linkedAt linkCenter createdBy')
            .populate('createdBy', 'name')
            .lean()
        ).map(pick('bookings'))
      : [];

    const out = { modules, days, recent, live, now: now.getTime() };

    if (admin) {
      // Who did the most this month, and what needs a look today
      const count = (Model, at, where = {}) => Model.aggregate([{ $match: { ...where, [at]: { $gte: month } } }, { $group: { _id: '$createdBy', n: { $sum: 1 } } }]);
      const [f, r, b, users, activity, alerts, people, lowCoins] = await Promise.all([
        count(MigramsForm, 'createdAt'),
        count(MedicalReport, 'createdAt'),
        count(WafidCandidate, 'linkedAt', { payLink: { $gt: '' } }),
        User.find().select('name role avatar').lean(),
        ActivityLog.find().sort({ createdAt: -1 }).limit(6).select('userName action label details createdAt').lean(),
        ActivityLog.countDocuments({ $and: [{ createdAt: { $gte: today } }, ALERT] }),
        ActivityLog.distinct('user', { createdAt: { $gte: today }, user: { $ne: null } }),
        User.countDocuments({ role: { $ne: 'admin' }, active: true, credits: { $lt: 3 } }),
      ]);
      const per = {};
      for (const [k, rows] of [['forms', f], ['reports', r], ['bookings', b]]) for (const x of rows) if (x._id) (per[x._id] ||= { forms: 0, reports: 0, bookings: 0 })[k] = x.n;
      out.leaders = users
        .filter((u) => per[u._id])
        .map((u) => ({ id: u._id, name: u.name, role: u.role, avatar: u.avatar || '', ...per[u._id], total: per[u._id].forms + per[u._id].reports + per[u._id].bookings }))
        .sort((a, z) => z.total - a.total)
        .slice(0, 5);
      Object.assign(out, { activity, alerts, activeToday: people.length, lowCoins });
    } else {
      // Coins spent this month (each new form / report / Wafid fill / pay link, less the ones given back)
      const spent = await ActivityLog.aggregate([
        { $match: { user: req.user._id, createdAt: { $gte: month }, action: { $in: ['migrams.create', 'report.create', 'wafid.fill', 'wafid.link', 'wafid.refund'] } } },
        { $group: { _id: '$action', n: { $sum: 1 } } },
      ]);
      const n = (a) => spent.find((s) => s._id === a)?.n || 0;
      out.coinsSpent = Math.max(0, n('migrams.create') + n('report.create') + n('wafid.fill') + n('wafid.link') - n('wafid.refund'));
    }
    res.json(out);
  })
);

// Search everything from the top bar: MiGRAMS forms, Malaysia reports, Wafid bookings (only what this user may see)
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 60);
    if (q.length < 2) return res.json({ forms: [], reports: [], bookings: [] });
    const re = new RegExp(escapeRegex(q), 'i');
    const own = ownFilter(req);
    const can = new Set(userModules(req.user));
    const ok = (m) => isAdmin(req) || can.has(m);
    const [forms, reports, bookings] = await Promise.all([
      ok('migrams') ? MigramsForm.find({ ...own, $or: [{ name: re }, { passportNumber: re }, { phone: re }] }).sort({ createdAt: -1 }).limit(5).select('name passportNumber createdAt').lean() : [],
      ok('reports') ? MedicalReport.find({ ...own, $or: [{ name: re }, { passportNumber: re }, { mcRefNo: re }] }).sort({ createdAt: -1 }).limit(5).select('name passportNumber createdAt').lean() : [],
      ok('wafid')
        ? WafidCandidate.find({ ...own, payLink: { $gt: '' }, $or: [{ firstName: re }, { lastName: re }, { passportNumber: re }] }).sort({ linkedAt: -1 }).limit(5).select('firstName lastName passportNumber linkedAt').lean()
        : [],
    ]);
    const row = (x) => ({ id: x._id, name: x.name || [x.firstName, x.lastName].filter(Boolean).join(' '), passport: x.passportNumber, at: x.linkedAt || x.createdAt });
    res.json({ forms: forms.map(row), reports: reports.map(row), bookings: bookings.map(row) });
  })
);

// One candidate, by passport number: everything about them in one place (their Wafid bookings, MiGRAMS
// forms and Malaysia reports), only what this user may see
router.get(
  '/candidate/:passport',
  asyncHandler(async (req, res) => {
    const passportNumber = String(req.params.passport || '').replace(/\s/g, '').toUpperCase().slice(0, 20);
    if (passportNumber.length < 5) throw new HttpError(400, 'Enter the passport number');
    const own = ownFilter(req);
    const can = new Set(userModules(req.user));
    const ok = (m) => isAdmin(req) || can.has(m);
    const by = (q) => q.populate('createdBy', 'name').lean();
    const [bookings, forms, reports] = await Promise.all([
      ok('wafid')
        ? by(WafidCandidate.find({ ...own, passportNumber }).sort({ linkedAt: -1, updatedAt: -1 }).select('-linkCharge -__v'))
        : [],
      ok('migrams') ? by(MigramsForm.find({ ...own, passportNumber }).sort({ createdAt: -1 }).select('name passportNumber dateOfBirth gender phone address fatherName createdAt updatedAt createdBy')) : [],
      ok('reports')
        ? by(MedicalReport.find({ ...own, passportNumber }).sort({ createdAt: -1 }).select('name passportNumber dateOfBirth gender mcRefNo approvalDate validUntil fit fatherName agencyName createdAt updatedAt createdBy'))
        : [],
    ]);
    if (!bookings.length && !forms.length && !reports.length) throw new HttpError(404, 'Nothing saved for this passport');
    res.json({ passportNumber, bookings, forms, reports, now: Date.now() });
  })
);

// Admin bell in the top bar: the last week's alerts, and how many came after `since` (ms: when the admin last opened it)
router.get(
  '/alerts',
  asyncHandler(async (req, res) => {
    if (!isAdmin(req)) return res.json({ items: [], unread: 0 });
    const weekAgo = new Date(Date.now() - 7 * DAY);
    const since = new Date(Math.max(Number(req.query.since) || 0, weekAgo.getTime()));
    const [items, unread] = await Promise.all([
      ActivityLog.find({ $and: [{ createdAt: { $gte: weekAgo } }, ALERT] }).sort({ createdAt: -1 }).limit(8).select('userName action label details createdAt').lean(),
      ActivityLog.countDocuments({ $and: [{ createdAt: { $gt: since } }, ALERT] }),
    ]);
    res.json({ items, unread });
  })
);

export default router;
