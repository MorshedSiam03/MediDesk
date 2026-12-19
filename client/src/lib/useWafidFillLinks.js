import { useEffect } from 'react';
import toast from 'react-hot-toast';
import api from './api';
import { takeFillJob, FILL_LINK_EVENT } from './wafid';

// A Wafid pay link: https://wafid.com/<lang>/appointment/<id>/pay/
const PAY_LINK = /^https:\/\/(www\.)?wafid\.com\/[a-z-]+\/appointment\/[^/?#]+\/pay\/?$/;

/**
 * While MediDesk is open: a pay link made in a tab "Fill on Wafid" opened (the person pressed Save there)
 * is saved in the booking list, as "Create Pay Link" does. Needs the extension 1.6+.
 */
export default function useWafidFillLinks(enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    const onMsg = async (e) => {
      const m = e.source === window && e.data && e.data.mdWafidDone;
      if (!m || m.type !== 'fill' || !m.ok || !PAY_LINK.test(m.link || '')) return;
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
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [enabled]);
}
