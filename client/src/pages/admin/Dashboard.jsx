import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaPlus, FaPassport, FaCalendarDay, FaCalendar, FaUserCheck, FaArrowRight, FaClockRotateLeft } from 'react-icons/fa6';
import api from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { DashboardSkeleton, LoadError } from '../../components/Skeleton';

const greeting = () => {
  const h = Number(new Date().toLocaleString('en', { hour: 'numeric', hour12: false, timeZone: 'Asia/Dhaka' })) % 24;
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm">
      <span className={`grid size-11 place-items-center rounded-2xl ${tone}`}>
        <Icon />
      </span>
      <p className="mt-4 font-display text-3xl font-bold">{value}</p>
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
        <div key={d.date} className="flex flex-1 flex-col items-center gap-2" title={`${fmtDate(d.date)}: ${d.count} form(s)`}>
          <span className="text-xs font-semibold text-base-content/70">{d.count || ''}</span>
          <div className="relative w-full flex-1">
            <div
              className={`absolute inset-x-0 bottom-0 rounded-xl transition-all duration-700 ${i === week.length - 1 ? 'bg-gradient-to-t from-primary to-cyan-400' : 'bg-primary/25'}`}
              style={{ height: `${Math.max(6, (d.count / max) * 100)}%` }}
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
              Aj <b className="text-white">{d.today}</b> ta form · ei mashe <b className="text-white">{d.thisMonth}</b> ta
            </p>
          </div>
          <Link to="/migrams/new" className="btn border-0 bg-white font-semibold text-cyan-900 shadow-lg hover:bg-cyan-50">
            <FaPlus /> New MiGRAMS form
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat icon={FaPassport} label="Total forms" value={d.total} tone="bg-primary/10 text-primary" />
        <Stat icon={FaCalendarDay} label="Today" value={d.today} tone="bg-accent/15 text-teal-600" />
        <Stat icon={FaCalendar} label="This month" value={d.thisMonth} tone="bg-info/10 text-info" />
        <Stat icon={FaUserCheck} label="Made by me (this month)" value={d.mine} tone="bg-success/10 text-success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <section className="rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm xl:col-span-2">
          <h2 className="font-display text-lg font-bold">Last 7 days</h2>
          <p className="mb-6 text-sm text-base-content/55">Protidin koto form hoyeche</p>
          <Week week={d.week} />
        </section>

        <section className="rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm xl:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Recent forms</h2>
            <Link to="/migrams" className="btn btn-ghost btn-sm text-primary">
              All <FaArrowRight />
            </Link>
          </div>
          {d.recent.length === 0 ? (
            <div className="grid place-items-center rounded-2xl border border-dashed border-base-300 py-10 text-center">
              <FaPassport className="mb-2 text-3xl text-base-content/25" />
              <p className="text-sm text-base-content/60">Ekhono kono form nai</p>
              <Link to="/migrams/new" className="btn btn-primary btn-sm mt-3">
                <FaPlus /> Prothom form ta banan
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
        <section className="rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Latest activity</h2>
            <Link to="/activity" className="btn btn-ghost btn-sm text-primary">
              <FaClockRotateLeft /> Activity log
            </Link>
          </div>
          <ul className="space-y-2 text-sm">
            {d.activity.map((a) => (
              <li key={a._id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{a.userName || '—'}</span>
                <span className="text-base-content/60">{a.action}</span>
                <span className="truncate">{a.label}</span>
                <span className="ml-auto text-xs text-base-content/45">{new Date(a.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
