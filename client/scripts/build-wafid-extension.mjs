// Packs the "MediDesk Wafid" Chrome extension into public/medidesk-wafid-extension.zip (downloaded from the
// Wafid booking page). On Wafid's booking page it fills the form from the #medidesk=... part of the link
// MediDesk opens. The fill code is the same one the bookmark uses (src/lib/wafidFill.js).
// Auto update: Chrome does not update an extension added with "Load unpacked", so the extension is only a
// loader. Each time, it loads the newest fill code from the MediDesk site that opened Wafid (public/wafid-fill.js,
// written here too), if that site is on its list; otherwise, or if the site cannot be reached, it runs its own copy.
// The list: the Vercel production domain (set by Vercel while building) and any in WAFID_ORIGINS (comma
// separated). https only: from localhost (development) the extension simply runs its own copy at once.
// Save in the background: MediDesk's "Create Pay Link" asks the extension (bridge-md.js, on MediDesk's
// pages) to open Wafid in a minimized window (background.js). The fill code fills it and presses Save and
// continue; when Wafid shows the payment page, the extension closes the window and gives MediDesk the link.
// Runs before "npm run dev" and "npm run build" (predev / prebuild).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FILL_SOURCE } from '../src/lib/wafidFill.js';
import { WAFID_EXT_VERSION } from '../src/lib/wafid.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, '..', 'public', 'medidesk-wafid-extension.zip');

// MediDesk's own addresses (the Vercel project answers on both), so the extension works from either
const KNOWN = ['https://medidesk-bd.vercel.app', 'https://medidesk-ten.vercel.app'];
const origins = [
  ...KNOWN,
  process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ...String(process.env.WAFID_ORIGINS || '').split(','),
]
  .map((o) => String(o || '').trim().replace(/\/+$/, ''))
  .filter((o, i, all) => o.startsWith('https://') && all.indexOf(o) === i); // Wafid's page (https) may not load code from http or localhost

const loader = `// MediDesk Wafid: fills the booking form when MediDesk opens this page.
// Loads the newest fill code from MediDesk (so it updates by itself); runs its own copy if it cannot.
(function () {
  var H = '#medidesk=', ALLOW = ${JSON.stringify(origins)};
  var go = function () {
    var src = '', sent = null;
    try { sent = JSON.parse(sessionStorage.getItem('mdWafidSent') || 'null'); } catch (e) {}
    if (location.hash.indexOf(H) !== 0 && !sent) return; // not opened from MediDesk
    if (sent) src = sent.src || '';
    try { src = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(H.length).replace(/-/g, '+').replace(/_/g, '/'))))).src || ''; } catch (e) {}
    var own = function () { (${FILL_SOURCE})(true); };
    if (ALLOW.indexOf(src) < 0) return own();
    var s = document.createElement('script');
    s.src = src + '/wafid-fill.js?t=' + Date.now();
    s.onerror = own;
    document.documentElement.appendChild(s);
    // Not there in 5 s (slow or blocked): run our own copy. Only one of them fills: the first takes the
    // details out of the link, and the other then finds none and stops.
    setTimeout(own, 5000);
  };
  go();
  // A page the extension opened ahead of time (Wafid's page takes about 7 s to come): the details arrive
  // later, as a new #medidesk=... on the same page
  window.addEventListener('hashchange', function () { if (location.hash.indexOf(H) === 0) go(); });
})();
`;

// The newest fill code, served by the MediDesk site: for the extension and for the bookmark
const pub = path.join(root, '..', 'public');
fs.writeFileSync(path.join(pub, 'wafid-fill.js'), `/* MediDesk Wafid fill code (extension) */\n(${FILL_SOURCE})(true);\n`);
fs.writeFileSync(path.join(pub, 'wafid-fill-bm.js'), `/* MediDesk Wafid fill code (bookmark) */\n(${FILL_SOURCE})(false);\n`);

const EXT_VERSION = WAFID_EXT_VERSION; // one number, in src/lib/wafid.js (the page shows it on the download button)
const WAFID_MATCHES = ['https://wafid.com/*', 'https://www.wafid.com/*'];
// MediDesk's pages, where "Create Pay Link" asks the extension to save in the background (any port on localhost)
const MD_MATCHES = [...origins.map((o) => o + '/*'), 'http://localhost/*', 'http://127.0.0.1/*'];

