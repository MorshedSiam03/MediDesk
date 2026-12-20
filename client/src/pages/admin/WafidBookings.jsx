import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { DURATION, EASE } from '../../lib/motion';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaMagnifyingGlass, FaCopy, FaCheck, FaArrowUpRightFromSquare, FaPlus, FaLink, FaHourglassHalf, FaLinkSlash, FaHospital, FaCircleCheck, FaRotateRight, FaClipboardList, FaPen, FaUserTag, FaTableColumns } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { fmtDate, fmtClock } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { cityName, travelName, canReadCenter, readCenterInBackground, FILL_LINK_EVENT } from '../../lib/wafid';
import { PageHeader, Empty, Pagination } from '../../components/admin/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../../components/ui/dropdown-menu';

// Wafid's payment link works for 10 minutes; not paid by then, it expires
const LINK_LIFE = 10 * 60 * 1000;
const leftOf = (b, now) => (b.linkedAt ? new Date(b.linkedAt).getTime() + LINK_LIFE - now : 0);
const mmss = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// Under this much time left the badge turns orange and pulses (a link lives 10 minutes, so: every live link)
// Time left: green above 5 minutes, yellow at 5 minutes or less, red at 2 minutes or less
const YELLOW_AT = 5 * 60 * 1000;
const RED_AT = 2 * 60 * 1000;
const TONE = {
  success: { badge: 'badge-success', bar: 'bg-success' },
  warning: { badge: 'badge-warning', bar: 'bg-warning' },
  error: { badge: 'badge-error', bar: 'bg-error' },
};

// Every state badge is this wide, so the buttons after it line up row under row
const BADGE_W = 'w-24 justify-center';

/** The link's time left, counting down: green, then yellow (5 min) and red (2 min), pulsing once it is not green */
function TimeLeft({ left }) {
  const pct = Math.max(0, Math.min(100, (left / LINK_LIFE) * 100));
  const tone = left <= RED_AT ? 'error' : left <= YELLOW_AT ? 'warning' : 'success';
  const hurry = tone !== 'success';
  return (
    <span className="inline-flex flex-col gap-1" title="Pay within 10 minutes of making the link, or it expires">
      <span className={`badge badge-soft badge-sm ${BADGE_W} gap-1.5 font-mono font-bold tabular-nums ${TONE[tone].badge} ${hurry ? 'animate-pulse' : ''}`}>
        <FaHourglassHalf className="size-3" /> {mmss(left)}
      </span>
      <span className="h-1 w-24 overflow-hidden rounded-full bg-base-300">
        {/* shrinks with the time (scaleX: no layout work every second) */}
        <span className={`block h-full origin-left rounded-full transition-transform duration-1000 ease-linear ${TONE[tone].bar}`} style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
    </span>
  );
}

/**
 * The link's state: time left while open; Expired once its 10 minutes are over; Complete when a check
 * (the row's reload button) found it paid (Wafid shows its slip). Checking while that runs.
 * The change fades (one badge out, the next in).
 */
function LinkTime({ left, status, checking }) {
  const state = checking ? 'checking' : status || 'live';
  return <StateBadge state={state} left={left} />;
}

/** A link's state as the list shows it: Complete (a check found it paid), else Expired after 10 minutes */
const stateOf = (b, left) => (b.linkStatus === 'complete' ? 'complete' : left > 0 ? '' : 'expired');

/** The row's reload button: opens the link (through the extension, in a minimized window) and checks it */
function CheckButton({ busy, off, onClick, className = 'btn btn-ghost btn-xs btn-square' }) {
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={off}
      title={canReadCenter() ? 'Check on Wafid: Complete if paid, Expired if not' : 'Install the MediDesk Wafid extension (1.6 or later) to check a link'}
      aria-label="Check on Wafid"
    >
      <FaRotateRight className={busy ? 'animate-spin motion-reduce:animate-none' : ''} />
    </button>
  );
}

function StateBadge({ state, left }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={state}
        className="inline-flex w-24 shrink-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: DURATION.slow, ease: EASE }}
      >
        {state === 'complete' ? <Complete /> : state === 'expired' ? <Expired /> : state === 'live' ? <TimeLeft left={left} /> : <Checking />}
      </motion.span>
    </AnimatePresence>
  );
}

