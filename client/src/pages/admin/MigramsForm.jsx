import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaArrowLeft,
  FaPassport,
  FaUser,
  FaUsers,
  FaFilePdf,
  FaEye,
  FaFloppyDisk,
  FaTrash,
  FaWandMagicSparkles,
  FaCircleCheck,
  FaTriangleExclamation,
  FaBuilding,
  FaCopy,
  FaCloudArrowUp,
  FaRotateRight,
  FaPhone,
  FaIdCard,
  FaHashtag,
} from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { EMPTY_FORM, RELATIONSHIPS, formFromScan, aiScanPassport, downloadMigramsPdf, previewMigramsPdf, formatBdPhone, loadBdPhone, BD_PHONE_RE } from '../../lib/migrams';
import { genderOfRelation } from '../../lib/passportPersonal';
import { DetailSkeleton } from '../../components/Skeleton';
import ImageViewer, { rotateImage } from '../../components/admin/ImageViewer';
import { useAuth } from '../../context/AuthContext';
import { isSuper } from '../../lib/roles';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

// Section A: as on the office PDF, fixed (display only)
const AGENCY = [
  ['Agency', 'MANGROVE CAREER LINK', FaBuilding],
  ['Reg. No.', 'RL1756', FaHashtag],
  ['In charge', 'SABIHA SULTANA', FaIdCard],
  ['Contact', '01901441551', FaPhone],
];

// How many fields are filled (kin's date of birth is optional, so not counted)
const COUNTED = Object.keys(EMPTY_FORM).filter((k) => !['kinDobEnglish', 'kinDobLocal'].includes(k));
const WORKER_KEYS = ['name', 'passportNumber', 'dateOfBirth', 'gender', 'address', 'phone', 'fatherName'];
const KIN_KEYS = ['kinName', 'kinRelationship', 'kinPhone', 'kinGender', 'kinAddress'];

/* ---------------- Small building blocks ---------------- */

