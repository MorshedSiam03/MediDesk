import { useCallback, useEffect, useState } from 'react';
import { isAdmin, can } from './roles';

// What's new: shown once after each update, the first time a user opens MediDesk after it.
// To announce an update, add an entry at the TOP with a new id (its date). Each point may say who it is for:
//   who: 'admin' (admins only) or 'staff' (not admins); module: 'wafid' | 'migrams' | 'reports' (users with it).
export const UPDATES = [
  {
    id: '2026-12-20',
    date: '20 Dec 2026',
    title: 'কয়েন কেনা, নতুন বুকিং লিস্ট আর আরও অনেক কিছু',
    points: [
      { icon: 'coins', who: 'staff', title: 'নিজেই কয়েন কিনুন', text: 'bKash, Nagad, Rocket বা Upay দিয়ে টাকা পাঠিয়ে TrxID দিন — অ্যাডমিন মিলিয়ে দেখলেই কয়েন যোগ হবে। ৳১০০০ বা বেশিতে ১০% কয়েন ফ্রি!', to: '/coins', cta: 'কয়েন কিনুন' },
      { icon: 'coins', who: 'admin', title: 'Coin orders', text: 'ইউজারদের কয়েন অর্ডার এখানে আসে। পেমেন্ট মিলিয়ে Approve করলেই কয়েন যোগ হয়। দাম, অফার, বোনাস ও পেমেন্ট নম্বর “Price & payment” থেকে বদলান।', to: '/coin-orders', cta: 'দেখুন' },
      { icon: 'list', module: 'wafid', title: 'নতুন বুকিং লিস্ট', text: 'প্রতিটি বুকিং আলাদা কার্ডে, বাঁ পাশের রঙে স্ট্যাটাস: সবুজ Complete, নীল চালু, ধূসর Expired। তারিখ দিয়ে খোঁজা, CSV/PDF Export আর WhatsApp এ শেয়ার।', to: '/wafid/bookings', cta: 'দেখুন' },
      { icon: 'bell', module: 'wafid', title: 'পে লিংকের অ্যালার্ট', text: 'লিংকের ২ মিনিট বাকি থাকলে আর Complete হলে সাউন্ড বাজে। ব্রাউজার নোটিফিকেশন চাইলে বুকিং লিস্টের ঘণ্টা বাটন থেকে চালু করুন।' },
      { icon: 'chart', module: 'wafid', title: 'মেডিকেল সেন্টার রিপোর্ট', text: 'ড্যাশবোর্ডে কোন সেন্টারে কতগুলো বুকিং হলো — আজ, এই সপ্তাহ বা এই মাস।', to: '/', cta: 'দেখুন' },
      { icon: 'phone', title: 'MediDesk অ্যাপ', text: 'ফোন বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন — My profile থেকে “Install”।', to: '/profile', cta: 'ইনস্টল' },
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
 * once, a moment after MediDesk opens. The menu's "What's new" shows the newest again.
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
    const fresh = (seen ? UPDATES.filter((u) => u.id > seen) : UPDATES.slice(0, 1)).filter((u) => pointsFor(u, user).length);
    const t = fresh.length ? setTimeout(() => setList(fresh), 1200) : null;
    const again = () => setList(UPDATES.slice(0, 1));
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
