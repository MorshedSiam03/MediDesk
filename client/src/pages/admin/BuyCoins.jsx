import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Coins, Copy, Check, CircleCheckBig, Minus, Plus, Sparkles, Clock, CircleCheck, CircleX, Ban, ShieldCheck, Smartphone, Hash, Send, Timer, Info } from 'lucide-react';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../lib/roles';
import { fmtDate, fmtClock } from '../../lib/format';
import { METHOD, SEND_TYPE, STATUS, taka, COINS_CHANGED } from '../../lib/coins';
import { PageHeader } from '../../components/admin/ui';
import PayLogo from '../../components/admin/PayLogo';

/** Copy a value: ✓ for 1.5 s */
function CopyChip({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn btn-xs gap-1 ${done ? 'btn-success' : 'btn-ghost bg-base-100/70'}`}
      onClick={() =>
        navigator.clipboard.writeText(String(text)).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
      aria-label={`Copy ${label}`}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {done ? 'Copied' : 'Copy'}
    </button>
  );
}

/** Time left of the offer: "2d 4h", "3h 12m", "12m" */
function useLeft(end) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return undefined;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [end]);
  if (!end) return '';
  const ms = new Date(end).getTime() - now;
  if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5);
  const h = Math.floor((ms % 864e5) / 36e5);
  const m = Math.floor((ms % 36e5) / 6e4);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

const Step = ({ n, title, sub, children }) => (
  <section className="rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6">
    <div className="mb-4 flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-bold text-primary-content">{n}</span>
      <div>
        <h2 className="font-display text-lg font-bold leading-tight">{title}</h2>
        {sub && <p className="text-sm text-base-content/60">{sub}</p>}
      </div>
    </div>
    {children}
  </section>
);

function StatusBadge({ s }) {
  const Icon = { pending: Clock, approved: CircleCheck, rejected: CircleX, cancelled: Ban }[s];
  return (
    <span className={`badge badge-soft badge-sm gap-1 ${STATUS[s].badge}`}>
      <Icon className="size-3" /> {STATUS[s].short}
    </span>
  );
}

/** My orders: the newest first; a waiting one can be cancelled */
function MyOrders({ orders, onCancel }) {
  if (!orders?.length) return null;
  return (
    <section className="rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6">
      <h2 className="mb-3 font-display text-lg font-bold">My orders</h2>
      <ul className="divide-y divide-base-300/70">
        {orders.map((o) => (
          <li key={o._id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <PayLogo m={o.method} className="h-8 max-w-16" chip="grid w-16 place-items-center dark:rounded-lg dark:bg-white dark:py-1" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {o.status === 'approved' && o.coinsGiven !== o.coins ? `${o.coinsGiven} coins (ordered ${o.coins})` : `${o.coins} coins`}
                  <span className="font-normal text-base-content/60">· {taka(o.amount)}</span>
                  <StatusBadge s={o.status} />
                </p>
                <p className="truncate text-xs text-base-content/60">
                  {METHOD[o.method]?.label} · TrxID <span className="font-mono">{o.trxId}</span> · {fmtDate(o.createdAt)} {fmtClock(o.createdAt)}
                </p>
                {o.status === 'rejected' && o.reason && <p className="mt-0.5 text-xs font-medium text-error">Reason: {o.reason}</p>}
                {o.status === 'pending' && <p className="mt-0.5 text-xs text-warning">অ্যাডমিন পেমেন্ট মিলিয়ে দেখলেই কয়েন যোগ হবে</p>}
              </div>
            </div>
            {o.status === 'pending' && (
              <button type="button" className="btn btn-ghost btn-xs self-start text-error sm:self-center" onClick={() => onCancel(o)}>
                Cancel order
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Buy coins: choose how many, pay by bKash / Nagad / Rocket / Upay, give the TrxID; an admin adds them */
export default function BuyCoins() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [orders, setOrders] = useState(null);
  const [coins, setCoins] = useState(0);
  const [method, setMethod] = useState('');
  const [sender, setSender] = useState('');
  const [trx, setTrx] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const left = useLeft(s?.offer ? s.offerEnds : null);

  const loadOrders = () => api.get('/coins/orders/mine').then((r) => setOrders(r.data.orders), () => setOrders([]));
  useEffect(() => {
    api.get('/coins/settings').then(
      (r) => {
        const x = r.data.settings;
        setS(x);
        setCoins(x.packages[Math.min(1, x.packages.length - 1)] || x.minCoins);
        setMethod(x.methods[0]?.key || '');
      },
      (e) => toast.error(errMsg(e))
    );
    loadOrders();
    window.addEventListener(COINS_CHANGED, loadOrders);
    return () => window.removeEventListener(COINS_CHANGED, loadOrders);
  }, []);

  const total = useMemo(() => (s ? Math.round(coins * s.unitPrice * 100) / 100 : 0), [coins, s]);
  const full = s ? coins * s.regularPrice : 0;
  const pay = s?.methods.find((m) => m.key === method);
  const okCoins = s && Number.isInteger(coins) && coins >= s.minCoins && coins <= s.maxCoins;
  const okSender = /^01[3-9]\d{8}$/.test(sender);
  const okTrx = /^[A-Z0-9]{6,20}$/.test(trx);

  if (isAdmin(user)) return <Navigate to="/coin-orders" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!okCoins) return toast.error(`কমপক্ষে ${s.minCoins} এবং সর্বোচ্চ ${s.maxCoins} কয়েন`);
    if (!pay) return toast.error('কীভাবে টাকা পাঠিয়েছেন সেটি বাছাই করুন');
    if (!okSender) return toast.error('যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি ১১ সংখ্যায় লিখুন');
    if (!okTrx) return toast.error('Transaction ID (TrxID) সঠিকভাবে লিখুন');
    setBusy(true);
    try {
      await api.post('/coins/orders', { coins, method, senderNumber: sender, trxId: trx, note });
      toast.success('অর্ডার পাঠানো হয়েছে! অ্যাডমিন পেমেন্ট মিলিয়ে কয়েন যোগ করবেন।', { duration: 6000 });
      setTrx('');
      setNote('');
      window.dispatchEvent(new Event(COINS_CHANGED));
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (o) => {
    if (!window.confirm(`${o.coins} কয়েনের এই অর্ডারটি বাতিল করবেন?`)) return;
    try {
      await api.post(`/coins/orders/${o._id}/cancel`);
      toast.success('অর্ডার বাতিল হয়েছে');
      loadOrders();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  if (!s)
    return (
      <div className="space-y-4">
        <div className="h-40 animate-pulse rounded-3xl bg-base-200" />
        <div className="h-72 animate-pulse rounded-3xl bg-base-200" />
      </div>
    );

  const off = s.offer ? Math.round((1 - s.unitPrice / s.regularPrice) * 100) : 0;
  const balance = user?.credits || 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Buy coins" sub="Each new booking, form or report uses 1 coin" />

      {/* Balance and the price */}
      <section className="hero-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-lg md:p-8">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-16 place-items-center rounded-2xl bg-amber-400/25 ring-1 ring-amber-200/40">
              <Coins className="size-8 text-amber-200" />
            </span>
            <div>
              <p className="text-sm text-white/70">Your coins</p>
              <p className="font-display text-4xl font-bold tabular-nums">{balance}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/15 md:text-right">
            {s.offer ? (
              <>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-200 md:justify-end">
                  <Sparkles className="size-4" /> {s.offerLabel || 'Special offer'} · {off}% off
                </p>
                <p className="mt-1 font-display text-3xl font-bold">
                  {taka(s.unitPrice)}
                  <span className="text-base font-medium text-white/70"> / coin</span>
                  <span className="ml-2 text-lg font-medium text-white/50 line-through">{taka(s.regularPrice)}</span>
                </p>
                {left && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-white/70 md:justify-end">
                    <Timer className="size-3.5" /> Offer ends in {left}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-white/70">Price</p>
                <p className="font-display text-3xl font-bold">
                  {taka(s.unitPrice)}
                  <span className="text-base font-medium text-white/70"> / coin</span>
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {!s.methods.length ? (
        <div className="rounded-3xl border border-warning/40 bg-warning/10 p-6 text-center">
          <Info className="mx-auto size-8 text-warning" />
          <p className="mt-2 font-semibold">অ্যাডমিন এখনো পেমেন্ট নম্বর দেননি</p>
          <p className="text-sm text-base-content/70">কয়েনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।</p>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-6">
            <Step n="1" title="How many coins?" sub={`${s.minCoins} to ${s.maxCoins} coins`}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {s.packages.map((n, i) => {
                  const on = coins === n;
                  const best = i === s.packages.length - 2 || (s.packages.length < 3 && i === s.packages.length - 1);
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCoins(n)}
                      aria-pressed={on}
                      className={`press relative rounded-2xl border-2 p-4 text-left transition ${on ? 'border-primary bg-primary/5 shadow-md shadow-primary/10' : 'border-base-300 hover:border-primary/40'}`}
                    >
                      {best && <span className="badge badge-primary badge-xs absolute -top-2 right-3">Popular</span>}
                      <span className="flex items-center gap-1.5 font-display text-2xl font-bold tabular-nums">
                        <Coins className={`size-5 ${on ? 'text-primary' : 'text-amber-500'}`} /> {n}
                      </span>
                      <span className="mt-1 block font-semibold">{taka(n * s.unitPrice)}</span>
                      {s.offer && (
                        <span className="block text-xs text-base-content/50">
                          <s>{taka(n * s.regularPrice)}</s> <span className="font-medium text-success">save {taka(n * (s.regularPrice - s.unitPrice))}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="text-sm text-base-content/70">Or type:</span>
                <div className="join">
                  <button type="button" className="btn join-item btn-square" onClick={() => setCoins((c) => Math.max(s.minCoins, (Number(c) || 0) - 10))} aria-label="10 fewer">
                    <Minus className="size-4" />
                  </button>
                  <input
                    className="input join-item w-28 text-center font-semibold tabular-nums"
                    inputMode="numeric"
                    value={coins || ''}
                    onChange={(e) => setCoins(Number(e.target.value.replace(/\D/g, '').slice(0, 6)) || 0)}
                    aria-label="Coins"
                  />
                  <button type="button" className="btn join-item btn-square" onClick={() => setCoins((c) => Math.min(s.maxCoins, (Number(c) || 0) + 10))} aria-label="10 more">
                    <Plus className="size-4" />
                  </button>
                </div>
                {!okCoins && coins > 0 && <span className="text-xs text-error">{s.minCoins}–{s.maxCoins} coins</span>}
              </div>
            </Step>

            <Step n="2" title="Send the money" sub="Choose how you pay, then send the exact amount">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {s.methods.map((m) => {
                  const on = method === m.key;
                  const c = METHOD[m.key].color;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMethod(m.key)}
                      aria-pressed={on}
                      aria-label={METHOD[m.key].label}
                      className={`press relative flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 bg-white px-3 transition ${on ? 'shadow-lg' : 'border-base-300 hover:border-base-content/20 hover:shadow-sm'}`}
                      style={on ? { borderColor: c, boxShadow: `0 8px 24px -10px ${c}88, 0 0 0 4px ${c}1f` } : undefined}
                    >
                      {on && <CircleCheckBig className="absolute right-2 top-2 size-5" style={{ color: c }} />}
                      <img src={METHOD[m.key].logo} alt="" className="h-10 w-auto max-w-[85%] object-contain" draggable="false" />
                      <span className="text-[11px] font-semibold text-slate-500">{SEND_TYPE[m.type].label}</span>
                    </button>
                  );
                })}
              </div>
              {pay && (
                <div className="mt-4 overflow-hidden rounded-2xl border-2" style={{ borderColor: `${METHOD[pay.key].color}55` }}>
                  <div className="flex items-center justify-between gap-3 bg-white px-4 py-2.5 text-sm font-semibold" style={{ color: METHOD[pay.key].color, backgroundImage: `linear-gradient(90deg, ${METHOD[pay.key].color}14, ${METHOD[pay.key].color}05)`, borderBottom: `1px solid ${METHOD[pay.key].color}33` }}>
                    <span className="flex items-center gap-3">
                      <PayLogo m={pay.key} className="h-8" chip="" />
                      {SEND_TYPE[pay.type].label}
                    </span>
                    <span className="opacity-90">{pay.type === 'personal' ? 'Personal' : pay.type === 'agent' ? 'Agent' : 'Merchant'}</span>
                  </div>
                  <div className="grid gap-3 p-4 sm:grid-cols-2">
                    <div className="rounded-xl bg-base-200/60 p-3">
                      <p className="text-xs text-base-content/60">Send to this number</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-xl font-bold tracking-wide">{pay.number}</span>
                        <CopyChip text={pay.number} label="number" />
                      </div>
                    </div>
                    <div className="rounded-xl bg-base-200/60 p-3">
                      <p className="text-xs text-base-content/60">Amount to send</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-bold">{taka(total)}</span>
                        <CopyChip text={total} label="amount" />
                      </div>
                    </div>
                  </div>
                  <ol className="space-y-1.5 border-t border-base-300/70 px-4 py-3 text-sm text-base-content/80">
                    <li>
                      ১. {METHOD[pay.key].label} অ্যাপ খুলে <b>{SEND_TYPE[pay.type].bn}</b> চাপুন
                    </li>
                    <li>
                      ২. নম্বর <b className="font-mono">{pay.number}</b> এবং টাকা <b>{taka(total)}</b> দিন
                    </li>
                    <li>৩. পাঠানো হলে মেসেজে পাওয়া <b>Transaction ID (TrxID)</b> নিচে লিখুন</li>
                  </ol>
                </div>
              )}
              {s.note && <p className="mt-3 flex items-start gap-2 text-sm text-base-content/70"><Info className="mt-0.5 size-4 shrink-0 text-info" /> {s.note}</p>}
            </Step>

            <Step n="3" title="Payment details" sub="So the admin can find your payment">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-base-content/70">The number you sent from</span>
                  <label className={`input w-full ${sender && !okSender ? 'input-error' : ''}`}>
                    <Smartphone className="size-4 opacity-50" />
                    <input inputMode="tel" placeholder="01XXXXXXXXX" value={sender} onChange={(e) => setSender(e.target.value.replace(/\D/g, '').slice(0, 11))} required />
                  </label>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-base-content/70">Transaction ID (TrxID)</span>
                  <label className={`input w-full ${trx && !okTrx ? 'input-error' : ''}`}>
                    <Hash className="size-4 opacity-50" />
                    <input className="font-mono uppercase" placeholder="e.g. 9KD7XH2LQP" value={trx} onChange={(e) => setTrx(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 20))} required />
                  </label>
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-sm font-medium text-base-content/70">Note for the admin (optional)</span>
                  <input className="input w-full" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the admin should know" />
                </label>
              </div>
            </Step>
          </div>

          {/* The order, beside the steps on a computer, after them on a phone */}
          <aside className="rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-lg font-bold">Your order</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-base-content/60">Coins</dt>
                <dd className="font-semibold tabular-nums">{coins || 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-base-content/60">Price per coin</dt>
                <dd className="tabular-nums">
                  {s.offer && <s className="mr-1.5 text-base-content/40">{taka(s.regularPrice)}</s>}
                  {taka(s.unitPrice)}
                </dd>
              </div>
              {s.offer && (
                <div className="flex justify-between text-success">
                  <dt>You save</dt>
                  <dd className="font-semibold tabular-nums">{taka(full - total)}</dd>
                </div>
              )}
              <div className="flex items-end justify-between border-t border-dashed border-base-300 pt-3">
                <dt className="font-semibold">To pay</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{taka(total)}</dd>
              </div>
              <div className="flex justify-between text-xs text-base-content/60">
                <dt>Coins after approval</dt>
                <dd className="tabular-nums">
                  {balance} → <b className="text-base-content">{balance + (okCoins ? coins : 0)}</b>
                </dd>
              </div>
            </dl>
            <button className="btn btn-primary btn-lg mt-5 w-full" disabled={busy || !okCoins || !pay}>
              {busy ? <span className="loading loading-spinner" /> : <Send className="size-5" />} Send order
            </button>
            <p className="mt-3 flex items-start gap-2 text-xs text-base-content/60">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" /> অ্যাডমিন আপনার পেমেন্ট মিলিয়ে দেখে কয়েন যোগ করবেন। যোগ হলে এখানেই জানিয়ে দেওয়া হবে।
            </p>
          </aside>
        </form>
      )}

      <MyOrders orders={orders} onCancel={cancel} />
    </div>
  );
}
