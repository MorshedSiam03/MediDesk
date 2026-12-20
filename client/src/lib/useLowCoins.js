import { createElement as h, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { errMsg } from './api';
import { isAdmin } from './roles';
import { askForCoins } from '../components/admin/CoinRequest';

// Under this many coins a user is low (the server tells the admins at 2 and at 0)
export const COIN_LOW = 3;

/** The note: how many are left, and a button that tells the admins */
function lowNote(n) {
  toast(
    (t) =>
      h(
        'span',
        { className: 'flex flex-col gap-2' },
        h('span', null, n ? `মাত্র ${n}টি কয়েন বাকি — শেষ হলে নতুন বুকিং বা ফর্ম করা যাবে না।` : 'কয়েন শেষ — নতুন বুকিং বা ফর্ম করতে কয়েন লাগবে।'),
        h(
          'button',
          {
            type: 'button',
            className: 'btn btn-warning btn-xs self-start',
            onClick: () => {
              toast.dismiss(t.id);
              askForCoins().catch((e) => toast.error(errMsg(e)));
            },
          },
          'অ্যাডমিনের কাছে কয়েন চান'
        )
      ),
    { id: 'low-coins', icon: '🪙', duration: 9000 }
  );
}

/**
 * A user (not admin) with few coins is told: once when MediDesk opens (once per tab), and each time a coin
 * is spent while under 3.
 */
export default function useLowCoins(user) {
  const before = useRef(null);
  const n = user?.credits ?? null;
  const off = !user || isAdmin(user);
  useEffect(() => {
    if (off || n === null) return;
    const prev = before.current;
    before.current = n;
    if (n >= COIN_LOW) return;
    if (prev === null) {
      // MediDesk just opened
      try {
        if (sessionStorage.getItem('medidesk_low_coins_told')) return;
        sessionStorage.setItem('medidesk_low_coins_told', '1');
      } catch {
        /* ignore */
      }
      lowNote(n);
    } else if (n < prev) lowNote(n);
  }, [n, off]);
}
