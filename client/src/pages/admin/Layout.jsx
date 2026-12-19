import { useEffect, useState, useCallback } from 'react';
import { NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import { navHighlight, pageTransition } from '../../lib/motion';
import { PageOutlet } from '../../components/PageRoutes';
import { FaGauge, FaPassport, FaPlus, FaUsers, FaClockRotateLeft, FaUser, FaRightFromBracket, FaBars, FaXmark, FaNotesMedical, FaPlaneDeparture, FaListUl } from 'react-icons/fa6';
import { Coins, LogOut, Moon, Sun, UserRound } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import MeAvatar from '../../components/MeAvatar';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, can, ROLE_LABEL } from '../../lib/roles';
import Logo, { LogoMark } from '../../components/Logo';

const NAV = [
  { to: '/', label: 'Dashboard', icon: FaGauge, end: true, module: 'migrams' }, // its numbers are MiGRAMS forms
  { to: '/migrams', label: 'MiGRAMS forms', icon: FaPassport, module: 'migrams' },
  { to: '/reports', label: 'Malaysia Report', icon: FaNotesMedical, module: 'reports' },
  { to: '/wafid', label: 'Wafid booking', icon: FaPlaneDeparture, end: true, module: 'wafid' },
  { to: '/wafid/bookings', label: 'Wafid booking list', icon: FaListUl, module: 'wafid' },
  { to: '/users', label: 'Users', icon: FaUsers, admin: true },
  { to: '/activity', label: 'Activity log', icon: FaClockRotateLeft, admin: true },
  { to: '/profile', label: 'My profile', icon: FaUser },
];

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'medidesk');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('medidesk_theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return [theme === 'medidesk-dark', () => setTheme((t) => (t === 'medidesk-dark' ? 'medidesk' : 'medidesk-dark'))];
}

const COIN_USE = 'Each new MiGRAMS form, medical report, Fill on Wafid or Wafid pay link uses 1 coin';