/** Copy the link: the icon turns to ✓ with "Copied!" above it for 1.5 seconds */
function CopyButton({ text, label = 'Copy link', Icon = FaCopy, className = 'btn btn-ghost btn-xs' }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1500);
      },
      () => window.prompt(`${label}:`, text)
    );
  return (
    <span className={`tooltip tooltip-top ${done ? 'tooltip-open tooltip-success' : ''}`} data-tip={done ? 'Copied!' : label}>
      <button type="button" className={`${className} ${done ? 'text-success' : ''}`} onClick={copy} aria-label={done ? 'Copied' : label}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={done ? 'ok' : 'copy'}
            className="inline-flex"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: DURATION.fast, ease: EASE }}
          >
            {done ? <FaCheck /> : <Icon />}
          </motion.span>
        </AnimatePresence>
      </button>
    </span>
  );
}

/** The booking's details to paste (WhatsApp etc.): no Medical Center / Reference line when not known */
const detailsOf = (b) =>
  [
    `Applicant: ${nameOf(b)}`,
    `Passport: ${b.passportNumber}`,
    b.linkCenter && `Medical Center: ${b.linkCenter}`,
    `Payment Link: ${b.payLink}`,
    b.reference && `Reference: ${b.reference}`,
  ]
    .filter(Boolean)
    .join('\n');

/** Under the name: the reference (who sent the candidate), changed in place; "+ Reference" when there is none */
function RefLine({ b, onSave }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const v = val.replace(/\s+/g, ' ').trim();
    if (v === (b.reference || '')) return setEdit(false);
    setBusy(true);
    try {
      await onSave(v);
      setEdit(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  if (edit)
    return (
      <input
        autoFocus
        className="input input-xs mt-1 w-full max-w-[14rem]"
        value={val}
        maxLength={80}
        placeholder="Reference, e.g. Morshed"
        disabled={busy}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => (e.key === 'Enter' ? save() : e.key === 'Escape' && setEdit(false))}
        onBlur={save}
        aria-label="Reference"
      />
    );
  return (
    <button
      type="button"
      className={`group/ref mt-0.5 flex min-w-0 max-w-full items-center gap-1 text-xs ${b.reference ? 'text-base-content/70' : 'text-base-content/40 hover:text-primary'}`}
      onClick={() => (setVal(b.reference || ''), setEdit(true))}
      title={b.reference ? 'Change the reference' : 'Add who sent this candidate'}
    >
      <FaUserTag className="size-3 shrink-0" />
      <span className="truncate">{b.reference ? `Ref: ${b.reference}` : '+ Reference'}</span>
      {b.reference && <FaPen className="size-2.5 shrink-0 opacity-0 transition group-hover/ref:opacity-100" />}
    </button>
  );
}

// The columns the person can hide (Candidate always shows); the hidden ones are kept on this computer
const COLUMNS = [
  ['passport', 'Passport'],
  ['where', 'City / Country'],
  ['link', 'Pay link'],
  ['status', 'Status'],
  ['by', 'Made by', 'admin'],
  ['linked', 'Linked'],
];
const COLS_KEY = 'medidesk_wafid_hidden_columns';
function useColumns() {
  const [hidden, setHidden] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(COLS_KEY) || '[]'));
    } catch {
      return new Set();
    }
  });
  const toggle = (k) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      try {
        localStorage.setItem(COLS_KEY, JSON.stringify([...n]));
      } catch {
        /* ignore */
      }
      return n;
    });
  return [(k) => !hidden.has(k), toggle];
}

