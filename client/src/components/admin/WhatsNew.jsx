import { useNavigate } from 'react-router-dom';
import { Sparkles, Coins, ListChecks, BellRing, ChartColumn, Smartphone, ChevronRight, Puzzle, PlayCircle } from 'lucide-react';
import { AnimatedModal } from './ui';
import { pointsFor } from '../../lib/whatsNew';

const ICON = { coins: Coins, list: ListChecks, bell: BellRing, chart: ChartColumn, phone: Smartphone, puzzle: Puzzle, video: PlayCircle };
const TINT = {
  coins: 'bg-amber-400/15 text-amber-600 dark:text-amber-300',
  list: 'bg-primary/10 text-primary',
  bell: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  chart: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  phone: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
  puzzle: 'bg-red-500/10 text-red-600 dark:text-red-300',
  video: 'bg-red-500/10 text-red-600 dark:text-red-300',
};

/** "What's new": the updates this user has not seen, once after MediDesk opens (or from the menu); fits one screen */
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
        <div className="space-y-3">
          {list.map((u) => (
            <section key={u.id}>
              <p className="mb-2 text-sm text-base-content/70">
                <b className="text-base-content">{u.title}</b> · {u.date}
              </p>
              <ul className="divide-y divide-base-300/70 overflow-hidden rounded-xl border border-base-300/70">
                {pointsFor(u, user).map((p) => {
                  const Icon = ICON[p.icon] || Sparkles;
                  const body = (
                    <>
                      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${TINT[p.icon] || TINT.list}`}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">{p.title}</span>
                        <span className="block text-xs leading-snug text-base-content/60 [@media(max-height:700px)]:hidden">{p.text}</span>
                      </span>
                      {p.to && <ChevronRight className="size-4 shrink-0 text-base-content/40 transition group-hover:translate-x-0.5 group-hover:text-primary" />}
                    </>
                  );
                  return (
                    <li key={p.title}>
                      {p.to ? (
                        <button type="button" className="group flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-primary/5" onClick={() => go(p.to)}>
                          {body}
                        </button>
                      ) : (
                        <div className="flex items-center gap-3 px-3 py-2">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <button type="button" className="btn btn-primary btn-sm w-full" onClick={onClose}>
            Got it
          </button>
        </div>
      )}
    </AnimatedModal>
  );
}
