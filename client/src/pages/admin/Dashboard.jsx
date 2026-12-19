import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { DURATION, EASE } from '../../lib/motion';
import { Link } from 'react-router-dom';
import { actionLabel } from '../../lib/activityLabels';
import { FaPlus, FaPassport, FaCalendarDay, FaCalendar, FaUserCheck, FaArrowRight, FaClockRotateLeft } from 'react-icons/fa6';
import api from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { DashboardSkeleton, LoadError } from '../../components/Skeleton';

/** Activity that may mean someone is trying to break in: its badge pulses for 3 seconds */
const ALERT = new Set(['auth.login_failed', 'auth.login_blocked']);

const greeting = () => {
  const h = Number(new Date().toLocaleString('en', { hour: 'numeric', hour12: false, timeZone: 'Asia/Dhaka' })) % 24;
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      const eased = 1 - (1 - p) ** 5; // the app's ease-out curve, cubic-bezier(0.22, 1, 0.36, 1)
      const n = Math.round(start + (value - start) * eased);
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

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="lift rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm">
      <span className={`grid size-11 place-items-center rounded-2xl ${tone}`}>
        <Icon />
      </span>
      <p className="mt-4 font-display text-3xl font-bold">
        <CountUp value={value} />
      </p>
      <p className="text-sm text-base-content/60">{label}</p>
    </div>
  );
}

/** Forms per day, last 7 days */
function Week({ week }) {
  const max = Math.max(1, ...week.map((d) => d.count));
  return (
    <div className="flex h-40 items-end gap-2 sm:gap-3">
      {week.map((d, i) => (
        <div
          key={d.date}
          tabIndex={0}
          aria-label={`${fmtDate(d.date)} · ${d.count} form${d.count === 1 ? '' : 's'}`}
          className="group relative flex h-full flex-1 flex-col items-center gap-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {/* Tooltip: opens inwards at the edges, so it never sticks out of the page */}
          <span
            role="tooltip"
            className={`pointer-events-none absolute bottom-full z-10 mb-1 translate-y-1 whitespace-nowrap rounded-lg bg-neutral px-2 py-1 text-xs font-medium text-neutral-content opacity-0 shadow-lg transition duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 ${
              i < 3 ? 'left-0' : i > 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'
            }`}
          >
            {fmtDate(d.date)} · {d.count} form{d.count === 1 ? '' : 's'}
          </span>
          <span className="text-xs font-semibold text-base-content/70">{d.count || ''}</span>
          <div className="relative w-full flex-1">
            {/* grows up from the bottom, one bar after another */}
            <div
              className={`bar-grow absolute inset-x-0 bottom-0 rounded-xl transition-opacity hover:opacity-80 ${i === week.length - 1 ? 'bg-gradient-to-t from-primary to-cyan-400' : 'bg-primary/25'}`}
              style={{ height: `${Math.max(6, (d.count / max) * 100)}%`, '--bar-delay': `${i * 70}ms` }}
            />
          </div>
          <span className={`text-xs ${i === week.length - 1 ? 'font-bold text-primary' : 'text-base-content/50'}`}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const load = () => {
    setError(null);
    api
      .get('/dashboard')
      .then((r) => setD(r.data))
      .catch(setError);
  };
  useEffect(load, []);
  // New numbers and activity every 30 s while the page is on screen (new activity rows slide in)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') api.get('/dashboard').then((r) => setD(r.data), () => {});
    }, 30000);
    return () => clearInterval(t);
  }, []);

  if (error) return <LoadError error={error} onRetry={load} />;
  if (!d) return <DashboardSkeleton />;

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
        <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-cyan-200/80">{greeting()},</p>
            <h1 className="font-display text-3xl font-bold md:text-4xl">{user?.name}</h1>
            <p className="mt-2 text-white/70">
              <b className="text-white">{d.today}</b> forms today · <b className="text-white">{d.thisMonth}</b> this month
            </p>
          </div>
          <Link to="/migrams/new" className="btn border-0 bg-white font-semibold text-cyan-900 shadow-lg hover:bg-cyan-50">
            <FaPlus /> New MiGRAMS form
          </Link>
        </div>
      </section>

      <div className="stagger grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat icon={FaPassport} label="Total forms" value={d.total} tone="bg-primary/10 text-primary" />
        <Stat icon={FaCalendarDay} label="Today" value={d.today} tone="bg-accent/15 text-teal-600" />
        <Stat icon={FaCalendar} label="This month" value={d.thisMonth} tone="bg-info/10 text-info" />
        <Stat icon={FaUserCheck} label="Made by me (this month)" value={d.mine} tone="bg-success/10 text-success" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <section className="reveal rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm xl:col-span-2">
          <h2 className="font-display text-lg font-bold">Last 7 days</h2>
          <p className="mb-6 text-sm text-base-content/55">Forms made each day</p>
          <Week week={d.week} />
        </section>

        <section className="reveal rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm xl:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Recent forms</h2>
            <Link to="/migrams" className="btn btn-ghost btn-sm text-primary">
              All <FaArrowRight />
            </Link>
          </div>
          {d.recent.length === 0 ? (
            <div className="grid place-items-center rounded-2xl border border-dashed border-base-300 py-10 text-center">
              <FaPassport className="mb-2 text-3xl text-base-content/25" />
              <p className="text-sm text-base-content/60">No forms yet</p>
              <Link to="/migrams/new" className="btn btn-primary btn-sm mt-3">
                <FaPlus /> Make the first form
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-base-200">
              {d.recent.map((f) => (
                <li key={f._id}>
                  <Link to={`/migrams/${f._id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-base-200/60">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary">{f.name?.[0] || '?'}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{f.name}</p>
                      <p className="font-mono text-xs text-base-content/55">{f.passportNumber}</p>
                    </div>
                    <div className="text-right text-xs text-base-content/55">
                      <p>{fmtDate(f.createdAt)}</p>
                      <p>{f.createdBy?.name}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {d.activity?.length > 0 && (
        <section className="reveal rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Latest activity</h2>
            <Link to="/activity" className="btn btn-ghost btn-sm text-primary">
              <FaClockRotateLeft /> Activity log
            </Link>
          </div>
          <ul className="space-y-2 text-sm">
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
                <span className="ml-auto text-xs text-base-content/45">{new Date(a.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' })}</span>
              </motion.li>
            ))}
            </AnimatePresence>
          </ul>
        </section>
      )}
    </div>
  );
}
