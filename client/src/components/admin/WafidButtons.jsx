import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { FaCheck, FaCopy, FaDownload, FaExpand, FaLink, FaRotateLeft, FaRotateRight, FaCircleCheck } from 'react-icons/fa6';
import { DURATION, EASE } from '../../lib/motion';

/*
 * The Wafid page's animated buttons. They only animate: what a click does comes from the page, unchanged.
 * Only transform and opacity move (and the check's stroke, which draws itself). With "reduce motion" on,
 * nothing moves. `motion-btn` keeps the CSS press (scale) and transform transition off these buttons,
 * which framer-motion moves instead.
 */

const TAP = { scale: 0.96 };
const FADE = { duration: DURATION.fast, ease: EASE };

/** The extension's Download / Update link: a springy bounce on click, the arrow drops, it rises on hover */
export function DownloadButton({ href, className = '', children }) {
  const reduce = useReducedMotion();
  const box = useAnimationControls();
  const icon = useAnimationControls();
  const bounce = async () => {
    if (reduce) return;
    icon.start({ y: [0, 4, 0], transition: { duration: 0.4, times: [0, 0.35, 1], ease: EASE } });
    // 1 → 0.9 → 1.08 → 1: a quick squeeze, then a spring (500 / 15) that overshoots and settles
    await box.start({ scale: 0.9, transition: { duration: 0.07, ease: 'easeOut' } });
    box.start({ scale: 1, transition: { type: 'spring', stiffness: 500, damping: 15, velocity: 3.6 } });
  };
  return (
    <motion.a
      href={href}
      download
      onClick={bounce}
      animate={box}
      whileHover={reduce ? undefined : { y: -2 }}
      whileTap={reduce ? undefined : TAP}
      transition={{ y: { duration: DURATION.fast, ease: EASE } }}
      className={`btn motion-btn hover-glow ${className}`}
    >
      <motion.span animate={icon} className="inline-flex">
        <FaDownload />
      </motion.span>
      {children}
    </motion.a>
  );
}

/** "↺ Next": the arrow turns a little on hover and spins once (-360°) on click */
export function NextButton({ onClick, className = '', ...rest }) {
  const reduce = useReducedMotion();
  const spin = useAnimationControls();
  const click = (e) => {
    if (!reduce) {
      spin.set({ rotate: 0 });
      spin.start({ rotate: -360, transition: { duration: 0.5, ease: EASE } }).then(() => spin.set({ rotate: 0 }));
    }
    onClick?.(e);
  };
  return (
    <motion.button type="button" whileTap={reduce ? undefined : TAP} className={`btn motion-btn group ${className}`} onClick={click} {...rest}>
      <motion.span animate={spin} className="inline-flex">
        <FaRotateLeft className="transition-transform duration-200 ease-out group-hover:-rotate-30 motion-reduce:transition-none motion-reduce:group-hover:rotate-0" />
      </motion.span>
      Next
    </motion.button>
  );
}

/** A padlock whose shackle lifts open when `open` */
function LockIcon({ open, reduce }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.05em]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <motion.path
        d="M8 11V7.5a4 4 0 0 1 8 0V11"
        initial={false}
        animate={{ y: open ? -3.5 : 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 600, damping: 18 }}
      />
      <rect x="5" y="11" width="14" height="10" rx="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A check mark that draws itself */
function DrawnCheck({ reduce }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.05em]" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path d="M4.5 12.5l5 5L19.5 7" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={reduce ? { duration: 0 } : { duration: 0.4, ease: EASE }} />
    </svg>
  );
}

/** A small burst of confetti from both sides of an element (none with "reduce motion") */
function burstFrom(el) {
  import('canvas-confetti').then(({ default: confetti }) => {
    const r = el?.getBoundingClientRect();
    if (!r) return;
    const y = (r.top + r.height / 2) / window.innerHeight;
    const common = { particleCount: 22, spread: 55, startVelocity: 24, ticks: 110, scalar: 0.7, gravity: 1.1, colors: ['#22c55e', '#22d3ee', '#14b8a6', '#facc15'], disableForReducedMotion: true };
    confetti({ ...common, angle: 135, origin: { x: r.left / window.innerWidth, y } });
    confetti({ ...common, angle: 45, origin: { x: r.right / window.innerWidth, y } });
  });
}

const LABEL = { lock: 'Create Pay Link', ready: 'Create Pay Link', loading: 'Creating link...', ok: 'Link created!', fail: 'Failed, try again' };
const SKIN = { ok: 'btn-success', fail: 'btn-error' };

/**
 * Create Pay Link, one button through every step:
 *  lock    — the form is not complete: a padlock, grey, with a thin bar showing how full the form is
 *  (unlock) — just turned on: the shackle lifts, the padlock becomes a link, one light sweep and a small pulse
 *  loading — saving on Wafid: pressed in a little, "Creating link..." with a spinner and a sheen; no second click
 *  ok      — green, a check that draws itself, "Link created!", confetti from both sides; normal again after 2.5 s
 *  fail    — red, a short shake, "Failed, try again"; normal again after 2 s
 * `blocked`: another job is running (the button is off, but not locked).
 * `result` is 'ok' or 'fail' once a save ends, with `resultAt` saying when.
 */
