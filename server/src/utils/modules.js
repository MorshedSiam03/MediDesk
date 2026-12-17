import { HttpError } from './helpers.js';

// The parts of MediDesk an admin can give each user. A new part goes here (key, name) and its routes use
// needModule(key); the Users page lists whatever is here.
export const MODULES = [
  { key: 'migrams', label: 'MiGRAMS forms' },
  { key: 'reports', label: 'Malaysia Report' },
  { key: 'wafid', label: 'Wafid booking' },
];
const KEYS = MODULES.map((m) => m.key);

/** What a user may use: an admin everything; a user only what was ticked (users made before this: everything) */
export const userModules = (u) => (u?.role === 'admin' || !Array.isArray(u?.modules) ? [...KEYS] : u.modules.filter((k) => KEYS.includes(k)));

/** Request body -> a clean list of module keys, or undefined when not sent */
export const cleanModules = (v) => (Array.isArray(v) ? KEYS.filter((k) => v.includes(k)) : undefined);

export const moduleLabel = (k) => MODULES.find((m) => m.key === k)?.label || k;

/** Route guard (after protect): this user must have the module */
export const needModule = (key) => (req, _res, next) =>
  userModules(req.user).includes(key) ? next() : next(new HttpError(403, `You do not have access to ${moduleLabel(key)}. Ask an admin.`));
