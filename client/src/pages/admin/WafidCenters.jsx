import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaHospital, FaCircleCheck, FaListUl, FaMagnifyingGlass } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, Empty } from '../../components/admin/ui';
import DateRange, { useDateRange, rangeText } from '../../components/admin/DateRange';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function Tile({ icon: Icon, label, value, sub, tone = 'text-primary bg-primary/10' }) {
  return (
    <div className="flex items-center gap-3 rounded-box border border-base-300 bg-base-100 p-4">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-base-content/60">{label}</p>
        <p className="font-display text-2xl font-bold tabular-nums leading-tight">{value}</p>
        {sub && <p className="truncate text-xs text-base-content/50">{sub}</p>}
      </div>
    </div>
  );
}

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
    <li className="group grid gap-1.5 px-4 py-3 hover:bg-base-200/50 sm:grid-cols-[minmax(0,16rem)_1fr_auto] sm:items-center sm:gap-4">
      <p className={`flex min-w-0 items-center gap-2 text-sm font-medium ${c.center ? '' : 'italic text-base-content/50'}`} title={name}>
        <FaHospital className="size-3.5 shrink-0 text-primary/70" />
        <span className="truncate">{name}</span>
      </p>
      <div className="tooltip tooltip-top w-full before:whitespace-pre-line" data-tip={`${name}\n${c.total} bookings · ${c.complete} complete (${done}%) · ${rest} not complete${c.last ? `\nLast: ${fmtDate(c.last)}` : ''}`}>
        <div className="flex h-3 items-stretch gap-[2px]" style={{ width: `${width}%` }} role="img" aria-label={`${c.total} bookings, ${c.complete} complete`}>
          {c.complete > 0 && <span className="rounded-l-[4px] bg-primary last:rounded-r-[4px]" style={{ flexGrow: c.complete }} />}
          {rest > 0 && <span className="rounded-r-[4px] bg-primary/25 first:rounded-l-[4px]" style={{ flexGrow: rest }} />}
        </div>
      </div>
      <p className="whitespace-nowrap text-sm tabular-nums text-base-content/70">
        <b className="text-base-content">{c.total}</b> · {c.complete} complete <span className="text-base-content/50">({done}%)</span>
      </p>
    </li>
  );
}

/** Wafid bookings by medical center: how many each got, and how many of them are Complete (paid) */
export default function WafidCenters() {
  const { user } = useAuth();
  const admin = user?.role === 'admin';
  const [range, setRange] = useDateRange('month');
  const [who, setWho] = useState('');
  const [users, setUsers] = useState([]);
  const [find, setFind] = useState('');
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
      .then((r) => alive && setData(r.data))
      .catch((e) => alive && (toast.error(errMsg(e)), setData({ centers: [], total: 0, complete: 0 })));
    return () => {
      alive = false;
    };
  }, [range.from, range.to, who]);

  const named = data?.centers.filter((c) => c.center) || [];
  const unread = data?.centers.find((c) => !c.center);
  const shown = (data?.centers || []).filter((c) => !find.trim() || (c.center || 'not read').toLowerCase().includes(find.trim().toLowerCase()));
  const max = Math.max(0, ...(data?.centers || []).map((c) => c.total));

  return (
    <div>
      <PageHeader title="Center report" sub="Which medical centers Wafid gave the bookings, and how many were paid">
        <Link to="/wafid/bookings" className="btn btn-outline border-base-300">
          <FaListUl /> Booking list
        </Link>
      </PageHeader>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <DateRange value={range} onChange={setRange} />
        {admin && users.length > 0 && (
          <select className="select w-full sm:w-56" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Made by">
            <option value="">Everyone</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name || 'Deleted user'}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile icon={FaListUl} label="Bookings" value={data ? data.total : '…'} sub={rangeText(range)} />
        <Tile icon={FaCircleCheck} label="Complete (paid)" value={data ? data.complete : '…'} sub={data ? `${pct(data.complete, data.total)}% of the bookings` : ''} tone="text-success bg-success/10" />
        <Tile icon={FaHospital} label="Medical centers" value={data ? named.length : '…'} sub="that got a booking" />
        <Tile icon={FaMagnifyingGlass} label="Center not read yet" value={data ? unread?.total || 0 : '…'} sub="check them on the booking list" tone="text-base-content/60 bg-base-200" />
      </div>

      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="flex flex-col gap-2 border-b border-base-300 p-3 sm:flex-row sm:items-center sm:p-4">
          <label className="input w-full sm:max-w-xs">
            <FaMagnifyingGlass className="opacity-50" />
            <input type="search" placeholder="Find a center" value={find} onChange={(e) => setFind(e.target.value)} />
          </label>
          {/* What the bar's two parts mean */}
          <span className="flex items-center gap-4 text-xs text-base-content/70 sm:ml-auto">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px] bg-primary" /> Complete
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px] bg-primary/25" /> Not complete
            </span>
          </span>
        </div>
        {!data ? (
          <ul className="divide-y divide-base-300" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex items-center gap-4 px-4 py-4">
                <span className="h-4 w-48 rounded-md bg-base-300/70" />
                <span className="h-3 flex-1 rounded-md bg-base-300/50" style={{ maxWidth: `${90 - i * 12}%` }} />
              </li>
            ))}
          </ul>
        ) : !shown.length ? (
          <Empty text={find ? 'No center matches' : 'No bookings in these dates'} />
        ) : (
          <ul className="divide-y divide-base-300">
            {shown.map((c) => (
              <CenterRow key={c.center || '-'} c={c} max={max} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
