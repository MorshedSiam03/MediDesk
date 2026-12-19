import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { m, useReducedMotion } from 'framer-motion';
import {
  Activity as ActivityIcon,
  Building2,
  Camera,
  ClipboardList,
  Coins,
  Download,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  MonitorX,
  Plane,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Undo2,
  UserCog,
  Users as UsersIcon,
  X,
} from 'lucide-react';
import api, { errMsg } from '../../lib/api';
import { PageHeader, Pagination } from '../../components/admin/ui';
import { ListSkeleton, LoadError } from '../../components/Skeleton';
import { actionLabel } from '../../lib/activityLabels';
import { BD_TZ, bdToday, downloadCSV, fmtClock, toInputDate } from '../../lib/format';
import MeAvatar from '../../components/MeAvatar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// The kind chips (the server filters by the same keys: routes/activity.js)
const KINDS = [
  ['', 'All', ActivityIcon],
  ['alerts', 'Alerts', ShieldAlert],
  ['auth', 'Logins', LogIn],
  ['forms', 'MiGRAMS', ClipboardList],
  ['reports', 'Reports', FileText],
  ['wafid', 'Wafid', Plane],
  ['users', 'Users & coins', UsersIcon],
];

const RANGES = [
  ['', 'Any time'],
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['custom', 'Pick dates…'],
];

const daysAgo = (n) => toInputDate(new Date(Date.now() - n * 864e5));
const rangeDates = (range, from, to) =>
  range === 'today' ? [bdToday(), bdToday()] : range === '7d' ? [daysAgo(6), bdToday()] : range === '30d' ? [daysAgo(29), bdToday()] : range === 'custom' ? [from, to] : ['', ''];

// Wrong passwords, blocked logins, devices logged out, deletions, logins from a new IP
const ALERT_ACTIONS = new Set(['auth.login_failed', 'auth.login_blocked', 'auth.logout_all', 'auth.logout_device', 'auth.password_change']);
const isAlert = (a) => ALERT_ACTIONS.has(a.action) || a.action.endsWith('.delete') || /^New IP/.test(a.details || '');

/** [icon, tile colour] for an action */
function look(action) {
  const verb = action.split('.').pop();
  const tone = verb === 'create' || verb === 'link' || action === 'auth.login' || action === 'wafid.refund' ? 'ok' : verb === 'delete' || /failed|blocked/.test(verb) ? 'bad' : /logout_all|logout_device|password/.test(verb) ? 'warn' : 'info';
  const TONE = {
    ok: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    bad: 'bg-red-500/12 text-red-600 dark:text-red-400',
    warn: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    info: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
  };
  let Icon = ActivityIcon;
  if (/failed|blocked/.test(action)) Icon = ShieldAlert;
  else if (action === 'auth.login') Icon = LogIn;
  else if (action === 'auth.logout') Icon = LogOut;
  else if (/logout_all|logout_device/.test(action)) Icon = MonitorX;
  else if (action === 'auth.password_change') Icon = KeyRound;
  else if (action === 'auth.avatar') Icon = Camera;
  else if (action === 'auth.agency') Icon = Building2;
  else if (action === 'auth.wafid' || action === 'report.settings') Icon = Settings2;
  else if (action.startsWith('migrams.')) Icon = ClipboardList;
  else if (action.startsWith('report.')) Icon = FileText;
  else if (action === 'wafid.refund') Icon = Undo2;
  else if (action.startsWith('wafid.')) Icon = Plane;
  else if (action === 'user.credits') Icon = Coins;
  else if (action.startsWith('user.')) Icon = UserCog;
  return [Icon, TONE[tone]];
}

