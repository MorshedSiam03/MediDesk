import { Router } from 'express';
import mongoose from 'mongoose';
import User, { ROLES } from '../models/User.js';
import MigramsForm from '../models/MigramsForm.js';
import MedicalReport from '../models/MedicalReport.js';
import WafidCandidate from '../models/WafidCandidate.js';
import ActivityLog from '../models/ActivityLog.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';
import { checkPassword } from '../utils/password.js';
import { logActivity } from '../utils/activity.js';
import { MODULES, userModules, cleanModules, moduleLabel } from '../utils/modules.js';

const router = Router();
router.use(protect, adminOnly);

const out = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role, active: u.active, credits: u.credits || 0, avatar: u.avatar || '', modules: userModules(u), createdAt: u.createdAt });

/** The 1st of this month, 00:00 in Bangladesh (UTC+6) */
function monthStart(now = new Date()) {
  const bd = new Date(now.getTime() + 6 * 3600_000);
  return new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), 1) - 6 * 3600_000);
}

/** { userId: count } of what each user made since `from` */
async function countBy(Model, match) {
  const rows = await Model.aggregate([{ $match: match }, { $group: { _id: '$createdBy', n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.filter((r) => r._id).map((r) => [String(r._id), r.n]));
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const from = monthStart();
    const [users, forms, reports, bookings, fillRows] = await Promise.all([
      User.find().sort({ createdAt: 1 }).lean(),
      countBy(MigramsForm, { createdAt: { $gte: from } }),
      countBy(MedicalReport, { createdAt: { $gte: from } }),
      countBy(WafidCandidate, { linkedAt: { $gte: from }, payLink: { $gt: '' } }),
      // "Fill on Wafid" presses: each is in the activity log
      ActivityLog.aggregate([{ $match: { action: 'wafid.fill', createdAt: { $gte: from } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    ]);
    const fills = Object.fromEntries(fillRows.filter((r) => r._id).map((r) => [String(r._id), r.n]));
    // month: what each user made this month (MiGRAMS forms, Malaysia reports, Wafid pay links, "Fill on Wafid" presses)
    const month = (id) => ({ forms: forms[id] || 0, reports: reports[id] || 0, bookings: bookings[id] || 0, fills: fills[id] || 0 });
    res.json({ users: users.map((u) => ({ ...out(u), month: month(String(u._id)) })), modules: MODULES, monthFrom: from });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').toLowerCase().trim();
    const role = ROLES.includes(req.body.role) ? req.body.role : 'staff';
    const password = String(req.body.password || '');
    if (!name || !email) throw new HttpError(400, 'Name and email are required');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Email looks wrong');
    checkPassword(password, { email, name });
    // A new user gets what the admin ticked (everything if nothing was sent)
    const modules = cleanModules(req.body.modules) ?? MODULES.map((m) => m.key);
    const user = await User.create({ name, email, role, password, modules });
    logActivity(req, 'user.create', { type: 'user', id: user._id, label: email }, `Role: ${role} · Can use: ${modules.map(moduleLabel).join(', ') || 'nothing'}`);
    res.status(201).json({ user: out(user) });
  })
);

async function findOther(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid user');
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  return user;
}

/** At least one active admin must always remain */
async function keepAnAdmin(user, nextRole, nextActive) {
  if (user.role !== 'admin' || (nextRole === 'admin' && nextActive)) return;
  const others = await User.countDocuments({ _id: { $ne: user._id }, role: 'admin', active: true });
  if (!others) throw new HttpError(400, 'There must be at least one active admin');
}

// Change name / role / active, or set a new password
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const user = await findOther(req);
    const role = ROLES.includes(req.body.role) ? req.body.role : user.role;
    const active = req.body.active === undefined ? user.active : Boolean(req.body.active);
    await keepAnAdmin(user, role, active);
    const changes = [];
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) throw new HttpError(400, 'Name is required');
      if (name !== user.name) changes.push(`Name: ${user.name} → ${name}`);
      user.name = name;
    }
    if (role !== user.role) changes.push(`Role: ${user.role} → ${role}`);
    if (active !== user.active) changes.push(active ? 'Turned on' : 'Turned off');
    const modules = cleanModules(req.body.modules);
    if (modules) {
      const before = userModules(user);
      const added = modules.filter((k) => !before.includes(k));
      const removed = before.filter((k) => !modules.includes(k));
      if (added.length) changes.push(`Can now use: ${added.map(moduleLabel).join(', ')}`);
      if (removed.length) changes.push(`No longer: ${removed.map(moduleLabel).join(', ')}`);
      user.modules = modules;
    }
    user.role = role;
    user.active = active;
    if (req.body.password) {
      checkPassword(String(req.body.password), user);
      user.password = String(req.body.password);
      changes.push('New password set');
    }
    await user.save();
    if (changes.length) logActivity(req, 'user.update', { type: 'user', id: user._id, label: user.email }, changes.join(' · '));
    res.json({ user: out(user) });
  })
);

// Give credits (or take them back with a minus number); the balance never goes below 0
router.post(
  '/:id/credits',
  asyncHandler(async (req, res) => {
    const amount = Number(req.body.amount);
    if (!Number.isInteger(amount) || !amount || Math.abs(amount) > 100000) throw new HttpError(400, 'Enter a whole number of coins');
    const user = await findOther(req);
    const before = user.credits || 0;
    if (before + amount < 0) throw new HttpError(400, `${user.name} has only ${before} coin${before === 1 ? '' : 's'}`);
    const updated = await User.findOneAndUpdate({ _id: user._id, credits: { $gte: -amount } }, { $inc: { credits: amount } }, { new: true });
    if (!updated) throw new HttpError(409, 'The balance just changed, please try again');
    logActivity(req, 'user.credits', { type: 'user', id: user._id, label: user.email }, `${amount > 0 ? 'Gave' : 'Took back'} ${Math.abs(amount)} coin${Math.abs(amount) === 1 ? '' : 's'} · Balance: ${before} → ${updated.credits}`);
    res.json({ user: out(updated) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const user = await findOther(req);
    if (String(user._id) === String(req.user._id)) throw new HttpError(400, 'You cannot delete yourself');
    await keepAnAdmin(user, 'staff', false);
    await user.deleteOne();
    logActivity(req, 'user.delete', { type: 'user', id: user._id, label: user.email });
    res.json({ message: 'Deleted' });
  })
);

export default router;
