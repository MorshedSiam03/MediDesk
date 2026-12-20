import { Router } from 'express';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import User from '../models/User.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { asyncHandler, escapeRegex } from '../utils/helpers.js';

const router = Router();
router.use(protect, adminOnly);

// What needs an admin's eye: wrong passwords, blocked logins, devices logged out, deletions, logins from a new IP
const ALERT_ACTIONS = ['auth.login_failed', 'auth.login_blocked', 'auth.logout_all', 'auth.logout_device', 'auth.password_change', 'coins.low', 'coins.request'];
const ALERT = { $or: [{ action: { $in: ALERT_ACTIONS } }, { action: /\.delete$/ }, { details: /^New IP/ }] };

// The kind chips on the Activity log page
const KINDS = {
  auth: { action: /^auth\.(login|logout|password|avatar)/ },
  forms: { action: /^migrams\./ },
  reports: { action: /^report\./ },
  wafid: { action: { $in: [/^wafid\./, /^auth\.wafid$/] } },
  users: { action: { $in: [/^user\./, /^auth\.agency$/, /^coins\./] } },
  alerts: ALERT,
};

/** "2026-12-19" -> that day's 00:00 in Bangladesh (UTC+6), or null */
const bdDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? new Date(`${s}T00:00:00+06:00`) : null);
const todayStart = () => {
  const bd = new Date(Date.now() + 6 * 3600e3);
  return new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate()) - 6 * 3600e3);
};

// GET /api/activity?q=&kind=&user=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=&limit=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    // limit: 30 for the page, up to 2000 when downloading as CSV
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 2000);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const q = String(req.query.q || '').trim().slice(0, 100);
    const and = [];
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      and.push({ $or: [{ userName: re }, { label: re }, { details: re }, { action: re }, { ip: re }] });
    }
    if (KINDS[req.query.kind]) and.push(KINDS[req.query.kind]);
    if (mongoose.isValidObjectId(req.query.user)) and.push({ user: new mongoose.Types.ObjectId(String(req.query.user)) });
    const from = bdDay(req.query.from);
    const to = bdDay(req.query.to);
    if (from || to) and.push({ createdAt: { ...(from && { $gte: from }), ...(to && { $lt: new Date(to.getTime() + 864e5) }) } });
    const filter = and.length ? { $and: and } : {};

    const since = todayStart();
    const [items, total, today, alerts, users] = await Promise.all([
      ActivityLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ActivityLog.countDocuments(filter),
      ActivityLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$action', n: { $sum: 1 }, users: { $addToSet: '$user' } } }]),
      ActivityLog.countDocuments({ $and: [{ createdAt: { $gte: since } }, ALERT] }),
      User.find().select('name role avatar').sort({ name: 1 }).lean(),
    ]);

    // Today at a glance (Bangladesh day)
    const n = (...acts) => today.filter((t) => acts.includes(t._id)).reduce((s, t) => s + t.n, 0);
    const people = new Set(today.flatMap((t) => t.users.filter(Boolean).map(String)));
    const summary = {
      total: today.reduce((s, t) => s + t.n, 0),
      people: people.size,
      made: n('migrams.create', 'report.create'),
      links: n('wafid.link'),
      failed: n('auth.login_failed', 'auth.login_blocked'),
      alerts,
    };
    res.json({
      items,
      total,
      page,
      pages: Math.max(Math.ceil(total / limit), 1),
      summary,
      users: users.map((u) => ({ _id: u._id, name: u.name, role: u.role, avatar: u.avatar || '' })),
    });
  })
);

export default router;
