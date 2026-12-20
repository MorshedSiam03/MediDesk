import { useNavigate } from 'react-router-dom';
import { Sparkles, Coins, ListChecks, BellRing, ChartColumn, Smartphone, ArrowRight, PartyPopper } from 'lucide-react';
import { AnimatedModal } from './ui';
import { pointsFor } from '../../lib/whatsNew';

const ICON = { coins: Coins, list: ListChecks, bell: BellRing, chart: ChartColumn, phone: Smartphone };
const TINT = {
  coins: 'bg-amber-400/15 text-amber-600 dark:text-amber-300',
  list: 'bg-primary/10 text-primary',
  bell: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  chart: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  phone: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
};

/** "What's new": the updates this user has not seen, once after MediDesk opens (or from the menu) */
export default function WhatsNew({ list, user, onClose }) {
  const navigate = useNavigate();
  const go = (to) => {
    onClose();
    navigate(to);
  };
  return (
    <AnimatedModal
      open={!!list}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="size-5 text-amber-500" /> What&apos;s new
        </span>
      }
    >
      {list && (
        <div className="space-y-5">
          {list.map((u) => (
            <section key={u.id}>
              <div className="mb-3 flex items-start gap-3 rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-4">
                <PartyPopper className="mt-0.5 size-6 shrink-0 text-primary" />
                <div>
                  <p className="font-display text-base font-bold leading-snug">{u.title}</p>
                  <p className="text-xs text-base-content/60">{u.date}</p>
                </div>
              </div>
              <ul className="space-y-2">
                {pointsFor(u, user).map((p) => {
                  const Icon = ICON[p.icon] || Sparkles;
                  return (
                    <li key={p.title} className="flex gap-3 rounded-xl border border-base-300/70 p-3">
                      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${TINT[p.icon] || TINT.list}`}>
                        <Icon className="size-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{p.title}</p>
                        <p className="mt-0.5 text-sm text-base-content/70">{p.text}</p>
                        {p.to && (
                          <button type="button" className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" onClick={() => go(p.to)}>
                            {p.cta || 'দেখুন'} <ArrowRight className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {/* Always in sight at the bottom of the box while the list scrolls */}
          <div className="sticky -bottom-6 -mx-6 -mb-6 border-t border-base-300/70 bg-base-100 px-6 pb-6 pt-3">
            <button type="button" className="btn btn-primary w-full" onClick={onClose}>
              Got it
            </button>
          </div>
        </div>
      )}
    </AnimatedModal>
  );
}
