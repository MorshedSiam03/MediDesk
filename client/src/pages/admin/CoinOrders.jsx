import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Gift, Coins, Clock, Wallet, TrendingUp, CircleCheck, CircleX, Ban, Search, Settings2, Copy, Check, Sparkles } from 'lucide-react';
import api, { errMsg } from '../../lib/api';
import { fmtDate, fmtClock } from '../../lib/format';
import { METHOD, SEND_TYPE, STATUS, taka, COIN_ORDERS_CHANGED } from '../../lib/coins';
import PayLogo from '../../components/admin/PayLogo';
import { PageHeader, StatCard, Pagination, AnimatedModal, Empty, Field } from '../../components/admin/ui';

const TABS = [
  ['pending', 'Pending'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
  ['cancelled', 'Cancelled'],
  ['all', 'All'],
];
const REASONS = ['টাকা পাওয়া যায়নি', 'TrxID মিলছে না', 'টাকার পরিমাণ কম', 'ভুল নম্বরে পাঠানো হয়েছে'];

const ago = (d) => {
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(d);
};

function CopyText({ text, mono }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title="Copy"
      className={`inline-flex items-center gap-1 rounded-md px-1 hover:bg-base-200 ${mono ? 'font-mono' : ''}`}
      onClick={() => navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1200)))}
    >
      {text} {done ? <Check className="size-3 text-success" /> : <Copy className="size-3 opacity-40" />}
    </button>
  );
}

function MethodTag({ m }) {
  return <PayLogo m={m} className="h-6" chip="inline-flex align-middle dark:rounded-md dark:bg-white dark:px-1.5 dark:py-0.5" />;
}

/** One order: who, how many, how they paid; Approve / Reject while it waits */
function OrderRow({ o, onApprove, onReject }) {
  const Icon = { pending: Clock, approved: CircleCheck, rejected: CircleX, cancelled: Ban }[o.status];
  return (
    <li className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-center gap-3 lg:w-64">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 font-display font-bold text-primary">{(o.userName || '?')[0].toUpperCase()}</span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{o.userName || 'Deleted user'}</p>
          <p className="truncate text-xs text-base-content/55">{o.userEmail}</p>
        </div>
      </div>
      <div className="flex items-center gap-4 lg:w-48">
        <div>
          <p className="flex items-center gap-1 font-display text-xl font-bold tabular-nums">
            <Coins className="size-4 text-amber-500" /> {o.coins}
            {o.bonus > 0 && <span className="text-sm font-semibold text-success">+{o.bonus}</span>}
          </p>
          <p className="text-sm font-semibold">
            {taka(o.amount)}
            {o.offer && <span className="ml-1 text-xs font-normal text-base-content/50">@ {taka(o.unitPrice)}</span>}
          </p>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <MethodTag m={o.method} />
          <span className="text-base-content/60">to {o.payTo}</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base-content/80">
          <span>
            From <CopyText text={o.senderNumber} mono />
          </span>
          <span>
            TrxID <CopyText text={o.trxId} mono />
          </span>
        </p>
        {o.note && <p className="text-xs text-base-content/60">Note: {o.note}</p>}
      </div>
      <div className="flex flex-col items-start gap-2 lg:w-56 lg:items-end">
        <span className="text-xs text-base-content/50" title={`${fmtDate(o.createdAt)} ${fmtClock(o.createdAt)}`}>
          {ago(o.createdAt)}
        </span>
        {o.status === 'pending' ? (
          <div className="flex gap-2">
            <button type="button" className="btn btn-error btn-outline btn-sm" onClick={() => onReject(o)}>
              <CircleX className="size-4" /> Reject
            </button>
            <button type="button" className="btn btn-success btn-sm text-white" onClick={() => onApprove(o)}>
              <CircleCheck className="size-4" /> Approve
            </button>
          </div>
        ) : (
          <div className="lg:text-right">
            <span className={`badge badge-soft badge-sm gap-1 ${STATUS[o.status].badge}`}>
              <Icon className="size-3" /> {o.status === 'approved' ? `${o.coinsGiven} coins added` : STATUS[o.status].short}
            </span>
            <p className="mt-1 text-xs text-base-content/50">
              {o.decidedByName && `by ${o.decidedByName} · `}
              {o.decidedAt && `${fmtDate(o.decidedAt)} ${fmtClock(o.decidedAt)}`}
            </p>
            {o.reason && <p className="text-xs text-error">{o.reason}</p>}
          </div>
        )}
      </div>
    </li>
  );
}