/** Next to the filters: "Columns", a list of checkboxes; ticked columns show (it stays open while ticking) */
function ColumnsMenu({ show, toggle, admin }) {
  const list = COLUMNS.filter(([, , only]) => !only || admin);
  const on = list.filter(([k]) => show(k)).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="btn btn-outline w-full justify-between border-base-300 font-normal sm:w-auto" aria-label="Choose columns">
          <span className="inline-flex items-center gap-2">
            <FaTableColumns className="opacity-60" /> Columns
          </span>
          <span className="text-xs text-base-content/50">
            {on + 1}/{list.length + 1}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Show columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="gap-2.5">
          <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked readOnly tabIndex={-1} /> Candidate
        </DropdownMenuItem>
        {list.map(([k, label]) => (
          <DropdownMenuItem key={k} className="gap-2.5" onSelect={(e) => (e.preventDefault(), toggle(k))}>
            <input type="checkbox" className="checkbox checkbox-xs checkbox-primary" checked={show(k)} readOnly tabIndex={-1} /> {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Loading: 8 rows shaped like the list, with a light sweeping across them */
function BookingSkeleton() {
  const bar = 'rounded-md bg-base-300/70';
  return (
    <ul className="divide-y divide-base-300" aria-busy="true" aria-label="Loading bookings">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="relative flex items-center gap-4 overflow-hidden p-3 xl:px-4">
          <span className={`size-10 shrink-0 ${bar} xl:hidden`} />
          <span className="min-w-0 flex-1 space-y-2 xl:flex xl:flex-none xl:basis-1/5 xl:flex-col">
            <span className={`block h-4 w-2/3 ${bar}`} />
            <span className={`block h-3 w-1/2 ${bar} xl:hidden`} />
          </span>
          <span className={`hidden h-4 w-24 ${bar} xl:block`} />
          <span className={`hidden h-4 w-28 ${bar} xl:block`} />
          <span className={`hidden h-4 w-40 ${bar} xl:block`} />
          <span className={`h-6 w-16 ${bar} xl:ml-auto`} />
          <span className="row-shimmer" style={{ animationDelay: `${i * 60}ms` }} />
        </li>
      ))}
    </ul>
  );
}

// Rows come in one after another (30 ms apart); after the 15th they all come at once.
// An expired row is a faded "shadow" (45%): when its time runs out it fades there slowly.
const rowIn = (i, gone) => ({
  initial: { opacity: 0, y: 6 },
  animate: { opacity: gone ? 0.45 : 1, y: 0, transition: { duration: DURATION.base, ease: EASE, delay: Math.min(i, 15) * 0.03, opacity: { duration: gone ? 0.7 : DURATION.base, ease: EASE, delay: Math.min(i, 15) * 0.03 } } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE } },
});

/** The cyan bar that slides in at the left of a row under the mouse */
const Accent = () => <span aria-hidden="true" className="pointer-events-none absolute inset-y-1.5 left-0 w-1 -translate-x-full rounded-r-full bg-cyan-400 opacity-0 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100" />;

/** Wafid showed this link's slip or its medical center */
function Complete() {
  return (
    <span className={`badge badge-success badge-soft badge-sm ${BADGE_W} gap-1 whitespace-nowrap`} title="Wafid shows this booking's slip and medical center">
      <FaCircleCheck className="size-3" /> Complete
    </span>
  );
}

/** Being opened to see what Wafid shows */
function Checking() {
  return (
    <span className={`badge badge-ghost badge-sm ${BADGE_W} gap-1 whitespace-nowrap`} title="Opening the link to see what Wafid shows">
      <span className="loading loading-spinner size-3" /> Checking
    </span>
  );
}

function Expired() {
  return (
    <span className={`badge badge-ghost badge-sm ${BADGE_W} gap-1 whitespace-nowrap`} title="Not paid within 10 minutes: Wafid no longer takes this link">
      <FaLinkSlash className="size-3" /> Expired
    </span>
  );
}

/** Where the booking is for: the city, and the country travelling to ("Barishal · UAE") */
function Where({ b }) {
  if (!b.linkCity && !b.linkTravel) return <span className="text-base-content/40">—</span>;
  const city = cityName(b.linkCountry, b.linkCity) || b.linkCity;
  const to = travelName(b.linkTravel) || b.linkTravel;
  return <>{[city, to].filter(Boolean).join(' · ')}</>;
}

/** A link still open: a green "Active" pill with a live dot */
function ActiveBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success" title="The pay link is open: it can be paid now">
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-70 motion-reduce:hidden" />
        <span className="relative inline-flex size-1.5 rounded-full bg-success" />
      </span>
      Active
    </span>
  );
}

