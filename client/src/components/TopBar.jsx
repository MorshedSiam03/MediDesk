import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { m } from 'framer-motion';
import { Bell, ChevronRight, Download, Sparkles, Puzzle, ClipboardList, Coins, CornerDownLeft, FileText, LogOut, Moon, Plane, Search, ShieldAlert, Sun, UserRound, WifiOff } from 'lucide-react';
import { FaBars } from 'react-icons/fa6';
import api from '../lib/api';
import { can, isAdmin, NO_COINS } from '../lib/roles';
import { actionLabel } from '../lib/activityLabels';
import { fmtDate } from '../lib/format';
import Logo, { LogoMark } from './Logo';
import { useInstall, installApp } from '../lib/pwa';
import { WHATS_NEW_EVENT } from '../lib/whatsNew';
import { wafidExtOutdated, wafidExtVersion, WAFID_EXT_VERSION } from '../lib/wafid';
import MeAvatar from './MeAvatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const COIN_USE = 'Each new MiGRAMS form, medical report, Fill on Wafid or Wafid pay link uses 1 coin';
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

// What can be made, for the "New" menu and the search box
const CREATE = [
  { module: 'wafid', label: 'New Wafid booking', to: '/wafid', icon: Plane },
  { module: 'migrams', label: 'New MiGRAMS form', to: '/migrams/new', icon: ClipboardList },
  { module: 'reports', label: 'New Malaysia report', to: '/reports/new', icon: FileText },
];
const RESULT = {
  bookings: { title: 'Wafid bookings', icon: Plane, to: (r) => `/wafid/bookings?q=${encodeURIComponent(r.passport)}` },
  forms: { title: 'MiGRAMS forms', icon: ClipboardList, to: (r) => `/migrams/${r.id}` },
  reports: { title: 'Malaysia reports', icon: FileText, to: (r) => `/reports/${r.id}` },
};

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