// On MediDesk: tells the page the extension is there, and passes "save this candidate" jobs to background.js
const bridgeMd = `// MediDesk Wafid: lets MediDesk save a candidate on Wafid in the background
(function () {
  document.documentElement.setAttribute('data-md-wafid-ext', chrome.runtime.getManifest().version);
  var port = null, ping = null;
  var connect = function () {
    port = chrome.runtime.connect({ name: 'md-wafid' });
    port.onMessage.addListener(function (m) { window.postMessage({ mdWafidDone: m }, location.origin); });
    port.onDisconnect.addListener(function () { port = null; clearInterval(ping); });
    // Keeps the extension awake while Wafid saves
    ping = setInterval(function () { try { port && port.postMessage({ type: 'ping' }); } catch (e) {} }, 20000);
  };
  window.addEventListener('message', function (e) {
    var d = e.source === window && e.data, j = d && d.mdWafidJob, warm = d && d.mdWafidWarm;
    if (!j && !warm) return;
    // A copy left from before the extension was reloaded can no longer reach it: the new copy answers
    try { if (!port) connect(); } catch (x) { return; }
    if (warm) port.postMessage({ type: 'warm', url: String(warm.url || '') });
    else port.postMessage({ type: 'start', job: String(j.job || ''), url: String(j.url || '') });
  });
  // A pay link made in a tab "Fill on Wafid" opened (1.6): background.js hands it to MediDesk's open pages.
  // And whether that tab's form was filled (1.6.3): a coin taken for it comes back if not.
  chrome.runtime.onMessage.addListener(function (m) {
    if (m && m.type === 'fill') window.postMessage({ mdWafidDone: { type: 'fill', job: String(m.job || ''), ok: true, link: String(m.link || ''), center: String(m.center || '') } }, location.origin);
    if (m && m.type === 'filled') window.postMessage({ mdWafidDone: { type: 'filled', job: String(m.job || ''), ok: !!m.ok, msg: String(m.msg || '') } }, location.origin);
  });
})();
`;

// On Wafid: passes the fill code's result (it runs in the page, without the extension's API) to background.js
const bridgeWafid = `// MediDesk Wafid: passes the fill code's result to the extension
window.addEventListener('message', function (e) {
  var r = e.source === window && e.data && e.data.mdWafidResult;
  if (!r) return;
  try { chrome.runtime.sendMessage({ type: 'result', job: String(r.job || ''), ok: !!r.ok, msg: String(r.msg || ''), link: String(r.link || ''), center: String(r.center || '').slice(0, 200), paid: !!r.paid, filled: !!r.filled }); } catch (x) {}
});
`;

