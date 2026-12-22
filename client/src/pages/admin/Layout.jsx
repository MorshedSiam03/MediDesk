import { useEffect, useState, useCallback } from 'react';
import { NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import { navHighlight, pageTransition } from '../../lib/motion';
import { PageOutlet } from '../../components/PageRoutes';
import { FaGauge, FaPassport, FaPlus, FaUsers, FaClockRotateLeft, FaUser, FaRightFromBracket, FaXmark, FaNotesMedical, FaPlaneDeparture, FaListUl, FaCoins, FaCartShopping } from 'react-icons/fa6';
import TopBar from '../../components/TopBar';
import MeAvatar from '../../components/MeAvatar';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, can } from '../../lib/roles';
import Logo from '../../components/Logo';
import useWafidFillLinks from '../../lib/useWafidFillLinks';
import { useBookingAlerts } from '../../lib/bookingAlerts';
import useLowCoins from '../../lib/useLowCoins';
import api from '../../lib/api';
import { useCoinOrderWatch, COIN_ORDERS_CHANGED } from '../../lib/coins';
import { useWhatsNew } from '../../lib/whatsNew';
import WhatsNew from '../../components/admin/WhatsNew';

/** Admin: how many coin orders wait (the menu's badge), every minute and after each answer */
function usePendingOrders(on) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const load = () => api.get('/coins/orders/pending-count').then((r) => setN(r.data.pending), () => {});
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60e3);
    window.addEventListener(COIN_ORDERS_CHANGED, load);
    return () => (clearInterval(t), window.removeEventListener(COIN_ORDERS_CHANGED, load));
  }, [on]);
  return n;
}

const NAV = [
  // Wafid booking is MediDesk's main work: it comes first, right under the dashboard
  { to: '/', label: 'Dashboard', icon: FaGauge, end: true },
  { to: '/wafid', label: 'Wafid booking', icon: FaPlaneDeparture, end: true, module: 'wafid', section: 'Wafid' },
  { to: '/wafid/bookings', label: 'Wafid booking list', icon: FaListUl, module: 'wafid', section: 'Wafid' },
  { to: '/migrams', label: 'MiGRAMS forms', icon: FaPassport, module: 'migrams', section: 'Forms' },
  { to: '/reports', label: 'Malaysia Report', icon: FaNotesMedical, module: 'reports', section: 'Forms' },
  { to: '/users', label: 'Users', icon: FaUsers, admin: true, section: 'Admin' },
  { to: '/coin-orders', label: 'Coin orders', icon: FaCoins, admin: true, section: 'Admin', badge: 'coinOrders' },
  { to: '/activity', label: 'Activity log', icon: FaClockRotateLeft, admin: true, section: 'Admin' },
  { to: '/coins', label: 'Buy coins', icon: FaCartShopping, staff: true, section: 'Account' },
  { to: '/profile', label: 'My profile', icon: FaUser, section: 'Account' },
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



export default function Layout() {
  const { user, logout, refreshUser, setCredits } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dark, toggleTheme] = useTheme();
  // Pay links made through "Fill on Wafid" come into the booking list from any MediDesk page
  useWafidFillLinks(can(user, 'wafid'), setCredits);
  // My pay links: 2 minutes left / Complete (sound, and a browser notification when turned on)
  useBookingAlerts(can(user, 'wafid'));
  // Few coins left: a note with a button that tells the admins
  useLowCoins(user);
  // My coin order answered: the coins (or the reason) show at once
  useCoinOrderWatch(user, refreshUser);
  const badges = { coinOrders: usePendingOrders(isAdmin(user)) };
  // After an update: what is new, once
  const [news, closeNews] = useWhatsNew(user);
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
  const items = NAV.filter((n) => (!n.admin || isAdmin(user)) && (!n.staff || !isAdmin(user)) && (!n.module || can(user, n.module)));

  // where: 'desk' or 'phone' — each sidebar has its own sliding highlight
  const sidebar = (where) => (
    <div className="sidebar-surface flex h-full flex-col text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Logo light />
        <button className="btn btn-ghost btn-sm btn-square text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <FaXmark />
        </button>
      </div>
      {/* The big button: a new Wafid booking (or a MiGRAMS form for someone without Wafid) */}
      {(can(user, 'wafid') || can(user, 'migrams')) && (
        <div className="px-4">
          <button
            className="btn w-full border-0 bg-linear-to-r from-cyan-400 to-teal-300 font-semibold text-cyan-950 shadow-lg shadow-cyan-500/20 hover:brightness-105"
            onClick={() => navigate(can(user, 'wafid') ? '/wafid' : '/migrams/new')}
          >
            {can(user, 'wafid') ? <FaPlaneDeparture /> : <FaPlus />} {can(user, 'wafid') ? 'New Wafid booking' : 'New MiGRAMS form'}
          </button>
        </div>
      )}
      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3">
        {items.map(({ to, label, icon: Icon, end, section, badge }, i) => (
          <div key={to}>
          {section && section !== items[i - 1]?.section && <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-white/40">{section}</p>}
          <NavLink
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
                {badge && badges[badge] > 0 && <span className="relative ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-amber-950">{badges[badge]}</span>}
              </>
            )}
          </NavLink>
          </div>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10">
        <div className="flex items-center gap-3">
          <MeAvatar user={user} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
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
      <WhatsNew list={news} user={user} onClose={closeNews} />
      <TopBar user={user} nav={NAV} items={items} pathname={pathname} dark={dark} toggleTheme={toggleTheme} logout={logout} onMenu={() => setOpen(true)} />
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
