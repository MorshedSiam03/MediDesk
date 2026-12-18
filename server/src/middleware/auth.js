import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';

// sv = the user's session number: "Log out on all devices" raises it, and older tokens stop working
export const signToken = (user) => jwt.sign({ id: user._id, sv: user.sessionVersion || 0 }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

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
  req.user = user;
  next();
});

export const isAdmin = (req) => req.user?.role === 'admin';

/** Admin sees every MiGRAMS form and report; a user sees only the ones they made */
export const ownFilter = (req) => (isAdmin(req) ? {} : { createdBy: req.user._id });

/** Admin only (users, deleting forms, activity log) */
export const adminOnly = (req, _res, next) => (isAdmin(req) ? next() : next(new HttpError(403, 'Only an admin can do this')));
