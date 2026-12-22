import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { rotateImage } from './ImageViewer';
import { NO_COINS_UPLOAD } from './NoCoinsUpload';

// Wafid booking's own passport reader: only the data page, only what Wafid's form needs
// (names, passport number, birth, gender, issue / expiry dates, issue place, National ID).
// Separate from the MiGRAMS scan: AI on the server at /wafid/scan; without it, the MRZ in the browser.

export const SCAN_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/**
 * How sharp a page is: the spread of its edges (variance of the Laplacian) on a 1000 px wide gray copy.
 * A sharp photo of a passport page gives hundreds; one blurred by 2-3 px (where the MRZ can no longer be
 * read) under 15.
 */
const BLURRY = 15;
function sharpness(src) {
  const W = 1000;
  const H = Math.max(1, Math.round((src.height * W) / src.width));
  const t = document.createElement('canvas');
  t.width = W;
  t.height = H;
  const g = t.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - W] - L[i + W];
      sum += v;
      sq += v * v;
      n++;
    }
  const mean = sum / n;
  return sq / n - mean * mean;
}

/**
 * A dim or washed-out photo: stretch its brightness so the darkest 1% is black and the lightest 1% white
 * (the same for all three colours, so they do not change). A page with good contrast is left as it is.
 */
function autoLevel(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++;
  const total = w * h;
  let lo = 0, hi = 255;
  for (let a = 0, acc = 0; a < 256; a++) if ((acc += hist[a]) > total * 0.01) { lo = a; break; }
  for (let a = 255, acc = 0; a >= 0; a--) if ((acc += hist[a]) > total * 0.01) { hi = a; break; }
  if (hi - lo >= 200 || hi - lo < 30) return false; // good already, or nothing to stretch (a blank page)
  const k = 255 / (hi - lo);
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = Math.max(0, Math.min(255, (d[i + j] - lo) * k));
  ctx.putImageData(img, 0, 0);
  return true;
}

/** A page for the AI: at most 2000 px, contrast fixed if it is poor, as JPEG; and how sharp it is */
async function prepPage(file, max = 2000) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const sharp = sharpness(c);
  autoLevel(ctx, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.9);
  return { data: url.slice(url.indexOf(',') + 1), sharp };
}

/** The page images, as the AI gets them, and whether every page is blurry */
const toPayload = async (images) => {
  const pages = await Promise.all(images.slice(0, 2).map((img) => prepPage(img)));
  return { payload: { images: pages.map((p) => ({ mimeType: 'image/jpeg', data: p.data })) }, blurry: pages.every((p) => p.sharp < BLURRY) };
};

/** The MRZ read in the browser from the pages (the first with a passport number its check digit confirms) */
async function mrzFromPages(images, onProgress = () => {}) {
  const { scanPassport } = await import('../../lib/passportScan');
  let best = {};
  for (let i = 0; i < images.length; i++) {
    const r = await scanPassport(images[i], (p) => onProgress(Math.min(99, Math.round(((i + p / 100) / images.length) * 100))));
    const got = fromMrz(r);
    if (Object.keys(got).length > Object.keys(best).length) best = got;
    if (best.passportNumber) break;
  }
  return best;
}

// What the Wafid form needs from a scan, and the three that must be right (as on the server)
const SENSITIVE = ['passportNumber', 'lastName', 'firstName'];
const WANTED = ['lastName', 'firstName', 'passportNumber', 'dateOfBirth', 'gender', 'passportIssueDate', 'passportExpiryDate', 'nationalId'];
const letters = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * The AI's reading checked against the browser's own MRZ reading (a separate reader, with check digits):
 * a field both say the same is verified; one they differ on is not (whatever the AI said), to be checked by
 * hand; one only the MRZ has is filled from it. -> { candidate, verified, sure }
 */
