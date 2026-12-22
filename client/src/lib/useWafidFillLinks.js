import { useEffect } from 'react';
import toast from 'react-hot-toast';
import api from './api';
import { takeFillJob, FILL_LINK_EVENT, takeCharge, overdueCharges } from './wafid';

// A Wafid pay link: https://wafid.com/<lang>/appointment/<id>/pay/
const PAY_LINK = /^https:\/\/(www\.)?wafid\.com\/[a-z-]+\/appointment\/[^/?#]+\/pay\/?$/;

/** Gives back a coin taken for a fill / pay link that did not work out (the server decides if it still can) */
export async function giveCoinBack(id, info, setCredits, why) {
  const { data } = await api.post('/wafid/refund', { passport: info.passport, kind: info.kind, job: info.kind === 'fill' ? id : undefined }).catch(() => ({ data: null }));
  if (!data?.refunded) return false;
  setCredits?.(data.credits);
  toast(`${why} — ১ কয়েন ফেরত দেওয়া হয়েছে`, { icon: '↩️', duration: 6000 });
  return true;
}

/**
 * While MediDesk is open:
 *  - a pay link made in a tab "Fill on Wafid" opened (the person pressed Save there) is saved in the booking
 *    list, as "Create Pay Link" does (extension 1.6+);
 *  - the coin "Fill on Wafid" took comes back when that tab's form was not filled (extension 1.6.3 says so, or
 *    says nothing in 3 minutes), and a "Create Pay Link" coin left waiting (MediDesk closed while it ran) too.
 */
export default function useWafidFillLinks(enabled, setCredits) {
  useEffect(() => {
    if (!enabled) return undefined;
    const filled = (id) => {
      const info = takeCharge(id);
      if (info) api.post('/wafid/filled', { passport: info.passport, job: id }).catch(() => {});
    };
    const onMsg = async (e) => {
      const m = e.source === window && e.data && e.data.mdWafidDone;
      if (!m) return;
      if (m.type === 'filled') {
        if (m.ok) return filled(m.job);
        const info = takeCharge(m.job);
        if (info) giveCoinBack(m.job, info, setCredits, 'Wafid ফর্ম পূরণ হয়নি');
        return;
      }
      if (m.type !== 'fill' || !m.ok || !PAY_LINK.test(m.link || '')) return;
      filled(m.job); // a pay link came: the form was filled for sure
      const info = takeFillJob(m.job);
      if (!info) return; // not made here, or another MediDesk tab already saved it
      try {
        await api.put(`/wafid/candidates/${encodeURIComponent(info.passport)}`, {
          payLink: m.link,
          linkCenter: m.center || '',
          linkedFor: info.linkedFor || {},
        });
        toast.success(`${info.name || info.passport}: pay link saved in the booking list`);
        window.dispatchEvent(new CustomEvent(FILL_LINK_EVENT, { detail: { passport: info.passport, link: m.link, center: m.center || '' } }));
      } catch {
        toast.error(`${info.name || info.passport}: the pay link was made on Wafid, but not saved here`);
      }
    };
    // No word in time: it did not work out
    const sweep = () => {
      for (const id of overdueCharges()) {
        const info = takeCharge(id);
        if (info) giveCoinBack(id, info, setCredits, info.kind === 'fill' ? 'Wafid ফর্ম পূরণ হয়নি' : 'লিংক তৈরি হয়নি');
      }
    };
    sweep();
    const t = setInterval(sweep, 15000);
    window.addEventListener('message', onMsg);
    return () => {
      clearInterval(t);
      window.removeEventListener('message', onMsg);
    };
  }, [enabled, setCredits]);
}
