import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCoins, FaArrowLeft } from 'react-icons/fa6';
import { useAuth } from '../../context/AuthContext';
import { hasCredit, NO_COINS } from '../../lib/roles';
import CoinRequestButton from './CoinRequest';

/**
 * Wraps the "new MiGRAMS form" and "new report" pages: a user (staff role) with no credit cannot open them.
 * The balance is checked with the server when the page opens, so credits an admin just gave count.
 * (The server checks again when saving.)
 */
export default function NeedCredit({ what, back, children }) {
  const { user, refreshUser } = useAuth();
  const [checking, setChecking] = useState(() => !hasCredit(user));

  useEffect(() => {
    let live = true;
    refreshUser()
      .catch(() => {})
      .finally(() => live && setChecking(false));
    return () => {
      live = false;
    };
  }, [refreshUser]);

  if (hasCredit(user)) return children;
  if (checking) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <span className="loading loading-ring loading-lg text-primary" />
      </div>
    );
  }
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="max-w-md rounded-3xl border border-base-300/80 bg-base-100 p-8 text-center shadow-sm">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-warning/15 text-2xl text-warning">
          <FaCoins />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold">No coins left</h1>
        <p className="mt-2 font-semibold text-error">{NO_COINS}</p>
        <p className="mt-2 text-base-content/70">
          Each new {what} uses 1 coin, and you have 0. Ask an admin to give you coins, then try again.
        </p>
        <p className="mt-1 text-sm text-base-content/55">You can still open and edit the ones already saved.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to={back} className="btn btn-ghost">
            <FaArrowLeft /> Back
          </Link>
          <CoinRequestButton className="btn btn-primary" />
        </div>
      </div>
    </div>
  );
}