/** Input in CAPITALS (the form needs "BLOCK LETTERS"). auto = filled from the passport (needs checking) */
function Cap({ value, onChange, className = '', auto = false, ...rest }) {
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
function F({ label, auto, hint, className = '', children }) {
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
function Segmented({ options, value, onChange, auto }) {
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
function Card({ letter, icon: Icon, title, sub, done, total, action, children }) {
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

/** Golakar progress (hero te) */
function Ring({ value, total }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div
      className="relative grid size-20 shrink-0 place-items-center rounded-full md:size-24"
      style={{ background: `conic-gradient(rgb(103 232 249) ${pct * 3.6}deg, rgb(255 255 255 / 0.12) 0deg)` }}
      title={`${value} of ${total} fields filled`}
    >
      <div className="grid size-[calc(100%-12px)] place-items-center rounded-full bg-[#0b3f52]/90 text-center">
        <div>
          <p className="font-display text-xl font-bold leading-none md:text-2xl">{pct}%</p>
          <p className="mt-0.5 text-[10px] text-white/60">
            {value}/{total} filled
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Passport scan ---------------- */

/** Scan a passport copy and fill the form */
function PassportScanBox({ onFilled }) {
  const inputRef = useRef(null);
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
            <p className="text-xs text-base-content/55">Scan it to fill the form</p>
          </div>
        </div>
        <span className="badge badge-soft badge-primary gap-1 text-[10px] font-semibold uppercase tracking-wide">
          <FaWandMagicSparkles className="size-2.5" /> AI
        </span>
      </div>

      <div className="p-5">
        {/* Drop zone */}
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
                <span className="relative grid size-16 place-items-center rounded-full bg-gradient-to-br from-primary to-cyan-700 text-2xl text-white shadow-lg shadow-primary/30">
                  <FaWandMagicSparkles className="animate-pulse" />
                </span>
              </div>
              <p className="font-semibold">{state.ai ? 'AI is reading the passport...' : 'Reading the passport...'}</p>
              <p className="mt-0.5 text-xs text-base-content/55">{state.msg || 'Working...'}</p>
              <div className="mx-auto mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-base-300">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-primary to-cyan-400 transition-all duration-500 ${state.ai ? 'w-1/3 animate-[top-progress_1.2s_ease-in-out_infinite]' : ''}`}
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
        <input ref={inputRef} type="file" accept={TYPES.join(',')} multiple className="hidden" onChange={pick} />

        {!scanning && !done && !failed && (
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

/* ---------------- Page ---------------- */

export default function MigramsForm() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { user } = useAuth();
  const [f, setF] = useState(EMPTY_FORM);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState('');
  const [scanKey, setScanKey] = useState(0);
  // Fields filled from the passport (the mark goes away when edited)
  const [auto, setAuto] = useState(() => new Set());

  useEffect(() => {
    setAuto(new Set());
    if (isNew) {
      setF(EMPTY_FORM);
      setMeta(null);
      setLoading(false);
      setScanKey((k) => k + 1);
      return;
    }
    let alive = true;
    setLoading(true);
    api
      .get(`/migrams/${id}`)
      .then(({ data }) => {
        if (!alive) return;
        const loaded = Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, data.item[k] || '']));
        loaded.phone = loadBdPhone(loaded.phone);
        loaded.kinPhone = loadBdPhone(loaded.kinPhone);
        setF(loaded);
        setMeta(data.item);
      })
      .catch((e) => {
        toast.error(errMsg(e));
        navigate('/migrams', { replace: true });
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, isNew, navigate]);

  const touch = (...keys) =>
    setAuto((a) => {
      if (!keys.some((k) => a.has(k))) return a;
      const n = new Set(a);
      keys.forEach((k) => n.delete(k));
      return n;
    });
  const set = (k) => (v) => {
    touch(k);
    setF((s) => ({ ...s, [k]: v }));
  };
  const setPhone = (k) => (v) => {
    touch(k);
    setF((s) => ({ ...s, [k]: formatBdPhone(v) }));
  };
  // Relationship FATHER: kin name = the worker's Father's Name
  const setRelation = (v) => {
    touch('kinRelationship', 'kinGender');
    setF((s) => ({
      ...s,
      kinRelationship: v,
      kinGender: genderOfRelation(v) || s.kinGender,
      ...(v === 'FATHER' && s.fatherName && { kinName: s.fatherName }),
    }));
  };
  // When Father's Name changes and Kin = FATHER, the kin name follows (not if a different name was typed)
  const setFatherName = (v) => {
    touch('fatherName');
    setF((s) => ({
      ...s,
      fatherName: v,
      ...(s.kinRelationship === 'FATHER' && (!s.kinName || s.kinName === s.fatherName) && { kinName: v }),
    }));
  };
  const copyWorker = () => {
    touch('kinAddress', 'kinPhone');
    setF((s) => ({ ...s, kinAddress: s.address, kinPhone: s.phone }));
  };
  const onFilled = (filled) => {
    setF((s) => ({ ...s, ...filled }));
    setAuto(new Set(Object.keys(filled)));
  };

  /** New, empty form (for the next person) */
  const startNew = () => {
    if (!isNew) return navigate('/migrams/new');
    setF(EMPTY_FORM);
    setMeta(null);
    setAuto(new Set());
    setScanKey((k) => k + 1); // clear the passport box too
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const problem = () => {
    if (!f.name.trim()) return 'Full name is required';
    if (!f.passportNumber.trim()) return 'Passport number is required';
    if (f.phone && !BD_PHONE_RE.test(f.phone)) return 'Phone number must be +88 and 11 digits (01XXXXXXXXX)';
    if (f.kinPhone && !BD_PHONE_RE.test(f.kinPhone)) return "Kin's phone number must be +88 and 11 digits (01XXXXXXXXX)";
    if (f.dateOfBirth && !DATE_RE.test(f.dateOfBirth)) return 'Date of birth must be DD/MM/YYYY';
    if (f.kinDobEnglish && !DATE_RE.test(f.kinDobEnglish)) return "Kin's date of birth must be DD/MM/YYYY";
    return '';
  };

  const save = async (andDownload = false) => {
    const p = problem();
    if (p) return toast.error(p);
    // Putting another person's passport on a saved form would overwrite the old one: save as a new form
    let asNew = isNew;
    if (!isNew && meta?.passportNumber && f.passportNumber.trim().toUpperCase() !== meta.passportNumber) {
      asNew = confirm(
        `Passport number changed (${meta.passportNumber} → ${f.passportNumber}).\n\n` +
          `OK = save as a NEW form (${meta.name}'s form stays as it is)\nCancel = change ${meta.name}'s saved form`
      );
    }
    setBusy(andDownload ? 'save-pdf' : 'save');
    try {
      const { data } = asNew ? await api.post('/migrams', f) : await api.put(`/migrams/${id}`, f);
      toast.success(asNew ? 'Saved as a new form' : 'Saved');
      if (andDownload) {
        try {
          await downloadMigramsPdf(data.item);
        } catch (e) {
          toast.error(`Saved, but the PDF could not be downloaded: ${errMsg(e)}. Open the form from the list to download it.`);
        }
        // After Save & Download the form is cleared for the next person
        startNew();
      } else if (asNew) navigate(`/migrams/${data.item._id}`, { replace: isNew });
      else setMeta(data.item);
    } catch (e) {
      if (e.response?.status === 409 && e.response.data?.id) {
        toast.error(errMsg(e));
        if (confirm(`${errMsg(e)}.\n\nOpen the saved form?`)) navigate(`/migrams/${e.response.data.id}`);
      } else toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const preview = async () => {
    setBusy('preview');
    try {
      await previewMigramsPdf(f);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!confirm(`Delete the MiGRAMS form of ${f.name}?`)) return;
    setBusy('delete');
    try {
      await api.delete(`/migrams/${id}`);
      toast.success('Deleted');
      navigate('/migrams', { replace: true });
    } catch (e) {
      toast.error(errMsg(e));
      setBusy('');
    }
  };

  if (loading) return <DetailSkeleton />;

  const spin = (k) => busy === k && <span className="loading loading-spinner loading-xs" />;
  const filledCount = (keys) => keys.filter((k) => String(f[k] || '').trim()).length;
  const filled = filledCount(COUNTED);
  const a = (k) => auto.has(k);
  const relOptions = [...RELATIONSHIPS, ...(f.kinRelationship && !RELATIONSHIPS.includes(f.kinRelationship) ? [f.kinRelationship] : [])];

  return (
    <div className="pb-4">
      {/* Hero */}
      <section className="hero-surface hero-rise relative mb-6 overflow-hidden rounded-3xl p-5 text-white shadow-lg md:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="hero-drift absolute -left-10 top-1/2 size-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <span className="hero-spin absolute -right-16 -top-16 size-56 rounded-full border-[28px] border-dashed border-white/[0.06]" />
        </div>
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Link to="/migrams" className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85 transition-colors hover:bg-white/20">
              <FaArrowLeft className="size-3" /> All forms
            </Link>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200/80">MiGRAMS · Foreign Workers Information</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-balance wrap-break-word md:text-3xl">{isNew ? 'New worker form' : f.name || 'MiGRAMS form'}</h1>
            {!isNew && f.passportNumber && <p className="mt-1 font-mono text-sm text-white/70">{f.passportNumber}</p>}
            {/* A. Recruitment Agency: exactly as on the PDF, cannot be changed */}
            <div className="mt-4 flex flex-wrap gap-2" title="A. Recruitment Agency Information — fixed on the PDF">
              {AGENCY.map(([k, v, Icon]) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/10 backdrop-blur">
                  <Icon className="size-3 text-cyan-200/80" />
                  <span className="text-white/55">{k}</span>
                  <span className="font-semibold">{v}</span>
                </span>
              ))}
            </div>
          </div>
          <Ring value={filled} total={COUNTED.length} />
        </div>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
      >
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-4">
            <PassportScanBox key={scanKey} onFilled={onFilled} />
          </div>

          <div className="grid gap-5">
            <Card letter="B" icon={FaUser} title="Workers Information" sub="Exactly as written in the passport" done={filledCount(WORKER_KEYS)} total={WORKER_KEYS.length}>
              <div className="grid gap-4 sm:grid-cols-2">
                <F label="Full Name (as per passport) *" auto={a('name')} className="sm:col-span-2">
                  <Cap required auto={a('name')} value={f.name} onChange={set('name')} className="input-lg font-semibold" />
                </F>
                <F label="Passport Number *" auto={a('passportNumber')}>
                  <Cap required auto={a('passportNumber')} value={f.passportNumber} onChange={(v) => set('passportNumber')(v.replace(/\s/g, ''))} className="font-mono tracking-wider" />
                </F>
                <F label="Date of Birth" auto={a('dateOfBirth')} hint="DD/MM/YYYY">
                  <Cap auto={a('dateOfBirth')} value={f.dateOfBirth} onChange={set('dateOfBirth')} placeholder="20/03/2002" inputMode="numeric" className="font-mono" />
                </F>
                <F label="Gender" auto={a('gender')}>
                  <Segmented options={['MALE', 'FEMALE']} value={f.gender} onChange={set('gender')} auto={a('gender')} />
                </F>
                <F label="Phone Number" auto={a('phone')} hint="+88 and 11 digits">
                  <Cap type="tel" inputMode="tel" auto={a('phone')} value={f.phone} onChange={setPhone('phone')} placeholder="+8801XXXXXXXXX" className="font-mono" />
                </F>
                <F label="Father's Name" auto={a('fatherName')} className="sm:col-span-2">
                  <Cap auto={a('fatherName')} value={f.fatherName} onChange={setFatherName} />
                </F>
                <F label="Home Address" auto={a('address')} className="sm:col-span-2">
                  <Cap auto={a('address')} value={f.address} onChange={set('address')} placeholder="VILLAGE, UPAZILA, POST OFFICE - CODE, DISTRICT" />
                </F>
              </div>
            </Card>

            <Card
              letter="C"
              icon={FaUsers}
              title="Next of Kin Information"
              sub="Mother, Father, Siblings, Wife / Husband / Child, Grandparents & Grandchild"
              done={filledCount(KIN_KEYS)}
              total={KIN_KEYS.length}
              action={
                <button type="button" className="btn btn-sm btn-soft btn-primary" onClick={copyWorker} title="Copy the worker's address and phone">
                  <FaCopy /> <span className="max-sm:hidden">Same as worker</span>
                </button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <F label="Relationship" auto={a('kinRelationship')} hint={f.kinRelationship === 'FATHER' ? "Name is taken from Father's Name" : undefined}>
                  <Segmented options={relOptions} value={f.kinRelationship} onChange={setRelation} auto={a('kinRelationship')} />
                </F>
                <F label="Gender" auto={a('kinGender')}>
                  <Segmented options={['MALE', 'FEMALE']} value={f.kinGender} onChange={set('kinGender')} auto={a('kinGender')} />
                </F>
                <F label="Full Name" auto={a('kinName')}>
                  <Cap auto={a('kinName')} value={f.kinName} onChange={set('kinName')} />
                </F>
                <F label="Phone Number" auto={a('kinPhone')} hint="+88 and 11 digits">
                  <Cap type="tel" inputMode="tel" auto={a('kinPhone')} value={f.kinPhone} onChange={setPhone('kinPhone')} placeholder="+8801XXXXXXXXX" className="font-mono" />
                </F>
                <F label="Home Address" auto={a('kinAddress')} className="sm:col-span-2">
                  <Cap auto={a('kinAddress')} value={f.kinAddress} onChange={set('kinAddress')} />
                </F>
                <F label="Date of Birth (English)" hint="DD/MM/YYYY · optional">
                  <Cap value={f.kinDobEnglish} onChange={set('kinDobEnglish')} placeholder="DD/MM/YYYY" inputMode="numeric" className="font-mono" />
                </F>
                <F label="Date of Birth (Local Calendar)" hint="optional">
                  <Cap value={f.kinDobLocal} onChange={set('kinDobLocal')} />
                </F>
              </div>
            </Card>

            {meta && (
              <p className="px-1 text-xs text-base-content/50">
                Saved by {meta.createdBy?.name || '—'}
                {meta.updatedBy?.name && meta.updatedAt !== meta.createdAt ? ` · last edited by ${meta.updatedBy.name}` : ''}
              </p>
            )}
          </div>
        </div>

        {/* Niche lege thaka button bar */}
        <div className="sticky bottom-3 z-20 mt-5 rounded-2xl border border-base-300/70 bg-base-100/85 p-3 shadow-xl shadow-base-content/5 backdrop-blur-xl lg:bottom-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto hidden items-center gap-3 pl-1 sm:flex">
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-base-300">
                <div className="h-full rounded-full bg-gradient-to-r from-primary to-cyan-400 transition-all duration-500" style={{ width: `${(filled / COUNTED.length) * 100}%` }} />
              </div>
              <span className="text-xs text-base-content/60">
                {filled}/{COUNTED.length} filled{auto.size > 0 && <span className="text-primary"> · {auto.size} from passport</span>}
              </span>
            </div>
            {!isNew && isSuper(user) && (
              <button type="button" className="btn btn-ghost text-error" onClick={remove} disabled={!!busy}>
                {spin('delete') || <FaTrash />} <span className="max-sm:hidden">Delete</span>
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={preview} disabled={!!busy}>
              {spin('preview') || <FaEye />} Preview
            </button>
            <button type="submit" className="btn btn-outline btn-primary" disabled={!!busy}>
              {spin('save') || <FaFloppyDisk />} Save
            </button>
            <button type="button" className="btn btn-primary shadow-md shadow-primary/25 max-sm:flex-1" onClick={() => save(true)} disabled={!!busy}>
              {spin('save-pdf') || <FaFilePdf />} Save & Download PDF
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
