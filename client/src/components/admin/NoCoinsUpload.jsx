import { Link } from 'react-router-dom';
import { FaCoins, FaLock } from 'react-icons/fa6';

/** In place of a passport / file upload while a staff user has no coin left: it stays shut until coins come */
export default function NoCoinsUpload({ compact = false }) {
  return (
    <div
      role="status"
      className={`flex items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 text-left ${compact ? 'px-3 py-2' : 'flex-wrap px-4 py-3'}`}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/20 text-warning">
        <FaLock />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">কয়েন শেষ — আপলোড বন্ধ</p>
        {!compact && <p className="text-xs text-base-content/60">পাসপোর্ট বা ফাইল আপলোড করতে কয়েন কিনুন।</p>}
      </div>
      <Link to="/coins" className="btn btn-sm btn-warning shrink-0">
        <FaCoins /> Buy coins
      </Link>
    </div>
  );
}

/** What a blocked upload says (toast) */
export const NO_COINS_UPLOAD = 'কয়েন শেষ — পাসপোর্ট/ফাইল আপলোড করতে কয়েন কিনুন';
