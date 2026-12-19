import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, m as motion, useReducedMotion } from 'framer-motion';
import { modalMorph } from '../../lib/motion';
import { FaChevronLeft, FaChevronRight, FaInbox } from 'react-icons/fa6';

export function PageHeader({ title, sub, children }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-bold text-balance wrap-break-word md:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-base-content/60 sm:text-base">{sub}</p>}
      </div>
      {children && <div className="page-actions flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  );
}

const TONES = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  error: 'bg-error/10 text-error',
  warning: 'bg-warning/15 text-warning',
  info: 'bg-info/10 text-info',
  accent: 'bg-accent/20 text-accent-content',
  neutral: 'bg-base-200 text-base-content',
};

/** Number tile. Phones: 2 per row, so it is compact there (smaller text, icon on top-right corner). */
export function StatCard({ icon: Icon, label, value, sub, tone = 'primary', className = '' }) {
  return (
    <div className={`h-full rounded-box border border-base-300 bg-base-100 p-3.5 sm:p-5 ${className}`}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="text-xs leading-snug text-base-content/60 sm:text-sm">{label}</p>
          <p className="mt-1 truncate font-display text-lg font-bold sm:text-2xl">{value}</p>
          {sub && <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-base-content/50 sm:text-xs">{sub}</p>}
        </div>
        {Icon && (
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg sm:size-11 sm:rounded-xl ${TONES[tone]}`}>
            <Icon className="size-3.5 sm:size-4.5" />
          </span>
        )}
      </div>
    </div>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-2">
      <span className="text-sm text-base-content/60">
        Page {page} / {pages}
      </span>
      <div className="join">
        <button className="btn join-item btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <FaChevronLeft />
        </button>
        <button className="btn join-item btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          <FaChevronRight />
        </button>
      </div>
    </div>
  );
}

/*
 * Every modal in the app. A native <dialog> (on top of everything, keeps keyboard focus inside, gives it
 * back on close) with framer-motion inside it:
 *   open   scale 0.95 → 1 and opacity 0 → 1, a 220 ms tween with no bounce
 *   close  scale 1 → 0.96 and opacity 1 → 0, 160 ms; ✕, Escape and a click outside all close it the same
 *          way. The <dialog> itself closes once that has played.
 *   dark   the backdrop only fades (180 ms); it has no blur
 *   size   when the content changes size (Extension tabs) the box glides to the new size around its
 *          centre (layout, on the inner box); the content inside is not stretched
 * Smoothness: the dialog is opened (showModal) first, with nothing in it, and the box mounts a frame
 * later, so that work is done before the zoom starts. The zoom is on its own wrapper and animates the
 * `transform` itself with a tween, which framer-motion hands to the browser (it runs on the GPU, not
 * held up by React rendering the page). The size morph stays on the box inside, apart from it.
 * With "reduce motion" on, it all happens at once.
 */
const OPEN = { duration: 0.22, ease: [0.16, 1, 0.3, 1] };
const CLOSE = { duration: 0.16, ease: [0.4, 0, 1, 1] };
const MORPH = modalMorph;
const NONE = { duration: 0 };
const ZOOM_IN = 'scale(1) translateZ(0)';

export function AnimatedModal({ open, onClose, title, children, wide = false }) {
  const ref = useRef(null);
  const opener = useRef(null);
  const boxRef = useRef(null);
  const reduce = useReducedMotion();
  // The dialog is open (showModal done): only then does the box mount and zoom in
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!open) return setReady(false);
    if (d && !d.open) {
      opener.current = document.activeElement; // focus goes back here when it closes
      d.showModal();
    }
    const f = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(f);
  }, [open]);
  const shown = open && ready;
  const close = () => onClose?.();
  return (
    <dialog
      ref={ref}
      className="anim-modal"
      aria-label={typeof title === 'string' ? title : undefined}
      // Escape: play the closing animation instead of the browser closing it at once
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <AnimatePresence
        onExitComplete={() => {
          if (open || !ref.current?.open) return;
          ref.current.close();
          // ✕ (which had focus) is gone by now, so the browser may not give focus back by itself
          const back = opener.current;
          if (back?.isConnected && document.activeElement !== back) back.focus({ preventScroll: true });
        }}
      >
        {shown && (
          <motion.div
            key="backdrop"
            className="anim-modal-backdrop"
            onClick={close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? NONE : { duration: 0.18, ease: 'linear' }}
          />
        )}
        {shown && (
          // The zoom: transform and opacity only, as a tween the browser runs by itself
          <motion.div
            key="box"
            className="anim-modal-zoom"
            initial={{ opacity: 0, transform: 'scale(0.95) translateZ(0)' }}
            animate={{ opacity: 1, transform: ZOOM_IN, transition: reduce ? NONE : OPEN }}
            exit={{ opacity: 0, transform: 'scale(0.96) translateZ(0)', transition: reduce ? NONE : CLOSE }}
          >
            {/* LayoutGroup: content that appears later inside (a new tab's steps) makes the box measure itself again */}
            <LayoutGroup>
              <motion.div
                layout
                // While it changes size, the content is moved by transforms and looks taller than the box for a
                // moment: no scrollbar then (a class, not state, so nothing re-renders mid-animation)
                onLayoutAnimationStart={() => boxRef.current?.classList.add('is-morphing')}
                onLayoutAnimationComplete={() => boxRef.current?.classList.remove('is-morphing')}
                ref={boxRef}
                className={`modal-box anim-modal-box ${wide ? 'max-w-3xl' : ''}`}
                style={{ borderRadius: 16 }}
                transition={{ layout: reduce ? NONE : MORPH }}
              >
                {/* ✕ belongs to the box itself (not the content below, which a size change moves on its own), so it
                    stays in the box's corner while the box changes size; layout keeps it from being stretched */}
                <motion.button
                  type="button"
                  layout="position"
                  transition={{ layout: reduce ? NONE : MORPH }}
                  onClick={close}
                  className="btn btn-circle btn-ghost btn-sm absolute right-3 top-3 z-10"
                  aria-label="Close"
                >
                  ✕
                </motion.button>
                {/* only moves with the box, never stretched by its size change */}
                <motion.div layout="position" transition={{ layout: reduce ? NONE : MORPH }}>
                  {title && <h3 className="mb-4 font-display text-lg font-bold">{title}</h3>}
                  {children}
                </motion.div>
              </motion.div>
            </LayoutGroup>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}

export function Empty({ text = 'No data' }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-base-content/50">
      <FaInbox size={32} />
      <p>{text}</p>
    </div>
  );
}

export function Field({ label, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-sm font-medium text-base-content/70">{label}</span>
      {children}
    </label>
  );
}
