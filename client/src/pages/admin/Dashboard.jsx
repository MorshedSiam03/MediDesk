import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ClipboardList, Coins, FileText, History, Minus, Plane, Plus, ShieldAlert, Table2, Trophy, Users } from 'lucide-react';
import { DURATION, EASE } from '../../lib/motion';
import { actionLabel } from '../../lib/activityLabels';
import api from '../../lib/api';
import { BD_TZ, fmtDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { can, isAdmin } from '../../lib/roles';
import { DashboardSkeleton, LoadError } from '../../components/Skeleton';
import MeAvatar from '../../components/MeAvatar';
import CenterReport from '../../components/admin/CenterReport';

/** Activity that may mean someone is trying to break in: its badge pulses for 3 seconds */
const ALERT = new Set(['auth.login_failed', 'auth.login_blocked']);

// The three kinds of work, in a fixed order with fixed colours (index.css --viz-*)
const KINDS = {
  forms: { label: 'MiGRAMS forms', short: 'Forms', one: 'form', icon: ClipboardList, color: 'var(--viz-forms)', list: '/migrams', open: (id) => `/migrams/${id}`, add: '/migrams/new', addLabel: 'New MiGRAMS form' },
  reports: { label: 'Malaysia reports', short: 'Reports', one: 'report', icon: FileText, color: 'var(--viz-reports)', list: '/reports', open: (id) => `/reports/${id}`, add: '/reports/new', addLabel: 'New Malaysia report' },
  bookings: { label: 'Wafid bookings', short: 'Bookings', one: 'booking', icon: Plane, color: 'var(--viz-bookings)', list: '/wafid/bookings', open: (_id, p) => `/wafid/bookings?q=${encodeURIComponent(p)}`, add: '/wafid', addLabel: 'New Wafid booking' },
};
// Wafid booking is the main work: always first
const ORDER = ['bookings', 'forms', 'reports'];
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

const greeting = () => {
  const h = Number(new Date().toLocaleString('en', { hour: 'numeric', hour12: false, timeZone: BD_TZ })) % 24;
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const timeAgo = (d) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(d);
};

/**
 * A number that counts up to its value in 800 ms (from 0 the first time, then from the number shown).
 * Its box is as wide as the final number from the start, so nothing next to it moves.
 */
function CountUp({ value }) {
  const [shown, setShown] = useState(reducedMotion() ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion()) return setShown(value);
    const start = from.current;
    const t0 = performance.now();
    let raf;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 800);
      const n = Math.round(start + (value - start) * (1 - (1 - p) ** 5));
      from.current = n;
      setShown(n);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className="inline-block tabular-nums" style={{ minWidth: `${String(value).length}ch` }}>
      {shown}
    </span>
  );
}

/** This month against the same days of last month: arrow + words, never colour alone */
function Trend({ now, before }) {
  if (!before && !now) return <span className="text-xs text-base-content/45">No work yet this month</span>;
  if (!before) return <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><ArrowUpRight className="size-3.5" /> New this month</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  const tone = pct > 0 ? 'text-success' : pct < 0 ? 'text-error' : 'text-base-content/55';
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${tone}`} title={`Same days last month: ${before}`}>
      <Icon className="size-3.5" /> {pct === 0 ? 'Same as' : `${Math.abs(pct)}% ${pct > 0 ? 'more than' : 'less than'}`} last month
    </span>
  );
}

/** Tiny bars of the last 14 days in the card */
function Spark({ days, k }) {
  const max = Math.max(1, ...days.map((d) => d[k]));
  return (
    <div className="flex h-8 items-end gap-[2px]" aria-hidden>
      {days.map((d, i) => (
        <span key={d.date} className="flex-1 rounded-t-[2px]" style={{ height: `${Math.max(8, (d[k] / max) * 100)}%`, background: KINDS[k].color, opacity: d[k] ? (i === days.length - 1 ? 1 : 0.55) : 0.15 }} />
      ))}
    </div>
  );
}

function KindCard({ k, s, days }) {
  const K = KINDS[k];
  return (
    <Link to={K.list} className="lift group flex min-w-0 flex-col gap-3 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${K.color} 14%, transparent)`, color: K.color }}>
          <K.icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-base-content/70">{K.label}</span>
        <ArrowRight className="size-4 text-base-content/30 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-display text-3xl font-bold leading-none">
            <CountUp value={s.month} />
          </p>
          <p className="mt-1 text-xs text-base-content/55">
            this month · <b className="text-base-content/80">{s.today}</b> today · {s.total} in all
          </p>
        </div>
        <div className="w-24 shrink-0">
          <Spark days={days} k={k} />
        </div>
      </div>
      <Trend now={s.month} before={s.lastSame} />
    </Link>
  );
}