const dayKey = (d) => toInputDate(d);
function dayTitle(key) {
  if (key === bdToday()) return 'Today';
  if (key === daysAgo(1)) return 'Yesterday';
  return new Date(`${key}T12:00:00+06:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: BD_TZ });
}
function ago(d) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 6 * 3600) return `${Math.floor(s / 3600)} h ago`;
  return fmtClock(d);
}
const fullTime = (d) => new Date(d).toLocaleString('en-GB', { timeZone: BD_TZ, dateStyle: 'full', timeStyle: 'medium' });

function Stat({ icon: Icon, label, value, note, tone = 'text-primary bg-primary/10', onClick, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`flex min-w-0 items-center gap-3 rounded-2xl border border-base-300 bg-card p-3 text-left shadow-sm transition-colors sm:p-4 ${onClick ? 'hover:border-primary/40' : 'cursor-default'} ${active ? 'border-primary ring-1 ring-primary/30' : ''}`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight font-medium text-muted-foreground">{label}</span>
        <span className="block font-display text-xl font-bold tabular-nums leading-tight">{value ?? '–'}</span>
        {note && <span className="block text-[11px] leading-tight font-medium text-red-600 dark:text-red-400">{note}</span>}
      </span>
    </button>
  );
}

function Row({ a, user, onUser, onSearch }) {
  const [open, setOpen] = useState(false);
  const [label, badge] = actionLabel(a.action);
  const [Icon, tone] = look(a.action);
  const alert = isAlert(a);
  const newIp = /^New IP/.test(a.details || '');
  const long = (a.details || '').length > 90;
  const [all, setAll] = useState(false);
  const times = a.more ? [a, ...a.more] : null;
  return (
    <li className={`relative flex gap-3 px-4 py-3 sm:px-5 ${alert ? 'bg-red-500/[0.04]' : ''}`}>
      {alert && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-red-500/70" aria-hidden />}
      <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {a.user ? (
            <button type="button" onClick={() => onUser(a.user)} className="inline-flex min-w-0 items-center gap-1.5 rounded-full text-sm font-semibold hover:text-primary" title={`Only ${a.userName}`}>
              <MeAvatar user={{ name: a.userName, avatar: user?.avatar }} className="size-5" fallbackClassName="text-[9px]" />
              <span className="truncate">{a.userName || '—'}</span>
            </button>
          ) : (
            <span className="text-sm font-semibold text-muted-foreground">{a.userName || 'Someone'}</span>
          )}
          <span className={`badge badge-soft badge-sm ${badge}`}>{label}</span>
          {newIp && <span className="badge badge-warning badge-sm">New IP</span>}
          {times && (
            <button type="button" onClick={() => setAll((v) => !v)} className="badge badge-outline badge-sm gap-1 font-semibold tabular-nums hover:border-primary hover:text-primary" aria-expanded={all} title="Show each time">
              ×{times.length}
            </button>
          )}
        </div>
        {a.label && <p className="mt-0.5 text-sm break-words text-base-content/80">{a.label}</p>}
        {a.details && !newIp && (
          <p className={`mt-0.5 text-xs break-words text-muted-foreground ${open ? '' : 'line-clamp-2'}`}>
            {a.details}
            {long && (
              <button type="button" onClick={() => setOpen((o) => !o)} className="ml-1 font-medium text-primary hover:underline">
                {open ? 'less' : 'more'}
              </button>
            )}
          </p>
        )}
        {times && all && (
          <p className="mt-1 flex flex-wrap gap-1">
            {times.map((t) => (
              <span key={t._id} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground" title={fullTime(t.createdAt)}>
                {fmtClock(t.createdAt)}
              </span>
            ))}
          </p>
        )}
        {/* Phone: time and IP under the text */}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground sm:hidden">
          <span title={fullTime(a.createdAt)}>{ago(a.createdAt)}</span>
          {a.ip && (
            <button type="button" className="font-mono hover:text-primary" onClick={() => onSearch(a.ip)}>
              {a.ip}
            </button>
          )}
        </p>
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-0.5 text-right text-xs text-muted-foreground sm:flex">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="tabular-nums" tabIndex={0}>
              {ago(a.createdAt)}
            </span>
          </TooltipTrigger>
          <TooltipContent>{fullTime(a.createdAt)}</TooltipContent>
        </Tooltip>
        {a.ip && (
          <button type="button" className="font-mono text-[11px] opacity-70 hover:text-primary hover:opacity-100" onClick={() => onSearch(a.ip)} title="Everything from this IP">
            {a.ip}
          </button>
        )}
      </div>
    </li>
  );
}

export default function Activity() {
  const reduce = useReducedMotion();
  // Filters live in the address, so a filtered view can be refreshed, bookmarked or sent
  const [sp, setSp] = useSearchParams();
  const kind = sp.get('kind') || '';
  const user = sp.get('user') || '';
  const range = sp.get('range') || '';
  const page = Math.max(Number(sp.get('page')) || 1, 1);
  const [from, to] = rangeDates(range, sp.get('from') || '', sp.get('to') || '');
  const [q, setQ] = useState(sp.get('q') || '');

  const set = useCallback(
    (patch) =>
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          for (const [k, v] of Object.entries({ page: '', ...patch })) v ? n.set(k, v) : n.delete(k);
          return n;
        },
        { replace: true }
      ),
    [setSp]
  );

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [at, setAt] = useState(null);
  const params = useMemo(() => ({ q: sp.get('q') || '', kind, user, from, to, page }), [sp, kind, user, from, to, page]);
  const seq = useRef(0);

  const load = useCallback(
    async (quiet = false) => {
      const my = ++seq.current;
      if (!quiet) setLoading(true);
      setError(null);
      try {
        const r = await api.get('/activity', { params });
        if (my !== seq.current) return;
        setData(r.data);
        setAt(new Date());
      } catch (e) {
        if (my === seq.current && !quiet) setError(e);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    },
    [params]
  );
  useEffect(() => {
    load();
  }, [load]);

  // Search: waits until typing stops
  useEffect(() => {
    if (q === (sp.get('q') || '')) return undefined;
    const t = setTimeout(() => set({ q: q.trim() }), 300);
    return () => clearTimeout(t);
  }, [q, sp, set]);

  // Live: the first page refreshes itself every 30 s while it is on screen
  useEffect(() => {
    if (page !== 1) return undefined;
    const t = setInterval(() => document.visibilityState === 'visible' && load(true), 30e3);
    return () => clearInterval(t);
  }, [page, load]);

  const usersById = useMemo(() => Object.fromEntries((data?.users || []).map((u) => [String(u._id), u])), [data]);
  const groups = useMemo(() => {
    const out = [];
    for (const a of data?.items || []) {
      const k = dayKey(a.createdAt);
      if (out.at(-1)?.key !== k) out.push({ key: k, items: [] });
      // The same person doing the same thing again and again (e.g. logging in) shows as one line "×6"
      const items = out.at(-1).items;
      const last = items.at(-1);
      if (last && String(last.user) === String(a.user) && last.action === a.action && last.label === a.label && last.details === a.details && last.ip === a.ip) {
        (last.more ||= []).push(a);
      } else items.push({ ...a });
    }
    return out;
  }, [data]);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await api.get('/activity', { params: { ...params, page: 1, limit: 2000 } });
      const rows = [['Time (Bangladesh)', 'User', 'Action', 'What', 'Details', 'IP']];
      for (const a of r.data.items) rows.push([new Date(a.createdAt).toLocaleString('en-GB', { timeZone: BD_TZ }), a.userName, actionLabel(a.action)[0], a.label, a.details, a.ip]);
      downloadCSV(`activity-${bdToday()}.csv`, rows);
      if (r.data.total > 2000) toast(`First 2000 of ${r.data.total} downloaded — narrow the filters for the rest`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setExporting(false);
    }
  };

  const s = data?.summary;
  const filtered = kind || user || range || sp.get('q');
  const userName = user && usersById[user]?.name;

  return (
    <div className="min-w-0">
      <PageHeader title="Activity log" sub="Who did what, and when — live, in Bangladesh time">
        <Button variant="outline" onClick={exportCsv} disabled={exporting || !data?.total}>
          {exporting ? <span className="loading loading-spinner loading-xs" /> : <Download />} CSV
        </Button>
      </PageHeader>

      {/* Today at a glance; Alerts and Logins open those lists */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={ActivityIcon} label="Actions today" value={s?.total} onClick={() => set({ kind: '', range: 'today' })} active={!kind && range === 'today'} />
        <Stat icon={UsersIcon} label="Active people" value={s?.people} tone="bg-violet-500/12 text-violet-600 dark:text-violet-300" />
        <Stat icon={ClipboardList} label="New forms & reports" value={s?.made} tone="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" />
        <Stat
          icon={ShieldAlert}
          label="Alerts today"
          note={s?.failed ? `${s.failed} wrong password${s.failed === 1 ? '' : 's'}` : ''}
          value={s?.alerts}
          tone={s?.alerts ? 'bg-red-500/12 text-red-600 dark:text-red-400' : 'bg-muted text-muted-foreground'}
          onClick={() => set({ kind: 'alerts', range: 'today' })}
          active={kind === 'alerts' && range === 'today'}
        />
      </div>

      <Card className="gap-0 overflow-clip rounded-3xl p-0 shadow-sm">
        {/* Filters */}
        <div className="grid min-w-0 gap-3 border-b p-3 sm:p-4">
          <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-center">
            <label className="input w-full md:max-w-sm">
              <Search className="size-4 opacity-40" />
              <input type="search" placeholder="Name, passport, IP…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <div className="grid min-w-0 grid-cols-2 gap-2 md:ml-auto md:flex">
              <select className="select w-full md:w-44" value={user} onChange={(e) => set({ user: e.target.value })} aria-label="User">
                <option value="">Everyone</option>
                {(data?.users || []).map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select className="select w-full md:w-40" value={range} onChange={(e) => set({ range: e.target.value, from: e.target.value === 'custom' ? from || daysAgo(6) : '', to: e.target.value === 'custom' ? to || bdToday() : '' })} aria-label="When">
                {RANGES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {range === 'custom' && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <input type="date" className="input w-full sm:w-44" value={from} max={to || bdToday()} onChange={(e) => set({ range: 'custom', from: e.target.value, to })} aria-label="From" />
              <input type="date" className="input w-full sm:w-44" value={to} min={from} max={bdToday()} onChange={(e) => set({ range: 'custom', from, to: e.target.value })} aria-label="To" />
            </div>
          )}
          {/* Kind chips: one line that scrolls sideways on a phone */}
          <div className="no-scrollbar -mx-3 flex min-w-0 gap-1.5 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]" role="radiogroup" aria-label="Kind">
            {KINDS.map(([k, label, Icon]) => {
              const on = kind === k;
              return (
                <button
                  key={k || 'all'}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set({ kind: k })}
                  className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap transition-colors ${on ? 'border-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
                >
                  {on && <m.span layoutId="activity-kind-pill" className="absolute inset-0 rounded-full bg-primary" transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} />}
                  <Icon className={`relative size-3.5 ${!on && k === 'alerts' && s?.alerts ? 'text-red-500' : ''}`} />
                  <span className="relative">{label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">{data ? `${data.total} ${data.total === 1 ? 'entry' : 'entries'}` : 'Loading…'}</span>
            {userName && (
              <button type="button" onClick={() => set({ user: '' })} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-medium text-foreground hover:bg-muted/70">
                {userName} <X className="size-3" />
              </button>
            )}
            {filtered && (
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setQ('');
                  setSp({}, { replace: true });
                }}
              >
                Clear filters
              </button>
            )}
            <span className="ml-auto inline-flex items-center gap-1.5">
              {page === 1 && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400" title="Refreshes itself every 30 seconds">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                  </span>
                  Live
                </span>
              )}
              {at && <span className="hidden sm:inline">· {fmtClock(at)}</span>}
              <Button variant="ghost" size="icon-sm" onClick={() => load()} aria-label="Refresh" title="Refresh">
                <RefreshCw className={loading ? 'animate-spin' : ''} />
              </Button>
            </span>
          </div>
        </div>

        {/* The list, by day */}
        {error ? (
          <div className="p-4">
            <LoadError error={error} onRetry={() => load()} />
          </div>
        ) : !data ? (
          <div className="p-4">
            <ListSkeleton rows={8} />
          </div>
        ) : data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center text-muted-foreground">
            <Search className="size-8 opacity-50" />
            <p>Nothing found{filtered ? ' with these filters' : ''}</p>
          </div>
        ) : (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            {groups.map((g) => (
              <section key={g.key}>
                <h3 className="sticky top-16 z-10 flex items-center justify-between border-b bg-base-200/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur sm:px-5">
                  <span>{dayTitle(g.key)}</span>
                  <span className="font-normal normal-case tabular-nums">{g.items.reduce((n, a) => n + 1 + (a.more?.length || 0), 0)}</span>
                </h3>
                <ul className="divide-y divide-base-200">
                  {g.items.map((a) => (
                    <Row
                      key={a._id}
                      a={a}
                      user={usersById[String(a.user)]}
                      onUser={(id) => set({ user: String(id) })}
                      onSearch={(v) => {
                        setQ(v);
                        set({ q: v });
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
      {data && <Pagination page={data.page} pages={data.pages} onChange={(p) => set({ page: p > 1 ? String(p) : '' })} />}
    </div>
  );
}