// Opens Wafid in a minimized window for each job, waits for the payment page (or a failure), closes it
const background = `// MediDesk Wafid: saves candidates on Wafid in a minimized window and gives MediDesk the payment link
var WAFID = new RegExp('^https://(www[.])?wafid[.]com/');
var PAY = new RegExp('/appointment/[^/]+/pay/?$');
var jobs = new Map(); // Wafid tab id -> job
// Wafid's booking page takes about 7 s to come. MediDesk asks for one ahead of time (when a candidate has a
// passport number), and "Create Pay Link" then only fills it: { tabId, winId, url, at, ready, onReady }
var warm = null;
var WARM_MAX = 10 * 60 * 1000; // older than this: Wafid's form may have expired, open a new one
var ports = new Set();
var dropWarm = function (close) {
  if (!warm) return;
  var w = warm;
  warm = null;
  clearTimeout(w.timer);
  if (close) chrome.windows.remove(w.winId).catch(function () {});
};
var openWin = async function (url) {
  try { return await chrome.windows.create({ url: url, state: 'minimized' }); }
  catch (e) { return await chrome.windows.create({ url: url, focused: false }); }
};
var openWarm = async function (url) {
  if (!WAFID.test(url)) return;
  url = url.split('#')[0];
  if (warm && warm.url === url && Date.now() - warm.at < WARM_MAX - 60000) return; // one is ready
  dropWarm(true);
  var w = { url: url, at: Date.now(), ready: false };
  warm = w;
  try { var win = await openWin(url); } catch (e) { if (warm === w) warm = null; return; }
  w.winId = win.id;
  w.tabId = win.tabs && win.tabs[0] && win.tabs[0].id;
  w.timer = setTimeout(function () { if (warm === w) dropWarm(true); }, WARM_MAX);
  if (warm !== w) chrome.windows.remove(win.id).catch(function () {}); // replaced meanwhile
};
// The ready page, for a job: the tab, still on Wafid, and not too old; else null (a new window is opened)
var takeWarm = async function (url) {
  var w = warm;
  if (!w || !w.tabId || w.url !== url.split('#')[0] || Date.now() - w.at > WARM_MAX) return null;
  warm = null;
  clearTimeout(w.timer);
  try { var t = await chrome.tabs.get(w.tabId); if (!WAFID.test(t.url || t.pendingUrl || '')) throw 0; }
  catch (e) { chrome.windows.remove(w.winId).catch(function () {}); return null; }
  if (t.status === 'complete') w.ready = true; // it may have finished loading just now
  return w;
};
var MD = ${JSON.stringify(MD_MATCHES)};

// Installed or reloaded: Chrome does not add content scripts to tabs already open, so add the bridge to
// MediDesk's open tabs (else "Create Pay Link" there would not find the extension until the page is refreshed)
chrome.runtime.onInstalled.addListener(function () {
  chrome.tabs.query({ url: MD }, function (tabs) {
    (tabs || []).forEach(function (t) {
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge-md.js'] }).catch(function () {});
    });
  });
});

chrome.runtime.onConnect.addListener(function (port) {
  if (port.name !== 'md-wafid') return;
  ports.add(port);
  // MediDesk closed (no page of it left): the page kept ready is not needed
  port.onDisconnect.addListener(function () { ports.delete(port); if (!ports.size) dropWarm(true); });
  port.onMessage.addListener(async function (m) {
    if (m && m.type === 'warm') return openWarm(m.url);
    if (!m || m.type !== 'start') return;
    var send = function (r) { try { port.postMessage(Object.assign({ type: 'done', job: m.job }, r)); } catch (e) {} };
    if (!WAFID.test(m.url)) return send({ ok: false, msg: 'Not a Wafid link.' });
    var win, tabId, ready = await takeWarm(m.url);
    if (ready) {
      // The page is already open: give it the details (the same page, a new #medidesk=...); still loading: when it is done
      win = { id: ready.winId };
      tabId = ready.tabId;
      var fill = function () { chrome.tabs.update(tabId, { url: m.url }).catch(function () {}); };
      if (ready.ready) fill(); else ready.onReady = fill;
      pending.set(tabId, ready);
    } else {
      try { win = await openWin(m.url); }
      catch (e2) { return send({ ok: false, msg: 'Could not open Wafid: ' + e2.message }); }
      tabId = win.tabs && win.tabs[0] && win.tabs[0].id;
    }
    var job = { id: m.job, done: false };
    job.finish = function (r) {
      if (job.done) return;
      job.done = true;
      clearTimeout(job.timer);
      clearTimeout(job.wait);
      jobs.delete(tabId);
      pending.delete(tabId);
      send(r);
      chrome.windows.remove(win.id).catch(function () {});
    };
    job.timer = setTimeout(function () { job.finish({ ok: false, msg: 'Wafid did not answer in 2 minutes. Try again.' }); }, 120000);
    jobs.set(tabId, job);
    port.onDisconnect.addListener(function () { job.finish({ ok: false, msg: 'MediDesk was closed.' }); });
    send({ type: 'started' });
  });
});

var payLink = function (url) {
  try { var u = new URL(url); return PAY.test(u.pathname) ? u.origin + u.pathname : ''; } catch (e) { return ''; }
};
// Pages opened ahead of time that a job is waiting for (still loading)
var pending = new Map();
chrome.tabs.onUpdated.addListener(function (tabId, info, tab) {
  if (info.status === 'complete') {
    if (warm && warm.tabId === tabId) warm.ready = true;
    var p = pending.get(tabId);
    if (p && p.onReady) { var go = p.onReady; p.onReady = null; go(); }
  }
  // On the pay page: the link is there. Wait a little for the fill code to read the medical center (1.6)
  var job = jobs.get(tabId), link = job && payLink(info.url || tab.url || '');
  if (link && !job.payAt) { job.payAt = link; job.wait = setTimeout(function () { job.finish({ ok: true, link: link }); }, 12000); }
});
chrome.tabs.onRemoved.addListener(function (tabId) {
  if (warm && warm.tabId === tabId) dropWarm(false);
  var job = jobs.get(tabId);
  if (job) job.finish({ ok: false, msg: 'The Wafid window was closed.' });
});
chrome.runtime.onMessage.addListener(function (m, sender) {
  if (!m || m.type !== 'result' || !sender.tab) return;
  var job = jobs.get(sender.tab.id);
  // Not a background job: a tab "Fill on Wafid" opened (its job starts with f) got to its pay page, after the
  // person pressed Save. Give the link to MediDesk's open pages; the page that made the job saves it in the list.
  if (!job) {
    if (!/^f[a-z0-9]{6,30}$/.test(m.job || '') || !WAFID.test(sender.tab.url || '')) return;
    var toMd = function (msg) {
      chrome.tabs.query({ url: MD }, function (tabs) {
        (tabs || []).forEach(function (t) { chrome.tabs.sendMessage(t.id, msg).catch(function () {}); });
      });
    };
    var link = m.ok && payLink(m.link);
    if (link) return toMd({ type: 'fill', job: m.job, link: link, center: String(m.center || '').slice(0, 200) });
    // The form was filled, or could not be (1.6.3): MediDesk gives the coin back if not
    if (m.filled || !m.ok) toMd({ type: 'filled', job: m.job, ok: !!m.ok && !!m.filled, msg: String(m.msg || '').slice(0, 300) });
    return;
  }
  if (m.job && m.job !== job.id) return;
  if (m.ok && payLink(m.link)) job.finish({ ok: true, link: payLink(m.link), center: String(m.center || '').slice(0, 200), paid: !!m.paid });
  else if (!m.ok) job.finish({ ok: false, msg: m.msg || 'Wafid did not Link.' });
});
`;

