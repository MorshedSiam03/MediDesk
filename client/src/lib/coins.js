import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import api from './api';
import confetti from './confetti';
import { isAdmin } from './roles';

// Buying coins: the payment ways, order states, and a watch that tells the buyer when an admin answers

/** Payment ways: their name, logo and colour (text on the colour is white) */
export const METHOD = {
  bkash: { label: 'bKash', color: '#E2136E', logo: '/pay/bkash.png' },
  nagad: { label: 'Nagad', color: '#EC1C24', logo: '/pay/nagad.png' },
  rocket: { label: 'Rocket', color: '#8C3494', logo: '/pay/rocket.svg' },
  upay: { label: 'Upay', color: '#0054A6', logo: '/pay/upay.png' },
};
/** How the money is sent to that number */
export const SEND_TYPE = {
  personal: { label: 'Send Money', bn: 'সেন্ড মানি' },
  agent: { label: 'Cash Out', bn: 'ক্যাশ আউট' },
  merchant: { label: 'Payment', bn: 'পেমেন্ট' },
};
export const STATUS = {
  pending: { label: 'Waiting for admin', short: 'Pending', badge: 'badge-warning' },
  approved: { label: 'Coins added', short: 'Approved', badge: 'badge-success' },
  rejected: { label: 'Rejected', short: 'Rejected', badge: 'badge-error' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', badge: 'badge-ghost' },
};

/** ৳ amount: "৳250", "৳12.50" */
export const taka = (n) => `৳${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(n) || 0)}`;

/** Free extra coins for this many coins (the same rule as the server, which decides): s = /coins/settings */
export const bonusOf = (s, coins) => {
  if (!s?.bonus) return 0;
  const amount = Math.round(coins * s.unitPrice * 100) / 100;
  return amount >= s.bonus.min ? Math.floor((coins * s.bonus.percent) / 100) : 0;
};

export const COINS_CHANGED = 'medidesk:coins-changed';
// Admin answered an order (the menu's waiting count)
export const COIN_ORDERS_CHANGED = 'medidesk:coin-orders-changed';

/**
 * A user with an order waiting: every 30 seconds it is asked again; when an admin approves it the coins show
 * at once (with confetti), when one rejects it the reason shows. Mounted in the layout.
 */
export function useCoinOrderWatch(user, refreshUser) {
  const known = useRef(null); // order id -> status, as last seen
  const off = !user || isAdmin(user);
  useEffect(() => {
    if (off) return undefined;
    let alive = true;
    let timer = null;
    const look = () =>
      api.get('/coins/orders/mine').then(
        ({ data }) => {
          if (!alive) return;
          const before = known.current;
          known.current = new Map(data.orders.map((o) => [o._id, o.status]));
          if (before) {
            for (const o of data.orders) {
              if (before.get(o._id) !== 'pending') continue;
              if (o.status === 'approved') {
                toast.success(`${o.coinsGiven} কয়েন যোগ হয়েছে! এখন আপনার ${o.balanceAfter ?? ''} কয়েন`, { duration: 7000, icon: '🪙' });
                confetti({ particleCount: 140, spread: 80, origin: { y: 0.3 } });
                refreshUser().catch(() => {});
                window.dispatchEvent(new Event(COINS_CHANGED));
              } else if (o.status === 'rejected') {
                toast.error(`কয়েনের অর্ডার বাতিল হয়েছে: ${o.reason}`, { duration: 10000 });
                window.dispatchEvent(new Event(COINS_CHANGED));
              }
            }
          }
          // Asked again only while one waits
          clearTimeout(timer);
          if (data.orders.some((o) => o.status === 'pending')) timer = setTimeout(look, 30000);
        },
        () => {
          clearTimeout(timer);
          timer = setTimeout(look, 60000);
        }
      );
    look();
    // A new order was placed: start watching
    const again = () => look();
    window.addEventListener(COINS_CHANGED, again);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener(COINS_CHANGED, again);
    };
  }, [off, refreshUser]);
}
