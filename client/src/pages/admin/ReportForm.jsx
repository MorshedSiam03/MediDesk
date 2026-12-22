import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaArrowLeft,
  FaUser,
  FaBuilding,
  FaStethoscope,
  FaUserDoctor,
  FaCalendarDays,
  FaFilePdf,
  FaEye,
  FaFloppyDisk,
  FaTrash,
  FaPassport,
  FaMagnifyingGlass,
  FaCamera,
  FaGear,
  FaCheckDouble,
  FaCircleInfo,
  FaArrowRotateLeft,
  FaXmark,
  FaUpRightFromSquare,
  FaFileArrowUp,
} from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import {
  EMPTY_REPORT,
  DISEASES,
  DISEASES_LEFT,
  DISEASES_RIGHT,
  reportFromMigrams,
  validUntilFrom,
  ageOn,
  photoDataUrl,
  smallPngDataUrl,
  downloadReportPdf,
  previewReportPdf,
} from '../../lib/reports';
import { bdToday } from '../../lib/format';
import { DetailSkeleton } from '../../components/Skeleton';
import PassportScanBox from '../../components/admin/PassportScanBox';
import { Cap, F, Segmented, Card } from '../../components/admin/FormBits';
import { AnimatedModal } from '../../components/admin/ui';
import PdfPage from '../../components/admin/PdfPage';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, hasCredit } from '../../lib/roles';
import NoCoinsUpload, { NO_COINS_UPLOAD } from '../../components/admin/NoCoinsUpload';
import { readMigramsPdf } from '../../lib/migramsPdf';

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const FIT_TEXT = { FIT: 'WORKER IS FIT', UNFIT: 'WORKER IS NOT FIT' };

const WORKER_KEYS = ['name', 'fatherName', 'gender', 'age', 'passportNumber', 'workerType', 'addressLine1', 'addressLine2', 'country'];
const DOCTOR_KEYS = ['doctorName', 'doctorQualifications', 'doctorAddress'];

// "06/12/2026" <-> "2026-12-06" (for <input type="date">)
const toIso = (dmy) => (DATE_RE.test(dmy || '') ? dmy.split('/').reverse().join('-') : '');
const fromIso = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
const todayDmy = () => fromIso(bdToday());

/* ---------------- Fill from a saved MiGRAMS form ---------------- */

