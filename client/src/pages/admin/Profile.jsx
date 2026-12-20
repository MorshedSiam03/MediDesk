import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInstall, installApp } from '../../lib/pwa';
import toast from 'react-hot-toast';
import { AnimatePresence, m } from 'framer-motion';
import { Camera, Coins, Download, Share, KeyRound, Laptop, LogOut, Monitor, RefreshCw, Save, ShieldCheck, Smartphone, Tablet, Trash2, UserRound } from 'lucide-react';
import api, { errMsg, tokenStore } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, ROLE_LABEL } from '../../lib/roles';
import { fmtDate } from '../../lib/format';
import { PageHeader, Field } from '../../components/admin/ui';
import MeAvatar, { squareAvatar } from '../../components/MeAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const card = 'gap-0 rounded-3xl p-5 shadow-sm sm:p-6';
const DEVICE_ICON = { phone: Smartphone, tablet: Tablet, desktop: Monitor };

/** "Active now", "5 min ago", "3 h ago", or the date */
function ago(d) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 120) return 'Active now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} day${Math.round(s / 86400) === 1 ? '' : 's'} ago`;
  return fmtDate(d);
}

function SectionTitle({ icon: Icon, children, sub }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        {children}
      </h2>
      {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Picture, name, email, role and coins at the top */
function ProfileHero({ user, setUser }) {
  const input = useRef(null);
  const [busy, setBusy] = useState('');

  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('up');
    try {
      const avatar = await squareAvatar(file);
      const { data } = await api.put('/auth/me/avatar', { avatar });
      setUser(data.user);
      toast.success('Picture saved');
    } catch (err) {
      toast.error(err.response ? errMsg(err) : err.message);
    } finally {
      setBusy('');
    }
  };
  const removePic = async () => {
    setBusy('rm');
    try {
      const { data } = await api.delete('/auth/me/avatar');
      setUser(data.user);
      toast.success('Picture removed');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
    }
  };

  const admin = isAdmin(user);
  const coins = user?.credits || 0;
  return (
    <Card className={`${card} relative overflow-hidden`}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-cyan-500/20 via-teal-400/15 to-transparent" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative w-fit">
          <MeAvatar user={user} className="size-24 ring-4 ring-base-100 sm:size-28" fallbackClassName="text-3xl" />
          {busy === 'up' && (
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45">
              <span className="loading loading-spinner text-white" />
            </span>
          )}
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={!!busy}
            className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border-2 border-base-100 bg-primary text-primary-content shadow-md transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
            aria-label="Change picture"
            title="Change picture"
          >
            <Camera className="size-4" />
          </button>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={choose} />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-2xl font-bold">{user?.name}</h2>
          <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge className={admin ? 'border-violet-500/30 bg-violet-500/15 text-violet-600 dark:text-violet-300' : 'border-cyan-500/30 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'} variant="outline">
              <ShieldCheck /> {ROLE_LABEL[user?.role] || user?.role}
            </Badge>
            {user?.avatar && (
              <Button variant="ghost" size="xs" onClick={removePic} disabled={!!busy} className="text-muted-foreground">
                {busy === 'rm' ? <span className="loading loading-spinner loading-xs" /> : <Trash2 />} Remove picture
              </Button>
            )}
          </div>
        </div>

        <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${admin ? 'border-base-300 bg-base-200/50' : coins > 0 ? 'border-amber-400/40 bg-amber-400/10' : 'border-error/40 bg-error/10'}`}>
          <span className={`grid size-10 place-items-center rounded-xl ${admin || coins > 0 ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300' : 'bg-error/15 text-error'}`}>
            <Coins className="size-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Coins</p>
            <p className="font-display text-xl font-bold tabular-nums leading-tight">{admin ? 'Free' : coins}</p>
          </div>
        </div>
      </div>
      {!admin && (
        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Each new MiGRAMS form, medical report, Fill on Wafid or Wafid pay link uses 1 coin.</p>
          <Link to="/coins" className={`btn btn-sm ${coins < 3 ? 'btn-warning' : 'btn-outline border-base-300'}`}>
            <Coins className="size-4" /> Buy coins
          </Link>
        </div>
      )}
    </Card>
  );
}

/** The phones and computers this account is logged in on */
/** MediDesk as an app: an icon on the phone's home screen or the computer's desktop, its own window */
function InstallCard() {
  const { can, ios, installed } = useInstall();
  if (installed || (!can && !ios)) return null;
  return (
    <Card className={`${card} flex-row items-center gap-4`}>
      <img src="/icons/icon-192.png" alt="" className="size-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install MediDesk as an app</p>
        <p className="text-sm text-muted-foreground">
          {ios ? (
            <>
              In Safari press <Share className="inline size-4 align-text-bottom" /> Share, then <b>Add to Home Screen</b>.
            </>
          ) : (
            'An icon on your home screen or desktop; it opens in its own window, like any app.'
          )}
        </p>
      </div>
      {can && (
        <button type="button" className="btn btn-primary btn-sm" onClick={() => installApp().then((ok) => ok && toast.success('MediDesk is installed'))}>
          <Download className="size-4" /> Install
        </button>
      )}
    </Card>
  );
}

function Devices({ setUser }) {
  const [list, setList] = useState(null);
  const [unlisted, setUnlisted] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/sessions');
      setList(data.sessions);
      setUnlisted(data.unlisted);
    } catch (e) {
      toast.error(errMsg(e));
      setList((l) => l || []);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const logoutOne = async (s) => {
    if (!window.confirm(`Log out ${s.browser} on ${s.os}? It will have to log in again.`)) return;
    setBusy(String(s.id));
    try {
      await api.delete(`/auth/sessions/${s.id}`);
      setList((l) => l.filter((x) => x.id !== s.id));
      toast.success('That device is logged out');
    } catch (e) {
      toast.error(errMsg(e));
      load();
    } finally {
      setBusy('');
    }
  };

  // Every other phone / computer signed in to this account has to log in again
  const logoutAll = async () => {
    if (!window.confirm('Log out on every other device? They will have to log in again.')) return;
    setBusy('all');
    try {
      const { data } = await api.post('/auth/logout-all');
      tokenStore.set(data.token);
      setUser(data.user);
      toast.success('Logged out on every other device');
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const others = (list || []).filter((s) => !s.current).length;
  return (
    <Card className={card}>
      <div className="flex items-start justify-between gap-3">
        <SectionTitle icon={Laptop} sub={list ? `Logged in on ${list.length} device${list.length === 1 ? '' : 's'}` : 'Loading…'}>
          Devices
        </SectionTitle>
        <Button variant="ghost" size="icon-sm" onClick={load} aria-label="Refresh" title="Refresh">
          <RefreshCw />
        </Button>
      </div>

      {!list ? (
        <div className="grid gap-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-[72px] animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          <AnimatePresence initial={false}>
            {list.map((s) => {
              const Icon = DEVICE_ICON[s.type] || Monitor;
              const now = Date.now() - new Date(s.lastSeen).getTime() < 120e3;
              return (
                <m.li
                  key={s.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                  className={`flex items-center gap-3 rounded-2xl border p-3 ${s.current ? 'border-primary/40 bg-primary/5' : 'bg-base-100'}`}
                >
                  <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${s.current ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'}`}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold">
                      <span className="truncate">
                        {s.browser} · {s.os}
                      </span>
                      {s.current && (
                        <Badge variant="outline" className="border-primary/40 text-primary">
                          This device
                        </Badge>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span className="font-mono">IP {s.ip || '—'}</span>
                      <span aria-hidden>·</span>
                      <span className={now ? 'font-medium text-success' : ''}>
                        {now && <span className="mr-1 inline-block size-1.5 rounded-full bg-success align-middle" />}
                        {ago(s.lastSeen)}
                      </span>
                      <span aria-hidden>·</span>
                      <span>Logged in {fmtDate(s.since)}</span>
                    </p>
                  </div>
                  {!s.current && (
                    <Button variant="outline" size="sm" onClick={() => logoutOne(s)} disabled={!!busy} className="shrink-0" aria-label={`Log out ${s.browser} on ${s.os}`}>
                      {busy === String(s.id) ? <span className="loading loading-spinner loading-xs" /> : <LogOut />}
                      <span className="hidden sm:inline">Log out</span>
                    </Button>
                  )}
                </m.li>
              );
            })}
          </AnimatePresence>
          {unlisted && <li className="rounded-2xl border border-dashed p-3 text-xs text-muted-foreground">This device logged in before devices were listed, so it is not shown. Log out and in again to see it here.</li>}
        </ul>
      )}

      <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Lost a phone, or logged in on someone else's computer? Log it out here.</p>
        <Button variant="outline" onClick={logoutAll} disabled={!!busy || (list && !unlisted && others === 0)} className="shrink-0 border-error/40 text-error hover:bg-error/10 hover:text-error">
          {busy === 'all' ? <span className="loading loading-spinner loading-sm" /> : <LogOut />} Log out all others
        </Button>
      </div>
    </Card>
  );
}

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', again: '' });
  const [busy, setBusy] = useState('');

  const save = async (what) => {
    if (what === 'pw' && pw.newPassword !== pw.again) return toast.error('New passwords do not match');
    setBusy(what);
    try {
      const body = what === 'pw' ? { currentPassword: pw.currentPassword, newPassword: pw.newPassword } : { name };
      const { data } = await api.put('/auth/me', body);
      if (data.token) tokenStore.set(data.token);
      setUser(data.user);
      if (what === 'pw') setPw({ currentPassword: '', newPassword: '', again: '' });
      toast.success(what === 'pw' ? 'Password changed' : 'Saved');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="My profile" sub="Your picture, name, password and the devices you are logged in on" />
      <div className="grid grid-cols-1 gap-5">
        <ProfileHero user={user} setUser={setUser} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
          <div className="grid grid-cols-1 gap-5">
            <Card className={card}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save('name');
                }}
              >
                <SectionTitle icon={UserRound}>Name</SectionTitle>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <Field label="Your name" className="flex-1">
                    <input className="input w-full" required value={name} onChange={(e) => setName(e.target.value)} />
                  </Field>
                  <button className="btn btn-primary" disabled={!!busy || !name.trim() || name.trim() === user?.name}>
                    {busy === 'name' ? <span className="loading loading-spinner loading-sm" /> : <Save className="size-4" />} Save
                  </button>
                </div>
              </form>
            </Card>

            <Card className={card}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save('pw');
                }}
              >
                <SectionTitle icon={KeyRound} sub="Changing it logs you out on every other device.">
                  Change password
                </SectionTitle>
                <div className="grid gap-4">
                  <Field label="Current password">
                    <input className="input w-full" type="password" required autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="New password">
                      <input className="input w-full" type="password" required minLength={8} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
                    </Field>
                    <Field label="New password again">
                      <input className="input w-full" type="password" required minLength={8} autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} />
                    </Field>
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <button className="btn btn-primary" disabled={!!busy}>
                    {busy === 'pw' ? <span className="loading loading-spinner loading-sm" /> : <KeyRound className="size-4" />} Change password
                  </button>
                </div>
              </form>
            </Card>
          </div>

          <InstallCard />
          <Devices setUser={setUser} />
        </div>
      </div>
    </div>
  );
}