/** The coins pill: how many coins this user has left (admins use everything free) */
function CoinsPill({ user }) {
  const navigate = useNavigate();
  const admin = isAdmin(user);
  const n = user?.credits || 0;
  const low = !admin && n < 3;
  const tone = admin ? 'border-base-300 bg-base-200/60 text-base-content/70' : n > 0 ? 'border-amber-400/50 bg-amber-400/10 text-amber-700 dark:text-amber-300' : 'border-error/40 bg-error/10 text-error';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => navigate(admin ? '/coin-orders' : '/coins')}
          aria-label={admin ? 'Coins: not needed for admins' : `${n} coin${n === 1 ? '' : 's'}`}
          className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary ${tone}`}
        >
          {low && <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-pulse rounded-full bg-error ring-2 ring-base-100 motion-reduce:animate-none" aria-hidden />}
          <Coins className="size-4" />
          {admin ? (
            <span>Free</span>
          ) : (
            <>
              {/* The number pops when it changes */}
              <m.span key={n} className="inline-block" initial={{ scale: 1.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                {n}
              </m.span>
              <span className="hidden font-medium sm:inline">{n === 1 ? 'coin' : 'coins'}</span>
            </>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent>{admin ? 'Coin orders: approve the coins users bought' : n > 0 ? (low ? `Only ${n} left — click to buy more. ${COIN_USE}` : `${COIN_USE} · Click to buy more`) : NO_COINS}</TooltipContent>
    </Tooltip>
  );
}

/** Admin: alerts of the last week; the dot counts the ones since the bell was last opened */
function AlertBell() {
  const navigate = useNavigate();
  const KEY = 'medidesk_alerts_seen';
  const [data, setData] = useState({ items: [], unread: 0 });
  const load = useCallback(() => {
    api.get('/dashboard/alerts', { params: { since: Number(localStorage.getItem(KEY)) || 0 } }).then((r) => setData(r.data), () => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60e3);
    return () => clearInterval(t);
  }, [load]);
  const opened = (open) => {
    if (!open) return;
    localStorage.setItem(KEY, String(Date.now()));
    setTimeout(() => setData((d) => ({ ...d, unread: 0 })), 600);
  };
  return (
    <DropdownMenu onOpenChange={opened}>
      <DropdownMenuTrigger asChild>
        <button className="btn btn-ghost btn-square btn-sm relative" aria-label={data.unread ? `${data.unread} new alerts` : 'Alerts'}>
          <Bell className="size-4" />
          {data.unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-error px-1 text-[10px] font-bold leading-none text-white ring-2 ring-base-100">{data.unread > 9 ? '9+' : data.unread}</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-80 max-w-[calc(100vw-1.5rem)] p-0">
        <DropdownMenuLabel className="flex items-center justify-between px-3 py-2.5">
          <span className="font-semibold">Alerts</span>
          <span className="text-xs font-normal text-muted-foreground">last 7 days</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-80 overflow-y-auto p-1">
          {data.items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">All quiet — nothing to look at</p>
          ) : (
            data.items.map((a) => (
              <DropdownMenuItem key={a._id} onSelect={() => navigate(a.action === 'coins.order' ? '/coin-orders' : a.action === 'coins.low' ? '/users' : '/activity?kind=alerts')} className="items-start gap-2.5 py-2">
                {/^coins\./.test(a.action) ? <Coins className="mt-0.5 text-amber-500!" /> : <ShieldAlert className="mt-0.5 text-red-500!" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">
                    <b>{a.userName || 'Someone'}</b> · {/^New IP/.test(a.details || '') ? 'Login from a new IP' : actionLabel(a.action)[0]}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {a.label} · {fmtDate(a.createdAt)}
                  </span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem onSelect={() => navigate('/activity?kind=alerts')} className="m-1 justify-center font-medium text-primary">
          See all in the Activity log
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Search everything (Ctrl/⌘ K): pages, things to make, and saved forms, reports and bookings */
function SearchPalette({ open, setOpen, user, items, dark, toggleTheme, logout }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setQ('');
      setFound(null);
      setSel(0);
    }
  }, [open]);

  // Saved work: asked from the server once typing stops
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setFound(null);
    setBusy(true);
    let live = true;
    const t = setTimeout(() => {
      api
        .get('/dashboard/search', { params: { q: term } })
        .then((r) => live && setFound(r.data))
        .catch(() => live && setFound({ forms: [], reports: [], bookings: [] }))
        .finally(() => live && setBusy(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const hit = (s) => !term || s.toLowerCase().includes(term);
    const out = [];
    const add = (group, list) => list.length && out.push({ group, list });
    add(
      'Make',
      CREATE.filter((c) => can(user, c.module) && hit(c.label)).map((c) => ({ key: c.to, label: c.label, icon: c.icon, run: () => navigate(c.to) }))
    );
    if (found) for (const k of ['bookings', 'forms', 'reports']) add(RESULT[k].title, found[k].map((r) => ({ key: `${k}-${r.id}`, label: r.name || r.passport, sub: `${r.passport} · ${fmtDate(r.at)}`, icon: RESULT[k].icon, run: () => navigate(RESULT[k].to(r)) })));
    add('Go to', items.filter((n) => hit(n.label)).map((n) => ({ key: n.to, label: n.label, icon: n.icon, run: () => navigate(n.to) })));
    add(
      'Settings',
      [
        { key: 'theme', label: dark ? 'Light mode' : 'Dark mode', icon: dark ? Sun : Moon, run: toggleTheme },
        { key: 'profile', label: 'My profile', icon: UserRound, run: () => navigate('/profile') },
        { key: 'logout', label: 'Log out', icon: LogOut, run: logout },
      ].filter((r) => hit(r.label))
    );
    return out;
  }, [q, found, user, items, dark, toggleTheme, logout, navigate]);
  const flat = rows.flatMap((g) => g.list);

  useEffect(() => setSel(0), [q, found]);
  useEffect(() => {
    listRef.current?.querySelector('[data-sel=true]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const run = (r) => {
    setOpen(false);
    r?.run();
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, flat.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === 'Enter' && flat[sel]) {
      e.preventDefault();
      run(flat[sel]);
    }
  };

  let i = -1;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-[8vh] z-50 flex max-h-[80vh] w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <div className="flex items-center gap-3 border-b border-base-300 px-4">
            <Search className="size-5 shrink-0 text-base-content/40" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder="Search name or passport, or a page…"
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-base-content/40"
              role="combobox"
              aria-expanded="true"
              aria-controls="search-results"
              aria-activedescendant={flat[sel] ? `sr-${flat[sel].key}` : undefined}
            />
            {busy && <span className="loading loading-spinner loading-sm text-primary" />}
            <kbd className="kbd kbd-sm hidden sm:inline-flex">Esc</kbd>
          </div>
          <div ref={listRef} id="search-results" role="listbox" className="min-h-0 flex-1 overflow-y-auto p-2">
            {flat.length === 0 ? (
              <p className="px-3 py-10 text-center text-sm text-base-content/55">{busy ? 'Searching…' : `Nothing found for “${q}”`}</p>
            ) : (
              rows.map((g) => (
                <div key={g.group} className="mb-1">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-base-content/45">{g.group}</p>
                  {g.list.map((r) => {
                    i += 1;
                    const me = i;
                    const on = me === sel;
                    return (
                      <button
                        key={r.key}
                        id={`sr-${r.key}`}
                        type="button"
                        role="option"
                        aria-selected={on}
                        data-sel={on}
                        onMouseMove={() => sel !== me && setSel(me)}
                        onClick={() => run(r)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${on ? 'bg-primary/10 text-base-content' : ''}`}
                      >
                        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${on ? 'bg-primary text-primary-content' : 'bg-base-200 text-base-content/60'}`}>
                          <r.icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{r.label}</span>
                          {r.sub && <span className="block truncate font-mono text-xs text-base-content/55">{r.sub}</span>}
                        </span>
                        {on && <CornerDownLeft className="size-4 shrink-0 text-base-content/40" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="hidden items-center gap-4 border-t border-base-300 px-4 py-2 text-[11px] text-base-content/50 sm:flex">
            <span><kbd className="kbd kbd-xs">↑</kbd> <kbd className="kbd kbd-xs">↓</kbd> move</span>
            <span><kbd className="kbd kbd-xs">Enter</kbd> open</span>
            <span className="ml-auto">Type 2+ letters to search saved work</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Where we are: the menu item, and "New" / "Edit" under it */
function Crumbs({ here, pathname }) {
  if (!here) return null;
  const rest = pathname.slice(here.to.length).replace(/^\//, '');
  const sub = here.to === '/' || !rest ? '' : rest === 'new' ? 'New' : 'Edit';
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex">
      <here.icon className="size-4 shrink-0 text-primary" />
      <span className={sub ? 'text-base-content/55' : 'font-medium text-base-content/80'}>{here.label}</span>
      {sub && (
        <>
          <ChevronRight className="size-3.5 text-base-content/35" />
          <span className="font-medium text-base-content/80">{sub}</span>
        </>
      )}
    </nav>
  );
}

export default function TopBar({ user, nav, items, pathname, dark, toggleTheme, logout, onMenu }) {
  const navigate = useNavigate();
  const online = useOnline();
  const install = useInstall();
  const [search, setSearch] = useState(false);
  // This page's menu item (the longest match: /wafid/bookings before /wafid)
  const here = [...nav].sort((a, b) => b.to.length - a.to.length).find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to === '/' ? '/#' : n.to + '/')));

  // Ctrl/⌘ K or "/" opens the search from anywhere ("/" not while typing in a box)
  useEffect(() => {
    const key = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setSearch((s) => !s);
      } else if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-base-300 bg-base-100/85 backdrop-blur">
        <div className="flex h-16 items-center gap-2 px-3 sm:px-4 md:px-6 lg:px-8">
          <button className="btn btn-ghost btn-square btn-sm lg:hidden" onClick={onMenu} aria-label="Menu">
            <FaBars />
          </button>
          {/* Very narrow phones: only the mark, so the rest fits */}
          <div className="min-w-0 lg:hidden">
            <Logo className="max-[399px]:hidden" />
            <LogoMark className="size-9 min-[400px]:hidden" />
          </div>
          <Crumbs here={here} pathname={pathname} />

          {/* Search: a wide box on bigger screens, an icon on phones */}
          <button
            type="button"
            onClick={() => setSearch(true)}
            className="ml-auto hidden h-9 w-56 items-center gap-2 rounded-lg border border-base-300 bg-base-200/50 px-3 text-sm text-base-content/50 transition-colors hover:border-primary/40 hover:text-base-content/70 md:flex xl:w-72"
          >
            <Search className="size-4" />
            <span className="flex-1 truncate text-left">Search name, passport…</span>
            <kbd className="kbd kbd-xs">{isMac ? '⌘' : 'Ctrl'} K</kbd>
          </button>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5 md:ml-2">
            <button className="btn btn-ghost btn-square btn-sm md:hidden" onClick={() => setSearch(true)} aria-label="Search">
              <Search className="size-4" />
            </button>
            {isAdmin(user) && <AlertBell />}
            <button className="btn btn-ghost btn-square btn-sm hidden sm:inline-flex" onClick={toggleTheme} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <CoinsPill user={user} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-0.5 rounded-full outline-none ring-2 ring-transparent ring-offset-2 ring-offset-base-100 transition-shadow hover:ring-primary/40 focus-visible:ring-primary" aria-label="Account menu">
                  <MeAvatar user={user} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="w-64">
                <DropdownMenuLabel className="flex items-center gap-3 py-2 font-normal">
                  <MeAvatar user={user} className="size-10" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{user?.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{user?.email}</span>
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/profile')}>
                  <UserRound /> My profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    toggleTheme();
                  }}
                >
                  {dark ? <Sun /> : <Moon />} {dark ? 'Light mode' : 'Dark mode'}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event(WHATS_NEW_EVENT))}>
                  <Sparkles /> What's new
                </DropdownMenuItem>
                {install.can && (
                  <DropdownMenuItem onSelect={() => installApp()}>
                    <Download /> Install MediDesk app
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => setSearch(true)}>
                  <Search /> Search <span className="ml-auto text-xs text-muted-foreground">{isMac ? '⌘' : 'Ctrl'} K</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={logout}>
                  <LogOut /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {/* No coins left: what to do, in Bengali, until an admin gives some */}
        {!isAdmin(user) && (user?.credits || 0) === 0 && (
          <button type="button" role="status" onClick={() => navigate('/coins')} className="flex w-full items-center justify-center gap-2 bg-red-600 px-3 py-1.5 text-center text-xs font-semibold text-white hover:bg-red-700 sm:text-sm">
            <Coins className="size-4 shrink-0" /> {NO_COINS} <span className="rounded-full bg-white px-2 py-0.5 text-red-700">কয়েন কিনুন</span>
          </button>
        )}
        {/* The Wafid extension on this computer is too old: the update is mandatory (Wafid booking waits for it) */}
        {can(user, 'wafid') && wafidExtOutdated() && (
          <button type="button" role="status" onClick={() => navigate('/wafid')} className="flex w-full items-center justify-center gap-2 bg-red-600 px-3 py-1.5 text-center text-xs font-semibold text-white hover:bg-red-700 sm:text-sm">
            <Puzzle className="size-4 shrink-0" /> Wafid এক্সটেনশন আপডেট বাধ্যতামূলক (v{wafidExtVersion()} → v{WAFID_EXT_VERSION})
            <span className="rounded-full bg-white px-2 py-0.5 text-red-700">আপডেট করুন</span>
          </button>
        )}
        {/* No internet: said once, under the bar, until it comes back */}
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 bg-amber-400/90 px-3 py-1 text-xs font-semibold text-amber-950">
            <WifiOff className="size-3.5" /> No internet — what you do now may not save
          </div>
        )}
      </header>
      <SearchPalette open={search} setOpen={setSearch} user={user} items={items} dark={dark} toggleTheme={toggleTheme} logout={logout} />
    </>
  );
}