function MigramsPicker({ onPick, onFile, picked }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [reading, setReading] = useState(false);
  const fileRef = useRef(null);
  // No coin left (staff): no PDF upload
  const locked = !hasCredit(useAuth().user);
  const upload = async (file) => {
    if (!file) return;
    if (locked) return toast.error(NO_COINS_UPLOAD);
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return toast.error('Choose the MiGRAMS form PDF');
    setReading(true);
    try {
      await onFile(file);
    } catch (e) {
      toast.error(e.message || 'Could not read the PDF');
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  useEffect(() => {
    const term = q.trim();
    let alive = true;
    const t = setTimeout(
      () =>
        api
          .get('/migrams', { params: { q: term || undefined, limit: 6 } })
          .then((r) => alive && setItems(r.data.items))
          .catch(() => alive && setItems([])),
      term ? 300 : 0
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <section className="overflow-hidden rounded-3xl border border-base-300/80 bg-base-100 shadow-sm">
      <div className="flex items-center gap-3 border-b border-base-200 px-5 py-4">
        <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary">
          <FaPassport />
        </span>
        <div>
          <h2 className="font-display font-bold leading-tight">From a MiGRAMS form</h2>
          <p className="text-xs text-base-content/55">Pick a saved form, or upload a MiGRAMS PDF</p>
        </div>
      </div>
      <div className="p-5">
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        {locked ? (
          <div className="mb-3">
            <NoCoinsUpload compact />
          </div>
        ) : (
        <button
          type="button"
          disabled={reading}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files?.[0]);
          }}
          className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3 text-left transition-colors hover:bg-primary/10 disabled:opacity-60"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-base-100 text-primary shadow-sm">
            {reading ? <span className="loading loading-spinner loading-sm" /> : <FaFileArrowUp />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{reading ? 'Reading the PDF…' : 'Upload MiGRAMS PDF'}</span>
            <span className="block text-xs text-base-content/55">Drop the form here or click to choose</span>
          </span>
        </button>
        )}
        <label className="input w-full">
          <FaMagnifyingGlass className="opacity-50" />
          <input type="search" placeholder="Name or passport number" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <ul className="mt-3 space-y-1">
          {items === null ? (
            <li className="py-3 text-center">
              <span className="loading loading-dots loading-sm text-primary" />
            </li>
          ) : !items.length ? (
            <li className="py-3 text-center text-sm text-base-content/50">{q ? 'No form found' : 'No MiGRAMS forms yet'}</li>
          ) : (
            items.map((m) => {
              const on = picked === m._id;
              return (
                <li key={m._id}>
                  <button
                    type="button"
                    onClick={() => onPick(m)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${on ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-base-200/70'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{m.name}</span>
                      <span className="block truncate font-mono text-xs text-base-content/55">{m.passportNumber}</span>
                    </span>
                    <span className={`text-xs font-semibold ${on ? 'text-primary' : 'text-base-content/40'}`}>{on ? 'Filled' : 'Use'}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </section>
  );
}

/* ---------------- Worker photo (cut to the photo box) ---------------- */

function PhotoBox({ value, onChange }) {
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const [crop, setCrop] = useState({ zoom: 1, x: 0.5, y: 0.3 });
  const [busy, setBusy] = useState(false);

  const render = async (file, c) => {
    setBusy(true);
    try {
      onChange(await photoDataUrl(file, c));
    } catch {
      toast.error('Could not open that image');
    } finally {
      setBusy(false);
    }
  };
  const take = (file) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return toast.error('Please use a JPG, PNG or WEBP photo');
    fileRef.current = file;
    const c = { zoom: 1, x: 0.5, y: 0.3 };
    setCrop(c);
    render(file, c);
  };
  const move = (k) => (e) => {
    const c = { ...crop, [k]: Number(e.target.value) };
    setCrop(c);
    if (fileRef.current) render(fileRef.current, c);
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-base-300/80 bg-base-100 shadow-sm">
      <div className="flex items-center gap-3 border-b border-base-200 px-5 py-4">
        <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary">
          <FaCamera />
        </span>
        <div>
          <h2 className="font-display font-bold leading-tight">Worker photo *</h2>
          <p className="text-xs text-base-content/55">Cut to the photo box on the report</p>
        </div>
      </div>
      <div className="flex gap-4 p-5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            take(e.dataTransfer.files?.[0]);
          }}
          className="relative grid w-28 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-base-300 bg-base-200/40 transition-colors hover:border-primary/50"
          style={{ aspectRatio: '80.9 / 115.6' }}
          title="Choose a photo"
        >
          {value ? <img src={value} alt="Worker" className="absolute inset-0 size-full object-cover" /> : <FaCamera className="size-6 text-base-content/30" />}
          {busy && <span className="loading loading-spinner loading-sm absolute text-primary" />}
        </button>
        <div className="min-w-0 flex-1 space-y-3 text-sm">
          <button type="button" className="btn btn-sm btn-soft btn-primary" onClick={() => inputRef.current?.click()}>
            <FaCamera /> {value ? 'Change photo' : 'Choose photo'}
          </button>
          {fileRef.current ? (
            <div className="space-y-2">
              {[
                ['zoom', 'Zoom', 1, 3, 0.05],
                ['x', 'Left / right', 0, 1, 0.01],
                ['y', 'Up / down', 0, 1, 0.01],
              ].map(([k, l, min, max, step]) => (
                <label key={k} className="flex items-center gap-2 text-xs text-base-content/60">
                  <span className="w-20 shrink-0">{l}</span>
                  <input type="range" className="range range-xs range-primary" min={min} max={max} step={step} value={crop[k]} onChange={move(k)} />
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-base-content/55">JPG, PNG or WEBP. After choosing, you can zoom and move it to fit.</p>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="hidden"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
}

/* ---------------- Clinic settings (admin) ---------------- */

function ImagePick({ label, value, onChange, hint }) {
  const ref = useRef(null);
  return (
    <F label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <div className="grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-base-300 bg-white">
          {value ? <img src={value} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[10px] text-base-content/40">None</span>}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => ref.current?.click()}>
          Choose
        </button>
        {value && (
          <button type="button" className="btn btn-sm btn-ghost text-error" onClick={() => onChange('')}>
            Remove
          </button>
        )}
        <input
          ref={ref}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              onChange(await smallPngDataUrl(file));
            } catch {
              toast.error('Could not open that image');
            }
          }}
        />
      </div>
    </F>
  );
}

function SettingsModal({ open, onClose, settings, onSaved }) {
  const [s, setS] = useState(settings);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setS(settings);
  }, [open, settings]);
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      // The serials only when changed: reports saved meanwhile must not be counted back
      const body = { ...s };
      for (const k of ['refSerial', 'regSerial']) {
        if (String(body[k]) === String(settings[k])) delete body[k];
        else body[k] = Number(body[k]);
      }
      const { data } = await api.put('/reports/settings', body, { timeout: 60000 });
      onSaved(data.settings);
      toast.success('Settings saved');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatedModal open={open} onClose={onClose} title="Report settings — your clinic" wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Clinic name" hint="For your records (not printed on the report)" className="sm:col-span-2">
          <Cap value={s.clinicName || ''} onChange={set('clinicName')} />
        </F>
        <ImagePick label="Clinic logo" value={s.logo} onChange={set('logo')} hint="Top left. Without one, the MediDesk mark is used." />
        <ImagePick label="Sponsor logo" value={s.sponsorLogo} onChange={set('sponsorLogo')} hint="Bottom centre, after 'Sponsored by'" />
        <ImagePick label="Logo, top right" value={s.logoRight} onChange={set('logoRight')} hint="Optional. With it, the SAMPLE stamp moves under the photo." />
        <div className="flex flex-col gap-2">
          <ImagePick label="Centre picture" value={s.centerImage} onChange={set('centerImage')} hint="Between the signature and the seal, same place and size as on the sample" />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="toggle toggle-sm toggle-primary" checked={s.centerFaint !== false} onChange={(e) => set('centerFaint')(e.target.checked)} />
            Light, like a watermark
          </label>
        </div>
        <ImagePick label="Doctor's signature" value={s.signature} onChange={set('signature')} hint="The doctor's own signature, scanned (PNG with no background looks best)" />
        <ImagePick label="Doctor's seal" value={s.seal} onChange={set('seal')} hint="The seal (stamp), scanned. Without one, the doctor's details are printed in the seal box." />
        <F label="Doctor's name">
          <Cap value={s.doctorName || ''} onChange={set('doctorName')} placeholder="DR ..." />
        </F>
        <F label="Qualifications">
          <Cap value={s.doctorQualifications || ''} onChange={set('doctorQualifications')} placeholder="MBBS" />
        </F>
        <F label="Registration no. (in the seal)">
          <Cap value={s.doctorRegNo || ''} onChange={set('doctorRegNo')} placeholder="BMDC REG. NO. A-..." />
        </F>
        <F label="Doctor's address">
          <Cap value={s.doctorAddress || ''} onChange={set('doctorAddress')} />
        </F>
        <F label="Recruiting agency (default)">
          <Cap value={s.agencyName || ''} onChange={set('agencyName')} />
        </F>
        <F label="Agency address (default)">
          <Cap value={s.agencyAddress || ''} onChange={set('agencyAddress')} />
        </F>
        <F label="Registration no code" hint="2nd part of the automatic registration no: BGD/350/…">
          <Cap value={s.regCode ?? '350'} onChange={(v) => set('regCode')(v.replace(/[^A-Z0-9]/g, '').slice(0, 10))} className="font-mono" />
        </F>
        <F label="MC Ref. No — last serial used" hint={`Next report: ${String(new Date().getFullYear()).slice(-2)}ML${String((Number(s.refSerial) || 0) + 1).padStart(6, '0')}`}>
          <input type="number" min={0} max={999999} className="input w-full font-mono" value={s.refSerial ?? 0} onChange={(e) => set('refSerial')(e.target.value)} />
        </F>
        <F label="Registration no — last serial used" hint={`Next report: …/${String((Number(s.regSerial) || 0) + 1).padStart(6, '0')}`}>
          <input type="number" min={0} max={999999} className="input w-full font-mono" value={s.regSerial ?? 0} onChange={(e) => set('regSerial')(e.target.value)} />
        </F>
        <p className="-mt-2 text-xs text-warning sm:col-span-2">
          Set a serial lower than one already used and two reports will get the same number.
        </p>
        <F label="Valid for (months)" hint="Valid until = approval date + this, minus 1 day">
          <input type="number" min={1} max={24} className="input w-full" value={s.validityMonths ?? 3} onChange={(e) => set('validityMonths')(e.target.value)} />
        </F>
      </div>
      <div className="modal-action">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
          {busy ? <span className="loading loading-spinner loading-xs" /> : <FaFloppyDisk />} Save settings
        </button>
      </div>
    </AnimatedModal>
  );
}

/* ---------------- Disease check list ---------------- */

function DiseaseRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-base-200/50">
      <span className="min-w-0 text-sm">{label}</span>
      <div className="w-32 shrink-0">
        <Segmented options={['YES', 'NO']} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

/* ---------------- Live preview (the PDF, redrawn as the form changes) ---------------- */

const LIVE_KEY = 'medidesk_report_live';

function LivePreview({ report, onClose, onOpenFull }) {
  const [pdf, setPdf] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = JSON.stringify(report);
  const first = useRef(true);

  // 0.7 s after the last change (at once the first time), ask the server for the PDF; an older request is cancelled
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(
      async () => {
        setBusy(true);
        try {
          const { data } = await api.post('/reports/preview', JSON.parse(key), { responseType: 'blob', timeout: 60000, signal: ctrl.signal });
          setPdf(data);
          setError('');
        } catch (e) {
          if (!ctrl.signal.aborted) setError(errMsg(e));
        } finally {
          if (!ctrl.signal.aborted) setBusy(false);
        }
      },
      first.current ? 0 : 700
    );
    first.current = false;
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key]);

  return (
    <aside className="fixed inset-0 z-40 flex flex-col bg-base-200 xl:inset-y-0 xl:left-auto xl:right-0 xl:w-115 xl:border-l xl:border-base-300 xl:shadow-2xl 2xl:w-140">
      <div className="flex items-center gap-2 border-b border-base-300 bg-base-100 px-4 py-3">
        <FaEye className="text-primary" />
        <h2 className="font-display font-bold">Live preview</h2>
        <span className={`text-xs text-base-content/50 transition-opacity ${busy ? 'opacity-100' : 'opacity-0'}`}>
          <span className="loading loading-spinner loading-xs mr-1 align-middle" /> Updating…
        </span>
        <div className="ml-auto flex gap-1">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenFull} title="Open the PDF in a new tab">
            <FaUpRightFromSquare /> <span className="max-sm:hidden">Full size</span>
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={onClose} aria-label="Close preview">
            <FaXmark />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {error && <p className="mb-3 rounded-xl bg-error/10 p-3 text-sm text-error">{error}</p>}
        {pdf ? (
          <PdfPage data={pdf} />
        ) : (
          <div className="grid aspect-612/792 w-full place-items-center rounded-sm bg-base-100 shadow-lg ring-1 ring-base-300">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        )}
        <p className="mt-3 text-center text-xs text-base-content/50">Changes show here by themselves — no need to download</p>
      </div>
    </aside>
  );
}

/* ---------------- Page ---------------- */

export default function ReportForm() {
  const { id } = useParams();
  const isNew = !id;
  const [params] = useSearchParams();
  const migramsId = params.get('migrams');
  const navigate = useNavigate();
  const { user, setUser, setCredits } = useAuth();
  // The user's own agency fills a new report (a ref: saving updates the user without reloading the page)
  const myAgency = useRef(null);
  myAgency.current = user?.reportAgency || {};
  const admin = isAdmin(user);

  const [r, setR] = useState(EMPTY_REPORT);
  const [meta, setMeta] = useState(null);
  const [settings, setSettings] = useState({ validityMonths: 3 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  // New report: MC Ref. No / Registration no show the next numbers; true = still the shown number (not typed)
  const [autoNums, setAutoNums] = useState({ mcRefNo: true, registrationNo: true });
  // Live preview open / closed: remembered on this device
  const [live, setLiveState] = useState(() => {
    try {
      return localStorage.getItem(LIVE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setLive = (v) => {
    setLiveState(v);
    try {
      localStorage.setItem(LIVE_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };
  const [scanKey, setScanKey] = useState(0);
  const [auto, setAuto] = useState(() => new Set());

  // Load: settings (defaults) + the report, or a new one (from a MiGRAMS form if ?migrams=)
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setAuto(new Set());
    (async () => {
      try {
        const { data: sd } = await api.get('/reports/settings');
        if (!alive) return;
        const st = sd.settings || {};
        setSettings(st);
        if (!isNew) {
          const { data } = await api.get(`/reports/${id}`);
          if (!alive) return;
          setR({ ...EMPTY_REPORT, ...Object.fromEntries(Object.keys(EMPTY_REPORT).map((k) => [k, data.item[k] ?? EMPTY_REPORT[k]])), results: { ...EMPTY_REPORT.results, ...data.item.results } });
          setMeta(data.item);
          return;
        }
        const approvalDate = todayDmy();
        let next = {
          ...EMPTY_REPORT,
          approvalDate,
          validUntil: validUntilFrom(approvalDate, st.validityMonths),
          // The agency this user saved last on a report; otherwise the clinic's default
          agencyName: myAgency.current.name || st.agencyName || '',
          agencyAddress: (myAgency.current.name ? myAgency.current.address : st.agencyAddress) || '',
          doctorName: st.doctorName || '',
          doctorQualifications: st.doctorQualifications || '',
          doctorAddress: st.doctorAddress || '',
          // A new report starts as a normal result: all YES, urine NEGATIVE, FIT (change what is different)
          results: Object.fromEntries(DISEASES.map(([k]) => [k, 'YES'])),
          drugTest: 'NEGATIVE',
          fit: 'FIT',
          additionalInfo: FIT_TEXT.FIT,
        };
        if (migramsId) {
          try {
            const { data } = await api.get(`/migrams/${migramsId}`);
            const filled = reportFromMigrams(data.item, approvalDate);
            next = { ...next, ...filled };
            setAuto(new Set(Object.keys(filled)));
          } catch (e) {
            toast.error(errMsg(e));
          }
        }
        if (alive) {
          setR(next);
          setMeta(null);
          setScanKey((k) => k + 1);
          setAutoNums({ mcRefNo: true, registrationNo: true });
        }
      } catch (e) {
        toast.error(errMsg(e));
        if (!isNew) navigate('/reports', { replace: true });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, isNew, migramsId, navigate]);

  // The next numbers follow the approval date, passport no and country, until a number is typed by hand
  useEffect(() => {
    if (!isNew || loading || (!autoNums.mcRefNo && !autoNums.registrationNo)) return;
    let alive = true;
    const t = setTimeout(() => {
      api
        .get('/reports/next-numbers', { params: { approvalDate: r.approvalDate, passportNumber: r.passportNumber, country: r.country } })
        .then(({ data }) => {
          if (!alive) return;
          setR((s) => ({
            ...s,
            ...(autoNums.mcRefNo && { mcRefNo: data.mcRefNo }),
            ...(autoNums.registrationNo && { registrationNo: data.registrationNo }),
          }));
        })
        .catch(() => {});
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [isNew, loading, autoNums, r.approvalDate, r.passportNumber, r.country, settings]);
  const setNum = (k) => (v) => {
    setAutoNums((a) => ({ ...a, [k]: !v }));
    setR((s) => ({ ...s, [k]: v }));
  };

  const touch = (...keys) =>
    setAuto((a) => {
      if (!keys.some((k) => a.has(k))) return a;
      const n = new Set(a);
      keys.forEach((k) => n.delete(k));
      return n;
    });
  const set = (k) => (v) => {
    touch(k);
    setR((s) => ({ ...s, [k]: v }));
  };
  const a = (k) => auto.has(k);

  const fill = (filled) => {
    setR((s) => ({ ...s, dateOfBirth: '', ...filled }));
    setAuto(new Set(Object.keys(filled).filter((k) => k !== 'migramsForm')));
    toast.success('Worker details filled — please check them');
  };
  const pickMigrams = (m) => fill(reportFromMigrams(m, r.approvalDate));
  const onScanned = (form) => fill({ ...reportFromMigrams(form, r.approvalDate), migramsForm: null });
  const onMigramsPdf = async (file) => fill({ ...reportFromMigrams(await readMigramsPdf(file), r.approvalDate), migramsForm: null });
  // Date of birth (DD/MM/YYYY): the age follows it
  const setDob = (v) => {
    touch('dateOfBirth', 'age');
    const dob = v.replace(/[^\d/]/g, '').slice(0, 10);
    setR((s) => ({ ...s, dateOfBirth: dob, age: ageOn(dob, s.approvalDate) || s.age }));
  };

  const setApproval = (dmy) => {
    setR((s) => ({
      ...s,
      approvalDate: dmy,
      validUntil: validUntilFrom(dmy, settings.validityMonths) || s.validUntil,
      age: ageOn(s.dateOfBirth, dmy) || s.age,
    }));
  };
  const setResult = (k) => (v) => setR((s) => ({ ...s, results: { ...s.results, [k]: v } }));
  const allYes = () => setR((s) => ({ ...s, results: Object.fromEntries(DISEASES.map(([k]) => [k, 'YES'])) }));
  const setFit = (v) =>
    setR((s) => ({
      ...s,
      fit: v,
      // The short note follows the result, unless something else was typed
      additionalInfo: !s.additionalInfo || Object.values(FIT_TEXT).includes(s.additionalInfo) ? FIT_TEXT[v] || '' : s.additionalInfo,
    }));

  const problem = () => {
    const need = [
      ['name', 'Full name'],
      ['fatherName', "Father's name"],
      ['gender', 'Male / female'],
      ['age', 'Age'],
      ['passportNumber', 'Passport no'],
      ['workerType', 'Type of worker'],
      ['addressLine1', 'Address'],
      ['addressLine2', 'Address (2nd line)'],
      ['country', 'Country'],
      ['agencyName', 'Name of recruiting agency'],
      ['agencyAddress', 'Address of recruiting agency'],
    ];
    for (const [k, l] of need) if (!String(r[k] || '').trim()) return `${l} is required`;
    if (!/^\d{1,3}$/.test(r.age)) return 'Age must be a number';
    if (r.dateOfBirth && !DATE_RE.test(r.dateOfBirth)) return 'Date of birth must be DD/MM/YYYY';
    if (!DATE_RE.test(r.approvalDate)) return 'Choose the medical approval date';
    if (!DATE_RE.test(r.validUntil)) return 'Choose the valid until date';
    if (!r.photo) return 'Add the worker photo';
    const missing = DISEASES.filter(([k]) => !r.results[k]).length;
    if (missing) return `Tick YES or NO for every disease (${missing} not ticked)`;
    if (!r.drugTest) return 'Choose the urine test result';
    if (!r.fit) return 'Choose fit / not fit to work';
    if (!r.additionalInfo.trim()) return 'Additional information is required';
    for (const [k, l] of [
      ['doctorName', "Doctor's name"],
      ['doctorQualifications', 'Doctor qualifications'],
      ['doctorAddress', 'Doctor address'],
    ])
      if (!String(r[k] || '').trim()) return `${l} is required`;
    return '';
  };

  const save = async (andDownload = false) => {
    const p = problem();
    if (p) return toast.error(p);
    setBusy(andDownload ? 'save-pdf' : 'save');
    try {
      const { data } = isNew ? await api.post('/reports', { ...r, autoNumbers: autoNums }, { timeout: 60000 }) : await api.put(`/reports/${id}`, r, { timeout: 60000 });
      toast.success('Saved');
      if (andDownload) {
        try {
          await downloadReportPdf(data.item);
        } catch (e) {
          toast.error(`Saved, but the PDF could not be downloaded: ${errMsg(e)}`);
        }
      }
      const mine = String(data.item.createdBy?._id || data.item.createdBy) === String(user?.id);
      if (mine) setUser((u) => (u ? { ...u, reportAgency: { name: data.item.agencyName || u.reportAgency?.name, address: data.item.agencyAddress || u.reportAgency?.address } } : u));
      if (isNew) {
        navigate(`/reports/${data.item._id}`, { replace: true });
        setCredits(data.credits);
      } else {
        setMeta((m) => ({ ...m, ...data.item }));
        setR((s) => ({ ...s, mcRefNo: data.item.mcRefNo, registrationNo: data.item.registrationNo }));
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const preview = async () => {
    setBusy('preview');
    try {
      await previewReportPdf(r);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!confirm(`Delete the medical report of ${r.name}?`)) return;
    setBusy('delete');
    try {
      await api.delete(`/reports/${id}`);
      toast.success('Deleted');
      navigate('/reports', { replace: true });
    } catch (e) {
      toast.error(errMsg(e));
      setBusy('');
    }
  };

  if (loading) return <DetailSkeleton />;

  const spin = (k) => busy === k && <span className="loading loading-spinner loading-xs" />;
  const count = (keys) => keys.filter((k) => String(r[k] || '').trim()).length;
  const ticked = DISEASES.filter(([k]) => r.results[k]).length;

  return (
    <div className={`pb-4 ${live ? 'xl:pr-119 2xl:pr-144' : ''}`}>
      {/* Hero */}
      <section className="hero-surface hero-rise relative mb-6 overflow-hidden rounded-3xl p-5 text-white shadow-lg md:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="hero-drift absolute -left-10 top-1/2 size-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <span className="hero-spin absolute -right-16 -top-16 size-56 rounded-full border-28 border-dashed border-white/6" />
        </div>
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Link to="/reports" className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85 transition-colors hover:bg-white/20">
              <FaArrowLeft className="size-3" /> All reports
            </Link>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200/80">Malaysia · Medical report for foreign worker</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-balance wrap-break-word md:text-3xl">{isNew ? 'New medical report' : r.name || 'Medical report'}</h1>
            {!isNew && (
              <p className="mt-1 font-mono text-sm text-white/70">
                {r.passportNumber} · {r.mcRefNo}
              </p>
            )}
            {/* <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/10">
              <FaCircleInfo className="size-3 text-cyan-200/80" /> The PDF is a sample copy in your clinic&apos;s design, marked &ldquo;SAMPLE COPY&rdquo;
            </p> */}
          </div>
          {admin && (
            <button type="button" className="btn border-0 bg-white/15 text-white hover:bg-white/25" onClick={() => setShowSettings(true)}>
              <FaGear /> Clinic settings
            </button>
          )}
        </div>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
      >
        <div className={`grid items-start gap-5 ${live ? 'lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-1' : 'lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]'}`}>
          <div className={`grid gap-5 lg:sticky lg:top-20 ${live ? 'xl:static' : ''}`}>
            <MigramsPicker onPick={pickMigrams} onFile={onMigramsPdf} picked={r.migramsForm} />
            <PassportScanBox key={scanKey} onFilled={onScanned} sub="Or scan a passport to fill the worker details" />
            <PhotoBox value={r.photo} onChange={set('photo')} />
          </div>

          <div className="grid gap-5">
            <Card letter="1" icon={FaCalendarDays} title="Report" sub="MC Ref. No and Registration no are given automatically when left empty" done={[r.approvalDate, r.validUntil].filter(Boolean).length} total={2}>
              <div className="grid gap-4 sm:grid-cols-3">
                <F label="MC Ref. No" hint={isNew && autoNums.mcRefNo ? 'Automatic' : undefined}>
                  <Cap value={r.mcRefNo} onChange={setNum('mcRefNo')} placeholder="Automatic" className="font-mono" />
                </F>
                <F label="Medical approval date *">
                  <input type="date" className="input w-full" value={toIso(r.approvalDate)} onChange={(e) => setApproval(fromIso(e.target.value))} />
                </F>
                <F label="Valid until *" hint={`Approval + ${settings.validityMonths || 3} months − 1 day`}>
                  <input type="date" className="input w-full" value={toIso(r.validUntil)} onChange={(e) => set('validUntil')(fromIso(e.target.value))} />
                </F>
              </div>
            </Card>

            <Card letter="2" icon={FaUser} title="Worker" sub="Fill from a MiGRAMS form or passport, then check" done={count(WORKER_KEYS)} total={WORKER_KEYS.length}>
              <div className="grid gap-4 sm:grid-cols-6">
                <F label="1. Full name (last name first) *" auto={a('name')} className="sm:col-span-6">
                  <Cap auto={a('name')} value={r.name} onChange={set('name')} className="input-lg font-semibold" />
                </F>
                <F label="2. Registration no" hint={isNew && autoNums.registrationNo ? 'Automatic: country / code / passport 3 / medical date + time / serial' : undefined} className="sm:col-span-6">
                  <Cap value={r.registrationNo} onChange={setNum('registrationNo')} placeholder="Automatic (after the passport no)" className="font-mono" />
                </F>
                <F label="3. Father's name *" auto={a('fatherName')} className="sm:col-span-6">
                  <Cap auto={a('fatherName')} value={r.fatherName} onChange={set('fatherName')} />
                </F>
                <F label="4. Male / female *" auto={a('gender')} className="sm:col-span-3">
                  <Segmented options={['MALE', 'FEMALE']} value={r.gender} onChange={set('gender')} auto={a('gender')} />
                </F>
                <F label="Date of birth" auto={a('dateOfBirth')} hint="DD/MM/YYYY · optional, goes into the QR code" className="sm:col-span-3">
                  <Cap auto={a('dateOfBirth')} value={r.dateOfBirth} onChange={setDob} placeholder="15/03/1996" inputMode="numeric" className="font-mono" />
                </F>
                <F label="5. Age (years) *" auto={a('age')} hint={r.dateOfBirth ? 'From the date of birth' : undefined} className="sm:col-span-3">
                  <Cap auto={a('age')} value={r.age} onChange={(v) => set('age')(v.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" />
                </F>
                <F label="6. Passport no *" auto={a('passportNumber')} className="sm:col-span-3">
                  <Cap auto={a('passportNumber')} value={r.passportNumber} onChange={(v) => set('passportNumber')(v.replace(/\s/g, ''))} className="font-mono tracking-wider" />
                </F>
                <F label="7. Type of worker *" className="sm:col-span-3">
                  <Cap value={r.workerType} onChange={set('workerType')} />
                </F>
                <F label="8. Address *" auto={a('addressLine1')} hint="Village, post office, upazila" className="sm:col-span-6">
                  <Cap auto={a('addressLine1')} value={r.addressLine1} onChange={set('addressLine1')} />
                </F>
                <F label="Address, 2nd line *" auto={a('addressLine2')} hint="District" className="sm:col-span-3">
                  <Cap auto={a('addressLine2')} value={r.addressLine2} onChange={set('addressLine2')} />
                </F>
                <F label="Country *" className="sm:col-span-3">
                  <Cap value={r.country} onChange={set('country')} />
                </F>
              </div>
            </Card>

            <Card letter="3" icon={FaBuilding} title="Recruiting agency" done={count(['agencyName', 'agencyAddress'])} total={2}>
              <div className="grid gap-4">
                <F label="9. Name of recruiting agency *">
                  <Cap value={r.agencyName} onChange={set('agencyName')} />
                </F>
                <F label="10. Address of recruiting agency *">
                  <Cap value={r.agencyAddress} onChange={set('agencyAddress')} />
                </F>
              </div>
            </Card>

            <Card
              letter="4"
              icon={FaStethoscope}
              title="Examination"
              sub="YES = the worker is free from it. Tick each one after the tests."
              done={ticked + (r.drugTest ? 1 : 0) + (r.fit ? 1 : 0)}
              total={DISEASES.length + 2}
              action={
                <button type="button" className="btn btn-sm btn-soft btn-primary" onClick={allYes} title="Tick YES for every disease">
                  <FaCheckDouble /> <span className="max-sm:hidden">All YES</span>
                </button>
              }
            >
              <div className="grid gap-x-6 gap-y-0.5 md:grid-cols-2">
                <div>
                  {DISEASES_LEFT.map(([k, l]) => (
                    <DiseaseRow key={k} label={l} value={r.results[k]} onChange={setResult(k)} />
                  ))}
                </div>
                <div>
                  {DISEASES_RIGHT.map(([k, l]) => (
                    <DiseaseRow key={k} label={l} value={r.results[k]} onChange={setResult(k)} />
                  ))}
                </div>
              </div>
              <div className="mt-5 grid gap-4 border-t border-base-200 pt-5 sm:grid-cols-2">
                <F label="2. Urine test (opiate / cannabis / methamphetamine) *">
                  <Segmented options={['NEGATIVE', 'POSITIVE']} value={r.drugTest} onChange={set('drugTest')} />
                </F>
                <F label="3–4. Fit to work *">
                  <Segmented options={['FIT', 'UNFIT']} value={r.fit} onChange={setFit} />
                </F>
                <F label="Additional information *" className="sm:col-span-2">
                  <Cap value={r.additionalInfo} onChange={set('additionalInfo')} placeholder="WORKER IS FIT" />
                </F>
              </div>
            </Card>

            <Card
              letter="5"
              icon={FaUserDoctor}
              title="Doctor"
              sub={settings.signature && settings.seal ? 'Signature and seal come from the clinic settings' : 'Add the doctor’s signature and seal in Clinic settings'}
              done={count(DOCTOR_KEYS)}
              total={DOCTOR_KEYS.length}
              action={
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  title="Use the doctor from the clinic settings"
                  onClick={() =>
                    setR((s) => ({
                      ...s,
                      doctorName: settings.doctorName || s.doctorName,
                      doctorQualifications: settings.doctorQualifications || s.doctorQualifications,
                      doctorAddress: settings.doctorAddress || s.doctorAddress,
                    }))
                  }
                >
                  <FaArrowRotateLeft /> <span className="max-sm:hidden">Default</span>
                </button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <F label="Doctor's name *">
                  <Cap value={r.doctorName} onChange={set('doctorName')} />
                </F>
                <F label="Doctor qualifications *">
                  <Cap value={r.doctorQualifications} onChange={set('doctorQualifications')} />
                </F>
                <F label="Doctor address *" className="sm:col-span-2">
                  <Cap value={r.doctorAddress} onChange={set('doctorAddress')} />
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

        {/* Button bar stuck to the bottom */}
        <div className="sticky bottom-3 z-20 mt-5 rounded-2xl border border-base-300/70 bg-base-100/85 p-3 shadow-xl shadow-base-content/5 backdrop-blur-xl lg:bottom-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto hidden pl-1 text-xs text-base-content/60 sm:inline">
              {ticked}/{DISEASES.length} diseases ticked{auto.size > 0 && <span className="text-primary"> · {auto.size} filled automatically</span>}
            </span>
            {!isNew && admin && (
              <button type="button" className="btn btn-ghost text-error" onClick={remove} disabled={!!busy}>
                {spin('delete') || <FaTrash />} <span className="max-sm:hidden">Delete</span>
              </button>
            )}
            <button type="button" className={`btn ${live ? 'btn-soft btn-primary' : 'btn-ghost'}`} onClick={() => setLive(!live)} aria-pressed={live}>
              <FaEye /> {live ? 'Hide preview' : 'Live preview'}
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

      {live && <LivePreview report={r} onClose={() => setLive(false)} onOpenFull={preview} />}
      {admin && <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} settings={settings} onSaved={setSettings} />}
    </div>
  );
}