/** Approve: the coins (can be changed, e.g. a different amount came) */
function ApproveModal({ o, onClose, onDone }) {
  const [coins, setCoins] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => setCoins((o?.coins || 0) + (o?.bonus || 0)), [o]);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(`/coins/orders/${o._id}/approve`, { coins });
      toast.success(`${data.order.coinsGiven} coins added to ${o.userName} (now ${data.order.balanceAfter})`);
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AnimatedModal open={!!o} onClose={() => !busy && onClose()} title="Approve and add coins">
      {o && (
        <form onSubmit={go} className="space-y-4">
          <div className="rounded-2xl bg-base-200/60 p-4 text-sm">
            <p>
              Check that <b>{taka(o.amount)}</b> came to your <MethodTag m={o.method} /> <b>{o.payTo}</b>
            </p>
            <p className="mt-1">
              from <b className="font-mono">{o.senderNumber}</b> with TrxID <b className="font-mono">{o.trxId}</b>
            </p>
          </div>
          <Field label={`Coins to add to ${o.userName}`}>
            <input className="input w-full text-lg font-semibold" inputMode="numeric" value={coins || ''} onChange={(e) => setCoins(Number(e.target.value.replace(/\D/g, '').slice(0, 6)) || 0)} />
          </Field>
          {o.bonus > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-success">
              <Gift className="size-4" /> {o.coins} coins + {o.bonus} bonus = {o.coins + o.bonus}
            </p>
          )}
          {coins !== o.coins + (o.bonus || 0) && coins > 0 && <p className="text-xs text-warning">They ordered {o.coins + (o.bonus || 0)} coins; {coins} will be added.</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn-success text-white" disabled={busy || coins < 1}>
              {busy ? <span className="loading loading-spinner loading-sm" /> : <CircleCheck className="size-4" />} Add {coins} coins
            </button>
          </div>
        </form>
      )}
    </AnimatedModal>
  );
}