function withMrz(ai, mz) {
  const candidate = { ...ai.candidate };
  const verified = { ...(ai.verified || {}) };
  for (const k of ['passportNumber', 'dateOfBirth', 'passportExpiryDate', 'gender', 'lastName', 'firstName', 'nationalId']) {
    if (!mz[k]) continue;
    if (!candidate[k]) {
      candidate[k] = mz[k];
      continue;
    }
    const a = letters(candidate[k]), b = letters(mz[k]);
    // A long name is cut short in the MRZ: the full printed one starts with it
    const same = a === b || ((k === 'lastName' || k === 'firstName') && b.length >= 15 && a.startsWith(b));
    if (same) verified[k] = true;
    else delete verified[k];
  }
  return { ...ai, candidate, verified, sure: SENSITIVE.every((k) => verified[k]) && WANTED.every((k) => candidate[k]) };
}

/**
 * AI on the server -> { candidate, verified, sure }; err.code NO_AI | AI_LIMIT | AI_FAILED.
 * strong: a stronger model reads it again, put together with the first reading.
 */
async function readWithAi(payload, first) {
  try {
    const body = first ? { ...payload, strong: true, first: { candidate: first.candidate, verified: first.verified } } : payload;
    const { data } = await api.post('/wafid/scan', body, { timeout: 70000 });
    return data;
  } catch (e) {
    const err = new Error(e.response?.data?.message || e.message);
    err.code = e.response?.data?.code || (!e.response || e.response.status === 404 ? 'NO_AI' : 'AI_FAILED');
    throw err;
  }
}

/** The MRZ read in the browser -> the candidate fields it confirms (no issue date or place: not in the MRZ) */
function fromMrz(r) {
  if (!r?.passportNumberValid) return {};
  const out = { passportNumber: r.passportNumber };
  const two = (n) => String(n).padStart(2, '0');
  const day = (d) => (d instanceof Date && !Number.isNaN(d.getTime()) ? `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}` : '');
  if (day(r.dateOfBirth)) out.dateOfBirth = day(r.dateOfBirth);
  if (day(r.expiryDate)) out.passportExpiryDate = day(r.expiryDate);
  if (r.sex) out.gender = r.sex === 'Female' ? 'female' : 'male';
  // A passport with only one name: "." for the one that is not there (Wafid takes it)
  const name = (v) => (/^[A-Z ]+$/.test(v || '') ? v.trim() : '');
  if (name(r.surname) || name(r.givenNames)) {
    out.lastName = name(r.surname) || '.';
    out.firstName = name(r.givenNames) || '.';
  }
  if (r.nidNumberValid) out.nationalId = r.nidNumber;
  return out;
}

/**
 * The scan, for the page to lay out: take(files) reads them; state = { status: idle | scanning | done | failed,
 * progress, ai, found, partial }; previews = the page images (object URLs); rescan(rotations) reads them again turned.
 * onFilled(candidateFields, mrzOnly, verified) gets what was read; verified.passportNumber / lastName / firstName
 * are true only when the printed text and the MRZ agree.
 */