/** The medical center Wafid gave the booking (under the name), or "reading" while the extension reads it */
function Center({ b, reading }) {
  if (b.linkCenter)
    return (
      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-medium text-primary" title={b.linkCenter}>
        <FaHospital className="size-3 shrink-0" /> <span className="truncate">{b.linkCenter}</span>
      </p>
    );
  if (reading)
    return (
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-base-content/50">
        <span className="loading loading-spinner loading-xs" /> Reading the medical center…
      </p>
    );
  return null;
}


const nameOf = (b) => [b.firstName, b.lastName].filter((x) => x && x !== '.').join(' ') || '—';
const when = (b) => b.linkedAt || b.updatedAt;


/** Wafid booking list: every booking with a pay link. Admin sees everyone's (and who made it), a user their own. */
export default function WafidBookings() {
  const { user } = useAuth();
  const admin = user?.role === 'admin';
  const [show, toggleCol] = useColumns();
  // ?q= opens the list already searched (from the top bar's search and the dashboard)
  const [sp] = useSearchParams();
  const urlQ = sp.get('q') || '';
  const [q, setQ] = useState(urlQ);
  const [search, setSearch] = useState(urlQ);
  useEffect(() => {
    if (!urlQ) return;
    setQ(urlQ);
    setSearch(urlQ);
  }, [urlQ]);
  const [who, setWho] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  // The time now, by the server's clock, every second (for the countdowns)
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);

  // Search 300ms after typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  // A pay link made through "Fill on Wafid" was saved: load the list again
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((t) => t + 1);
    window.addEventListener(FILL_LINK_EVENT, again);
    return () => window.removeEventListener(FILL_LINK_EVENT, again);
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .get('/wafid/bookings', { params: { q: search || undefined, user: who || undefined, page, limit: 20 } })
      .then((r) => {
        if (!alive) return;
        setData(r.data);
        if (r.data.now) {
          setSkew(r.data.now - Date.now());
          setNow(r.data.now);
        }
      })
      .catch((e) => alive && (toast.error(errMsg(e)), setData({ items: [], total: 0, pages: 1, users: [] })));
    return () => {
      alive = false;
    };
  }, [search, who, page, tick]);

  // Checking a link: the extension (1.6+) opens the pay link in a minimized window and reads it (nothing is
  // pressed or sent). Its slip → Complete (paid); past 10 minutes and Wafid says "This payment session has
  // expired" → Expired; still open and not paid → stays open. Saved on the server. One check at a time.
  //  - by itself (auto): while a link is in its 10 minutes and not Complete, about once a minute while this
  //    page is open; it stops once the link is Complete or its 10 minutes are over (then it is Expired)
  //  - the row's reload button: any time
  const [reading, setReading] = useState('');
  const [auto, setAuto] = useState(false); // the check running started by itself (no Checking badge, no notes)
  const lastCheck = useRef(new Map()); // pay link -> when it was last checked (auto checks)
  const check = async (b, { silent = false } = {}) => {
    if (reading) return;
    if (!canReadCenter()) return silent || toast.error('Install the MediDesk Wafid extension (1.6 or later) to check a link');
    const who = nameOf(b) !== '—' ? nameOf(b) : b.passportNumber;
    const past = leftOf(b, now) <= 0;
    lastCheck.current.set(b.payLink, Date.now());
    setAuto(silent);
    setReading(b._id);
    try {
      const job = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const r = await readCenterInBackground(b.payLink, job);
      const center = r.ok ? r.center || '' : '';
      const status = r.paid || (past && center) ? 'complete' : past && !r.ok && /has expired/i.test(r.msg || '') ? 'expired' : '';
      if ((center && center !== b.linkCenter) || status) {
        const saved = await api
          .put(`/wafid/bookings/${encodeURIComponent(b.passportNumber)}/center`, { link: b.payLink, center, status })
          .then(() => true, (e) => (silent || toast.error(errMsg(e)), false));
        if (!saved) return;
        const at = new Date().toISOString();
        setData((d) => d && { ...d, items: d.items.map((x) => (x._id === b._id ? { ...x, linkCenter: center || x.linkCenter, linkStatus: status || x.linkStatus, linkCheckedAt: status ? at : x.linkCheckedAt } : x)) });
      }
      if (status === 'complete') toast.success(`${who}: Complete${center ? ` · ${center}` : ''}`);
      else if (silent) return;
      else if (status === 'expired') toast(`${who}: Expired — Wafid says the payment session has expired`, { icon: '⌛' });
      else if (!past) toast(`${who}: not paid yet — the link is still open`, { icon: '⏳' });
      else toast.error(`${who}: ${r.msg || 'Wafid did not answer. Try again.'}`);
    } finally {
      setReading('');
      setAuto(false);
    }
  };

  // The auto check: the open link not Complete whose last check (or its making) is longest ago, once a minute
  const AUTO_EVERY = 60 * 1000;
  useEffect(() => {
    if (!data?.items?.length || reading || !canReadCenter()) return;
    const due = (b) => {
      if (!b.payLink || b.linkStatus === 'complete' || leftOf(b, now) <= 0) return 0;
      const since = Math.max(lastCheck.current.get(b.payLink) || 0, b.linkedAt ? new Date(b.linkedAt).getTime() : 0);
      return Date.now() - since >= AUTO_EVERY ? Date.now() - since : 0;
    };
    const next = data.items.filter(due).sort((a, z) => due(z) - due(a))[0];
    if (next) check(next, { silent: true });
  }, [data, now, reading]); // eslint-disable-line react-hooks/exhaustive-deps

  // The reference (who sent the candidate), changed from the list
  const saveRef = async (b, reference) => {
    const { data: r } = await api.put(`/wafid/bookings/${b._id}/reference`, { reference });
    setData((d) => d && { ...d, items: d.items.map((x) => (x._id === b._id ? { ...x, reference: r.reference } : x)) });
  };

  return (
    <div>
      <PageHeader
        title="Wafid booking list"
        sub={admin ? 'Every pay link made on Wafid, and who made it' : 'The pay links you made on Wafid'}
      >
        <Link to="/wafid" className="btn btn-primary">
          <FaPlus /> New booking
        </Link>
      </PageHeader>

      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="flex flex-col gap-2 border-b border-base-300 p-3 sm:flex-row sm:items-center sm:p-4">
          <label className="input w-full sm:max-w-sm">
            <FaMagnifyingGlass className="opacity-50" />
            <input type="search" placeholder="Name or passport" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {admin && data?.users?.length > 0 && (
            <select
              className="select w-full sm:w-56"
              value={who}
              onChange={(e) => {
                setWho(e.target.value);
                setPage(1);
              }}
              aria-label="Made by"
            >
              <option value="">Everyone</option>
              {data.users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name || 'Deleted user'} ({u.count})
                </option>
              ))}
            </select>
          )}
          <ColumnsMenu show={show} toggle={toggleCol} admin={admin} />
          {data && <span className="whitespace-nowrap text-sm text-base-content/60 sm:ml-auto">{data.total} booking{data.total === 1 ? '' : 's'}</span>}
        </div>

        {!data ? (
          <BookingSkeleton />
        ) : !data.items.length ? (
          <Empty text={search || who ? 'No booking matches' : 'No pay links yet — make one on “Wafid booking”'} />
        ) : (
          <>
            {/* Computer: table */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    {show('passport') && <th>Passport</th>}
                    {show('where') && <th>City / Country</th>}
                    {show('link') && <th>Pay link</th>}
                    {show('status') && <th>Status</th>}
                    {admin && show('by') && <th>Made by</th>}
                    {show('linked') && <th>Linked</th>}
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={true}>
                  {data.items.map((b, i) => {
                    const left = leftOf(b, now);
                    const status = stateOf(b, left);
                    const gone = status === 'expired';
                    const open = !status && left > 0;
                    return (
                    <motion.tr key={b._id} layout="position" {...rowIn(i, gone)} className={`group ${gone ? 'grayscale' : 'hover'}`}>
                      <td className="relative max-w-[18rem] font-medium">
                        <Accent />
                        <span className="flex items-center gap-2">
                          <span className="truncate">{nameOf(b)}</span>
                          {open && <ActiveBadge />}
                        </span>
                        <Center b={b} reading={reading === b._id && !auto} />
                        {!gone && <RefLine b={b} onSave={(v) => saveRef(b, v)} />}
                      </td>
                      {show('passport') && <td className="font-mono text-sm">{b.passportNumber}</td>}
                      {show('where') && (
                      <td className="whitespace-nowrap text-sm font-medium">
                        <Where b={b} />
                      </td>
                      )}
                      {show('link') && (
                      <td>
                        {gone ? (
                          <span className="block max-w-[8.5rem] truncate font-mono text-xs line-through 2xl:max-w-[18rem]" title="Expired">
                            {String(b.payLink || '').replace(/^https:\/\/(www\.)?/, '')}
                          </span>
                        ) : (
                        <div className="flex items-center gap-1.5">
                          <a href={b.payLink} target="_blank" rel="noopener noreferrer" className="link link-primary max-w-[8.5rem] truncate font-mono text-xs 2xl:max-w-[18rem]" title={b.payLink}>
                            {String(b.payLink || '').replace(/^https:\/\/(www\.)?/, '')}
                          </a>
                          <CopyButton text={b.payLink} />
                          <a href={b.payLink} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-xs" title="Open on Wafid" aria-label="Open on Wafid">
                            <FaArrowUpRightFromSquare />
                          </a>
                        </div>
                        )}
                      </td>
                      )}
                      {show('status') && (
                      <td>
                        <span className="flex items-center gap-1">
                          <LinkTime left={left} status={status} checking={reading === b._id && !auto} />
                          <CheckButton busy={reading === b._id} off={!!reading} onClick={() => check(b)} />
                          {!gone && <CopyButton text={detailsOf(b)} label="Copy details" Icon={FaClipboardList} />}
                        </span>
                      </td>
                      )}
                      {admin && show('by') && (
                        <td className="text-sm">
                          {b.createdBy?.name || 'Deleted user'}
                          {b.createdBy?.email && <div className="hidden text-xs text-base-content/50 2xl:block">{b.createdBy.email}</div>}
                        </td>
                      )}
                      {show('linked') && (
                      <td className="whitespace-nowrap text-sm text-base-content/70">
                        {fmtDate(when(b))}
                        <div className="text-xs text-base-content/50">{fmtClock(when(b))}</div>
                      </td>
                      )}
                    </motion.tr>
                    );
                  })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>

            {/* Phone: cards */}
            <ul className="divide-y divide-base-300 xl:hidden">
              <AnimatePresence initial={true}>
              {data.items.map((b, i) => {
                const left = leftOf(b, now);
                const status = stateOf(b, left);
                const gone = status === 'expired';
                const open = !status && left > 0;
                return (
                <motion.li key={b._id} layout="position" {...rowIn(i, gone)} className={`group relative flex items-center gap-3 p-3 ${gone ? 'grayscale' : ''}`}>
                  <Accent />
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FaLink />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">
                      <span className="truncate">{nameOf(b)}</span>
                      {open && <ActiveBadge />}
                    </p>
                    <Center b={b} reading={reading === b._id && !auto} />
                    {!gone && <RefLine b={b} onSave={(v) => saveRef(b, v)} />}
                    {(show('passport') || show('linked')) && (
                      <p className="truncate text-xs text-base-content/60">
                        {[show('passport') && b.passportNumber, show('linked') && fmtDate(when(b))].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {show('where') && (b.linkCity || b.linkTravel) && (
                      <p className="truncate text-xs text-base-content/60">
                        <Where b={b} />
                      </p>
                    )}
                    {admin && show('by') && <p className="truncate text-xs text-base-content/50">by {b.createdBy?.name || 'Deleted user'}</p>}
                    {/* The state and its check button, on their own line (the name keeps the width) */}
                    {show('status') && (
                    <div className="mt-1.5 flex items-center gap-1">
                      <LinkTime left={left} status={status} checking={reading === b._id && !auto} />
                      <CheckButton busy={reading === b._id} off={!!reading} onClick={() => check(b)} />
                      {!gone && <CopyButton text={detailsOf(b)} label="Copy details" Icon={FaClipboardList} />}
                    </div>
                    )}
                  </div>
                  {!gone && show('link') && (
                    <>
                      <CopyButton text={b.payLink} className="btn btn-ghost btn-sm" />
                      <a href={b.payLink} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm" aria-label="Open on Wafid">
                        <FaArrowUpRightFromSquare />
                      </a>
                    </>
                  )}
                </motion.li>
                );
              })}
              </AnimatePresence>
            </ul>
          </>
        )}
      </div>
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
    </div>
  );
}
