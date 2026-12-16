// Form pieces shared by the MiGRAMS form and the medical report pages
import { FaWandMagicSparkles, FaCircleCheck } from 'react-icons/fa6';

/** Input in CAPITALS (the form needs "BLOCK LETTERS"). auto = filled from the passport (needs checking) */
export function Cap({ value, onChange, className = '', auto = false, ...rest }) {
  return (
    <input
      className={`input w-full uppercase transition-colors ${auto ? 'border-primary/40 bg-primary/5' : ''} ${className}`}
      value={value}
      onChange={(e) => onChange(e.target.value.toUpperCase())}
      {...rest}
    />
  );
}

/** Label + input. With auto, a "from passport" chip next to the label */
export function F({ label, auto, hint, className = '', children }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="flex items-center gap-2 text-sm font-medium text-base-content/75">
        {label}
        {auto && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
            <FaWandMagicSparkles className="size-2.5" /> Passport
          </span>
        )}
      </span>
      {children}
      {hint && <span className="text-xs text-base-content/50">{hint}</span>}
    </label>
  );
}

/** Side-by-side buttons (instead of a select): MALE / FEMALE, FATHER / MOTHER / SPOUSE */
export function Segmented({ options, value, onChange, auto }) {
  return (
    <div className={`grid gap-1 rounded-field border p-1 ${auto ? 'border-primary/40 bg-primary/5' : 'border-base-300 bg-base-200/60'}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = value === o;
        return (
          <button
            key={o}
            type="button"
            onClick={() => onChange(on ? '' : o)}
            className={`h-8 rounded-[calc(var(--radius-field)-2px)] px-2 text-xs font-semibold tracking-wide transition-all ${
              on ? 'bg-primary text-primary-content shadow-sm' : 'text-base-content/60 hover:bg-base-100 hover:text-base-content'
            }`}
            aria-pressed={on}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** One part of the form: letter badge (B, C), title, how many are filled */
export function Card({ letter, icon: Icon, title, sub, done, total, action, children }) {
  const complete = total && done === total;
  return (
    <section className="rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm md:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary to-cyan-700 text-white shadow-md shadow-primary/20">
            <Icon />
            <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-base-100 text-[10px] font-bold text-primary ring-2 ring-base-100">
              {letter}
            </span>
          </span>
          <div>
            <h2 className="font-display text-lg font-bold leading-tight">{title}</h2>
            {sub && <p className="text-xs text-base-content/55 sm:text-sm">{sub}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {action}
          {total > 0 && (
            <span className={`badge badge-soft gap-1 font-semibold ${complete ? 'badge-success' : 'badge-ghost'}`}>
              {complete && <FaCircleCheck className="size-3" />}
              {done}/{total}
            </span>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
