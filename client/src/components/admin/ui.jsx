import { useEffect, useRef } from 'react';
import { FaChevronLeft, FaChevronRight, FaInbox } from 'react-icons/fa6';

export function PageHeader({ title, sub, children }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-bold text-balance wrap-break-word md:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-base-content/60 sm:text-base">{sub}</p>}
      </div>
      {children && <div className="page-actions flex flex-wrap gap-2">{children}</div>}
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

export function Modal({ open, onClose, title, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose}>
      <div className={`modal-box ${wide ? 'max-w-3xl' : ''}`}>
        <form method="dialog">
          <button className="btn btn-circle btn-ghost btn-sm absolute right-3 top-3" aria-label="Close">
            ✕
          </button>
        </form>
        {title && <h3 className="mb-4 font-display text-lg font-bold">{title}</h3>}
        {open && children}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button>close</button>
      </form>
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
