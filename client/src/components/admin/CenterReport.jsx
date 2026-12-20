import { useEffect, useState } from 'react';
import { Hospital } from 'lucide-react';
import api from '../../lib/api';
import { fmtDate } from '../../lib/format';
import DateRange, { useDateRange, rangeText } from './DateRange';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const FIRST = 6; // centers shown before "Show all"

/**
 * One center: its name and numbers, and a bar as long as its bookings (the longest = full width).
 * The bar's solid part is the Complete ones, the light part the rest (2px apart).
 */
function CenterRow({ c, max }) {
  const width = max ? Math.max(2, (c.total / max) * 100) : 0;
  const done = pct(c.complete, c.total);
  const rest = c.total - c.complete;
  const name = c.center || 'Center not read yet';
  return (
    <li className="grid gap-1.5 py-2.5 sm:grid-cols-[minmax(0,15rem)_1fr_auto] sm:items-center sm:gap-4">
      <p className={`min-w-0 truncate text-sm font-medium ${c.center ? '' : 'italic text-base-content/50'}`} title={name}>
        {name}
      </p>
      <div className="tooltip tooltip-top w-full before:whitespace-pre-line" data-tip={`${name}\n${c.total} bookings · ${c.complete} complete (${done}%) · ${rest} not complete${c.last ? `\nLast: ${fmtDate(c.last)}` : ''}`}>
        <div className="flex h-3 items-stretch gap-0.5" style={{ width: `${width}%` }} role="img" aria-label={`${c.total} bookings, ${c.complete} complete`}>
          {c.complete > 0 && <span className="rounded-l-sm bg-primary last:rounded-r-sm" style={{ flexGrow: c.complete }} />}
          {rest > 0 && <span className="rounded-r-sm bg-primary/25 first:rounded-l-sm" style={{ flexGrow: rest }} />}
        </div>
      </div>
      <p className="whitespace-nowrap text-sm tabular-nums text-base-content/70">
        <b className="text-base-content">{c.total}</b> · {c.complete} complete <span className="text-base-content/50">({done}%)</span>
      </p>
    </li>
  );
}

/** Dashboard card: Wafid bookings by medical center, and how many of them are Complete (paid) */
export default function CenterReport({ admin }) {
  const [range, setRange] = useDateRange('month');
  const [who, setWho] = useState('');
  const [users, setUsers] = useState([]);
  const [all, setAll] = useState(false);
  const [data, setData] = useState(null);

  // Admin: the user filter (the people who made links)
  useEffect(() => {
    if (!admin) return;
    api.get('/wafid/bookings', { params: { limit: 1 } }).then((r) => setUsers(r.data.users || []), () => {});
  }, [admin]);

  useEffect(() => {
    let alive = true;
    setData(null);
    api
      .get('/wafid/centers', { params: { from: range.from || undefined, to: range.to || undefined, user: who || undefined } })
      .then((r) => alive && setData(r.data), () => alive && setData({ centers: [], total: 0, complete: 0 }));
    return () => {
      alive = false;
    };
  }, [range.from, range.to, who]);

  const centers = data?.centers || [];
  const named = centers.filter((c) => c.center).length;
  const max = Math.max(0, ...centers.map((c) => c.total));
  const shown = all ? centers : centers.slice(0, FIRST);

  return (
    <section className="reveal min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6">
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <Hospital className="size-5 text-primary" /> Medical centers
          </h2>
          <p className="text-sm text-base-content/60">
            {data ? (
              <>
                {rangeText(range)}: <b className="text-base-content">{data.total}</b> bookings at {named} center{named === 1 ? '' : 's'} · <b className="text-base-content">{data.complete}</b> complete ({pct(data.complete, data.total)}%)
              </>
            ) : (
              'Loading…'
            )}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <DateRange value={range} onChange={setRange} />
          {admin && users.length > 0 && (
            <select className="select w-full sm:w-48" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Made by">
              <option value="">Everyone</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name || 'Deleted user'}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* What the bar's two parts mean */}
      <div className="flex items-center gap-4 border-b border-base-300 pb-2 text-xs text-base-content/70">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[3px] bg-primary" /> Complete
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[3px] bg-primary/25" /> Not complete
        </span>
      </div>

      {!data ? (
        <ul className="space-y-3 pt-3" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex items-center gap-4">
              <span className="h-4 w-40 rounded-md bg-base-300/70" />
              <span className="h-3 flex-1 rounded-md bg-base-300/50" style={{ maxWidth: `${85 - i * 15}%` }} />
            </li>
          ))}
        </ul>
      ) : !centers.length ? (
        <p className="py-8 text-center text-sm text-base-content/50">No Wafid bookings in these dates</p>
      ) : (
        <>
          <ul className="divide-y divide-base-300/70">
            {shown.map((c) => (
              <CenterRow key={c.center || '-'} c={c} max={max} />
            ))}
          </ul>
          {centers.length > FIRST && (
            <button type="button" className="btn btn-ghost btn-sm mt-1 text-primary" onClick={() => setAll((v) => !v)}>
              {all ? 'Show fewer' : `Show all ${centers.length} centers`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
