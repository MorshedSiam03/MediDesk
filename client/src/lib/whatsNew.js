import { useCallback, useEffect, useState } from 'react';
import { isAdmin, can } from './roles';

// What's new: shown once after each update, the first time a user opens MediDesk after it.
// To announce an update, add an entry at the TOP with a new id (its date). Each point may say who it is for:
//   who: 'admin' (admins only) or 'staff' (not admins); module: 'wafid' | 'migrams' | 'reports' (users with it).
export const UPDATES = [
  {
    id: '2026-12-22b',
    date: '22 Dec 2026',
    title: 'কাজ না হলে কয়েন ফেরত',
    points: [
      { icon: 'coins', who: 'staff', module: 'wafid', title: 'কয়েন ফেরত', text: 'Pay Link তৈরি না হলে বা Wafid ফর্ম পূরণ না হলে কয়েন ফেরত আসে', to: '/wafid' },
      { icon: 'puzzle', module: 'wafid', title: 'এক্সটেনশন v1.6.3 বাধ্যতামূলক', text: 'Wafid booking পেজ থেকে নতুনটা নামিয়ে বসান', to: '/wafid' },
      { icon: 'coins', who: 'staff', title: 'কয়েন শেষ হলে আপলোড বন্ধ', text: 'পাসপোর্ট/ফাইল আপলোডের আগে কয়েন কিনে নিন', to: '/coins' },
    ],
  },
  {
    id: '2026-12-22',
    date: '22 Dec 2026',
    title: 'এক্সটেনশন সেটআপের ভিডিও',
    points: [
      { icon: 'video', module: 'wafid', title: 'ভিডিও দেখে সেটআপ করুন', text: 'Wafid booking → Extension: ধাপে ধাপে ভিডিও টিউটোরিয়াল', to: '/wafid' },
    ],
  },
  {
    id: '2026-12-20b',
    date: '20 Dec 2026',
    title: 'Wafid এক্সটেনশন v1.6.2 বাধ্যতামূলক',
    points: [
      { icon: 'puzzle', module: 'wafid', title: 'এক্সটেনশন আপডেট করুন', text: 'পুরোনো ভার্সনে বুকিং হবে না — Wafid booking পেজ থেকে নামিয়ে বসান', to: '/wafid' },
    ],
  },
  {
    id: '2026-12-20',
    date: '20 Dec 2026',
    title: 'কয়েন কেনা, নতুন বুকিং লিস্ট ও আরও',
    points: [
      { icon: 'coins', who: 'staff', title: 'নিজেই কয়েন কিনুন', text: 'bKash, Nagad, Rocket, Upay দিয়ে। ৳১০০০+ এ ১০% ফ্রি!', to: '/coins' },
      { icon: 'coins', who: 'admin', title: 'Coin orders', text: 'পেমেন্ট মিলিয়ে Approve করলেই কয়েন যোগ হয়', to: '/coin-orders' },
      { icon: 'list', module: 'wafid', title: 'নতুন বুকিং লিস্ট', text: 'রঙে স্ট্যাটাস, তারিখ ফিল্টার, Export, WhatsApp', to: '/wafid/bookings' },
      { icon: 'bell', module: 'wafid', title: 'পে লিংকের অ্যালার্ট', text: '২ মিনিট বাকি বা Complete হলে সাউন্ড', to: '/wafid/bookings' },
      { icon: 'chart', module: 'wafid', title: 'মেডিকেল সেন্টার রিপোর্ট', text: 'ড্যাশবোর্ডে কোন সেন্টারে কত বুকিং', to: '/' },
      { icon: 'phone', title: 'MediDesk অ্যাপ', text: 'ফোন বা কম্পিউটারে ইনস্টল করুন', to: '/profile' },
    ],
  },
];

const KEY = (user) => `medidesk_whats_new_${user?.id || 'me'}`;
export const WHATS_NEW_EVENT = 'medidesk:whats-new';

/** The points of an update this user can use */
export function pointsFor(update, user) {
  return update.points.filter((p) => (p.who === 'admin' ? isAdmin(user) : p.who === 'staff' ? !isAdmin(user) : true) && (!p.module || can(user, p.module)));
}

/**
 * The updates to show: the ones this user has not seen (only the newest for someone who has seen none),
 * once, a moment after MediDesk opens. The menu's "What's new" shows the newest two again.
 */
export function useWhatsNew(user) {
  const [list, setList] = useState(null);
  useEffect(() => {
    if (!user) return undefined;
    let seen = null;
    try {
      seen = localStorage.getItem(KEY(user));
    } catch {
      /* ignore */
    }
    const mine = UPDATES.filter((u) => pointsFor(u, user).length);
    const fresh = seen ? mine.filter((u) => u.id > seen) : mine.slice(0, 2);
    const t = fresh.length ? setTimeout(() => setList(fresh), 1200) : null;
    const again = () => setList(mine.slice(0, 2));
    window.addEventListener(WHATS_NEW_EVENT, again);
    return () => (clearTimeout(t), window.removeEventListener(WHATS_NEW_EVENT, again));
    // once per signed-in user (not again when their coins change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const close = useCallback(() => {
    try {
      localStorage.setItem(KEY(user), UPDATES[0].id);
    } catch {
      /* ignore */
    }
    setList(null);
  }, [user]);
  return [list, close];
}
