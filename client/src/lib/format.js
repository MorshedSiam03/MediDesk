const moneyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export const money = (n) => `৳ ${moneyFmt.format(Number(n) || 0)}`;

// All dates and times are shown in Bangladesh time, whatever the device's own time zone is.
export const BD_TZ = 'Asia/Dhaka';

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: BD_TZ }) : '—';

/** Clock time in Bangladesh, e.g. '14:30' (pass options for other styles) */
export const fmtClock = (d, opts = { hour: '2-digit', minute: '2-digit' }) =>
  new Date(d).toLocaleTimeString('en-GB', { ...opts, timeZone: BD_TZ });

const bdParts = new Intl.DateTimeFormat('en-GB', { timeZone: BD_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const partsOf = (x) => Object.fromEntries(bdParts.formatToParts(x).map((p) => [p.type, p.value]));

/** yyyy-mm-dd (Bangladesh day) for <input type="date"> */
export const toInputDate = (d) => {
  if (!d) return '';
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  const p = partsOf(x);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Today in Bangladesh, yyyy-mm-dd */
export const bdToday = () => toInputDate(new Date());

/** Current hour (0–23) in Bangladesh */
export const bdHour = () => Number(partsOf(new Date()).hour) % 24;

/** [first day, last day] (yyyy-mm-dd) of the Bangladesh month `back` months ago (0 = this month) */
export function bdMonth(back = 0) {
  const [y, m] = bdToday().split('-').map(Number);
  const s = (x) => x.toISOString().slice(0, 10);
  return [s(new Date(Date.UTC(y, m - 1 - back, 1))), s(new Date(Date.UTC(y, m - back, 0)))];
}

export const METHOD_LABEL = { cash: 'Cash', bank: 'Bank', mobile: 'bKash/Nagad' };

/** '14:30' -> '2:30 PM' */
export const fmtTime = (t) => {
  const m = /^(\d{2}):(\d{2})$/.exec(t || '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
};

/** 'Exam: 01 Dec 2026, 10:30 AM' style text */
export const fmtExam = (s) => [s.examDate ? fmtDate(s.examDate) : '', fmtTime(s.examTime)].filter(Boolean).join(', ');

export function downloadCSV(filename, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** WhatsApp number theke +, space, dash sob baad diye shudhu digit rakhe. Local BD number (017...) -> 88017... */
export const waDigits = (n) => {
  const d = String(n || '').replace(/\D/g, '');
  return /^01\d{9}$/.test(d) ? '88' + d : d;
};
export const waLink = (n) => `https://wa.me/${waDigits(n)}`;
