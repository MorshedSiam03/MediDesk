import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import User from '../models/User.js';
import { protect, signToken } from '../middleware/auth.js';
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

export const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, credits: u.credits || 0, agency: u.agency || {}, reportAgency: u.reportAgency || {}, wafid: u.wafid || {}, modules: userModules(u) });

router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').toLowerCase().trim();
    const password = String(req.body.password || '');
    if (!email || !password) throw new HttpError(400, 'Email and password are required');

    const user = await User.findOne({ email }).select('+password');
    if (!user || !user.active || !(await user.comparePassword(password))) {
      logActivity(req, 'auth.login_failed', { type: 'auth', label: email, actorName: user?.name || '' });
      throw new HttpError(401, 'Invalid email or password');
    }
    logActivity({ user, ip: req.ip }, 'auth.login', { type: 'auth', id: user._id, label: user.email });
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get('/me', protect, (req, res) => res.json({ user: publicUser(req.user) }));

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
    if (changed) logActivity(req, 'auth.password_change', { type: 'user', id: user._id, label: user.email });
    // New token: the old ones stop working after a password change
    res.json({ user: publicUser(user), token: changed ? signToken(user) : undefined });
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
