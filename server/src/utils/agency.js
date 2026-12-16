import User from '../models/User.js';

/**
 * Keep the agency the user just saved on a form / report as their default for the next one.
 * field: 'agency' (MiGRAMS form) or 'reportAgency' (medical report). Empty parts are not changed.
 * The user's agency always comes from forms they could open, so it never leaks someone else's.
 */
export async function rememberAgency(req, field, parts) {
  const set = {};
  for (const [k, v] of Object.entries(parts)) {
    const s = String(v || '').trim();
    if (s && s !== (req.user[field]?.[k] || '')) set[`${field}.${k}`] = s;
  }
  if (!Object.keys(set).length) return;
  try {
    await User.updateOne({ _id: req.user._id }, { $set: set });
  } catch (e) {
    console.error('[agency] could not remember', e.message); // the form itself is saved; this is only a default
  }
}