/** The coins pill in the top bar: how many coins this user has left (admins use everything free) */
function CoinsPill({ user }) {
  const admin = isAdmin(user);
  const n = user?.credits || 0;
  const tone = admin
    ? 'border-base-300 bg-base-200/60 text-base-content/70'
    : n > 0
      ? 'border-amber-400/50 bg-amber-400/10 text-amber-700 dark:text-amber-300'
      : 'border-error/40 bg-error/10 text-error';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={admin ? 'Coins: not needed for admins' : `${n} coin${n === 1 ? '' : 's'}`} className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary ${tone}`}>
          <Coins className="size-4" />
          {admin ? (
            <span>Free</span>
          ) : (
            <>
              {/* The number gives a small pop when it changes */}
              <m.span key={n} className="inline-block" initial={{ scale: 1.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                {n}
              </m.span>
              <span className="hidden font-medium sm:inline">{n === 1 ? 'coin' : 'coins'}</span>
            </>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent>{admin ? 'Admins do not need coins' : n > 0 ? COIN_USE : 'No coins left — ask an admin for coins'}</TooltipContent>
    </Tooltip>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dark, toggleTheme] = useTheme();
  // Phone menu: 'open', 'closing' (its slide-out animation is playing) or false
  const [menu, setMenu] = useState(false);
  const open = menu === 'open';
  const setOpen = useCallback((v) => setMenu((m) => (v ? 'open' : m ? 'closing' : false)), []);
  useEffect(() => {
    if (menu !== 'closing') return undefined;
    const t = setTimeout(() => setMenu(false), 240); // --dur
    return () => clearTimeout(t);
  }, [menu]);
  useEffect(() => setOpen(false), [pathname, setOpen]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, setOpen]);

  // A new page starts at the top; Back / Forward keep where the browser left it
  const navType = useNavigationType();
  useEffect(() => {
    if (navType !== 'POP') window.scrollTo({ top: 0 });
  }, [pathname, navType]);
  // The page animates in when the page changes (not between a new form and the same form once saved)
  const parts = pathname.split('/').filter(Boolean);
  const pageKey = parts.length > 1 && parts[1] !== 'bookings' ? `${parts[0]}/item` : pathname;

  // Only what this user may use (an admin gives each user their parts on the Users page)
  const items = NAV.filter((n) => (!n.admin || isAdmin(user)) && (!n.module || can(user, n.module)));
  // This page's menu item, named in the top bar (the longest match: /wafid/bookings before /wafid)
  const here = [...NAV].sort((a, b) => b.to.length - a.to.length).find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to === '/' ? '/#' : n.to + '/')));

  // where: 'desk' or 'phone' — each sidebar has its own sliding highlight
  const sidebar = (where) => (
    <div className="sidebar-surface flex h-full flex-col text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Logo light />
        <button className="btn btn-ghost btn-sm btn-square text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <FaXmark />
        </button>
      </div>
      {can(user, 'migrams') && (
        <div className="px-4">
          <button
            className="btn w-full border-0 bg-gradient-to-r from-cyan-400 to-teal-300 font-semibold text-cyan-950 shadow-lg shadow-cyan-500/20 hover:brightness-105"
            onClick={() => navigate('/migrams/new')}
          >
            <FaPlus /> New MiGRAMS form
          </button>
          </div>
      )}
      <nav className="mt-6 flex-1 space-y-1 px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `press relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                isActive ? 'text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {/* The highlight slides from the old item to the new one */}
                {isActive && <m.span layoutId={`nav-active-${where}`} transition={navHighlight} className="absolute inset-0 rounded-xl bg-white/15 shadow-inner" style={{ borderRadius: 12 }} />}
                <Icon className="relative size-4 shrink-0" />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10">
        <div className="flex items-center gap-3">
          <MeAvatar user={user} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="text-xs text-white/55">{ROLE_LABEL[user?.role] || user?.role}</p>
            {!isAdmin(user) && (
              <p className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${user?.credits > 0 ? 'text-amber-200' : 'text-red-300'}`} title={COIN_USE}>
                <Coins className="size-3.5" /> {user?.credits || 0} coin{user?.credits === 1 ? '' : 's'}
              </p>
            )}
          </div>
        </div>
        <button className="btn btn-ghost btn-sm mt-2 w-full justify-start text-white/70 hover:text-white" onClick={logout}>
          <FaRightFromBracket /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar('desk')}</aside>

      <div className="min-w-0">
      {/* Top bar: menu + logo (phone) or this page's name, then coins and the profile picture */}
      <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-base-300 bg-base-100/85 px-3 backdrop-blur sm:px-4 md:px-6 lg:px-8">
        <button className="btn btn-ghost btn-square btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Menu">
          <FaBars />
        </button>
        {/* Very narrow phones: only the mark, so the coins and the picture fit */}
        <div className="min-w-0 lg:hidden">
          <Logo className="max-[379px]:hidden" />
          <LogoMark className="size-9 min-[380px]:hidden" />
        </div>
        {here && (
          <p className="hidden min-w-0 items-center gap-2 truncate text-sm font-medium text-base-content/60 lg:flex">
            <here.icon className="size-4 shrink-0 text-primary" /> {here.label}
          </p>
        )}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <button className="btn btn-ghost btn-square btn-sm hidden sm:inline-flex" onClick={toggleTheme} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <CoinsPill user={user} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full outline-none ring-2 ring-transparent ring-offset-2 ring-offset-base-100 transition-shadow hover:ring-primary/40 focus-visible:ring-primary" aria-label="Account menu">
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
              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggleTheme(); }}>
                {dark ? <Sun /> : <Moon />} {dark ? 'Light mode' : 'Dark mode'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={logout}>
                <LogOut /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className={`drawer-shade absolute inset-0 bg-black/40 ${menu === 'closing' ? 'closing' : ''}`} onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className={`drawer-panel absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl ${menu === 'closing' ? 'closing' : ''}`}>{sidebar('phone')}</aside>
        </div>
      )}

      <main className="min-w-0 p-4 pb-28 md:p-6 lg:p-8 lg:pb-8">
        <div className="mx-auto max-w-7xl">
          {/* Route change: the old page fades out, the new one fades in and rises 8px (200 ms) */}
          <AnimatePresence mode="wait" initial={false}>
            <m.div key={pageKey} variants={pageTransition} initial="hidden" animate="show" exit="exit">
              <PageOutlet />
            </m.div>
          </AnimatePresence>
        </div>
      </main>
      </div>
    </div>
  );
}
