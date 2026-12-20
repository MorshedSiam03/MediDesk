import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import ActivityLog from '../models/ActivityLog.js';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import { protect, startSession, renewSession } from '../middleware/auth.js';
import { describeDevice } from '../utils/device.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';
import { checkPassword } from '../utils/password.js';
import { logActivity } from '../utils/activity.js';
import { userModules } from '../utils/modules.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only wrong passwords count (the whole office shares one IP)
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many failed attempts, try again in 15 minutes' },
});

// Per account, from every IP together: stops someone trying many passwords on one email from many
// computers. Same answer whether the email exists or not, so it does not tell which emails are real.
const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => 'acct:' + String(req.body?.email || '').toLowerCase().trim().slice(0, 320),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, _next, opts) => {
    const email = String(req.body?.email || '').toLowerCase().trim().slice(0, 320);
    logActivity(req, 'auth.login_blocked', { type: 'auth', label: email });
    res.status(opts.statusCode).json({ message: 'Too many failed attempts on this account, try again in 15 minutes' });
  },
});

// Checked against when the email is not found, so a wrong email takes as long as a wrong password
// (otherwise the time taken would show which emails have an account)
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-' + Math.random(), 12);

export const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, credits: u.credits || 0, avatar: u.avatar || '', agency: u.agency || {}, reportAgency: u.reportAgency || {}, wafid: u.wafid || {}, modules: userModules(u) });

router.post(
  '/login',
  loginLimiter,
  accountLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').toLowerCase().trim().slice(0, 320);
    const password = String(req.body.password || '').slice(0, 200);
    if (!email || !password) throw new HttpError(400, 'Email and password are required');

    const user = await User.findOne({ email }).select('+password');
    const ok = user ? await user.comparePassword(password) : await bcrypt.compare(password, DUMMY_HASH);
    if (!user || !user.active || !ok) {
      logActivity(req, 'auth.login_failed', { type: 'auth', label: email, actorName: user?.name || '' });
      throw new HttpError(401, 'Invalid email or password');
    }
    // A login from an IP this account has not used in 60 days is marked, so an admin can spot it
    const seen = await ActivityLog.exists({ user: user._id, action: 'auth.login', ip: req.ip, createdAt: { $gte: new Date(Date.now() - 60 * 864e5) } });
    logActivity({ user, ip: req.ip }, 'auth.login', { type: 'auth', id: user._id, label: user.email }, seen ? '' : `New IP: ${req.ip}`);
    res.json({ token: await startSession(req, user), user: publicUser(user) });
  })
);

router.get('/me', protect, (req, res) => res.json({ user: publicUser(req.user) }));

// Log out (this device throws its token away; this only records it)
router.post(
  '/logout',
  protect,
  asyncHandler(async (req, res) => {
    if (req.sessionId) await Session.deleteOne({ _id: req.sessionId });
    logActivity(req, 'auth.logout', { type: 'auth', id: req.user._id, label: req.user.email });
    res.json({ ok: true });
  })
);

// The devices this account is logged in on (My profile). This one comes first.
router.get(
  '/sessions',
  protect,
  asyncHandler(async (req, res) => {
    const rows = await Session.find({ user: req.user._id, expiresAt: { $gt: new Date() } }).sort({ lastSeen: -1 }).lean();
    const sessions = rows
      .map((s) => ({ id: s._id, ...describeDevice(s.userAgent), ip: s.ip, since: s.createdAt, lastSeen: s.lastSeen, current: String(s._id) === String(req.sessionId) }))
      .sort((a, b) => b.current - a.current);
    // A login from before devices were listed has no record: it is still logged in, just not listed
    res.json({ sessions, unlisted: !req.sessionId });
  })
);

// Log out one other device
router.delete(
  '/sessions/:id',
  protect,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid device');
    if (String(req.params.id) === String(req.sessionId)) throw new HttpError(400, 'Use Log out for this device');
    const s = await Session.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!s) throw new HttpError(404, 'That device is already logged out');
    const d = describeDevice(s.userAgent);
    logActivity(req, 'auth.logout_device', { type: 'auth', id: req.user._id, label: req.user.email }, `${d.browser} · ${d.os} · ${s.ip}`);
    res.json({ ok: true });
  })
);

// Log out on all devices: every token made before now stops working. This device gets a new one.
router.post(
  '/logout-all',
  protect,
  asyncHandler(async (req, res) => {
    const user = await User.findByIdAndUpdate(req.user._id, { $inc: { sessionVersion: 1 } }, { new: true });
    await Session.deleteMany({ user: user._id, _id: { $ne: req.sessionId } });
    logActivity(req, 'auth.logout_all', { type: 'auth', id: user._id, label: user.email });
    res.json({ token: await renewSession(req, user), user: publicUser(user) });
  })
);

