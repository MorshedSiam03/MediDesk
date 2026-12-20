import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Zap, Flame, ChevronDown, Coins, Copy, Check, CircleCheckBig, Minus, Plus, Sparkles, Gift, Clock, CircleCheck, CircleX, Ban, ShieldCheck, Smartphone, Hash, Send, Timer, Info } from 'lucide-react';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../lib/roles';
import { fmtDate, fmtClock } from '../../lib/format';
import { METHOD, SEND_TYPE, STATUS, taka, bonusOf, COINS_CHANGED } from '../../lib/coins';
import { PageHeader, AnimatedModal } from '../../components/admin/ui';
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
                  {o.status === 'approved' && o.coinsGiven !== o.coins + (o.bonus || 0) ? `${o.coinsGiven} coins (ordered ${o.coins})` : `${o.coins} coins`}
                  {o.bonus > 0 && <span className="badge badge-success badge-soft badge-sm gap-1"><Gift className="size-3" /> +{o.bonus} bonus</span>}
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
  const [open, setOpen] = useState(false);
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
  const bonus = okCoins ? bonusOf(s, coins) : 0;
  // "Popular": the first package that gets the bonus (or the one before the biggest when there is no bonus)
  const popular = useMemo(() => {
    if (!s) return -1;
    const i = s.packages.findIndex((n) => bonusOf(s, n) > 0);
    return i >= 0 ? i : s.packages.length < 3 ? s.packages.length - 1 : s.packages.length - 2;
  }, [s]);
  // Coins still to add for the bonus
  const toBonus = s?.bonus && !bonus ? Math.max(Math.ceil(s.bonus.min / s.unitPrice) - (coins || 0), 0) : 0;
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
      setOpen(false);
      window.dispatchEvent(new Event(COINS_CHANGED));
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const openForm = () => {
    if (!okCoins) return toast.error(`কমপক্ষে ${s.minCoins} এবং সর্বোচ্চ ${s.maxCoins} কয়েন`);
    if (!pay) return toast.error('কীভাবে টাকা পাঠিয়েছেন সেটি বাছাই করুন');
    setOpen(true);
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

      {/* Balance, the price and why to buy */}
      <section className="hero-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-lg md:p-8">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-56 rounded-full bg-amber-300/20 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-16 left-1/3 size-48 rounded-full bg-emerald-300/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-amber-400/25 ring-1 ring-amber-200/40">
              <Coins className="size-8 text-amber-200" />
            </span>
            <div>
              <p className="text-sm text-white/70">Your coins</p>
              <p className="font-display text-4xl font-bold tabular-nums">{balance}</p>
              <p className={`text-xs ${balance < 3 ? 'font-semibold text-amber-200' : 'text-white/60'}`}>
                {balance < 3 ? 'কয়েন প্রায় শেষ — কাজ চালু রাখতে এখনই নিন' : `আরও ${balance}টি বুকিং, ফর্ম বা রিপোর্ট করা যাবে`}
              </p>
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/15 backdrop-blur-sm md:text-right">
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
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-300/20 px-2 py-0.5 text-xs font-semibold text-amber-100">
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
        <ul className="relative mt-6 grid gap-2 text-sm sm:grid-cols-3">
          <li className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/10">
            <Zap className="size-4 shrink-0 text-amber-200" /> ১ কয়েন = ১টি বুকিং, ফর্ম বা রিপোর্ট
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/10">
            <Gift className="size-4 shrink-0 text-emerald-200" />
            {s.bonus ? `${taka(s.bonus.min)} বা বেশিতে ${s.bonus.percent}% কয়েন ফ্রি` : 'যত দরকার তত কিনুন'}
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/10">
            <ShieldCheck className="size-4 shrink-0 text-sky-200" /> অ্যাডমিন মিলিয়ে দেখে কয়েন দেন
          </li>
        </ul>
      </section>

      {!s.methods.length ? (
        <div className="rounded-3xl border border-warning/40 bg-warning/10 p-6 text-center">
          <Info className="mx-auto size-8 text-warning" />
          <p className="mt-2 font-semibold">অ্যাডমিন এখনো পেমেন্ট নম্বর দেননি</p>
          <p className="text-sm text-base-content/70">কয়েনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-6">
            <Step n="1" title="How many coins?" sub={`${s.minCoins} to ${s.maxCoins} coins`}>
              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3 xl:grid-cols-5">
                {s.packages.map((n, i) => {
                  const on = coins === n;
                  const best = i === popular;
                  const extra = bonusOf(s, n);
                  const price = Math.round(n * s.unitPrice * 100) / 100;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCoins(n)}
                      aria-pressed={on}
                      aria-label={`${n} coins`}
                      className={`press group relative flex flex-col rounded-2xl border-2 p-4 pt-5 text-left transition ${
                        on ? 'border-primary bg-primary/5 shadow-lg shadow-primary/15' : best ? 'border-primary/40 bg-gradient-to-b from-primary/[0.06] to-transparent hover:border-primary/70' : 'border-base-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
                      }`}
                    >
                      {best && (
                        <span className="absolute -top-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary-content shadow">
                          <Flame className="size-3" /> Popular
                        </span>
                      )}
                      {on && <CircleCheckBig className="absolute right-2.5 top-2.5 size-5 text-primary" />}
                      <span className="flex items-center gap-1.5 font-display text-3xl font-bold tabular-nums">
                        <Coins className={`size-6 ${on ? 'text-primary' : 'text-amber-500'}`} /> {n}
                      </span>
                      <span className="mt-1 h-5">
                        {extra > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">
                            <Gift className="size-3" /> +{extra} FREE
                          </span>
                        )}
                      </span>
                      <span className="mt-2 font-display text-xl font-bold">{taka(price)}</span>
                      {s.offer && <s className="text-xs text-base-content/40">{taka(n * s.regularPrice)}</s>}
                      <span className="mt-auto border-t border-dashed border-base-300 pt-2 text-[11px] leading-snug text-base-content/60">
                        {extra > 0 ? (
                          <>
                            <b className="text-base-content">{n + extra}</b> coins · {taka(Math.round((price / (n + extra)) * 100) / 100)}/coin
                          </>
                        ) : s.offer ? (
                          <span className="font-semibold text-success">save {taka(n * (s.regularPrice - s.unitPrice))}</span>
                        ) : (
                          `${taka(s.unitPrice)}/coin`
                        )}
                      </span>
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
                    <li>৩. পাঠানো হলে মেসেজে পাওয়া <b>Transaction ID (TrxID)</b> <b>Send order</b> চেপে লিখুন</li>
                  </ol>
                </div>
              )}
              {s.note && <p className="mt-3 flex items-start gap-2 text-sm text-base-content/70"><Info className="mt-0.5 size-4 shrink-0 text-info" /> {s.note}</p>}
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
              {bonus > 0 && (
                <div className="flex justify-between text-success">
                  <dt className="flex items-center gap-1.5">
                    <Gift className="size-4" /> Bonus {s.bonus.percent}%
                  </dt>
                  <dd className="font-semibold tabular-nums">+{bonus} coins</dd>
                </div>
              )}
              <div className="flex items-end justify-between border-t border-dashed border-base-300 pt-3">
                <dt className="font-semibold">To pay</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{taka(total)}</dd>
              </div>
              <div className="flex justify-between text-xs text-base-content/60">
                <dt>Coins after approval</dt>
                <dd className="tabular-nums">
                  {balance} → <b className="text-base-content">{balance + (okCoins ? coins + bonus : 0)}</b>
                </dd>
              </div>
            </dl>
            {s.bonus && okCoins && (
              <div className={`mt-4 rounded-xl p-3 ${bonus ? 'bg-success/10' : 'bg-base-200/70'}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`flex items-center gap-1.5 font-semibold ${bonus ? 'text-success' : ''}`}>
                    <Gift className="size-4" /> {bonus ? `${s.bonus.percent}% bonus unlocked!` : `${s.bonus.percent}% bonus`}
                  </span>
                  <span className="tabular-nums text-base-content/60">
                    {taka(Math.min(total, s.bonus.min))} / {taka(s.bonus.min)}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-base-300" role="progressbar" aria-valuemin={0} aria-valuemax={s.bonus.min} aria-valuenow={Math.min(total, s.bonus.min)} aria-label="Toward the bonus">
                  <div className={`h-full rounded-full transition-[width] duration-500 ${bonus ? 'bg-success' : 'bg-primary'}`} style={{ width: `${Math.min(100, (total / s.bonus.min) * 100)}%` }} />
                </div>
                {bonus ? (
                  <p className="mt-2 text-xs text-success">
                    🎉 <b>+{bonus}</b> কয়েন ফ্রি পাচ্ছেন
                  </p>
                ) : (
                  <button type="button" className="mt-2 text-left text-xs text-base-content/70 hover:text-primary" onClick={() => setCoins((coins || 0) + toBonus)}>
                    আর <b>{toBonus}</b> কয়েন নিলে <b className="text-success">+{bonusOf(s, (coins || 0) + toBonus)} ফ্রি</b> · <u className="font-semibold text-primary">যোগ করুন</u>
                  </button>
                )}
              </div>
            )}
            <button type="button" className="btn btn-primary btn-lg mt-5 w-full" onClick={openForm} disabled={!okCoins || !pay}>
              <Send className="size-5" /> Send order
            </button>
            <p className="mt-3 flex items-start gap-2 text-xs text-base-content/60">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" /> অ্যাডমিন আপনার পেমেন্ট মিলিয়ে দেখে কয়েন যোগ করবেন। যোগ হলে এখানেই জানিয়ে দেওয়া হবে।
            </p>
          </aside>
        </div>
      )}

      {/* After "Send order": the number and TrxID of the payment */}
      <AnimatedModal open={open} onClose={() => !busy && setOpen(false)} title="Payment details">
        {pay && (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="flex items-center gap-3 rounded-2xl border p-3" style={{ borderColor: `${METHOD[pay.key].color}40`, backgroundImage: `linear-gradient(90deg, ${METHOD[pay.key].color}12, transparent)` }}>
              <PayLogo m={pay.key} className="h-9" chip="" />
              <div className="min-w-0 flex-1 text-sm">
                <p>
                  <b className="tabular-nums">{coins}</b> coins{bonus > 0 && <span className="font-semibold text-success"> + {bonus} free</span>} · <b>{taka(total)}</b>
                </p>
                <p className="text-base-content/60">
                  Sent to <span className="font-mono font-semibold text-base-content">{pay.number}</span>
                </p>
              </div>
              <CopyChip text={total} label="amount" />
            </div>
            <p className="text-sm text-base-content/70">টাকা পাঠানোর পর মেসেজে পাওয়া তথ্য দিন, অ্যাডমিন এটি দিয়ে আপনার পেমেন্ট খুঁজে নেবেন।</p>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-base-content/70">The number you sent from</span>
              <label className={`input w-full ${sender && !okSender ? 'input-error' : ''}`}>
                <Smartphone className="size-4 opacity-50" />
                <input inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={sender} onChange={(e) => setSender(e.target.value.replace(/\D/g, '').slice(0, 11))} autoFocus />
              </label>
              {sender && !okSender && <span className="text-xs text-error">১১ সংখ্যার নম্বর, 01 দিয়ে শুরু</span>}
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-base-content/70">Transaction ID (TrxID)</span>
              <label className={`input w-full ${trx && !okTrx ? 'input-error' : ''}`}>
                <Hash className="size-4 opacity-50" />
                <input className="font-mono uppercase" autoComplete="off" placeholder="e.g. 9KD7XH2LQP" value={trx} onChange={(e) => setTrx(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 20))} />
              </label>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-base-content/70">Note for the admin (optional)</span>
              <input className="input w-full" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the admin should know" />
            </label>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
                Back
              </button>
              <button className="btn btn-primary" disabled={busy || !okSender || !okTrx}>
                {busy ? <span className="loading loading-spinner loading-sm" /> : <Send className="size-4" />} Confirm order
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* Phone: the total and the button stay at the bottom while choosing */}
      {s.methods.length > 0 && !open && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-base-300 bg-base-100/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-bold leading-tight tabular-nums">{taka(total)}</p>
              <p className="truncate text-xs text-base-content/60">
                {coins || 0} coins{bonus > 0 && <span className="font-semibold text-success"> + {bonus} free</span>}
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={openForm} disabled={!okCoins || !pay}>
              <Send className="size-4" /> Send order
            </button>
          </div>
        </div>
      )}

      <MyOrders orders={orders} onCancel={cancel} />

      {/* How it works and questions */}
      <section className="grid gap-6 rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm sm:p-6 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-lg font-bold">How it works</h2>
          <ol className="mt-4 space-y-4">
            {[
              [Coins, 'কয়েন বাছাই করুন', 'প্যাকেজ বা নিজের মতো সংখ্যা'],
              [Smartphone, 'টাকা পাঠান', 'bKash, Nagad, Rocket বা Upay দিয়ে দেখানো নম্বরে'],
              [Hash, 'TrxID দিন', 'মেসেজে পাওয়া Transaction ID দিয়ে অর্ডার পাঠান'],
              [CircleCheck, 'কয়েন যোগ হবে', 'অ্যাডমিন মিলিয়ে দেখলেই, এই পেজেই জানিয়ে দেওয়া হবে'],
            ].map(([Icon, t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                  <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-content">{i + 1}</span>
                </span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm text-base-content/60">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h2 className="font-display text-lg font-bold">Questions</h2>
          <div className="mt-3 divide-y divide-base-300/70">
            {[
              ['কয়েন দিয়ে কী করা যায়?', 'প্রতিটি নতুন বুকিং, ফর্ম বা রিপোর্টে ১টি কয়েন লাগে।'],
              ['কয়েন কখন যোগ হবে?', 'অ্যাডমিন আপনার পেমেন্ট মিলিয়ে দেখার পরই। যোগ হলে এই পেজে ও উপরের কয়েনে সাথে সাথে দেখাবে।'],
              ...(s.bonus ? [[`${s.bonus.percent}% বোনাস কীভাবে পাব?`, `একবারে ${taka(s.bonus.min)} বা তার বেশি টাকার কয়েন নিলে ${s.bonus.percent}% কয়েন ফ্রি, অর্ডার কনফার্ম হলে একসাথে যোগ হবে।`]] : []),
              ['ভুল TrxID দিলে কী হবে?', 'অ্যাডমিন কারণ লিখে অর্ডারটি বাতিল করবেন, এখানে দেখতে পাবেন। সঠিক TrxID দিয়ে আবার অর্ডার করুন।'],
              ['অর্ডার বাতিল করা যায়?', 'হ্যাঁ, অ্যাডমিন কনফার্ম করার আগে "My orders" থেকে বাতিল করতে পারবেন।'],
            ].map(([q, a]) => (
              <details key={q} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="size-4 shrink-0 text-base-content/50 transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-sm text-base-content/70">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
