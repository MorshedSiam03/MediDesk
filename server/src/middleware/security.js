import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { HttpError } from '../utils/helpers.js';

const BAD_KEY = /^\$|^(__proto__|constructor|prototype)$/;

/** Finds a key that could change a database query ($gt, $where…) or the app's objects (__proto__) */
function badKey(v, depth = 0) {
  if (!v || typeof v !== 'object') return null;
  if (depth > 12) return '(too deep)';
  for (const k of Object.keys(v)) {
    if (BAD_KEY.test(k)) return k;
    const inner = badKey(v[k], depth + 1);
    if (inner) return inner;
  }
  return null;
}

/**
 * Every request: refuses bodies and query strings carrying query operators or __proto__.
 * Stops NoSQL injection such as {"email": {"$ne": ""}} even where a route forgets to use String().
 */
export function rejectInjection(req, _res, next) {
  const key = badKey(req.body) || badKey(req.query);
  if (key) return next(new HttpError(400, 'The request has a field that is not allowed'));
  next();
}

/** API answers hold people's passport details: never keep them in a browser or proxy cache */
export function noStore(_req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}

const num = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Per signed-in user (not per IP: the whole office shares one IP). Admins have no daily cap. */
const perUser = ({ windowMs, limit, message, skipAdmin = false }) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: (req) => (req.user?._id ? 'u:' + req.user._id : ipKeyGenerator(req.ip)),
    skip: (req) => skipAdmin && req.user?.role === 'admin',
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, _next, opts) => {
      console.warn(`[limit] ${message} user=${req.user?._id || '-'} ip=${req.ip} ${req.method} ${req.originalUrl}`);
      res.status(opts.statusCode).json({ code: 'RATE_LIMIT', message });
    },
  });

/**
 * AI passport reading costs money per call: a user can read at most AI_SCANS_PER_10_MIN passports in
 * 10 minutes and AI_SCANS_PER_DAY in a day (env can change both).
 */
export const aiBurstLimit = perUser({ windowMs: 10 * 60 * 1000, limit: num('AI_SCANS_PER_10_MIN', 60), message: 'Too many passport readings. Please wait a few minutes.' });
export const aiDailyLimit = perUser({ windowMs: 24 * 60 * 60 * 1000, limit: num('AI_SCANS_PER_DAY', 600), message: 'Daily passport reading limit reached. Ask an admin.', skipAdmin: true });

/** PDF making is heavy work for the server */
export const pdfLimit = perUser({ windowMs: 5 * 60 * 1000, limit: num('PDFS_PER_5_MIN', 120), message: 'Too many PDFs at once. Please wait a minute.' });

/** Writes one line per AI call to the server log (pm2 logs): who, which route, how long, result */
export function logAiUse(req, res, next) {
  const t = Date.now();
  res.on('finish', () => console.log(`[ai] user=${req.user?._id} ${req.originalUrl} ${res.statusCode} ${Date.now() - t}ms`));
  next();
}
