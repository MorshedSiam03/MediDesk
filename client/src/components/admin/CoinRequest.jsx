import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaHandHoldingDollar, FaPaperPlane } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { AnimatedModal } from './ui';

/** Tell the admins (their bell) that I need coins; a note is optional */
export async function askForCoins(note = '') {
  await api.post('/auth/me/coin-request', { note });
  toast.success('অ্যাডমিনকে জানানো হয়েছে — কয়েন দিলে এখানে দেখা যাবে', { duration: 5000 });
}

/** "Ask for coins": a button that opens a small box with an optional note */
export default function CoinRequestButton({ className = 'btn btn-warning btn-sm', label = 'Ask for coins' }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await askForCoins(note.trim());
      setOpen(false);
      setNote('');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <FaHandHoldingDollar /> {label}
      </button>
      <AnimatedModal open={open} onClose={() => !busy && setOpen(false)} title="Ask for coins">
        <form onSubmit={send} className="space-y-4">
          <p className="text-sm text-base-content/70">The admins get a note in their alerts. Add how many you need or how you paid, if you like.</p>
          <input
            className="input w-full"
            value={note}
            maxLength={120}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. 50 coins, paid by bKash"
            aria-label="Note for the admin"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? <span className="loading loading-spinner loading-sm" /> : <FaPaperPlane />} Send to admin
            </button>
          </div>
        </form>
      </AnimatedModal>
    </>
  );
}