/** Work per day, last 14 days: stacked bars (one colour per kind), legend toggles, hover / focus tooltip, table view */
function DaysChart({ days, kinds }) {
  const [off, setOff] = useState(() => new Set());
  const [hover, setHover] = useState(null);
  const [table, setTable] = useState(false);
  const shown = kinds.filter((k) => !off.has(k));
  const total = (d) => shown.reduce((s, k) => s + d[k], 0);
  const max = Math.max(1, ...days.map(total));
  const step = max <= 4 ? 1 : Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  const grid = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const sum = days.reduce((s, d) => s + total(d), 0);

  const toggle = (k) => setOff((o) => {
    const n = new Set(o);
    n.has(k) ? n.delete(k) : n.add(k);
    return n.size === kinds.length ? o : n; // keep at least one
  });

  return (
    <section className="reveal min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-3">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Last 14 days</h2>
          <p className="text-sm text-base-content/55">{plural(sum, 'piece')} of work · {(sum / 14).toFixed(1)} a day</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTable((v) => !v)} aria-pressed={table}>
          <Table2 className="size-4" /> {table ? 'Chart' : 'Table'}
        </button>
      </div>

      {/* Legend: also turns a kind on / off */}
      {kinds.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              aria-pressed={!off.has(k)}
              className={`inline-flex items-center gap-2 rounded-full border border-base-300 px-3 py-1 text-xs font-medium transition-opacity ${off.has(k) ? 'opacity-45 line-through' : ''}`}
            >
              <span className="size-2.5 rounded-sm" style={{ background: KINDS[k].color }} />
              {KINDS[k].short}
            </button>
          ))}
        </div>
      )}

      {table ? (
        <div className="max-h-72 overflow-auto rounded-xl border border-base-300">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Day</th>
                {kinds.map((k) => (
                  <th key={k} className="text-right">{KINDS[k].short}</th>
                ))}
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...days].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{d.label}, {fmtDate(d.date)}</td>
                  {kinds.map((k) => (
                    <td key={k} className="text-right">{d[k]}</td>
                  ))}
                  <td className="text-right font-semibold">{kinds.reduce((s, k) => s + d[k], 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-5 flex h-56 gap-2">
          {/* Recessive grid and its numbers */}
          <div className="relative w-6 shrink-0 text-right text-[10px] text-base-content/45 tabular-nums" aria-hidden>
            {grid.map((g) => (
              <span key={g} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(g / top) * 100}% * (1 - 24 / 224) + 24px)` }}>
                {g}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6" aria-hidden>
              {grid.map((g) => (
                <span key={g} className="absolute inset-x-0 border-t border-base-300/60" style={{ bottom: `${(g / top) * 100}%` }} />
              ))}
            </div>
            <div className="absolute inset-0 flex gap-[3px] sm:gap-1.5" onMouseLeave={() => setHover(null)}>
              {days.map((d, i) => {
                const t = total(d);
                const last = i === days.length - 1;
                return (
                  <div
                    key={d.date}
                    tabIndex={0}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${d.label} ${fmtDate(d.date)}: ${shown.map((k) => `${d[k]} ${KINDS[k].short}`).join(', ')}`}
                    className={`relative flex h-full min-w-0 flex-1 flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${hover === i ? 'bg-base-200/70' : ''}`}
                  >
                    <div className="relative flex-1">
                      {/* Segments: a 2px surface gap between them, the top end rounded */}
                      <div className="absolute inset-x-[15%] bottom-0 flex flex-col-reverse gap-[2px]" style={{ height: `${(t / top) * 100}%` }}>
                        {shown.map((k, j) =>
                          d[k] ? (
                            <motion.span
                              key={k}
                              initial={reducedMotion() ? false : { scaleY: 0 }}
                              animate={{ scaleY: 1 }}
                              transition={{ duration: 0.5, delay: i * 0.025, ease: EASE }}
                              className={`block w-full origin-bottom ${shown.slice(j + 1).some((x) => d[x]) ? '' : 'rounded-t-[4px]'}`}
                              style={{ flexGrow: d[k], flexBasis: 0, background: KINDS[k].color }}
                            />
                          ) : null
                        )}
                      </div>
                    </div>
                    <span className={`h-6 pt-1.5 text-center text-[10px] leading-none ${last ? 'font-bold text-primary' : 'text-base-content/50'} ${!last && i % 2 ? 'max-sm:invisible' : ''}`}>{last ? 'Today' : d.label}</span>
                  </div>
                );
              })}
            </div>
            {/* Tooltip, opening inwards at the edges */}
            {hover !== null && (
              <div
                role="tooltip"
                className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-xl border border-base-300 bg-base-100 p-2.5 text-xs shadow-lg"
                style={hover < days.length / 2 ? { left: `${((hover + 1) / days.length) * 100}%` } : { right: `${((days.length - hover) / days.length) * 100}%` }}
              >
                <p className="mb-1.5 font-semibold">
                  {days[hover].label}, {fmtDate(days[hover].date)}
                </p>
                {shown.map((k) => (
                  <p key={k} className="flex items-center gap-2">
                    <span className="size-2 rounded-sm" style={{ background: KINDS[k].color }} />
                    <span className="flex-1 text-base-content/70">{KINDS[k].short}</span>
                    <b className="tabular-nums">{days[hover][k]}</b>
                  </p>
                ))}
                {shown.length > 1 && (
                  <p className="mt-1 flex justify-between border-t border-base-300 pt-1 font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{total(days[hover])}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** The Wafid card: bigger than the others, with today first */
function WafidCard({ s, days }) {
  const K = KINDS.bookings;
  return (
    <section className="lift relative min-w-0 overflow-hidden rounded-3xl border border-primary/30 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-3">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: K.color }} aria-hidden />
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${K.color} 14%, transparent)`, color: K.color }}>
          <Plane className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Wafid bookings</h2>
          <Trend now={s.month} before={s.lastSame} />
        </div>
        <Link to="/wafid/bookings" className="btn btn-ghost btn-sm text-primary">
          List <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[
          ['Today', s.today],
          ['This month', s.month],
          ['In all', s.total],
        ].map(([l, v], i) => (
          <div key={l} className={`rounded-2xl p-3 ${i === 0 ? 'bg-primary/10' : 'bg-base-200/60'}`}>
            <p className="text-xs font-medium text-base-content/60">{l}</p>
            <p className={`font-display font-bold leading-tight ${i === 0 ? 'text-3xl text-primary' : 'text-2xl'}`}>
              <CountUp value={v} />
            </p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <p className="mb-1.5 text-xs text-base-content/50">Pay links, last 14 days</p>
        <Spark days={days} k="bookings" />
      </div>
    </section>
  );
}

const LINK_LIFE = 10 * 60e3; // Wafid keeps a pay link open 10 minutes (same as the booking list)
const mmss = (ms) => `${Math.floor(ms / 60e3)}:${String(Math.floor((ms % 60e3) / 1000)).padStart(2, '0')}`;

/** Pay links that can still be paid, each counting down (green, yellow at 5 min, red at 2 min) */
function LiveLinks({ live, serverNow }) {
  const offset = useRef(serverNow - Date.now()); // the server's clock, like the booking list
  useEffect(() => {
    offset.current = serverNow - Date.now();
  }, [serverNow]);
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(t);
  }, []);
  const rows = live.map((r) => ({ ...r, left: new Date(r.at).getTime() + LINK_LIFE - now })).filter((r) => r.left > 0);
  return (
    <section className="min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-2">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="relative flex size-2.5">
            {rows.length > 0 && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />}
            <span className={`relative inline-flex size-2.5 rounded-full ${rows.length ? 'bg-emerald-500' : 'bg-base-300'}`} />
          </span>
          Waiting for payment
        </h2>
        <span className="text-xs text-base-content/55">{rows.length ? plural(rows.length, 'link') : ''}</span>
      </div>
      {rows.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-dashed border-base-300 px-4 py-8 text-center">
          <Plane className="mb-2 size-7 text-base-content/25" />
          <p className="text-sm text-base-content/60">No pay link waiting right now</p>
          <p className="mt-0.5 text-xs text-base-content/45">A new pay link shows here for its 10 minutes</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const tone = r.left <= 2 * 60e3 ? 'error' : r.left <= 5 * 60e3 ? 'warning' : 'success';
            const TONE = { success: ['text-success', 'bg-success'], warning: ['text-warning', 'bg-warning'], error: ['text-error', 'bg-error'] }[tone];
            return (
              <li key={r.id}>
                <Link to={`/wafid/bookings?q=${encodeURIComponent(r.passport)}`} className="block rounded-2xl border border-base-300/80 p-3 transition-colors hover:border-primary/40 hover:bg-base-200/40">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{r.name || r.passport}</p>
                      <p className="truncate text-xs text-base-content/55">
                        <span className="font-mono">{r.passport}</span>
                        {r.center && ` · ${r.center}`}
                        {r.by && ` · ${r.by}`}
                      </p>
                    </div>
                    <span className={`font-mono text-lg font-bold tabular-nums ${TONE[0]} ${tone !== 'success' ? 'animate-pulse motion-reduce:animate-none' : ''}`} aria-label={`${mmss(r.left)} left to pay`}>
                      {mmss(r.left)}
                    </span>
                  </div>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-base-200">
                    <div className={`h-full rounded-full ${TONE[1]} transition-[width] duration-1000 ease-linear`} style={{ width: `${(r.left / LINK_LIFE) * 100}%` }} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Recent({ items, kinds }) {
  return (
    <section className="reveal min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-2">
      <h2 className="mb-3 font-display text-lg font-bold">Latest work</h2>
      {items.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-dashed border-base-300 py-10 text-center">
          <ClipboardList className="mb-2 size-8 text-base-content/25" />
          <p className="text-sm text-base-content/60">Nothing made yet</p>
          {kinds[0] && (
            <Link to={KINDS[kinds[0]].add} className="btn btn-primary btn-sm mt-3">
              <Plus className="size-4" /> {KINDS[kinds[0]].addLabel}
            </Link>
          )}
        </div>
      ) : (
        <ul className="-mx-2 divide-y divide-base-200">
          {items.map((r) => {
            const K = KINDS[r.kind];
            return (
              <li key={`${r.kind}-${r.id}`}>
                <Link to={K.open(r.id, r.passport)} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-base-200/60">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${K.color} 14%, transparent)`, color: K.color }}>
                    <K.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.name || '—'}</p>
                    <p className="truncate text-xs text-base-content/55">
                      <span className="font-mono">{r.passport}</span> · {K.short}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-base-content/55">
                    <p>{timeAgo(r.at)}</p>
                    {r.by && <p className="max-w-24 truncate">{r.by}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Admin: who did the most this month (a bar split by kind) */
function Leaders({ leaders, kinds }) {
  if (!leaders?.length) return null;
  const max = leaders[0].total;
  return (
    <section className="reveal min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-2">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Trophy className="size-5 text-amber-500" /> Top this month
        </h2>
        <Link to="/users" className="btn btn-ghost btn-sm text-primary">
          Users <ArrowRight className="size-4" />
        </Link>
      </div>
      <ol className="space-y-3">
        {leaders.map((u, i) => (
          <li key={u.id} className="flex items-center gap-3">
            <span className={`w-4 text-center text-sm font-bold tabular-nums ${i === 0 ? 'text-amber-500' : 'text-base-content/40'}`}>{i + 1}</span>
            <MeAvatar user={u} className="size-8" fallbackClassName="text-xs" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-semibold">{u.name}</p>
                <p className="shrink-0 text-sm font-bold tabular-nums">{u.total}</p>
              </div>
              <div className="mt-1 flex h-1.5 gap-[2px] overflow-hidden rounded-full" style={{ width: `${Math.max(8, (u.total / max) * 100)}%` }} title={kinds.map((k) => `${KINDS[k].short}: ${u[k]}`).join(' · ')}>
                {kinds.map((k) => (u[k] ? <span key={k} style={{ flexGrow: u[k], background: KINDS[k].color }} /> : null))}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setError(null);
    api.get('/dashboard').then((r) => setD(r.data)).catch(setError);
  }, []);
  useEffect(load, [load]);
  // New numbers and activity every 30 s while the page is on screen (new activity rows slide in)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') api.get('/dashboard').then((r) => setD(r.data), () => {});
    }, 30000);
    return () => clearInterval(t);
  }, []);

  if (error) return <LoadError error={error} onRetry={load} />;
  if (!d) return <DashboardSkeleton />;

  const kinds = ORDER.filter((k) => d.modules[k]);
  const todayLine = kinds.map((k) => plural(d.modules[k].today, KINDS[k].one)).join(' · ');
  const coins = user?.credits || 0;
  const actions = [can(user, 'wafid') && KINDS.bookings, can(user, 'migrams') && KINDS.forms, can(user, 'reports') && KINDS.reports].filter(Boolean);
  const others = kinds.filter((k) => k !== 'bookings');

  return (
    <div className="space-y-6">
      <section className="hero-surface hero-rise relative overflow-hidden rounded-3xl p-6 text-white shadow-lg md:p-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="hero-drift absolute -left-10 top-1/2 size-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <span className="hero-spin absolute -right-16 -top-16 size-56 rounded-full border-[28px] border-dashed border-white/[0.06]" />
          <svg viewBox="0 0 400 80" className="absolute bottom-3 right-0 w-1/2 text-cyan-300/25" fill="none">
            <path className="pulse-line" d="M0 40h120l14-26 18 52 16-40 12 14h220" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-cyan-200/80">{greeting()},</p>
            <h1 className="font-display text-3xl font-bold md:text-4xl">{user?.name}</h1>
            <p className="mt-2 text-white/75">
              Today: <b className="text-white">{todayLine || 'nothing yet'}</b>
            </p>
            {/* What needs a look */}
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {admin ? (
                <>
                  <Link to="/activity?kind=alerts&range=today" className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ring-1 ${d.alerts ? 'bg-red-500/25 ring-red-300/40' : 'bg-white/10 ring-white/15'}`}>
                    <ShieldAlert className="size-3.5" /> {d.alerts ? `${plural(d.alerts, 'alert')} today` : 'No alerts today'}
                  </Link>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">
                    <Users className="size-3.5" /> {d.activeToday} active today
                  </span>
                  {d.lowCoins > 0 && (
                    <Link to="/users" className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/25 px-3 py-1 font-semibold ring-1 ring-amber-200/40">
                      <Coins className="size-3.5" /> {plural(d.lowCoins, 'user')} low on coins
                    </Link>
                  )}
                </>
              ) : (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ring-1 ${coins < 3 ? 'bg-amber-400/25 ring-amber-200/40' : 'bg-white/10 ring-white/15'}`}>
                  <Coins className="size-3.5" /> {plural(coins, 'coin')} left · {d.coinsSpent ?? 0} used this month
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:max-w-md lg:justify-end">
            {actions.map((K, i) => (
              <Link
                key={K.add}
                to={K.add}
                className={`btn shadow-lg ${i === 0 ? 'btn-lg max-sm:btn-md w-full border-0 bg-white font-semibold text-cyan-900 hover:bg-cyan-50 sm:w-auto' : 'btn-sm border-white/25 bg-white/10 text-white hover:bg-white/20'}`}
              >
                {i === 0 ? <K.icon className="size-5" /> : <Plus className="size-4" />} {K.addLabel}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Wafid first: its big card and the pay links still waiting for payment */}
      {d.modules.bookings && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <WafidCard s={d.modules.bookings} days={d.days} />
          <LiveLinks live={d.live || []} serverNow={d.now} />
        </div>
      )}
      {/* Which medical centers Wafid gave the bookings, and how many were paid */}
      {d.modules.bookings && <CenterReport admin={admin} />}

      {others.length > 0 && (
        <div className={`stagger grid grid-cols-1 gap-4 ${others.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {others.map((k) => (
            <KindCard key={k} k={k} s={d.modules[k]} days={d.days} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5 xl:items-start">
        <DaysChart days={d.days} kinds={kinds} />
        {admin && d.leaders?.length ? <Leaders leaders={d.leaders} kinds={kinds} /> : <Recent items={d.recent} kinds={kinds} />}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {admin && d.leaders?.length > 0 && <Recent items={d.recent} kinds={kinds} />}
        {d.activity?.length > 0 && (
          <section className="reveal min-w-0 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 xl:col-span-3">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Latest activity</h2>
              <Link to="/activity" className="btn btn-ghost btn-sm text-primary">
                <History className="size-4" /> Activity log
              </Link>
            </div>
            <ul className="space-y-2.5 text-sm">
              <AnimatePresence initial={false}>
                {d.activity.map((a) => (
                  <motion.li
                    key={a._id}
                    layout="position"
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: DURATION.slow, ease: EASE }}
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
                  >
                    <span className="font-semibold">{a.userName || '—'}</span>
                    <span className={`badge badge-soft badge-sm ${actionLabel(a.action)[1]} ${ALERT.has(a.action) ? 'badge-alert' : ''}`}>{actionLabel(a.action)[0]}</span>
                    <span className="min-w-0 max-w-full truncate text-base-content/70">{a.label}</span>
                    <span className="ml-auto text-xs text-base-content/45">{timeAgo(a.createdAt)}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