export function useWafidScan(onFilled, locked = false) {
  // No coin left (staff): no reading (the server refuses the AI too)
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const [state, setState] = useState({ status: 'idle', progress: 0, found: 0 });
  const [previews, setPreviews] = useState([]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const pagesRef = useRef([]);
  const filled = useRef(onFilled);
  filled.current = onFilled;

  const run = async (files, isPages = false) => {
    const t0 = Date.now();
    const secs = () => Math.max(0.1, (Date.now() - t0) / 1000);
    setState({ status: 'scanning', progress: 1, found: 0, ai: true });
    try {
      const { pdfToImages } = await import('../../lib/passportScan');
      const images = [];
      if (isPages) images.push(...files);
      else for (const f of files) images.push(...(f.type === 'application/pdf' ? await pdfToImages(f, 2) : [f]));
      if (!images.length) throw new Error('No page found in the file');
      pagesRef.current = images;
      if (!isPages) setPreviews(images.map((img) => URL.createObjectURL(img)));

      // The browser's own MRZ reader starts at once, beside the AI: a second, separate reading to check it by
      let mrzProgress = 0;
      const mrzRun = mrzFromPages(images, (p) => (mrzProgress = p)).catch(() => ({}));
      let mrz = null;
      const mrzBy = (ms) => Promise.race([mrzRun.then((m) => (mrz = m)), new Promise((r) => setTimeout(r, ms))]);

      // AI: a fast model first; checked against the MRZ reading. Still not sure of the passport number or a
      // name, or a field missing: a stronger model reads it again (and is checked against the MRZ too)
      let ai = null;
      let lastErr = null;
      const { payload, blurry } = await toPayload(images);
      if (blurry) toast('The photo looks blurry — if fields come out wrong, take it again in good light, held still', { icon: '📷', duration: 6000 });
      try {
        const r = await readWithAi(payload);
        if (Object.keys(r.candidate || {}).length >= 3) ai = r;
      } catch (e) {
        lastErr = e;
      }
      if (lastErr?.code === 'NO_COINS') {
        setState({ status: 'idle', progress: 0, found: 0 });
        return toast.error(NO_COINS_UPLOAD);
      }
      if (ai && !ai.sure) {
        await mrzBy(20000); // not sure: worth waiting for the MRZ reading (usually done by now)
        if (mrz) ai = withMrz(ai, mrz);
      }
      if (!ai?.sure && lastErr?.code !== 'NO_AI') {
        setState((s) => ({ ...s, strong: true }));
        try {
          const r = await readWithAi(payload, ai || { candidate: {}, verified: {} });
          if (Object.keys(r.candidate || {}).length >= 3) ai = r;
        } catch (e) {
          lastErr = ai ? null : e; // the first reading still stands
        }
      }
      if (ai) {
        // Sure already: the MRZ reading still checks it (a few seconds at most; it is usually done by now)
        await mrzBy(6000);
        if (mrz) ai = withMrz(ai, mrz);
        if (!ai.verified?.passportNumber && !mrz?.passportNumber)
          toast('The two lines at the bottom of the passport (MRZ) could not be read — include them in the photo', { icon: '📷', duration: 6000 });
        filled.current(ai.candidate, false, ai.verified || {});
        setState({ status: 'done', progress: 100, found: Object.keys(ai.candidate).length, ai: true, secs: secs() });
        toast.success(ai.sure ? 'Read from the passport — passport number and name verified' : 'Read from the passport — please verify the fields marked in red');
        return;
      }
      if (lastErr?.code === 'AI_LIMIT') toast('AI limit for today is used up — using the slower reader', { icon: 'ℹ️' });
      else if (lastErr && lastErr.code !== 'NO_AI') toast(`AI could not read it (${lastErr.message}) — using the slower reader`, { icon: 'ℹ️' });

      // Without AI: the MRZ lines, read in the browser (already started)
      setState((s) => ({ ...s, ai: false, progress: Math.max(s.progress, mrzProgress) }));
      const tick = setInterval(() => setState((s) => ({ ...s, progress: Math.max(s.progress, mrzProgress) })), 300);
      const best = await mrzRun.finally(() => clearInterval(tick));
      const found = Object.keys(best).length;
      if (!found) {
        setState({ status: 'failed', progress: 100, found: 0 });
        return toast.error('Could not read the passport — please type the details');
      }
      // One reading only (no printed text to compare with): passport number and names must be checked by hand
      filled.current(best, true, {});
      setState({ status: 'done', progress: 100, found, partial: true, secs: secs() });
      toast.success('Read the MRZ — type the issue date and place');
    } catch (e) {
      console.error(e);
      setState({ status: 'failed', progress: 100, found: 0 });
      toast.error('Scan failed (check your internet connection). Please type manually.');
    }
  };

  const take = (list) => {
    const files = [...(list || [])];
    if (!files.length || state.status === 'scanning') return;
    if (lockedRef.current) return toast.error(NO_COINS_UPLOAD);
    if (files.some((f) => !SCAN_TYPES.includes(f.type))) return toast.error('Please use JPG, PNG, WEBP or PDF');
    if (files.some((f) => f.size > 25 * 1024 * 1024)) return toast.error('Each file must be 25MB or smaller');
    run(files.slice(0, 2));
  };
  const rescan = async (rots) => (lockedRef.current ? toast.error(NO_COINS_UPLOAD) : run(await Promise.all(pagesRef.current.map((img, i) => rotateImage(img, rots[i] || 0))), true));
  const clear = () => {
    setPreviews([]);
    pagesRef.current = [];
    setState({ status: 'idle', progress: 0, found: 0 });
  };
  return { take, rescan, clear, state, previews };
}
