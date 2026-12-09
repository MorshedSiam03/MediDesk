import ActivityLog from '../models/ActivityLog.js';

/**
 * Record an action in the Activity Log. Never throws — logging must not break the request.
 *   logActivity(req, 'student.update', { type: 'student', id, label }, 'Rate: 22000 → 20000')
 */
export function logActivity(req, action, entity = {}, details = '') {
  const u = req?.user;
  return ActivityLog.create({
    user: u?._id || null,
    userName: u?.name || entity.actorName || '',
    role: u?.role || '',
    action,
    entityType: entity.type || '',
    entityId: entity.id || null,
    label: String(entity.label || '').slice(0, 200),
    related: entity.related?.filter(Boolean).length ? entity.related.filter(Boolean) : undefined,
    details: String(details || '').slice(0, 2000),
    ip: req?.ip || '',
  }).catch((err) => console.error('Activity log failed:', err.message));
}

export const studentLabel = (s) => (s ? `${s.name} (${s.passportNumber})` : '');

const fmt = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
};

/** "Rate: 22000 → 20000 · Phone: — → 017..." for the fields that changed */
export function diffFields(before, after, fields) {
  const out = [];
  for (const [key, label] of Object.entries(fields)) {
    const a = fmt(before[key]);
    const b = fmt(after[key]);
    if (a !== b) out.push(`${label}: ${a} → ${b}`);
  }
  return out.join(' · ');
}