export function PayLinkButton({ ready, blocked = false, loading, pct, unlockAt, result, resultAt, onClick, title, className = '' }) {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  // The icon: lock → unlocking (shackle up) → link
  const [icon, setIcon] = useState(ready ? 'link' : 'lock');
  const [fresh, setFresh] = useState(0); // just unlocked: the sweep and pulse play once
  useEffect(() => {
    if (!ready) return setIcon('lock');
    if (reduce || !unlockAt || Date.now() - unlockAt > 1000) return setIcon('link');
    setIcon('unlocking');
    const t1 = setTimeout(() => {
      setIcon('link');
      setFresh(unlockAt);
    }, 260);
    const t2 = setTimeout(() => setFresh(0), 260 + 950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [ready, unlockAt, reduce]);

  // ok / fail stay a moment after the save ends, then the button is itself again
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!result || !resultAt) return undefined;
    setShown(result);
    if (result === 'ok') burstFrom(ref.current);
    const t = setTimeout(() => setShown(null), result === 'ok' ? 2500 : 2000);
    return () => clearTimeout(t);
  }, [result, resultAt]);
  useEffect(() => {
    if (loading) setShown(null);
  }, [loading]);

  const state = loading ? 'loading' : shown || (ready ? 'ready' : 'lock');
  const locked = state === 'lock';
  const variants = {
    lock: { scale: 1, x: 0 },
    ready: fresh && !reduce ? { scale: [1, 1.04, 1], x: 0, transition: { duration: 0.45, ease: EASE } } : { scale: 1, x: 0 },
    loading: { scale: 0.97, x: 0, transition: FADE },
    ok: { scale: 1, x: 0 },
    fail: reduce ? { scale: 1, x: 0 } : { scale: 1, x: [0, -6, 5, -4, 2, 0], transition: { duration: 0.3, ease: EASE } },
  };

  let glyph;
  if (state === 'loading') glyph = <span className="loading loading-spinner loading-xs" />;
  else if (state === 'ok') glyph = <DrawnCheck reduce={reduce} />;
  else if (state === 'fail') glyph = <FaRotateRight />;
  else if (icon === 'link') glyph = <FaLink />;
  else glyph = <LockIcon open={icon === 'unlocking'} reduce={reduce} />;
  const glyphKey = state === 'lock' || state === 'ready' ? (icon === 'link' ? 'link' : 'lock') : state;

  return (
    <motion.button
      ref={ref}
      type="button"
      className={`btn btn-sm motion-btn relative overflow-hidden ${SKIN[state] || 'btn-primary'} ${locked ? 'pay-locked' : ''} ${className}`}
      onClick={(e) => {
        if (blocked || state === 'loading' || state === 'ok') return e.preventDefault();
        onClick?.(e);
      }}
      disabled={locked || (blocked && !loading)}
      aria-busy={state === 'loading' || undefined}
      title={title}
      variants={variants}
      initial={false}
      animate={state}
      whileTap={reduce || locked || state === 'loading' ? undefined : TAP}
    >
      {/* Saving: a sheen keeps sliding across */}
      {state === 'loading' && !reduce && <span className="btn-sheen" aria-hidden="true" />}
      {/* Just unlocked: one sweep and a soft glow */}
      {fresh > 0 && state === 'ready' && (
        <span key={fresh} aria-hidden="true">
          <span className="btn-shimmer" />
          <span className="btn-glow" />
        </span>
      )}
      <span className={`relative inline-flex items-center gap-1.5 ${locked ? 'opacity-50' : ''}`}>
        <span className="inline-grid size-[1.05em] place-items-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={glyphKey}
              className="inline-flex"
              initial={reduce ? false : { opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.5 }}
              transition={FADE}
            >
              {glyph}
            </motion.span>
          </AnimatePresence>
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={LABEL[state]} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduce ? { duration: 0 } : { duration: 0.1 } }} transition={FADE}>
            {LABEL[state]}
          </motion.span>
        </AnimatePresence>
      </span>
      {/* How full the form is, while the button is locked */}
      <motion.span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-primary"
        initial={false}
        animate={{ scaleX: Math.max(0, Math.min(100, pct)) / 100, opacity: locked ? 1 : 0 }}
        transition={reduce ? { duration: 0 } : { duration: DURATION.slow, ease: EASE }}
      />
    </motion.button>
  );
}

/** The payment link, sliding up under the button, with a copy button that says "Copied!" */
export function PayLinkBox({ link }) {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => {
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1500);
      },
      () => window.prompt('Copy the link:', link)
    );
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: reduce ? { duration: 0 } : FADE }}
      transition={{ duration: DURATION.slow, ease: EASE }}
      className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-success/10 p-2 text-sm"
    >
      <FaCircleCheck className="shrink-0 text-success" />
      <span className="font-semibold text-success">Payment link</span>
      <a href={link} target="_blank" rel="noopener noreferrer" className="link min-w-0 flex-1 truncate font-mono text-xs">
        {link}
      </a>
      <motion.button type="button" whileTap={reduce ? undefined : TAP} className="btn btn-success btn-xs motion-btn min-w-[5.5rem]" onClick={copy} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={done ? 'ok' : 'copy'}
            className="inline-flex items-center gap-1"
            initial={reduce ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.7 }}
            transition={FADE}
          >
            {done ? (
              <>
                <FaCheck /> Copied!
              </>
            ) : (
              <>
                <FaCopy /> Copy
              </>
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <motion.a href={link} target="_blank" rel="noopener noreferrer" whileTap={reduce ? undefined : TAP} className="btn btn-outline btn-xs motion-btn">
        <FaExpand /> Open
      </motion.a>
    </motion.div>
  );
}
