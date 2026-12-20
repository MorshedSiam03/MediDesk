import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaMagnifyingGlass, FaIdCard, FaPlaneDeparture, FaPassport, FaNotesMedical, FaChevronRight } from 'react-icons/fa6';
import api from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { PageHeader, Empty } from '../../components/admin/ui';

const KINDS = {
  bookings: { label: 'Wafid', icon: FaPlaneDeparture, tone: 'badge-primary' },
  forms: { label: 'MiGRAMS', icon: FaPassport, tone: 'badge-info' },
  reports: { label: 'Report', icon: FaNotesMedical, tone: 'badge-success' },
};

/** The search's results, one row per passport (a passport with a booking and a form is one candidate) */
function byPassport(found) {
  const m = new Map();
  for (const kind of Object.keys(KINDS))
    for (const r of found[kind] || []) {
      const p = String(r.passport || '').toUpperCase();
      if (!p) continue;
      const x = m.get(p) || { passport: p, name: '', kinds: new Set(), at: 0 };
      if (!x.name && r.name && r.name !== '.') x.name = r.name.replace(/(^|\s)\.(\s|$)/g, ' ').trim();
      x.kinds.add(kind);
      x.at = Math.max(x.at, new Date(r.at).getTime() || 0);
      m.set(p, x);
    }
  return [...m.values()].sort((a, z) => z.at - a.at);
}

/** Find a candidate by name or passport number, then open everything about them */
export default function Candidates() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) return setRows(null);
    let alive = true;
    setBusy(true);
    const t = setTimeout(() => {
      api
        .get('/dashboard/search', { params: { q: s } })
        .then((r) => alive && setRows(byPassport(r.data)), () => alive && setRows([]))
        .finally(() => alive && setBusy(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <div>
      <PageHeader title="Candidates" sub="One candidate's Wafid bookings, MiGRAMS forms and Malaysia reports, all in one place" />
      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="border-b border-base-300 p-3 sm:p-4">
          <label className="input input-lg w-full">
            <FaMagnifyingGlass className="opacity-50" />
            <input type="search" autoFocus placeholder="Name or passport number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a candidate" />
            {busy && <span className="loading loading-spinner loading-sm opacity-60" />}
          </label>
        </div>
        {rows === null ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center text-base-content/50">
            <FaIdCard className="size-8" />
            <p>Type at least 2 letters of a name or passport number</p>
          </div>
        ) : !rows.length ? (
          <Empty text="No candidate matches" />
        ) : (
          <ul className="divide-y divide-base-300">
            {rows.map((r) => (
              <li key={r.passport}>
                <Link to={`/candidates/${encodeURIComponent(r.passport)}`} className="group flex items-center gap-3 p-3 hover:bg-base-200/60 sm:px-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FaIdCard />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.name || '—'}</span>
                    <span className="block truncate font-mono text-xs text-base-content/60">
                      {r.passport}
                      {r.at ? <span className="font-sans"> · {fmtDate(r.at)}</span> : null}
                    </span>
                  </span>
                  <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                    {[...r.kinds].map((k) => {
                      const K = KINDS[k];
                      return (
                        <span key={k} className={`badge badge-soft badge-sm gap-1 ${K.tone}`}>
                          <K.icon className="size-3" /> {K.label}
                        </span>
                      );
                    })}
                  </span>
                  <FaChevronRight className="size-3 text-base-content/40 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
