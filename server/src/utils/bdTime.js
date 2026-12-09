// Bangladesh time (UTC+6, no daylight saving). The server clock is UTC.
const OFFSET = 6 * 3600e3;

/** Start of today in Bangladesh, as a UTC Date */
export function bdDayStart(now = new Date()) {
  const bd = new Date(now.getTime() + OFFSET);
  return new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate()) - OFFSET);
}

/** Start of this month in Bangladesh, as a UTC Date */
export function bdMonthStart(now = new Date()) {
  const bd = new Date(now.getTime() + OFFSET);
  return new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), 1) - OFFSET);
}
