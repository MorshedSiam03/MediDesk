/**
 * A short name for the device a login came from, read from its browser's User-Agent:
 * { browser: 'Chrome 131', os: 'Windows', type: 'desktop' | 'phone' | 'tablet' }.
 * Only a guess: browsers can say anything there.
 */
export function describeDevice(ua = '') {
  const s = String(ua);
  const ver = (re) => (s.match(re)?.[1] || '').split('.')[0];

  let browser = 'Browser';
  if (/Edg(e|A|iOS)?\//.test(s)) browser = `Edge ${ver(/Edg(?:e|A|iOS)?\/([\d.]+)/)}`;
  else if (/OPR\/|Opera/.test(s)) browser = `Opera ${ver(/OPR\/([\d.]+)/)}`;
  else if (/SamsungBrowser\//.test(s)) browser = `Samsung Internet ${ver(/SamsungBrowser\/([\d.]+)/)}`;
  else if (/Firefox\/|FxiOS\//.test(s)) browser = `Firefox ${ver(/(?:Firefox|FxiOS)\/([\d.]+)/)}`;
  else if (/Chrome\/|CriOS\//.test(s)) browser = `Chrome ${ver(/(?:Chrome|CriOS)\/([\d.]+)/)}`;
  else if (/Safari\//.test(s) && /Version\//.test(s)) browser = `Safari ${ver(/Version\/([\d.]+)/)}`;
  else if (/curl|axios|node|python|postman/i.test(s)) browser = 'App / script';

  let os = 'Unknown system';
  if (/Windows NT/.test(s)) os = 'Windows';
  else if (/Android/.test(s)) os = `Android ${ver(/Android ([\d.]+)/)}`.trim();
  else if (/iPhone|iPod/.test(s)) os = 'iPhone';
  else if (/iPad/.test(s)) os = 'iPad';
  else if (/CrOS/.test(s)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(s)) os = 'Mac';
  else if (/Linux/.test(s)) os = 'Linux';

  const type = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? 'tablet' : /Mobi|iPhone|Android/.test(s) ? 'phone' : 'desktop';
  return { browser: browser.trim(), os, type };
}