function RejectModal({ o, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setReason(''), [o]);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/coins/orders/${o._id}/reject`, { reason });
      toast.success('Order rejected — the user sees why');
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AnimatedModal open={!!o} onClose={() => !busy && onClose()} title="Reject this order">
      {o && (
        <form onSubmit={go} className="space-y-4">
          <p className="text-sm text-base-content/70">
            {o.userName} · {o.coins} coins · {taka(o.amount)} · TrxID <span className="font-mono">{o.trxId}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" className={`btn btn-xs ${reason === r ? 'btn-error' : 'btn-outline border-base-300'}`} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
          <Field label="Why (the user sees this)">
            <input className="input w-full" required maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn-error" disabled={busy || !reason.trim()}>
              {busy ? <span className="loading loading-spinner loading-sm" /> : <CircleX className="size-4" />} Reject
            </button>
          </div>
        </form>
      )}
    </AnimatedModal>
  );
}

/** Price, offer, packages and payment numbers */
function SettingsModal({ open, onClose }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    api.get('/coins/settings').then(
      ({ data }) => {
        const a = data.admin;
        setF({
          ...a,
          packagesText: (a.packages || []).join(', '),
          offerEnds: a.offerEnds ? new Date(new Date(a.offerEnds).getTime() + 6 * 3600e3).toISOString().slice(0, 16) : '',
        });
      },
      (e) => toast.error(errMsg(e))
    );
  }, [open]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setM = (key, k, v) => setF((x) => ({ ...x, methods: x.methods.map((m) => (m.key === key ? { ...m, [k]: v } : m)) }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put('/coins/settings', {
        ...f,
        packages: f.packagesText.split(/[,\s]+/).map(Number).filter(Boolean),
        // typed in Bangladesh time
        offerEnds: f.offerEnds ? new Date(`${f.offerEnds}:00+06:00`).toISOString() : null,
      });
      toast.success('Coin price saved');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const off = f && f.offerOn && Number(f.offerPrice) < Number(f.regularPrice) ? Math.round((1 - f.offerPrice / f.regularPrice) * 100) : 0;
  return (
    <AnimatedModal open={open} onClose={() => !busy && onClose()} title="Coin price and payment" wide>
      {!f ? (
        <div className="h-60 animate-pulse rounded-2xl bg-base-200" />
      ) : (
        <form onSubmit={save} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Regular price (৳ per coin)">
              <input className="input w-full" type="number" min="1" step="0.5" required value={f.regularPrice} onChange={set('regularPrice')} />
            </Field>
            <Field label="Least coins in one order">
              <input className="input w-full" type="number" min="1" required value={f.minCoins} onChange={set('minCoins')} />
            </Field>
            <Field label="Most coins in one order">
              <input className="input w-full" type="number" min="1" required value={f.maxCoins} onChange={set('maxCoins')} />
            </Field>
          </div>

          <div className={`rounded-2xl border p-4 ${f.offerOn ? 'border-amber-400/50 bg-amber-400/5' : 'border-base-300'}`}>
            <label className="flex cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" className="toggle toggle-warning" checked={f.offerOn} onChange={set('offerOn')} />
              <Sparkles className="size-4 text-amber-500" /> Offer price {off > 0 && <span className="badge badge-warning badge-sm">{off}% off</span>}
            </label>
            {f.offerOn && (
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <Field label="Offer price (৳ per coin)">
                  <input className="input w-full" type="number" min="1" step="0.5" required value={f.offerPrice} onChange={set('offerPrice')} />
                </Field>
                <Field label="Offer name">
                  <input className="input w-full" maxLength={40} value={f.offerLabel} onChange={set('offerLabel')} placeholder="Special offer" />
                </Field>
                <Field label="Ends (optional)">
                  <input className="input w-full" type="datetime-local" value={f.offerEnds} onChange={set('offerEnds')} />
                </Field>
              </div>
            )}
          </div>

          <div className={`rounded-2xl border p-4 ${f.bonusOn ? 'border-success/50 bg-success/5' : 'border-base-300'}`}>
            <label className="flex cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" className="toggle toggle-success" checked={f.bonusOn} onChange={set('bonusOn')} />
              <Gift className="size-4 text-success" /> Bonus coins for big orders
            </label>
            {f.bonusOn && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="When paying at least (৳)">
                  <input className="input w-full" type="number" min="1" step="1" required value={f.bonusMin} onChange={set('bonusMin')} />
                </Field>
                <Field label="Extra coins (%)">
                  <input className="input w-full" type="number" min="1" max="100" step="1" required value={f.bonusPercent} onChange={set('bonusPercent')} />
                </Field>
              </div>
            )}
          </div>

          <Field label="Packages (coins, separated by commas)">
            <input className="input w-full" value={f.packagesText} onChange={set('packagesText')} placeholder="20, 50, 100, 200, 500" />
          </Field>

          <div>
            <p className="mb-2 text-sm font-medium text-base-content/70">Payment numbers (turn on the ones users can pay to)</p>
            <div className="space-y-2">
              {f.methods.map((m) => (
                <div key={m.key} className="grid grid-cols-[auto_5.5rem_1fr] items-center gap-2 rounded-xl border border-base-300 p-2 sm:grid-cols-[auto_6rem_1fr_10rem]">
                  <input type="checkbox" className="toggle toggle-sm toggle-success" checked={m.on} onChange={(e) => setM(m.key, 'on', e.target.checked)} aria-label={`${METHOD[m.key].label} on`} />
                  <PayLogo m={m.key} className="h-7 max-w-20" chip="grid h-9 place-items-center dark:rounded-lg dark:bg-white dark:px-1" />
                  <input className="input input-sm w-full font-mono" inputMode="tel" placeholder="01XXXXXXXXX" value={m.number} onChange={(e) => setM(m.key, 'number', e.target.value.replace(/\D/g, '').slice(0, 11))} />
                  <select className="select select-sm col-span-3 w-full sm:col-span-1" value={m.type} onChange={(e) => setM(m.key, 'type', e.target.value)} aria-label="How to send">
                    {Object.entries(SEND_TYPE).map(([k, t]) => (
                      <option key={k} value={k}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <Field label="Note for buyers (optional)">
            <input className="input w-full" maxLength={300} value={f.note} onChange={set('note')} placeholder="e.g. Orders are checked from 9 AM to 10 PM" />
          </Field>

          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={busy}>
              {busy && <span className="loading loading-spinner loading-sm" />} Save
            </button>
          </div>
        </form>
      )}
    </AnimatedModal>
  );
}

/** Admin: coin orders — check each payment, then approve (coins are added) or reject */
export default function CoinOrders() {
  const [tab, setTab] = useState('pending');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [approve, setApprove] = useState(null);
  const [reject, setReject] = useState(null);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => (setSearch(q.trim()), setPage(1)), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(
    () =>
      api.get('/coins/orders', { params: { status: tab, q: search || undefined, page } }).then(
        (r) => setData(r.data),
        (e) => toast.error(errMsg(e))
      ),
    [tab, search, page]
  );
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    return () => clearInterval(t);
  }, [load]);
  const done = () => {
    setApprove(null);
    setReject(null);
    load();
    window.dispatchEvent(new Event(COIN_ORDERS_CHANGED)); // the menu's badge
  };

  const c = data?.counts;
  return (
    <div className="space-y-5">
      <PageHeader title="Coin orders" sub="Check each payment in your bKash / Nagad / Rocket / Upay, then approve it">
        <button type="button" className="btn btn-outline border-base-300" onClick={() => setSettings(true)}>
          <Settings2 className="size-4" /> Price & payment
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Clock} tone="warning" label="Waiting" value={c ? c.pending : '…'} sub={data ? `${taka(data.pendingAmount)} to check` : ''} />
        <StatCard icon={Coins} tone="accent" label="Coins sold this month" value={data ? data.month.coins : '…'} sub={data ? `${data.month.orders} orders` : ''} />
        <StatCard icon={Wallet} tone="success" label="Income this month" value={data ? taka(data.month.amount) : '…'} />
        <StatCard icon={TrendingUp} tone="primary" label="Approved (all time)" value={c ? c.approved : '…'} sub={c ? `${c.rejected} rejected · ${c.cancelled} cancelled` : ''} />
      </div>

      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="flex flex-col gap-3 border-b border-base-300 p-3 sm:flex-row sm:items-center sm:p-4">
          <div role="tablist" className="tabs tabs-box tabs-sm w-full overflow-x-auto sm:w-auto">
            {TABS.map(([k, label]) => (
              <button key={k} role="tab" type="button" className={`tab gap-1.5 whitespace-nowrap ${tab === k ? 'tab-active' : ''}`} onClick={() => (setTab(k), setPage(1))}>
                {label}
                {c && k !== 'all' && c[k] > 0 && <span className={`badge badge-xs ${k === 'pending' ? 'badge-warning' : 'badge-ghost'}`}>{c[k]}</span>}
              </button>
            ))}
          </div>
          <label className="input w-full sm:ml-auto sm:max-w-xs">
            <Search className="size-4 opacity-50" />
            <input type="search" placeholder="Name, TrxID or number" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {!data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-base-200" />
            ))}
          </div>
        ) : !data.items.length ? (
          <Empty text={tab === 'pending' ? 'No order is waiting — all done' : 'No orders here'} />
        ) : (
          <ul className="divide-y divide-base-300">
            {data.items.map((o) => (
              <OrderRow key={o._id} o={o} onApprove={setApprove} onReject={setReject} />
            ))}
          </ul>
        )}
      </div>
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}

      <ApproveModal o={approve} onClose={() => setApprove(null)} onDone={done} />
      <RejectModal o={reject} onClose={() => setReject(null)} onDone={done} />
      <SettingsModal open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}
