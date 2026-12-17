import { useEffect, useState } from 'react';
import { FaMagnifyingGlass } from 'react-icons/fa6';
import api from '../../lib/api';
import { PageHeader, Empty, Pagination } from '../../components/admin/ui';
import { ListSkeleton, LoadError } from '../../components/Skeleton';

const ACTION = {
  'auth.login': ['Logged in', 'badge-ghost'],
  'auth.login_failed': ['Wrong password', 'badge-error'],
  'auth.password_change': ['Changed password', 'badge-warning'],
  'migrams.create': ['New form', 'badge-success'],
  'migrams.update': ['Edited form', 'badge-info'],
  'migrams.delete': ['Deleted form', 'badge-error'],
  'report.create': ['New report', 'badge-success'],
  'report.update': ['Edited report', 'badge-info'],
  'report.delete': ['Deleted report', 'badge-error'],
  'report.settings': ['Report settings', 'badge-warning'],
  'user.create': ['Added user', 'badge-primary'],
  'user.update': ['Changed user', 'badge-primary'],
  'user.credits': ['Credits', 'badge-success'],
  'auth.wafid': ['Wafid settings', 'badge-info'],
  'auth.agency': ['Agency changed', 'badge-info'],
  'user.delete': ['Deleted user', 'badge-error'],
};

export default function Activity() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    api
      .get('/activity', { params: { q, page } })
      .then((r) => setData(r.data))
      .catch(setError);
  };
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page]);

  return (
    <div>
      <PageHeader title="Activity log" sub="Who did what, and when" />
      <label className="input mb-4 w-full sm:max-w-sm">
        <FaMagnifyingGlass className="opacity-40" />
        <input
          type="search"
          placeholder="Name, passport, user..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </label>
      {error ? (
        <LoadError error={error} onRetry={load} />
      ) : !data ? (
        <ListSkeleton rows={8} />
      ) : data.items.length === 0 ? (
        <Empty text="Nothing found" />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-base-300/80 bg-base-100 shadow-sm">
          <ul className="divide-y divide-base-200">
            {data.items.map((a) => {
              const [label, tone] = ACTION[a.action] || [a.action, 'badge-ghost'];
              return (
                <li key={a._id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <span className="w-40 shrink-0 text-xs text-base-content/50">
                    {new Date(a.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                  <span className={`badge badge-soft badge-sm shrink-0 ${tone}`}>{label}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">
                      <b>{a.userName || '—'}</b> {a.label && <span className="text-base-content/70">· {a.label}</span>}
                    </p>
                    {a.details && <p className="truncate text-xs text-base-content/50">{a.details}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
    </div>
  );
}
