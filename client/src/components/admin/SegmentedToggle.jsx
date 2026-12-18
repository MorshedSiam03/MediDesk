import { useId } from 'react';
import { m as motion, useReducedMotion } from 'framer-motion';

/** The pill sliding from the old choice to the new one */
const PILL_SPRING = { type: 'spring', stiffness: 400, damping: 30 };

/**
 * Side-by-side choices with a pill that slides behind the chosen one (framer-motion layoutId):
 * cyan in form toggles, white in a tab bar (the look the tabs had before).
 *
 *   options    : ['MALE', 'FEMALE'] or [{ value, label }] (label may be any element)
 *   value      : the chosen option's value ('' = none)
 *   onChange   : (value) => void
 *   allowEmpty : pressing the chosen one again clears it (form toggles); tabs keep theirs
 *   variant    : 'field' (a form input: MALE / FEMALE) or 'tabs' (a tab bar)
 *   auto       : field filled from the passport (tinted border)
 */
export default function SegmentedToggle({ options, value, onChange, allowEmpty = false, variant = 'field', auto = false, className = '', ariaLabel }) {
  const id = useId(); // each toggle has its own pill
  const reduce = useReducedMotion();
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const tabs = variant === 'tabs';
  // tabs: daisyUI's tab bar look (a white tab on a gray bar); field: the form toggle (a cyan tab)
  const box = tabs
    ? 'tabs tabs-box tabs-sm'
    : `rounded-field border p-1 ${auto ? 'border-primary/40 bg-primary/5' : 'border-base-300 bg-base-200/60'}`;
  return (
    <div
      role={tabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`grid gap-1 ${box} ${className}`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? on : undefined}
            aria-pressed={tabs ? undefined : on}
            onClick={() => onChange(on && allowEmpty ? '' : o.value)}
            className={
              tabs
                ? `tab relative ${on ? 'text-base-content' : ''}`
                : `relative inline-flex h-8 items-center justify-center rounded-[calc(var(--radius-field)-2px)] px-2 text-xs font-semibold tracking-wide transition-colors ${
                    on ? 'text-primary-content' : 'text-base-content/60 hover:bg-base-100 hover:text-base-content'
                  }`
            }
          >
            {on && (
              <motion.span
                layoutId={`pill-${id}`}
                transition={reduce ? { duration: 0 } : PILL_SPRING}
                className={`absolute inset-0 ${tabs ? 'rounded-[var(--radius-field)] bg-base-100 shadow-sm' : 'rounded-[calc(var(--radius-field)-2px)] bg-primary shadow-sm'}`}
              />
            )}
            <span className="relative inline-flex items-center">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
