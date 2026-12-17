import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FaGear,
  FaGlobe,
  FaCity,
  FaPlaneDeparture,
  FaEnvelope,
  FaPhone,
  FaMagnifyingGlass,
  FaFloppyDisk,
  FaArrowUpRightFromSquare,
  FaBookmark,
  FaUser,
  FaIdCard,
  FaCircleInfo,
  FaRotateLeft,
  FaPuzzlePiece,
  FaDownload,
  FaCopy,
  FaCircleCheck,
  FaTriangleExclamation,
  FaExpand,
  FaCloudArrowUp,
  FaWandMagicSparkles,
} from 'react-icons/fa6';
import { LuScanLine } from 'react-icons/lu';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/admin/ui';
import { Cap, Segmented } from '../../components/admin/FormBits';
import ImageViewer from '../../components/admin/ImageViewer';
import { useWafidScan, SCAN_TYPES } from '../../components/admin/wafidScan';
import {
  WAFID_COUNTRIES,
  WAFID_TRAVEL,
  WAFID_BOOKMARKLET,
  wafidFor,
  countryOf,
  countryName,
  cityName,
  travelName,
  ageFrom,
  maritalFor,
  wafidPayload,
  wafidLink,
  WAFID_EXTENSION_ZIP,
  WAFID_EXT_VERSION,
  canSaveInBackground,
  wafidExtVersion,
  WAFID_PROFESSIONS,
  WAFID_VISAS,
  visaName,
  professionFor,
  professionName,
  saveOnWafidInBackground,
} from '../../lib/wafid';

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d{6,13}$/;

const EMPTY = {
  passportNumber: '',
  profession: '', // Wafid's profession id; empty = by gender (Worker, House Maid for women)
  visaType: 'wv', // Wafid's visa type: Work Visa unless changed
  payLink: '', // the booking's payment page on Wafid, after "Create Pay Link"
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  gender: '',
  maritalStatus: '',
  passportIssueDate: '',
  passportIssuePlace: '',
  passportExpiryDate: '',
  nationalId: '',
};
// What the passport scan can read (the rest is suggested or comes from the settings)
const SCANNABLE = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'passportNumber', 'passportIssueDate', 'passportExpiryDate', 'passportIssuePlace', 'nationalId'];

const GENDERS = { MALE: 'male', FEMALE: 'female' };
const MARITAL = { MARRIED: 'married', SINGLE: 'unmarried' };
const label = (map, v) => Object.keys(map).find((k) => map[k] === v) || '';