const manifest = {
  manifest_version: 3,
  name: 'MediDesk Wafid',
  version: EXT_VERSION,
  description: "Fills Wafid's booking form with the candidate from MediDesk, and saves it in the background.",
  // The MediDesk mark (scripts/wafid-extension-icons): on chrome://extensions and the toolbar
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  action: { default_title: 'MediDesk Wafid', default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' } },
  background: { service_worker: 'background.js' },
  permissions: ['scripting'],
  host_permissions: [...WAFID_MATCHES, ...MD_MATCHES],
  content_scripts: [
    { matches: MD_MATCHES, js: ['bridge-md.js'], run_at: 'document_start' },
    { matches: WAFID_MATCHES, js: ['bridge-wafid.js'], run_at: 'document_start' },
    {
      matches: ['https://wafid.com/*/book-appointment/*', 'https://www.wafid.com/*/book-appointment/*', 'https://wafid.com/*/appointment/*', 'https://www.wafid.com/*/appointment/*'],
      js: ['fill.js'],
      run_at: 'document_idle',
      world: 'MAIN', // the page's own jQuery, so Wafid's scripts see every change
    },
  ],
};

const files = [
  ['MediDesk Wafid/manifest.json', JSON.stringify(manifest, null, 2)],
  ['MediDesk Wafid/fill.js', loader],
  ['MediDesk Wafid/background.js', background],
  ['MediDesk Wafid/bridge-md.js', bridgeMd],
  ['MediDesk Wafid/bridge-wafid.js', bridgeWafid],
  ...[16, 32, 48, 128].map((n) => [`MediDesk Wafid/icons/icon${n}.png`, fs.readFileSync(path.join(root, 'wafid-extension-icons', `icon${n}.png`))]),
  [
    'MediDesk Wafid/README.txt',
    'Install (once, in Chrome or Edge):\r\n' +
      '1. Unzip this file. Keep the "MediDesk Wafid" folder somewhere it will stay (e.g. Documents).\r\n' +
      '2. Open chrome://extensions (Edge: edge://extensions).\r\n' +
      '3. Turn on "Developer mode".\r\n' +
      '4. Click "Load unpacked" and choose the "MediDesk Wafid" folder.\r\n' +
      'Then in MediDesk press "Fill on Wafid" (the form fills itself) or "Create Pay Link" (saved in the\r\n' +
      'background; MediDesk shows the payment link).\r\n' +
      'Update: download the new zip, replace the files in the folder, press reload on chrome://extensions.\r\n',
  ],
];

// A plain zip (files stored, not compressed): enough for a few small files, no extra package
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const parts = [];
const central = [];
let offset = 0;
for (const [name, text] of files) {
  const data = Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8'); // the icons are bytes already
  const nameBuf = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(0, 8); // stored
  local.writeUInt32LE(0x00210000, 10); // fixed date (1 Jan 1980): same file every build
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  parts.push(local, nameBuf, data);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(20, 4);
  cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt32LE(0x00210000, 12);
  cen.writeUInt32LE(crc, 16);
  cen.writeUInt32LE(data.length, 20);
  cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(nameBuf.length, 28);
  cen.writeUInt32LE(offset, 42);
  central.push(cen, nameBuf);
  offset += 30 + nameBuf.length + data.length;
}
const cenBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cenBuf.length, 12);
end.writeUInt32LE(offset, 16);
// Each piece of code must parse (a lost backslash in the template above breaks it all)
for (const [name, text] of [['fill.js', loader], ['background.js', background], ['bridge-md.js', bridgeMd], ['bridge-wafid.js', bridgeWafid], ['wafid-fill.js', `(${FILL_SOURCE})(true);`], ['bookmark', `(${FILL_SOURCE.replace(/\n/g, '')})(false);`]]) {
  try {
    new Function(text);
  } catch (e) {
    throw new Error(`[wafid] ${name} does not parse: ${e.message}`);
  }
}
fs.writeFileSync(out, Buffer.concat([...parts, cenBuf, end]));
console.log('[wafid] extension ->', path.relative(process.cwd(), out), '· loads from', origins.join(', '));
