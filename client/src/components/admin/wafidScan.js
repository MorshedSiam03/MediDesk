import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { rotateImage } from './ImageViewer';

// Wafid booking's own passport reader: only the data page, only what Wafid's form needs
// (names, passport number, birth, gender, issue / expiry dates, issue place, National ID).
// Separate from the MiGRAMS scan: AI on the server at /wafid/scan; without it, the MRZ in the browser.

export const SCAN_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

async function toJpegBase64(file, max = 2000) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const url = c.toDataURL('image/jpeg', 0.88);
  return url.slice(url.indexOf(',') + 1);
}

/** AI on the server -> { candidate, verified }; err.code NO_AI | AI_LIMIT | AI_FAILED */
async function readWithAi(images) {
  const payload = { images: await Promise.all(images.slice(0, 2).map(async (img) => ({ mimeType: 'image/jpeg', data: await toJpegBase64(img) }))) };
  try {
    const { data } = await api.post('/wafid/scan', payload, { timeout: 120000 });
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
 * onFilled(candidateFields) gets what was read.
 */
export function useWafidScan(onFilled) {
  const [state, setState] = useState({ status: 'idle', progress: 0, found: 0 });
  const [previews, setPreviews] = useState([]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const pagesRef = useRef([]);
  const filled = useRef(onFilled);
  filled.current = onFilled;

  const run = async (files, isPages = false) => {
    setState({ status: 'scanning', progress: 1, found: 0, ai: true });
    try {
      const { scanPassport, pdfToImages } = await import('../../lib/passportScan');
      const images = [];
      if (isPages) images.push(...files);
      else for (const f of files) images.push(...(f.type === 'application/pdf' ? await pdfToImages(f, 2) : [f]));
      if (!images.length) throw new Error('No page found in the file');
      pagesRef.current = images;
      if (!isPages) setPreviews(images.map((img) => URL.createObjectURL(img)));

      try {
        const { candidate } = await readWithAi(images);
        const found = Object.keys(candidate || {}).length;
        if (found >= 3) {
          filled.current(candidate, false);
          setState({ status: 'done', progress: 100, found, ai: true });
          toast.success('Read from the passport — please check the highlighted fields');
          return;
        }
      } catch (e) {
        if (e.code === 'AI_LIMIT') toast('AI limit for today is used up — using the slower reader', { icon: 'ℹ️' });
        else if (e.code !== 'NO_AI') toast(`AI could not read it (${e.message}) — using the slower reader`, { icon: 'ℹ️' });
      }

      // Without AI: the MRZ lines, read in the browser
      setState((s) => ({ ...s, ai: false }));
      let best = {};
      for (let i = 0; i < images.length; i++) {
        const r = await scanPassport(images[i], (p) =>
          setState((s) => ({ ...s, progress: Math.min(99, Math.round(((i + p / 100) / images.length) * 100)) }))
        );
        const got = fromMrz(r);
        if (Object.keys(got).length > Object.keys(best).length) best = got;
        if (best.passportNumber) break;
      }
      const found = Object.keys(best).length;
      if (!found) {
        setState({ status: 'failed', progress: 100, found: 0 });
        return toast.error('Could not read the passport — please type the details');
      }
      filled.current(best, true);
      setState({ status: 'done', progress: 100, found, partial: true });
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
    if (files.some((f) => !SCAN_TYPES.includes(f.type))) return toast.error('Please use JPG, PNG, WEBP or PDF');
    if (files.some((f) => f.size > 25 * 1024 * 1024)) return toast.error('Each file must be 25MB or smaller');
    run(files.slice(0, 2));
  };
  const rescan = async (rots) => run(await Promise.all(pagesRef.current.map((img, i) => rotateImage(img, rots[i] || 0))), true);
  const clear = () => {
    setPreviews([]);
    pagesRef.current = [];
    setState({ status: 'idle', progress: 0, found: 0 });
  };
  return { take, rescan, clear, state, previews };
}
