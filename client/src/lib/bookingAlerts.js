import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from './api';
import { FILL_LINK_EVENT } from './wafid';

// Alerts for my Wafid pay links, on any MediDesk page (also with the tab in the background):
//  - 2 minutes left and not paid yet
//  - found Complete (paid)
// A sound, and a browser notification when the person turned them on (the browser asks once).
// The booking list fires BOOKING_CHANGED when a check finds a link Complete, so the alert comes at once.

export const BOOKING_CHANGED = 'medidesk:wafid-booking-changed';
const WARN_AT = 2 * 60 * 1000;
const LIFE = 10 * 60 * 1000;
const POLL = 30 * 1000;

// ---- Settings (kept on this computer): { notify, sound }
const KEY = 'medidesk_booking_alerts';
const DEFAULTS = { notify: false, sound: true };
const listeners = new Set();
let settings = (() => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
})();
export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyAllowed = () => notifySupported() && Notification.permission === 'granted';
export function setAlertSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f());
}
export const useAlertSettings = () =>
  useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => settings
  );

/** Turn browser notifications on: the browser asks the person first. Returns true when allowed. */
export async function enableNotify() {
  if (!notifySupported()) return false;
  const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  setAlertSettings({ notify: p === 'granted' });
  return p === 'granted';
}

// ---- The sound: two short soft tones (warning: low, then lower; complete: rising)
let ctx = null;
export function playChime(kind = 'done') {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const notes = kind === 'warn' ? [740, 554] : [659, 988];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.16;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
  } catch {
    /* no sound on this browser */
  }
}

// ---- What was already told (so another tab or a reload does not tell it again): key -> time, a day long
const SEEN = 'medidesk_booking_alerts_seen';
function told(key) {
  let m = {};
  try {
    m = JSON.parse(localStorage.getItem(SEEN) || '{}');
  } catch {
    /* ignore */
  }
  if (m[key]) return true;
  const now = Date.now();
  for (const k of Object.keys(m)) if (now - m[k] > 864e5) delete m[k];
  m[key] = now;
  try {
    localStorage.setItem(SEEN, JSON.stringify(m));
  } catch {
    /* ignore */
  }
  return false;
}

const nameOf = (b) => [b.firstName, b.lastName].filter((x) => x && x !== '.').join(' ') || b.passportNumber;

/**
 * Watches my pay links and alerts (mounted once, in the layout, for users with Wafid).
 * The booking list shows its own note for Complete: there the toast is left out (the sound and notification stay).
 */
export function useBookingAlerts(enabled) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const where = useRef(pathname);
  where.current = pathname;
  const timers = useRef(new Map());

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const tell = (kind, b, title, body) => {
      if (told(`${b.payLink}|${kind}`)) return;
      if (settings.sound) playChime(kind);
      const onList = where.current === '/wafid/bookings';
      if (document.visibilityState === 'visible') {
        if (kind === 'warn') toast(`${title} — ${body}`, { icon: '⏰', duration: 8000 });
        else if (!onList) toast.success(`${title} — ${body}`, { duration: 6000 });
      }
      if (settings.notify && notifyAllowed() && document.visibilityState !== 'visible') {
        const url = `/wafid/bookings?q=${encodeURIComponent(b.passportNumber)}`;
        const opts = { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: `${b.payLink}|${kind}`, data: { url } };
        const plain = () => {
          try {
            const n = new Notification(title, opts);
            n.onclick = () => {
              window.focus();
              navigate(url);
              n.close();
            };
          } catch {
            /* phones show notifications only through the service worker */
          }
        };
        // Through the service worker when there is one (the only way on Android); else the page's own
        const sw = navigator.serviceWorker?.getRegistration?.();
        if (sw) sw.then((r) => (r ? r.showNotification(title, opts) : plain()), plain);
        else plain();
      }
    };
    const load = () =>
      api.get('/wafid/bookings/live').then(
        ({ data }) => {
          if (!alive) return;
          const skew = (data.now || Date.now()) - Date.now();
          const keep = new Set();
          for (const b of data.items || []) {
            if (b.linkStatus === 'complete') {
              tell('done', b, `${nameOf(b)}: Complete`, b.linkCenter ? `Paid · ${b.linkCenter}` : 'The pay link was paid');
              continue;
            }
            const warnAt = new Date(b.linkedAt).getTime() + LIFE - WARN_AT - skew; // by this computer's clock
            const wait = warnAt - Date.now();
            if (wait < -WARN_AT) continue; // its time is over
            keep.add(b.payLink);
            if (timers.current.has(b.payLink)) continue;
            timers.current.set(
              b.payLink,
              setTimeout(() => {
                timers.current.delete(b.payLink);
                tell('warn', b, `${nameOf(b)}: 2 minutes left`, 'Pay the Wafid link now, or it expires');
              }, Math.max(0, wait))
            );
          }
          for (const [link, t] of timers.current) if (!keep.has(link)) (clearTimeout(t), timers.current.delete(link));
        },
        () => {}
      );
    load();
    const t = setInterval(load, POLL);
    const now = () => setTimeout(load, 300);
    window.addEventListener(BOOKING_CHANGED, now);
    window.addEventListener(FILL_LINK_EVENT, now);
    const all = timers.current;
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener(BOOKING_CHANGED, now);
      window.removeEventListener(FILL_LINK_EVENT, now);
      for (const x of all.values()) clearTimeout(x);
      all.clear();
    };
  }, [enabled, navigate]);
}
