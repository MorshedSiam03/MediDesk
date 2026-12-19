import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaArrowLeft,
  FaUser,
  FaUsers,
  FaFilePdf,
  FaEye,
  FaFloppyDisk,
  FaTrash,
  FaBuilding,
  FaCopy,
  FaPhone,
  FaIdCard,
  FaHashtag,
  FaNotesMedical,
  FaGear,
} from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { EMPTY_FORM, OFFICE_AGENCY, AGENCY_KEYS, agencyFor, RELATIONSHIPS, downloadMigramsPdf, previewMigramsPdf, formatBdPhone, loadBdPhone, BD_PHONE_RE } from '../../lib/migrams';
import { genderOfRelation } from '../../lib/passportPersonal';
import { DetailSkeleton } from '../../components/Skeleton';
import PassportScanBox from '../../components/admin/PassportScanBox';
import { Cap, F, Segmented, Card } from '../../components/admin/FormBits';
import { useAuth } from '../../context/AuthContext';
import { AnimatedModal } from '../../components/admin/ui';
import { isSuper } from '../../lib/roles';

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

// Section A: the recruitment agency. Shown at the top; "Change" opens a settings window,
// and what is saved there becomes this user's default for every new form.
const AGENCY = [
  ['agencyName', 'Recruitment Agency Name', 'Agency', FaBuilding, 'name', 'sm:col-span-2'],
  ['agencyRegNo', 'Registration Number', 'Reg. No.', FaHashtag, 'regNo', ''],
  ['agencyContact', 'Contact Number', 'Contact', FaPhone, 'contact', ''],
  ['agencyInCharge', 'Person in Charge Name', 'In charge', FaIdCard, 'inCharge', 'sm:col-span-2'],
];

/** "Recruitment agency" settings: saves the user's default and puts it on this form */
function AgencySettings({ open, onClose, current, isNew, onSaved }) {
  const [a, setA] = useState(current);
  const [busy, setBusy] = useState(false);
  // Start from the form's agency each time the window opens (not on every render while typing)
  useEffect(() => {
    if (open) setA(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = Object.fromEntries(AGENCY.map(([k, , , , apiKey]) => [apiKey, a[k]]));
      const { data } = await api.put('/auth/me/agency', body);
      onSaved(data.user, a);
      toast.success(isNew ? 'Agency saved — your new forms will use it' : 'Agency saved for your new forms. Press Save to put it on this form too.');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AnimatedModal open={open} onClose={onClose} title="Recruitment Agency Information">
      <form onSubmit={save} className="grid gap-4">
        <p className="text-sm text-base-content/70">Section A of the MiGRAMS form. What you save here fills in every new form you make, until you change it again.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {AGENCY.map(([k, label, , , , span]) => (
            <F key={k} label={`${label} *`} className={span}>
              <Cap required value={a[k] || ''} onChange={(v) => setA((s) => ({ ...s, [k]: v }))} className={k === 'agencyRegNo' || k === 'agencyContact' ? 'font-mono tracking-wider' : k === 'agencyName' ? 'font-semibold' : ''} />
            </F>
          ))}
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
    </AnimatedModal>
  );
}

// How many fields are filled (kin's date of birth is optional, so not counted)
const COUNTED = Object.keys(EMPTY_FORM).filter((k) => !['kinDobEnglish', 'kinDobLocal'].includes(k));
const WORKER_KEYS = ['name', 'passportNumber', 'dateOfBirth', 'gender', 'address', 'phone', 'fatherName'];
const KIN_KEYS = ['kinName', 'kinRelationship', 'kinPhone', 'kinGender', 'kinAddress'];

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

/* ---------------- Page ---------------- */

export default function MigramsForm() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { user, setUser, setCredits } = useAuth();
  // Read when a new form starts (a ref, so saving — which updates the user — does not reload the page)
  const myAgency = useRef(null);
  myAgency.current = agencyFor(user);
  const [f, setF] = useState(EMPTY_FORM);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState('');
  const [scanKey, setScanKey] = useState(0);
  const [agencyOpen, setAgencyOpen] = useState(false);
  // Fields filled from the passport (the mark goes away when edited)
  const [auto, setAuto] = useState(() => new Set());

  useEffect(() => {
    setAuto(new Set());
    if (isNew) {
      setF({ ...EMPTY_FORM, ...myAgency.current });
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
        // An old form saved before the agency could be changed: it was printed with the office's agency
        const hasAgency = AGENCY_KEYS.some((k) => data.item[k]);
        for (const k of AGENCY_KEYS) loaded[k] = hasAgency ? data.item[k] || '' : OFFICE_AGENCY[k];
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
    setF({ ...EMPTY_FORM, ...myAgency.current });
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
      if (asNew) setCredits(data.credits);
      // The server keeps this agency as the user's default: the next new form starts with it
      const mine = String(data.item.createdBy?._id || data.item.createdBy) === String(user?.id);
      if (mine) setUser((u) => (u ? { ...u, agency: { ...u.agency, name: data.item.agencyName, regNo: data.item.agencyRegNo, inCharge: data.item.agencyInCharge, contact: data.item.agencyContact } } : u));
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
            {/* A. Recruitment Agency: shown here, changed with the settings button */}
            <div className="mt-4 flex flex-wrap items-center gap-2" title="A. Recruitment Agency Information">
              {AGENCY.map(([k, , short, Icon]) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/10 backdrop-blur">
                  <Icon className="size-3 text-cyan-200/80" />
                  <span className="text-white/55">{short}</span>
                  <span className="font-semibold">{f[k] || '—'}</span>
                </span>
              ))}
              <button type="button" className="btn btn-xs rounded-full border-0 bg-white/90 text-cyan-900 hover:bg-white" onClick={() => setAgencyOpen(true)}>
                <FaGear /> Change
              </button>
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
          <div className="lg:sticky lg:top-20">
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
            {!isNew && (
              <Link to={`/reports/new?migrams=${id}`} className="btn btn-ghost" title="Make a medical report (sample copy) for this worker">
                <FaNotesMedical /> <span className="max-sm:hidden">Medical report</span>
              </Link>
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
      <AgencySettings
        open={agencyOpen}
        onClose={() => setAgencyOpen(false)}
        current={Object.fromEntries(AGENCY_KEYS.map((k) => [k, f[k] || '']))}
        isNew={isNew}
        onSaved={(u, a) => {
          setUser(u);
          setF((s) => ({ ...s, ...a }));
        }}
      />
    </div>
  );
}
