import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FaPassport, FaWandMagicSparkles, FaCircleCheck, FaTriangleExclamation, FaCloudArrowUp, FaRotateRight } from 'react-icons/fa6';
import { formFromScan, aiScanPassport } from '../../lib/migrams';
import ImageViewer, { rotateImage } from './ImageViewer';
import NoCoinsUpload, { NO_COINS_UPLOAD } from './NoCoinsUpload';
import { useAuth } from '../../context/AuthContext';
import { hasCredit } from '../../lib/roles';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** Scan a passport copy and fill the form */
export default function PassportScanBox({ onFilled, sub = 'Scan it to fill the form' }) {
  const inputRef = useRef(null);
  const { user } = useAuth();
  // No coin left (staff): no upload (the server refuses the AI scan too)
  const locked = !hasCredit(user);
  const [state, setState] = useState({ status: 'idle', progress: 0, msg: '', found: [] });
  const [drag, setDrag] = useState(false);
  // Passport images (each page of a PDF): shown to compare with the form
  const [previews, setPreviews] = useState([]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  // Page images (to rotate and scan again)
  const pagesRef = useRef([]);

  const run = async (files) => {
    setState({ status: 'scanning', progress: 1, msg: 'Starting...', found: [] });
    try {
      const { scanPassport, scanPassportDetails, pdfToImages } = await import('../../lib/passportScan');
      // For a PDF, turn each page into an image
      const images = [];
      for (const f of files) {
        if (f.type === 'application/pdf') {
          setState((s) => ({ ...s, msg: 'Opening PDF...' }));
          images.push(...(await pdfToImages(f)));
        } else images.push(f);
      }
      if (!images.length) throw new Error('No page found in the file');
      pagesRef.current = images;
      setPreviews(images.map((img) => URL.createObjectURL(img)));

      // 1) AI (Gemini on the server): most accurate. If not set up / it fails, the browser OCR below.
      setState((s) => ({ ...s, progress: 10, msg: 'Reading with AI...', ai: true }));
      try {
        const { form: aiForm, verified } = await aiScanPassport(images);
        const found = Object.keys(aiForm);
        if (found.length >= 3) {
          onFilled(aiForm);
          setState({ status: 'done', progress: 100, msg: '', found, ai: true, verified });
          toast.success('Filled from passport (AI) — please check every field');
          return;
        }
      } catch (e) {
        if (e.code === 'NO_COINS') {
          setState({ status: 'idle', progress: 0, msg: '', found: [] });
          return toast.error(NO_COINS_UPLOAD);
        }
        if (e.code === 'AI_LIMIT') toast('AI limit for today is used up — using the slower reader', { icon: 'ℹ️' });
        else if (e.code !== 'NO_AI') toast(`AI could not read it (${e.message}) — using the slower reader`, { icon: 'ℹ️' });
      }
      setState((s) => ({ ...s, ai: false }));

      let mrz = null;
      let personal = null;
      const count = (o) => Object.values(o || {}).filter(Boolean).length;
      let steps = images.length;
      let step = 0;
      const progress = (p, msg) =>
        setState((s) => ({ ...s, progress: Math.min(99, Math.round(((step + p / 100) / steps) * 100)), msg: msg || s.msg }));

      // 1) English OCR: "Personal data and emergency contact" page (baba, ma, address, emergency contact)
      //    and at the same time the MRZ lines at the bottom (passport no, name, date of birth, gender)
      for (const img of images) {
        const r = await scanPassportDetails(img, progress);
        if (r.personal && count(r.personal) > count(personal)) personal = r.personal;
        if (r.mrz?.passportNumberValid && !mrz) mrz = r.mrz;
        step++;
      }
      // 2) No MRZ (or no name): again with the MRZ model (slower, but reads poor images too)
      if (mrz && !mrz.name && !personal?.name) {
        steps += images.length;
        for (const img of images) {
          const r = await scanPassport(img, (p, msg) => progress(p, msg && `Name: ${msg}`));
          step++;
          if (r?.name && (!r.passportNumberValid || r.passportNumber === mrz.passportNumber)) {
            mrz = { ...mrz, name: r.name };
            break;
          }
        }
      }
      if (!mrz) {
        steps += images.length;
        for (const img of images) {
          const r = await scanPassport(img, (p, msg) => progress(p, msg && `Passport number: ${msg}`));
          if (r && (r.passportNumber || r.name) && (!mrz || (r.passportNumberValid && !mrz.passportNumberValid))) mrz = r;
          step++;
          if (mrz?.passportNumberValid) break;
        }
      }

      const filled = formFromScan(mrz, personal);
      const found = Object.keys(filled);
      if (!found.length) {
        setState({ status: 'failed', progress: 100, msg: '', found });
        toast.error('Could not read the passport — please type the details');
        return;
      }
      onFilled(filled);
      setState({ status: 'done', progress: 100, msg: '', found, partial: !personal || !mrz });
      toast.success('Filled from passport — please check every field');
    } catch (e) {
      console.error(e);
      setState({ status: 'failed', progress: 100, msg: '', found: [] });
      toast.error('Scan failed (check your internet connection). Please type manually.');
    }
  };

  const take = (list) => {
    const files = [...(list || [])];
    if (!files.length) return;
    if (locked) return toast.error(NO_COINS_UPLOAD);
    if (files.some((f) => !TYPES.includes(f.type))) return toast.error('Please use JPG, PNG, WEBP or PDF');
    if (files.some((f) => f.size > 25 * 1024 * 1024)) return toast.error('Each file must be 25MB or smaller');
    run(files.slice(0, 4));
  };
  const pick = (e) => {
    const files = e.target.files;
    take(files);
    e.target.value = '';
  };

  const scanning = state.status === 'scanning';
  const done = state.status === 'done';
  const failed = state.status === 'failed';
  const open = () => !scanning && inputRef.current?.click();

  return (
    <section className="overflow-hidden rounded-3xl border border-base-300/80 bg-base-100 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-base-200 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary">
            <FaPassport />
          </span>
          <div>
            <h2 className="font-display font-bold leading-tight">Passport copy</h2>
            <p className="text-xs text-base-content/55">{sub}</p>
          </div>
        </div>
        <span className="badge badge-soft badge-primary gap-1 text-[10px] font-semibold uppercase tracking-wide">
          <FaWandMagicSparkles className="size-2.5" /> AI
        </span>
      </div>

      <div className="p-5">
        {/* Drop zone (no coin left: shut) */}
        {locked && !scanning ? (
          <NoCoinsUpload />
        ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={open}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open())}
          onDragOver={(e) => {
            e.preventDefault();
            if (!scanning) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!scanning) take(e.dataTransfer.files);
          }}
          className={`group relative grid cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed px-4 text-center transition-all ${done && !scanning && !drag ? 'py-2' : 'py-8'} ${
            drag ? 'scale-[1.01] border-primary bg-primary/10' : scanning ? 'cursor-wait border-primary/40 bg-primary/5' : 'border-base-300 bg-base-200/40 hover:border-primary/50 hover:bg-primary/5'
          }`}
        >
          {scanning ? (
            <div className="w-full">
              <div className="relative mx-auto mb-4 grid size-16 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                <span className="relative grid size-16 place-items-center rounded-full bg-linear-to-br from-primary to-cyan-700 text-2xl text-white shadow-lg shadow-primary/30">
                  <FaWandMagicSparkles className="animate-pulse" />
                </span>
              </div>
              <p className="font-semibold">{state.ai ? 'AI is reading the passport...' : 'Reading the passport...'}</p>
              <p className="mt-0.5 text-xs text-base-content/55">{state.msg || 'Working...'}</p>
              <div className="mx-auto mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-base-300">
                <div
                  className={`h-full rounded-full bg-linear-to-r from-primary to-cyan-400 transition-all duration-500 ${state.ai ? 'w-1/3 animate-[top-progress_1.2s_ease-in-out_infinite]' : ''}`}
                  style={state.ai ? undefined : { width: `${state.progress}%` }}
                />
              </div>
              {!state.ai && <p className="mt-1.5 text-[11px] text-base-content/45">{state.progress}% · the first scan takes longer while the reader loads</p>}
            </div>
          ) : done && !drag ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-base-content/70 group-hover:text-primary">
              <FaRotateRight className="size-3.5" /> Scan another passport
            </p>
          ) : (
            <div>
              <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-base-100 text-2xl text-primary shadow-sm ring-1 ring-base-300 transition-transform group-hover:-translate-y-0.5">
                {done ? <FaRotateRight /> : <FaCloudArrowUp />}
              </span>
              <p className="font-semibold">{done ? 'Scan another passport' : drag ? 'Drop it here...' : 'Drop the passport image or PDF here'}</p>
              <p className="mt-1 text-xs text-base-content/55">or click to choose · JPG, PNG, WEBP, PDF · up to 4 files</p>
            </div>
          )}
        </div>
        )}
        <input ref={inputRef} type="file" accept={TYPES.join(',')} multiple className="hidden" onChange={pick} />

        {!locked && !scanning && !done && !failed && (
          <ul className="mt-4 space-y-1.5 text-xs text-base-content/60">
            <li className="flex gap-2">
              <FaCircleCheck className="mt-0.5 shrink-0 text-primary/70" /> Photo page (with the 2 MRZ lines at the bottom)
            </li>
            <li className="flex gap-2">
              <FaCircleCheck className="mt-0.5 shrink-0 text-primary/70" /> "Personal Data and Emergency Contact" page
            </li>
          </ul>
        )}

        {done && (
          <div className={`mt-4 flex items-start gap-3 rounded-2xl p-3 text-sm ${state.partial ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'}`}>
            {state.partial ? <FaTriangleExclamation className="mt-0.5 shrink-0" /> : <FaCircleCheck className="mt-0.5 shrink-0" />}
            <div className="text-base-content/80">
              <p className="font-semibold text-base-content">{state.found.length} fields filled{state.ai ? ' (AI)' : ''}</p>
              <p className="text-xs">
                {state.ai
                  ? state.verified?.passportNumber
                    ? 'Passport number matches the MRZ. Please check the fields marked in colour.'
                    : 'Please check the passport number and the fields marked in colour.'
                  : state.partial
                    ? 'Some pages could not be read — please type the rest.'
                    : 'Please check them — the reader sometimes makes mistakes.'}
              </p>
            </div>
          </div>
        )}
        {failed && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-error/10 p-3 text-sm text-error">
            <FaTriangleExclamation className="mt-0.5 shrink-0" />
            <p className="text-base-content/80">Could not read it. Use a clear, straight image, or type the details.</p>
          </div>
        )}

        {previews.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-base-content/55">Compare with the form · zoom and rotate</p>
            <ImageViewer
              urls={previews}
              busy={scanning}
              onRescan={async (rots) => {
                if (locked) return toast.error(NO_COINS_UPLOAD);
                const turned = await Promise.all(pagesRef.current.map((img, i) => rotateImage(img, rots[i] || 0)));
                run(turned);
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