/** Expiry from the issue date: N years later, less a day (issued 25/09/2023 -> 24/09/2033 for 10 years) */
const plusYears = (issue, n) => {
  const m = String(issue || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  const d = new Date(+m[3] + n, +m[2] - 1, +m[1] - 1);
  return [d.getDate(), d.getMonth() + 1].map((x) => String(x).padStart(2, '0')).join('/') + '/' + d.getFullYear();
};

/* ---------------- Settings: country, city, country travelling to, email, phone ---------------- */

function WafidSettings({ open, onClose, current, onSaved }) {
  const [s, setS] = useState(current);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setS(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const cities = countryOf(s.country)?.[2] || [];
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.put('/auth/me/wafid', s);
      onSaved(data.user);
      toast.success('Saved — every candidate will use these until you change them');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Wafid booking settings">
      <form onSubmit={save} className="grid gap-4">
        <p className="text-sm text-base-content/70">These go into every Wafid booking you fill. They stay the same until you change them here.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Country *">
            <select
              required
              className="select w-full"
              value={s.country}
              onChange={(e) => {
                const country = e.target.value;
                const first = countryOf(country)?.[2][0]?.[0] || '';
                setS((x) => ({ ...x, country, city: country === 'BD' ? '80' : first }));
              }}
            >
              {WAFID_COUNTRIES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="City *">
            <select required className="select w-full" value={s.city} onChange={set('city')}>
              <option value="">Select city</option>
              {cities.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Country travelling to *" className="sm:col-span-2">
            <select required className="select w-full" value={s.traveledCountry} onChange={set('traveledCountry')}>
              <option value="">Select country</option>
              {WAFID_TRAVEL.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Email *" hint="Wafid sends the code and the appointment slip here">
            <input required type="email" className="input w-full" value={s.email} onChange={set('email')} placeholder="your@mail.com" />
          </Field>
          <Field label="Phone *" hint="Up to 14 characters, e.g. +8801712345678">
            <input
              required
              className="input w-full font-mono"
              value={s.phone}
              maxLength={14}
              pattern="\+?\d{6,13}"
              onChange={(e) => setS((x) => ({ ...x, phone: e.target.value.replace(/[^\d+]/g, '') }))}
              placeholder="+8801XXXXXXXXX"
            />
          </Field>
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy && <span className="loading loading-spinner loading-sm" />} Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- One-time setup: the extension (or the bookmark), in a modal ---------------- */

function SetupModal({ open, onClose }) {
  const ref = useRef(null);
  // React does not render javascript: links, so the bookmark's address is set on the element itself
  useEffect(() => {
    if (open) setTimeout(() => ref.current?.setAttribute('href', WAFID_BOOKMARKLET), 0);
  }, [open]);
  const have = wafidExtVersion();
  const steps = [
    ['Download and unzip', 'Keep the “MediDesk Wafid” folder somewhere it will stay (e.g. Documents).'],
    ['Open chrome://extensions', 'Edge: edge://extensions. Paste it in the address bar.'],
    ['Turn on “Developer mode”', 'The switch at the top right (Edge: on the left).'],
    ['“Load unpacked”', 'Choose the “MediDesk Wafid” folder. Done — once per computer.'],
  ];
  return (
    <Modal open={open} onClose={onClose} title="One-time setup: the MediDesk Wafid extension">
      <p className="text-sm text-base-content/65">With it, “Fill on Wafid” fills Wafid’s form by itself, and “Create Pay Link” saves it in the background and brings the payment link here.</p>
      <p className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${canSaveInBackground() ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
        {canSaveInBackground() ? <FaCircleCheck /> : <FaTriangleExclamation />}
        <span className="text-base-content/80">
          {have ? `This page sees the extension v${have}.` : 'This page does not see the extension.'}
          {have !== WAFID_EXT_VERSION && ` The newest is v${WAFID_EXT_VERSION}: to update, replace the folder’s files and press reload on chrome://extensions, then refresh this page.`}
        </span>
      </p>
      <a href={WAFID_EXTENSION_ZIP} download className="btn btn-primary mt-4 w-full">
        <FaDownload /> Download the extension (v{WAFID_EXT_VERSION})
      </a>
      <ol className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
            <span>
              <span className="font-semibold">{t}</span>
              <span className="block text-base-content/60">{d}</span>
            </span>
          </li>
        ))}
      </ol>
      <details className="mt-5 rounded-2xl bg-base-200/60 p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Cannot add extensions? Use the bookmark</summary>
        <p className="mt-2 text-base-content/65">Drag this button to the bookmarks bar (Ctrl+Shift+B shows it). After “Fill on Wafid”, click it on Wafid’s page.</p>
        <a
          ref={ref}
          draggable
          onClick={(e) => {
            e.preventDefault();
            toast('Drag it to the bookmarks bar — do not click it here', { icon: '🔖' });
          }}
          className="btn btn-outline btn-primary btn-sm mt-3 w-full cursor-grab active:cursor-grabbing"
        >
          <FaBookmark /> MediDesk → Wafid
        </a>
      </details>
    </Modal>
  );
}

/* ---------------- A form field (a div, not a label: the toggles inside are buttons) ---------------- */

const MARKS = {
  scan: ['Read from passport', 'badge-info', 'Read from the passport — please check'],
  missing: ['Not found', 'badge-ghost', ''],
  suggested: ['Suggested', 'badge-warning', 'Suggested — please confirm'],
  none: ['Not on passport', 'badge-ghost', ''],
};

function Field({ label: text, mark, hint, className = '', children }) {
  const m = MARKS[mark];
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-base-content/80">
        {text}
        {m && <span className={`badge badge-soft badge-xs ${m[1]}`}>{m[0]}</span>}
      </span>
      {children}
      {m?.[2] ? <span className="text-xs font-medium text-warning">{m[2]}</span> : hint && <span className="text-xs text-base-content/50">{hint}</span>}
    </div>
  );
}

/* ---------------- Page ---------------- */

export default function Wafid() {
  const { user, setUser } = useAuth();
  const settings = wafidFor(user);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [passport, setPassport] = useState('');
  const [finding, setFinding] = useState(false);
  const [c, setC] = useState(EMPTY); // the candidate being filled
  const [saved, setSaved] = useState(false); // saved here before
  const [marks, setMarks] = useState({}); // field -> scan | missing | suggested
  const [maritalAuto, setMaritalAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false); // saving on Wafid in the background
  const [saveError, setSaveError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);

  const settingsReady = settings.country && settings.city && settings.traveledCountry && EMAIL_RE.test(settings.email) && PHONE_RE.test(settings.phone);
  const extOk = canSaveInBackground();

  const start = (data, nextMarks = {}) => {
    const next = { ...EMPTY, ...data };
    const auto = !data.maritalStatus;
    if (auto) next.maritalStatus = maritalFor(next.dateOfBirth);
    setMaritalAuto(auto);
    setSaveError('');
    setMarks(nextMarks);
    setC(next);
  };

  // From Wafid's own passport reader, already in the candidate's shape (Surname = last name, Given names = first name)
  const scan = useWafidScan((r) => {
    const got = Object.fromEntries(Object.entries(r || {}).filter(([k, v]) => v && SCANNABLE.includes(k)));
    if (got.passportNumber) setPassport(got.passportNumber);
    const same = !got.passportNumber || got.passportNumber === c.passportNumber;
    const keep = same ? c : EMPTY;
    const m = Object.fromEntries(SCANNABLE.map((k) => [k, got[k] === '.' ? 'none' : got[k] ? 'scan' : 'missing']));
    if (!same || maritalAuto) m.maritalStatus = 'suggested';
    if (!same || !c.profession) m.profession = 'suggested';
    // Not read: most Bangladeshi passports are issued in Dhaka (DIP/DHAKA)
    if (!got.passportIssuePlace && !(same && keep.passportIssuePlace)) {
      got.passportIssuePlace = 'DHAKA';
      m.passportIssuePlace = 'suggested';
    }
    start({ ...keep, ...got, maritalStatus: same && !maritalAuto ? keep.maritalStatus : '', profession: same ? keep.profession : '' }, m);
    if (!same) setSaved(false);
  });

  // Drop a passport anywhere on the page
  useEffect(() => {
    const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const over = (e) => {
      if (!has(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    const leave = (e) => !e.relatedTarget && setDragging(false);
    const drop = (e) => {
      if (!has(e)) return;
      e.preventDefault();
      setDragging(false);
      scan.take(e.dataTransfer.files);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [scan]);

  const find = async (e) => {
    e?.preventDefault();
    const p = passport.replace(/\s/g, '').toUpperCase();
    if (p.length < 5) return toast.error('Enter the passport number');
    setFinding(true);
    try {
      const { data } = await api.get('/wafid/lookup', { params: { passport: p } });
      scan.clear();
      start(data.candidate);
      setSaved(true);
      toast.success('Found — saved here before');
    } catch (err) {
      if (err.response?.status === 404) toast('Nothing saved for this passport — upload the passport or fill it in', { icon: 'ℹ️' });
      else toast.error(errMsg(err));
    } finally {
      setFinding(false);
    }
  };

  const set = (k) => (v) => {
    setMarks((m) => (m[k] ? { ...m, [k]: undefined } : m));
    setC((x) => {
      const next = { ...x, [k]: v };
      if (k === 'dateOfBirth' && maritalAuto) next.maritalStatus = maritalFor(v);
      return next;
    });
  };

  const reset = () => {
    setC(EMPTY);
    setSaved(false);
    setMarks({});
    setMaritalAuto(true);
    setSaveError('');
    setPassport('');
    scan.clear();
  };

  const problems = [
    // One name is enough: the other goes as "." (a passport with a single name)
    ![c.firstName, c.lastName].some((v) => /[A-Z]/i.test(v || '')) && 'name',
    !DATE_RE.test(c.dateOfBirth) && 'date of birth',
    !c.gender && 'gender',
    !c.maritalStatus && 'marital status',
    c.passportNumber.length < 5 && 'passport number',
    !DATE_RE.test(c.passportIssueDate) && 'passport issue date',
    !DATE_RE.test(c.passportExpiryDate) && 'passport expiry date',
    !c.passportIssuePlace && 'passport issue place',
    !c.nationalId && 'national ID',
  ].filter(Boolean);

  const saveHere = (data) => api.put(`/wafid/candidates/${encodeURIComponent(c.passportNumber)}`, data);

  // submit: also press "Save and continue" on Wafid, which then shows the booking's payment page (its link)
  const openWafid = async (submit) => {
    if (!settingsReady) {
      toast.error('Set the country travelling to, email and phone first');
      return setSettingsOpen(true);
    }
    if (problems.length) return toast.error(`Fill in: ${problems.join(', ')}`);
    if (submit && extOk) return saveInBackground();
    if (submit) {
      // Without the extension (v1.4+) on this page it cannot save in the background: say why, open nothing
      const v = wafidExtVersion();
      setSaveError(
        (v ? `This page sees the extension v${v}; saving here needs v${WAFID_EXT_VERSION}. ` : 'This page does not see the MediDesk Wafid extension. ') +
          'Open “Extension setup” at the top, then refresh this page (F5).'
      );
      return;
    }
    // Copy and open first, while the click still counts (browsers block both later).
    // The extension reads the details from the link; the copy is for the bookmark.
    try {
      await navigator.clipboard.writeText(wafidPayload(c, settings, false));
    } catch {
      /* the bookmark can still read them from the link */
    }
    window.open(wafidLink(c, settings, false), '_blank', 'noopener');
    toast.success('Wafid opened — the form fills itself (else click the bookmark there)');
    setBusy(true);
    try {
      await saveHere(c);
      setSaved(true);
    } catch (err) {
      toast.error(`Opened, but not saved here: ${errMsg(err)}`);
    } finally {
      setBusy(false);
    }
  };

  // Create Pay Link without leaving MediDesk: the extension fills and saves Wafid's form in a minimized window
  // and hands back the payment link
  const saveInBackground = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const passportNumber = c.passportNumber;
      await saveHere(c);
      setSaved(true);
      const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const r = await saveOnWafidInBackground(wafidLink(c, settings, true, job), job);
      if (!r.ok) {
        setSaveError(r.msg || 'Wafid did not Link.');
        return toast.error('Wafid did not Link');
      }
      setC((x) => (x.passportNumber === passportNumber ? { ...x, payLink: r.link } : x));
      toast.success('Saved on Wafid — the payment link is ready');
      await api.put(`/wafid/candidates/${encodeURIComponent(passportNumber)}`, { payLink: r.link }).catch(() => {});
    } catch (err) {
      setSaveError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = () =>
    navigator.clipboard.writeText(c.payLink).then(
      () => toast.success('Link copied'),
      () => window.prompt('Copy the link:', c.payLink)
    );

  const age = ageFrom(c.dateOfBirth);
  const chips = [
    [FaGlobe, 'Country', countryName(settings.country)],
    [FaCity, 'City', cityName(settings.country, settings.city)],
    [FaPlaneDeparture, 'Travelling to', travelName(settings.traveledCountry)],
    [FaEnvelope, 'Email', settings.email],
    [FaPhone, 'Phone', settings.phone],
  ];
  const withImage = scan.previews.length > 0;
  const st = scan.state;
  const date = (k, extra) => (
    <Cap value={c[k]} onChange={set(k)} placeholder="DD/MM/YYYY" maxLength={10} className="font-mono text-base tracking-wide" auto={marks[k] === 'scan'} {...extra} />
  );

  // [section, field] in order; the sections show as headings only without the passport image
  const fields = [
    ['Applicant details', FaUser,
      <Field key="fn" label="First name *" mark={marks.firstName} hint="The passport’s “Given Name(s)” · not there: “.”">
        <Cap value={c.firstName} onChange={set('firstName')} maxLength={50} placeholder="First name" className="font-semibold" auto={marks.firstName === 'scan'} />
      </Field>],
    [null, null,
      <Field key="ln" label="Last name *" mark={marks.lastName} hint="The passport’s “Surname” · not there: “.”">
        <Cap value={c.lastName} onChange={set('lastName')} maxLength={50} placeholder="Last name" className="font-semibold" auto={marks.lastName === 'scan'} />
      </Field>],
    [null, null,
      <Field key="dob" label="Date of birth *" mark={marks.dateOfBirth} hint={age != null ? `${age} years old` : 'DD/MM/YYYY'}>
        {date('dateOfBirth')}
      </Field>],
    [null, null,
      <Field key="nat" label="Nationality" hint="From the settings">
        <input className="input w-full" value={countryOf(settings.country)?.[3][0] || ''} readOnly tabIndex={-1} />
      </Field>],
    [null, null,
      <Field key="g" label="Gender *" mark={marks.gender}>
        <Segmented options={Object.keys(GENDERS)} value={label(GENDERS, c.gender)} onChange={(v) => set('gender')(GENDERS[v] || '')} auto={marks.gender === 'scan'} />
      </Field>],
    [null, null,
      <Field key="ms" label="Marital status *" mark={marks.maritalStatus} hint={maritalAuto ? `By age: ${MARITAL_HINT}` : 'Changed by hand'}>
        <Segmented
          options={Object.keys(MARITAL)}
          value={label(MARITAL, c.maritalStatus)}
          onChange={(v) => {
            setMaritalAuto(false);
            set('maritalStatus')(MARITAL[v] || '');
          }}
        />
      </Field>],
    ['Passport information', FaIdCard,
      <Field key="pn" label="Passport number *" mark={marks.passportNumber}>
        <Cap
          value={c.passportNumber}
          onChange={(v) => set('passportNumber')(v.replace(/\s/g, ''))}
          maxLength={20}
          placeholder="A12345678"
          className="font-mono text-lg font-bold tracking-widest"
          auto={marks.passportNumber === 'scan'}
        />
      </Field>],
    [null, null,
      <Field key="vt" label="Visa type *" hint={c.visaType === 'wv' ? 'Work Visa unless changed' : 'Changed by hand'}>
        <select className="select w-full" value={c.visaType || 'wv'} onChange={(e) => set('visaType')(e.target.value)}>
          {WAFID_VISAS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </Field>],
    [null, null,
      <Field key="pi" label="Passport issue date *" mark={marks.passportIssueDate}>
        {date('passportIssueDate')}
      </Field>],
    [null, null,
      <Field key="pe" label="Passport expiry date *" mark={marks.passportExpiryDate}>
        <div className="flex gap-1.5">
          {date('passportExpiryDate')}
          {[5, 10].map((n) => (
            <button
              key={n}
              type="button"
              className="btn btn-sm btn-soft btn-primary h-auto shrink-0 px-2"
              disabled={!DATE_RE.test(c.passportIssueDate)}
              title={`Issue date + ${n} years`}
              onClick={() => set('passportExpiryDate')(plusYears(c.passportIssueDate, n))}
            >
              +{n}y
            </button>
          ))}
        </div>
      </Field>],
    [null, null,
      <Field key="pp" label="Passport issue place *" mark={marks.passportIssuePlace} hint="e.g. DHAKA">
        <Cap value={c.passportIssuePlace} onChange={set('passportIssuePlace')} maxLength={50} placeholder="DHAKA" auto={marks.passportIssuePlace === 'scan'} />
      </Field>],
    ['Additional information', FaCircleInfo,
      <Field key="nid" label="National ID *" mark={marks.nationalId} hint="“Personal No.” in the passport">
        <Cap value={c.nationalId} onChange={set('nationalId')} maxLength={50} placeholder="National ID" className="font-mono text-base tracking-wide" auto={marks.nationalId === 'scan'} />
      </Field>],
    [null, null,
      <Field key="pr" label="Profession *" mark={marks.profession} hint={c.profession ? 'Changed by hand' : `By gender: Worker, women House Maid`}>
        <select className="select w-full" value={c.profession || professionFor(c.gender)} onChange={(e) => set('profession')(e.target.value)}>
          {WAFID_PROFESSIONS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </Field>],
  ];

  return (
    <div className="pb-4">
      {/* Settings every booking uses, and the extension */}
      <section className="hero-surface relative mb-4 overflow-hidden rounded-3xl px-5 py-4 text-white shadow-lg">
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold">Wafid booking</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {chips.map(([Icon, short, v]) => (
                <span key={short} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs ring-1 ring-white/10">
                  <Icon className="size-3 text-cyan-200/80" />
                  <span className="text-white/55">{short}</span>
                  <span className={`font-semibold ${v ? '' : 'text-amber-200'}`}>{v || 'Not set'}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm rounded-full border-0 bg-white/90 text-cyan-900 hover:bg-white" onClick={() => setSettingsOpen(true)}>
              <FaGear /> Settings
            </button>
            <button type="button" className="btn btn-sm rounded-full border-0 bg-white/15 text-white hover:bg-white/25" onClick={() => setSetupOpen(true)}>
              <FaPuzzlePiece /> Extension setup
              {extOk ? <FaCircleCheck className="text-emerald-300" /> : <span className="size-2 rounded-full bg-amber-300" />}
            </button>
          </div>
        </div>
        {!settingsReady && (
          <p className="relative mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs text-amber-100 ring-1 ring-amber-300/30">
            <FaCircleInfo /> Set the country travelling to, email and phone once in Settings — they stay until you change them.
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-base-300/80 bg-base-100 shadow-sm">
        {/* Header: find a saved candidate, upload a passport */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <FaUser className="text-primary" />
            <h2 className="font-display text-lg font-bold">Candidate</h2>
            {saved && <span className="badge badge-soft badge-success badge-sm">Saved before</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={find} className="join">
              <input
                className="input input-sm join-item w-40 font-mono uppercase"
                placeholder="Find saved passport"
                value={passport}
                onChange={(e) => setPassport(e.target.value.toUpperCase().replace(/\s/g, ''))}
              />
              <button className="btn btn-sm join-item" disabled={finding} title="Find a candidate saved here before">
                {finding ? <span className="loading loading-spinner loading-xs" /> : <FaMagnifyingGlass />}
              </button>
            </form>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
              onClick={() => fileRef.current?.click()}
              disabled={st.status === 'scanning'}
            >
              {st.status === 'scanning' ? <span className="loading loading-spinner loading-xs" /> : <LuScanLine className="size-[18px] opacity-80" />} Upload Passport &amp; Auto-Fill
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={reset} title="Clear for the next candidate">
              <FaRotateLeft /> Next
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={SCAN_TYPES.join(',')}
              multiple
              className="hidden"
              onChange={(e) => {
                scan.take(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
          <p className="w-full text-xs text-base-content/55">
            {st.status === 'scanning' ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                <FaWandMagicSparkles className="animate-pulse" /> {st.ai ? 'AI is reading the passport…' : `Reading the MRZ lines… ${st.progress}%`}
              </span>
            ) : st.status === 'done' ? (
              <span className={st.partial ? 'text-warning' : 'text-success'}>
                {st.found} fields read{st.partial ? ' from the MRZ — type the issue date and place' : ''}. Check the highlighted fields against the passport.
              </span>
            ) : st.status === 'failed' ? (
              <span className="text-error">Could not read it. Use a clear, straight photo page, or type the details.</span>
            ) : (
              'Upload the passport photo page (image or PDF) to fill the form — or drop it anywhere on this page.'
            )}
          </p>
        </div>

        <div className={`grid gap-5 p-5 ${withImage ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}`}>
          {withImage && (
            <div className="lg:sticky lg:top-4 lg:self-start">
              <ImageViewer urls={scan.previews} busy={st.status === 'scanning'} onRescan={scan.rescan} boxClass="h-[26rem] lg:h-[calc(100vh-13rem)]" />
            </div>
          )}

          <div className="min-w-0">
            <div className={`grid gap-x-4 gap-y-3 sm:grid-cols-2 ${withImage ? '' : 'xl:grid-cols-3'}`}>
              {fields.map(([section, Icon, el]) => (
                <FieldWithSection key={el.key} section={!withImage && section} icon={Icon}>
                  {el}
                </FieldWithSection>
              ))}
            </div>

            {/* Send to Wafid */}
            <div className="sticky bottom-0 z-10 -mx-1 mt-5 rounded-2xl border border-base-300/70 bg-base-100/95 p-3 shadow-sm backdrop-blur">
              {saving && (
                <p className="mb-2 flex items-center gap-2 text-sm text-info">
                  <span className="loading loading-spinner loading-sm" /> Saving on Wafid in the background — usually 15–40 seconds. Keep this page open.
                </p>
              )}
              {!saving && saveError && (
                <p className="mb-2 flex items-start gap-2 text-sm text-error">
                  <FaTriangleExclamation className="mt-0.5 shrink-0" /> {saveError}
                </p>
              )}
              {!saving && c.payLink && (
                <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-success/10 p-2 text-sm">
                  <FaCircleCheck className="shrink-0 text-success" />
                  <span className="font-semibold text-success">Payment link</span>
                  <a href={c.payLink} target="_blank" rel="noopener noreferrer" className="link min-w-0 flex-1 truncate font-mono text-xs">
                    {c.payLink}
                  </a>
                  <button type="button" className="btn btn-success btn-xs" onClick={copyLink}>
                    <FaCopy /> Copy
                  </button>
                  <a href={c.payLink} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-xs">
                    <FaExpand /> Open
                  </a>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 flex-1 text-xs text-base-content/60">
                  {problems.length ? (
                    <span className="text-warning">Still needed: {problems.join(', ')}</span>
                  ) : (
                    <>
                      Ready · <b>{visaName(c.visaType || 'wv')}</b> · profession <b>{professionName(c.profession || professionFor(c.gender))}</b> · Standard Appointment
                    </>
                  )}
                </p>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-outline btn-primary btn-sm" onClick={() => openWafid(false)} disabled={busy || saving} title="Fill the form on Wafid; you press Save and continue">
                    <FaArrowUpRightFromSquare /> Fill on Wafid
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openWafid(true)} disabled={busy || saving} title="Fill and save on Wafid in the background, and show the payment link here">
                    {busy || saving ? <span className="loading loading-spinner loading-xs" /> : <FaFloppyDisk />} Create Pay Link
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[80] grid place-items-center bg-primary/15 p-6 backdrop-blur-sm">
          <div className="rounded-3xl border-2 border-dashed border-primary bg-base-100 px-10 py-8 text-center shadow-xl">
            <FaCloudArrowUp className="mx-auto mb-2 text-4xl text-primary" />
            <p className="font-semibold">Drop the passport to fill the form</p>
          </div>
        </div>
      )}

      <WafidSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} current={settings} onSaved={setUser} />
      <SetupModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
}

/** A section heading (full width) before the field, when there is one */
function FieldWithSection({ section, icon: Icon, children }) {
  if (!section) return children;
  return (
    <>
      <h3 className="col-span-full mt-2 flex items-center gap-2 border-t border-base-200 pt-3 text-sm font-bold text-base-content/80 first:mt-0 first:border-0 first:pt-0">
        {Icon && <Icon className="text-primary" />} {section}
      </h3>
      {children}
    </>
  );
}

const MARITAL_HINT = '25 or older married, else single';
