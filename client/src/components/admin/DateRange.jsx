import { useState } from 'react';
import { FaCalendarDays } from 'react-icons/fa6';
import { bdToday, bdMonth } from '../../lib/format';

/** yyyy-mm-dd (Bangladesh day) `n` days before today */
const daysAgo = (n) => {
  const [y, m, d] = bdToday().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
};

// The choices: each gives { from, to } (Bangladesh days, both counted); '' = no limit
export const RANGES = {
  all: ['All time', () => ({ from: '', to: '' })],
  today: ['Today', () => ({ from: bdToday(), to: bdToday() })],
  week: ['Last 7 days', () => ({ from: daysAgo(6), to: bdToday() })],
  month: ['This month', () => ({ from: bdMonth(0)[0], to: bdToday() })],
  last: ['Last month', () => ({ from: bdMonth(1)[0], to: bdMonth(1)[1] })],
  custom: ['Custom dates…', null],
};

/** The range state: [{ key, from, to }, set(key | { from, to })] */
export function useDateRange(start = 'all') {
  const [r, setR] = useState(() => ({ key: start, ...RANGES[start][1]() }));
  const set = (v) =>
    setR((old) => {
      if (typeof v === 'string') return v === 'custom' ? { ...old, key: 'custom', from: old.from || bdMonth(0)[0], to: old.to || bdToday() } : { key: v, ...RANGES[v][1]() };
      return { ...old, ...v, key: 'custom' };
    });
  return [r, set];
}

/** A range as words: "01 Dec 2026 – 20 Dec 2026", "All time" */
export const rangeText = (r) => (r.key !== 'custom' ? RANGES[r.key][0] : [r.from || '…', r.to || '…'].join(' – '));

/** The date filter: a select of ranges; "Custom dates…" shows two date boxes beside it */
export default function DateRange({ value, onChange, className = '' }) {
  return (
    <div className={`flex w-full flex-wrap items-center gap-2 sm:w-auto ${className}`}>
      <label className="select w-full sm:w-44">
        <FaCalendarDays className="opacity-50" />
        <select value={value.key} onChange={(e) => onChange(e.target.value)} aria-label="Dates">
          {Object.entries(RANGES).map(([k, [label]]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {value.key === 'custom' && (
        <span className="flex w-full items-center gap-1.5 sm:w-auto">
          <input type="date" className="input input-sm w-full sm:w-36" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ from: e.target.value })} aria-label="From" />
          <span className="text-base-content/50">–</span>
          <input type="date" className="input input-sm w-full sm:w-36" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ to: e.target.value })} aria-label="To" />
        </span>
      )}
    </div>
  );
}
