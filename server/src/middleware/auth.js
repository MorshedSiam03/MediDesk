import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';

const isId = (v) => /^[a-f\d]{24}$/i.test(String(v));
const ua = (req) => String(req.headers['user-agent'] || '').slice(0, 400);

// sv = the user's session number: "Log out on all devices" raises it, and older tokens stop working.
// sid = this device's login (models/Session.js): logging out one device removes it.
export const signToken = (user, sid) =>
  jwt.sign({ id: user._id, sv: user.sessionVersion || 0, ...(sid ? { sid: String(sid) } : {}) }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

/** A login on a new device: records it and returns its token */
export async function startSession(req, user) {
  const s = new Session({ user: user._id, ip: req.ip || '', userAgent: ua(req) });
  const token = signToken(user, s._id);
  s.expiresAt = new Date(jwt.decode(token).exp * 1000);
  await s.save();
  return token;
}

/** A new token for this same device (after a password change, or logging out the others) */
export async function renewSession(req, user) {
  if (!req.sessionId) return startSession(req, user);
  const token = signToken(user, req.sessionId);
  await Session.updateOne({ _id: req.sessionId }, { $set: { expiresAt: new Date(jwt.decode(token).exp * 1000), lastSeen: new Date() } });
  return token;
}

/** Logged-in user only: Authorization: Bearer <token> */
export const protect = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please log in');

  let payload;
  try {
    // Only our own kind of token: a token claiming another algorithm (or "none") is refused
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Session expired, please log in again');
  }
  const user = await User.findById(payload.id);
  if (!user || !user.active) throw new HttpError(401, 'Please log in again');
  // Password changed after this token was made: log in again
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) {
    throw new HttpError(401, 'Password was changed, please log in again');
  }
  // "Log out on all devices": tokens made before it stop working
  if ((payload.sv || 0) !== (user.sessionVersion || 0)) {
    throw new HttpError(401, 'You were logged out, please log in again');
  }
  // This device was logged out from My profile. (Tokens made before devices were listed have no sid.)
  if (payload.sid !== undefined) {
    const s = isId(payload.sid) ? await Session.findOne({ _id: payload.sid, user: user._id }).select('lastSeen ip') : null;
    if (!s) throw new HttpError(401, 'You were logged out on this device, please log in again');
    req.sessionId = s._id;
    // When it was last used: written at most once a minute, or when the IP changes
    if (Date.now() - s.lastSeen.getTime() > 60e3 || s.ip !== req.ip) {
      Session.updateOne({ _id: s._id }, { $set: { lastSeen: new Date(), ip: req.ip || '', userAgent: ua(req) } }).catch(() => {});
    }
  }
  req.user = user;
  next();
});

export const isAdmin = (req) => req.user?.role === 'admin';

/** Admin sees every MiGRAMS form and report; a user sees only the ones they made */
export const ownFilter = (req) => (isAdmin(req) ? {} : { createdBy: req.user._id });

/** Admin only (users, deleting forms, activity log) */
export const adminOnly = (req, _res, next) => (isAdmin(req) ? next() : next(new HttpError(403, 'Only an admin can do this')));