// My Profile: change my name / password
router.put(
  '/me',
  protect,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+password');
    const name = String(req.body.name ?? user.name).trim();
    if (!name) throw new HttpError(400, 'Name is required');
    user.name = name;

    const newPassword = String(req.body.newPassword || '');
    let changed = false;
    if (newPassword) {
      if (!(await user.comparePassword(String(req.body.currentPassword || '')))) throw new HttpError(400, 'Current password is wrong');
      checkPassword(newPassword, user);
      user.password = newPassword;
      changed = true;
    }
    await user.save();
    if (changed) {
      logActivity(req, 'auth.password_change', { type: 'user', id: user._id, label: user.email });
      await Session.deleteMany({ user: user._id, _id: { $ne: req.sessionId } });
    }
    // New token: the old ones stop working after a password change
    res.json({ user: publicUser(user), token: changed ? await renewSession(req, user) : undefined });
  })
);

// My profile picture: a small square image, made small in the browser first (data: URL, at most ~60 KB)
const AVATAR = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
router.put(
  '/me/avatar',
  protect,
  asyncHandler(async (req, res) => {
    const avatar = String(req.body.avatar || '');
    if (avatar.length > 80000) throw new HttpError(400, 'The picture is too big');
    if (!AVATAR.test(avatar)) throw new HttpError(400, 'Choose a JPG, PNG or WebP picture');
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { avatar } }, { new: true });
    logActivity(req, 'auth.avatar', { type: 'user', id: user._id, label: user.email }, 'New picture');
    res.json({ user: publicUser(user) });
  })
);
router.delete(
  '/me/avatar',
  protect,
  asyncHandler(async (req, res) => {
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { avatar: '' } }, { new: true });
    logActivity(req, 'auth.avatar', { type: 'user', id: user._id, label: user.email }, 'Picture removed');
    res.json({ user: publicUser(user) });
  })
);

// "Ask for coins": tells the admins (their bell and the Activity log). Once every 30 minutes at most.
// { note } (optional, e.g. "20 coins, paid by bKash")
const COIN_ASK_GAP = 30 * 60 * 1000;
router.post(
  '/me/coin-request',
  protect,
  asyncHandler(async (req, res) => {
    if (req.user.role === 'admin') throw new HttpError(400, 'Admins do not need coins');
    const note = String(req.body?.note ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const last = await ActivityLog.findOne({ user: req.user._id, action: 'coins.request', createdAt: { $gte: new Date(Date.now() - COIN_ASK_GAP) } }, 'createdAt').lean();
    if (last) {
      const mins = Math.max(1, Math.ceil((new Date(last.createdAt).getTime() + COIN_ASK_GAP - Date.now()) / 60000));
      throw new HttpError(429, `আপনি একটু আগেই কয়েন চেয়েছেন। ${mins} মিনিট পর আবার চাইতে পারবেন।`);
    }
    await logActivity(req, 'coins.request', { type: 'user', id: req.user._id, label: req.user.email }, [`Has ${req.user.credits || 0} coins`, note].filter(Boolean).join(' · '));
    res.json({ ok: true });
  })
);

// My agency (MiGRAMS form section A): the default every new form of mine starts with
router.put(
  '/me/agency',
  protect,
  asyncHandler(async (req, res) => {
    const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max);
    const agency = {
      name: clean(req.body.name, 100),
      regNo: clean(req.body.regNo, 30),
      inCharge: clean(req.body.inCharge, 100),
      contact: clean(req.body.contact, 30),
    };
    if (!agency.name) throw new HttpError(400, 'Agency name is required');
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { agency } }, { new: true });
    logActivity(req, 'auth.agency', { type: 'user', id: user._id, label: user.email }, `${agency.name} · ${agency.regNo} · ${agency.inCharge} · ${agency.contact}`);
    res.json({ user: publicUser(user) });
  })
);

// My Wafid booking settings: country, city, country travelling to, email and phone for every candidate
router.put(
  '/me/wafid',
  protect,
  asyncHandler(async (req, res) => {
    const s = (v, max) => String(v ?? '').trim().slice(0, max);
    const wafid = {
      country: s(req.body.country, 10).toUpperCase(),
      city: s(req.body.city, 10),
      traveledCountry: s(req.body.traveledCountry, 10).toUpperCase(),
      email: s(req.body.email, 320).toLowerCase(),
      phone: String(req.body.phone ?? '').replace(/[^\d+]/g, '').slice(0, 14),
    };
    if (!/^[A-Z]{2,4}$/.test(wafid.country)) throw new HttpError(400, 'Choose the country');
    if (!/^\d{1,6}$/.test(wafid.city)) throw new HttpError(400, 'Choose the city');
    if (!/^[A-Z]{2,4}$/.test(wafid.traveledCountry)) throw new HttpError(400, 'Choose the country travelling to');
    if (wafid.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wafid.email)) throw new HttpError(400, 'The email is not valid');
    if (wafid.phone && !/^\+?\d{6,13}$/.test(wafid.phone)) throw new HttpError(400, 'The phone number is not valid');
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { wafid } }, { new: true });
    logActivity(req, 'auth.wafid', { type: 'user', id: user._id, label: user.email }, `${wafid.country} · ${wafid.city} → ${wafid.traveledCountry} · ${wafid.email} · ${wafid.phone}`);
    res.json({ user: publicUser(user) });
  })
);

export default router;
