import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { NO_COINS_UPLOAD } from '../../components/admin/NoCoinsUpload';
import {
  FaLock,
  FaGear,
  FaCity,
  FaPlaneDeparture,
  FaEnvelope,
  FaPhone,
  FaMagnifyingGlass,
  FaArrowUpRightFromSquare,
  FaBookmark,
  FaUser,
  FaIdCard,
  FaCircleInfo,
  FaPuzzlePiece,
  FaCircleCheck,
  FaTriangleExclamation,
  FaCloudArrowUp,
  FaWandMagicSparkles,
  FaCheck,
  FaXmark,
  FaPassport,
  FaChevronRight,
} from 'react-icons/fa6';
import { LuScanLine } from 'react-icons/lu';
import { AnimatePresence, m as motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { DURATION, EASE, modalMorph } from '../../lib/motion';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { hasCredit, isAdmin, NO_COINS } from '../../lib/roles';
import { AnimatedModal } from '../../components/admin/ui';
import confetti from '../../lib/confetti';
import { Cap } from '../../components/admin/FormBits';
import SegmentedToggle from '../../components/admin/SegmentedToggle';
import { DownloadButton, NextButton, PayLinkButton, PayLinkBox } from '../../components/admin/WafidButtons';
import ImageViewer from '../../components/admin/ImageViewer';
import { VideoThumb, VideoPlayer } from '../../components/admin/VideoGuide';
import { explainWafidError } from '../../lib/wafidErrors';
import { useWafidScan, SCAN_TYPES } from '../../components/admin/wafidScan';
import {
  WAFID_COUNTRIES,
  WAFID_TRAVEL,
  WAFID_BOOKMARKLET,
  wafidFor,
  countryOf,
  cityName,
  travelName,
  ageFrom,
  maritalFor,
  wafidPayload,
  wafidLink,
  WAFID_EXTENSION_ZIP,
  WAFID_EXT_VERSION,
  WAFID_SETUP_VIDEO,
  wafidExtReady,
  wafidExtOutdated,
  wafidExtVersion,
  warmWafid,
  WAFID_PROFESSIONS,
  WAFID_VISAS,
  professionFor,
  saveOnWafidInBackground,
  newFillJob,
  takeFillJob,
  addCharge,
  takeCharge,
  FILL_LINK_EVENT,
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
  passportIssuePlace: 'DHAKA', // Bangladeshi passports: DIP/DHAKA; changed by hand if not (the scan does not set it)
  passportExpiryDate: '',
  nationalId: '',
  reference: '', // who sent the candidate (optional): goes on the copied booking details
};
// What the passport scan can read (the rest is suggested or comes from the settings)
const SENSITIVE = ['passportNumber', 'lastName', 'firstName'];
const SENSITIVE_NAME = { passportNumber: 'passport number', lastName: 'last name', firstName: 'first name' };
// (not the issue place: DHAKA unless changed by hand)
const SCANNABLE = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'passportNumber', 'passportIssueDate', 'passportExpiryDate', 'nationalId'];

const GENDERS = { MALE: 'male', FEMALE: 'female' };
const MARITAL = { MARRIED: 'married', SINGLE: 'unmarried' };
const fmtSecs = (s) => (s < 10 ? s.toFixed(1) : Math.round(s)) + ' sec';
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
    <AnimatedModal open={open} onClose={onClose} title="Wafid booking settings">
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
    </AnimatedModal>
  );
}

/* ---------------- One-time setup: the extension (or the bookmark), in a modal ---------------- */

// The Extension tabs' steps change like magic: each step blurs and fades away (top first), then each new
// one comes out of a blur. Only opacity, transform and a little blur move.
const STEPS_MAGIC = {
  hidden: {},
  show: { transition: { delayChildren: 0.15, staggerChildren: 0.07 } },
  exit: { transition: { staggerChildren: 0.04 } },
};
const STEP_MAGIC = {
  hidden: { opacity: 0, y: 10, scale: 0.97, filter: 'blur(8px)' },
  show: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transition: { duration: 0.45, ease: EASE } },
  exit: { opacity: 0, y: -8, scale: 0.98, filter: 'blur(6px)', transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } },
};
const STEPS_NONE = { hidden: {}, show: {}, exit: {} };
const STEP_NONE = { hidden: { opacity: 1 }, show: { opacity: 1 }, exit: { opacity: 1, transition: { duration: 0 } } };
// Where the sparkles twinkle over the steps: [left, top, delay, size]
const SPARKLES = [
  ['8%', '10%', '0ms', '14px'],
  ['70%', '6%', '120ms', '10px'],
  ['40%', '28%', '240ms', '12px'],
  ['85%', '42%', '80ms', '16px'],
  ['18%', '55%', '320ms', '10px'],
  ['60%', '66%', '180ms', '14px'],
  ['30%', '84%', '400ms', '12px'],
  ['78%', '88%', '260ms', '10px'],
];

function SetupModal({ open, onClose }) {
  const ref = useRef(null);
  // The tutorial video: playing across the whole box
  const [video, setVideo] = useState(false);
  useEffect(() => {
    if (!open) setVideo(false);
  }, [open]);
  // React does not render javascript: links, so the bookmark's address is set on the element itself
  useEffect(() => {
    if (open) setTimeout(() => ref.current?.setAttribute('href', WAFID_BOOKMARKLET), 0);
  }, [open]);
  const have = wafidExtVersion();
  const latest = have === WAFID_EXT_VERSION;
  // An old one is there: show how to update first
  const [tab, setTab] = useState('install');
  const [swaps, setSwaps] = useState(0); // tab changes by hand: each one twinkles
  useEffect(() => {
    if (open) setTab(have && !latest ? 'update' : 'install');
  }, [open, have, latest]);
  const install = [
    ['ডাউনলোড করুন', 'উপরের নীল বাটনে চাপুন। “medidesk-wafid-extension.zip” ফাইলটি নামবে।'],
    ['আনজিপ (Extract) করুন', 'ফাইলটিতে রাইট-ক্লিক করে “Extract All” দিন। “MediDesk Wafid” নামে একটি ফোল্ডার হবে। ফোল্ডারটি এমন জায়গায় রাখুন যেখান থেকে মুছবেন না (যেমন Documents)।'],
    ['এক্সটেনশন পেজ খুলুন', 'Chrome-এর ঠিকানা-বারে লিখুন chrome://extensions (Edge হলে edge://extensions), তারপর Enter।'],
    ['“Developer mode” চালু করুন', 'Chrome-এ ডান দিকের উপরে, Edge-এ বাম দিকে সুইচটি অন করুন।'],
    ['“Load unpacked” চাপুন', '“MediDesk Wafid” ফোল্ডারটি বেছে নিন। তালিকায় “MediDesk Wafid” দেখা যাবে।'],
    ['এই পেজ রিফ্রেশ করুন', 'MediDesk-এ ফিরে F5 চাপুন। উপরের বক্স সবুজ হলে কাজ শেষ — প্রতি কম্পিউটারে একবারই।'],
  ];
  const update = [
    ['নতুন ভার্সন ডাউনলোড করুন', `উপরের নীল বাটনে চাপুন (v${WAFID_EXT_VERSION})।`],
    ['পুরোনো ফোল্ডারে বসিয়ে দিন', 'জিপ খুলে ভেতরের সব ফাইল আগের “MediDesk Wafid” ফোল্ডারে কপি করুন। “Replace the files” জিজ্ঞেস করলে হ্যাঁ দিন। (নতুন জায়গায় রাখবেন না — আগের ফোল্ডারেই।)'],
    ['এক্সটেনশন রিলোড করুন', 'chrome://extensions (Edge: edge://extensions) খুলে “MediDesk Wafid”-এর ঘরে গোল তীর (⟳ Reload) চাপুন।'],
    ['এই পেজ রিফ্রেশ করুন', 'MediDesk-এ ফিরে F5 চাপুন। উপরের বক্সে নতুন ভার্সন সবুজ দেখালে আপডেট শেষ।'],
  ];
  const steps = tab === 'update' ? update : install;
  const reduceMotion = useReducedMotion();
  return (
    <AnimatedModal open={open} onClose={onClose} title="MediDesk Wafid এক্সটেনশন" wide>
      {/* Two columns on a computer (left: status, download, tabs; right: the steps), so it fits the screen;
          in a short window the steps sit closer together, so it fits without a scrollbar */}
      {video && (
        <div className="mb-5">
          <VideoPlayer id={WAFID_SETUP_VIDEO} title="MediDesk Wafid এক্সটেনশন সেটআপ" onClose={() => setVideo(false)} />
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="min-w-0">
          <p className="text-sm text-base-content/65">
            এক্সটেনশন থাকলে “Fill on Wafid” চাপলে Wafid-এর ফর্ম নিজে থেকে ভরে যায়, আর “Create Pay Link” পেছনে Wafid-এ সেভ করে পেমেন্ট লিংক এখানে এনে দেয়।
          </p>
          {/* Where this computer stands */}
          <div className={`mt-3 flex items-start gap-3 rounded-2xl p-3 text-sm ring-1 ${latest ? 'bg-success/10 ring-success/25' : have ? 'bg-warning/10 ring-warning/30' : 'bg-error/10 ring-error/25'}`}>
            <span className={`mt-0.5 text-lg ${latest ? 'text-success' : have ? 'text-warning' : 'text-error'}`}>{latest ? <FaCircleCheck /> : <FaTriangleExclamation />}</span>
            <span className="text-base-content/80">
              {latest ? (
                <>
                  <b>সব ঠিক আছে।</b> এই কম্পিউটারে নতুন ভার্সন (v{have}) চালু আছে। কিছু করতে হবে না।
                </>
              ) : have ? (
                <>
                  <b>{wafidExtOutdated() ? 'আপডেট বাধ্যতামূলক।' : 'আপডেট দরকার।'}</b> এখানে আছে v{have}, নতুনটি v{WAFID_EXT_VERSION}।{wafidExtOutdated() && ' আপডেট না করা পর্যন্ত Wafid বুকিং হবে না।'} নিচের “আপডেট করুন” ধাপগুলো মানুন।
                </>
              ) : (
                <>
                  <b>এক্সটেনশন পাওয়া যায়নি।</b> এই কম্পিউটারে লাগানো নেই, অথবা লাগানোর পর পেজ রিফ্রেশ (F5) করা হয়নি।
                </>
              )}
            </span>
          </div>
          <DownloadButton href={WAFID_EXTENSION_ZIP} className="btn-primary mt-4 w-full">
            এক্সটেনশন ডাউনলোড করুন (v{WAFID_EXT_VERSION})
          </DownloadButton>
          {!video && <VideoThumb id={WAFID_SETUP_VIDEO} title="ভিডিও দেখে সেটআপ করুন" sub="ধাপে ধাপে দেখানো আছে — ডাউনলোড থেকে চালু করা পর্যন্ত" onPlay={() => setVideo(true)} className="mt-3" />}
          {/* First time, or update */}
          <SegmentedToggle
            variant="tabs"
            className="mt-5 w-full"
            ariaLabel="প্রথমবার লাগানো, না আপডেট"
            value={tab}
            onChange={(v) => {
              if (!v || v === tab) return;
              setTab(v);
              setSwaps((n) => n + 1);
            }}
            options={[
              { value: 'install', label: 'প্রথমবার লাগানো' },
              {
                value: 'update',
                label: (
                  <>
                    আপডেট করুন
                    {have && !latest && <span className="ml-1.5 size-2 rounded-full bg-warning" />}
                  </>
                ),
              },
            ]}
          />
          <p className="mt-4 rounded-xl bg-base-200/60 px-3 py-2 text-xs text-base-content/60">
            মনে রাখবেন: “MediDesk Wafid” ফোল্ডারটি মুছবেন না বা সরাবেন না — সরালে এক্সটেনশন বন্ধ হয়ে যাবে, আবার “Load unpacked” করতে হবে।
          </p>
        </div>
        <motion.div layout transition={{ layout: reduceMotion ? { duration: 0 } : modalMorph }} className="relative min-w-0 md:border-l md:border-base-200 md:pl-5">
          {/* Tab change, like magic: the old steps blur away one after another, a few sparkles twinkle, the box
              changes size, and the new steps come out of the blur one after another */}
          {!reduceMotion && swaps > 0 && (
            <span key={swaps} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
              {SPARKLES.map(([l, t, d, z], i) => (
                <span key={i} className="magic-sparkle" style={{ left: l, top: t, animationDelay: d, fontSize: z }}>
                  ✦
                </span>
              ))}
            </span>
          )}
          <AnimatePresence mode="wait" initial={false}>
          <motion.ol
            key={tab}
            layout="position"
            transition={{ layout: reduceMotion ? { duration: 0 } : modalMorph }}
            className="space-y-3 text-sm short:space-y-1.5"
            variants={reduceMotion ? STEPS_NONE : STEPS_MAGIC}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            {steps.map(([t, d], i) => (
              <motion.li key={t} className="flex gap-3" variants={reduceMotion ? STEP_NONE : STEP_MAGIC}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
                <span className="pt-0.5">
                  <span className="font-semibold">{t}</span>
                  <span className="mt-0.5 block text-base-content/65 short:text-[13px] short:leading-snug">{d}</span>
                </span>
              </motion.li>
            ))}
          </motion.ol>
          </AnimatePresence>
          <motion.details layout="position" transition={{ layout: reduceMotion ? { duration: 0 } : modalMorph }} className="mt-4 rounded-2xl bg-base-200/60 p-3 text-sm short:mt-2 short:py-2">
            <summary className="cursor-pointer font-semibold">এক্সটেনশন লাগানো যাচ্ছে না? বুকমার্ক ব্যবহার করুন</summary>
            <p className="mt-2 text-base-content/65">নিচের বাটনটি টেনে বুকমার্ক-বারে রাখুন (Ctrl+Shift+B চাপলে বারটি দেখা যায়)। “Fill on Wafid” চাপার পর Wafid-এর পেজে এই বুকমার্কে ক্লিক করুন। (বুকমার্ক দিয়ে “Create Pay Link” হয় না।)</p>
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
          </motion.details>
        </motion.div>
      </div>
    </AnimatedModal>
  );
}

/* ---------------- Why the pay link was not made, in Bangla, and what to do ---------------- */

function WafidErrorBox({ message, onClose }) {
  const e = explainWafidError(message);
  return (
    <div className="pop-in mb-3 max-h-[45vh] overflow-y-auto rounded-2xl border border-error/30 bg-error/5 p-4 text-sm" role="alert">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-error/15 text-error">
          <FaTriangleExclamation />
        </span>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-error">লিংক তৈরি হয়নি — {e.title}</p>
            <button type="button" className="btn btn-ghost btn-xs btn-square -mr-1 -mt-1" onClick={onClose} aria-label="Close">
              <FaXmark />
            </button>
          </div>
          <div>
            <p className="text-xs font-semibold text-base-content/50">কারণ</p>
            <p className="text-base-content/85">{e.reason}</p>
          </div>
          {e.original && (
            <div>
              <p className="text-xs font-semibold text-base-content/50">Wafid যা বলেছে</p>
              <p className="rounded-lg border border-base-300 bg-base-100 px-3 py-2 font-mono text-xs text-base-content/80">{e.original}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold text-base-content/50">কী করতে হবে</p>
            <ol className="ml-4 list-decimal space-y-0.5 text-base-content/85">
              {e.fix.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- A form field (a div, not a label: the toggles inside are buttons) ---------------- */

const MARKS = {
  scan: ['Read from passport', 'badge-info', 'Read from the passport — please check'],
  // The passport says the same twice (printed text = MRZ, or two readings agree)
  verified: ['Verified', 'badge-success', ''],
  check: ['Verification required', 'badge-error', ''],
  confirmed: ['Confirmed by you', 'badge-success', ''],
  missing: ['Not found', 'badge-ghost', ''],
  suggested: ['Suggested', 'badge-warning', 'Suggested — please confirm'],
  none: ['Not on passport', 'badge-ghost', ''],
};

/**
 * Auto-fill: the field's value shows in turn (a cover over it fades away) with a short green glow.
 * flash = { id, delay } while the last scan's fields are filling; the spans only paint, the input stays as it is.
 */
function FillFlash({ flash, children }) {
  return (
    <div className="relative">
      {children}
      {flash && (
        <span key={flash.id} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ '--fill-delay': `${flash.delay}ms` }}>
          <span className="fill-cover absolute inset-0.5 rounded-[calc(var(--radius-field)-2px)] bg-base-100" />
          <span className="fill-glow absolute inset-0 rounded-field" />
        </span>
      )}
    </div>
  );
}

function Field({ label: text, name, flash, mark, hint, onConfirm, className = '', children }) {
  const m = MARKS[mark];
  children = <FillFlash flash={flash}>{children}</FillFlash>;
  if (mark === 'check')
    return (
      <div data-field={name} className={`flex min-w-0 flex-col gap-1 ${className}`}>
        <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-base-content/80">
          {text}
          <span className="badge badge-soft badge-xs badge-error">{m[0]}</span>
        </span>
        <div className="rounded-field ring-2 ring-error/70 [&_input]:border-error [&_input]:bg-error/5">{children}</div>
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium text-error">This could not be verified automatically. Please compare it with the passport, correct it if needed, then confirm.</span>
          {onConfirm && (
            <button type="button" className="btn btn-error btn-outline btn-xs shrink-0" onClick={onConfirm}>
              <FaCheck /> Confirm
            </button>
          )}
        </div>
      </div>
    );
  return (
    <div data-field={name} className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-base-content/80">
        {text}
        {m && <span className={`badge badge-soft badge-xs ${m[1]}`}>{m[0]}</span>}
      </span>
      {children}
      {m?.[2] ? <span className="text-xs font-medium text-warning">{m[2]}</span> : hint && <span className="text-xs text-base-content/50">{hint}</span>}
    </div>
  );
}

/** A row in the header's glass panel: icon, title, a status line, and a dot (green = ready, amber = to do) */
function HeroAction({ icon: Icon, title, sub, ok, onClick }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10">
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ring-1 ${ok ? 'bg-cyan-300/15 text-cyan-100 ring-cyan-200/20' : 'bg-amber-300/15 text-amber-100 ring-amber-200/25'}`}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          {title}
          {ok ? (
            <span className="relative inline-flex">
              <span aria-hidden="true" className="ok-pulse absolute inset-0 rounded-full bg-emerald-300" />
              <FaCircleCheck className="relative size-3 text-emerald-300" />
            </span>
          ) : (
            <span className="size-2 animate-pulse rounded-full bg-amber-300" />
          )}
        </span>
        <span className={`block truncate text-[11px] ${ok ? 'text-white/55' : 'text-amber-100/80'}`}>{sub}</span>
      </span>
      <FaChevronRight className="size-3 shrink-0 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-white/70" />
    </button>
  );
}

/* ---------------- Fill progress ---------------- */

/** The fields in the order they are on the form: auto-fill lights them up in this order */
const FILL_ORDER = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'maritalStatus', 'passportNumber', 'passportIssueDate', 'passportExpiryDate', 'passportIssuePlace', 'nationalId', 'profession'];
const FILL_GAP = 60; // ms between two fields

/** "X% filled" as a bar: red under 50%, yellow up to 99%, green at 100% with a check (and confetti, once) */
function FillProgress({ pct }) {
  const ref = useRef(null);
  const last = useRef(null);
  useEffect(() => {
    const before = last.current;
    last.current = pct;
    if (pct !== 100 || before === null || before === 100) return;
    // Just reached 100%: a light confetti burst from the bar (none for people who turned on "reduce motion")
    const r = ref.current?.getBoundingClientRect();
    if (r)
      confetti({
        particleCount: 60,
        spread: 70,
        startVelocity: 26,
        ticks: 120,
        scalar: 0.8,
        gravity: 1.1,
        origin: { x: (r.left + r.width / 2) / window.innerWidth, y: r.top / window.innerHeight },
        colors: ['#22d3ee', '#14b8a6', '#22c55e', '#facc15', '#0e7490'],
        disableForReducedMotion: true,
      });
  }, [pct]);
  const color = pct >= 100 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-error';
  const text = pct >= 100 ? 'text-success' : pct >= 50 ? 'text-warning' : 'text-error';
  return (
    <span ref={ref} className="mr-1.5 inline-flex items-center gap-1.5 whitespace-nowrap align-middle">
      <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-base-300" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className={`block h-full origin-left rounded-full transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${color}`} style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
      {pct >= 100 && <FaCircleCheck key="done" className="check-pop size-3 text-success" />}
      <b className={text}>{pct}% filled</b>
    </span>
  );
}

/* ---------------- Page ---------------- */

export default function Wafid() {
  const { user, setUser, setCredits, refreshUser } = useAuth();
  const freeUse = isAdmin(user);
  const creditOk = hasCredit(user);
  const settings = wafidFor(user);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [passport, setPassport] = useState('');
  const [finding, setFinding] = useState(false);
  const [c, setC] = useState(EMPTY); // the candidate being filled
  // A pay link made through "Fill on Wafid" (saved by the layout): show it here if it is this candidate's
  useEffect(() => {
    const got = (e) => setC((x) => (x.passportNumber && x.passportNumber === e.detail.passport ? { ...x, payLink: e.detail.link } : x));
    window.addEventListener(FILL_LINK_EVENT, got);
    return () => window.removeEventListener(FILL_LINK_EVENT, got);
  }, []);
  const [saved, setSaved] = useState(false); // saved here before
  const [marks, setMarks] = useState({}); // field -> scan | missing | suggested
  const [maritalAuto, setMaritalAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false); // saving on Wafid in the background
  const [saveError, setSaveError] = useState('');
  const [linkTime, setLinkTime] = useState(null); // how long the last pay link took
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);
  const [flash, setFlash] = useState(null); // the last auto-fill: { id, keys } (animation only)
  const fl = (k) => (flash && flash.keys.includes(k) ? { id: flash.id, delay: flash.keys.indexOf(k) * FILL_GAP } : null);

  // A candidate with a passport number: have the extension open Wafid's page now (it takes ~7 s to come),
  // so "Create Pay Link" only has to fill it
  const hasPassport = c.passportNumber.length >= 5;
  useEffect(() => {
    if (hasPassport) warmWafid();
  }, [hasPassport, c.passportNumber]);

  const settingsReady = settings.country && settings.city && settings.traveledCountry && EMAIL_RE.test(settings.email) && PHONE_RE.test(settings.phone);
  const extOk = wafidExtReady();
  // An extension older than the one MediDesk needs: the update is mandatory, so its steps open at once
  useEffect(() => {
    if (wafidExtOutdated()) setSetupOpen(true);
  }, []);

  const start = (data, nextMarks = {}) => {
    const next = { ...EMPTY, ...data };
    if (!next.passportIssuePlace) next.passportIssuePlace = EMPTY.passportIssuePlace; // saved before it was DHAKA by default
    const auto = !data.maritalStatus;
    if (auto) next.maritalStatus = maritalFor(next.dateOfBirth);
    setMaritalAuto(auto);
    setSaveError('');
    setMarks(nextMarks);
    setC(next);
  };

  // From Wafid's own passport reader, already in the candidate's shape (Surname = last name, Given names = first name)
  const scan = useWafidScan((r, mrzOnly, verified = {}) => {
    const got = Object.fromEntries(Object.entries(r || {}).filter(([k, v]) => v && SCANNABLE.includes(k)));
    if (got.passportNumber) setPassport(got.passportNumber);
    const same = !got.passportNumber || got.passportNumber === c.passportNumber;
    const keep = same ? c : EMPTY;
    const m = Object.fromEntries(SCANNABLE.map((k) => [k, got[k] === '.' ? 'none' : got[k] ? 'scan' : 'missing']));
    // Passport number and names: "Verified" only when the printed text and the MRZ agree; otherwise checked by hand
    for (const k of SENSITIVE) if (got[k]) m[k] = verified[k] ? (got[k] === '.' ? 'none' : 'verified') : 'check';
    // The other fields: "Verified" when the passport says the same twice (printed text and MRZ, or two readings)
    for (const k of SCANNABLE) if (!SENSITIVE.includes(k) && got[k] && got[k] !== '.' && verified[k]) m[k] = 'verified';
    if (!same || maritalAuto) m.maritalStatus = 'suggested';
    if (!same || !c.profession) m.profession = 'suggested';
    // The issue place is not taken from the scan: DHAKA (or what this candidate has, if changed by hand)
    if (!same) got.passportIssuePlace = EMPTY.passportIssuePlace;
    start({ ...keep, ...got, maritalStatus: same && !maritalAuto ? keep.maritalStatus : '', profession: same ? keep.profession : '' }, m);
    if (!same) setSaved(false);
    // Animation only: the fields the scan filled light up one after another
    setFlash({ id: Date.now(), keys: FILL_ORDER.filter((k) => m[k] && m[k] !== 'missing') });
  }, !creditOk);

  // Drop a passport anywhere on the page
  const takeNewRef = useRef(null);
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
      takeNewRef.current(e.dataTransfer.files);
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

  const confirmField = (k) => () => setMarks((m) => ({ ...m, [k]: 'confirmed' }));

  const set = (k) => (v) => {
    setMarks((m) => (m[k] ? { ...m, [k]: undefined } : m));
    setC((x) => {
      const next = { ...x, [k]: v };
      if (k === 'dateOfBirth' && maritalAuto) next.maritalStatus = maritalFor(v);
      return next;
    });
  };

  // A new passport: the last candidate's fields are cleared first
  const clearForm = () => {
    setC(EMPTY);
    setSaved(false);
    setMarks({});
    setMaritalAuto(true);
    setSaveError('');
    setLinkTime(null);
    setPassport('');
  };
  const reset = () => {
    clearForm();
    scan.clear();
  };
  const takeNew = (files) => {
    if (!files?.length || scan.state.status === 'scanning') return;
    if (!creditOk) return toast.error(NO_COINS_UPLOAD); // no coin left: the form stays as it is
    clearForm();
    scan.take(files);
  };
  takeNewRef.current = takeNew;

  // Every field Wafid needs, filled: only then can the pay link be made
  const checks = [
    // A name the passport does not have is filled with "."
    [/[A-Z.]/i.test(c.lastName || ''), 'last name (. if none)', 'lastName'],
    [/[A-Z.]/i.test(c.firstName || ''), 'first name (. if none)', 'firstName'],
    [DATE_RE.test(c.dateOfBirth), 'date of birth', 'dateOfBirth'],
    [Boolean(c.gender), 'gender', 'gender'],
    [Boolean(c.maritalStatus), 'marital status', 'maritalStatus'],
    [c.passportNumber.length >= 5, 'passport number', 'passportNumber'],
    [DATE_RE.test(c.passportIssueDate), 'passport issue date', 'passportIssueDate'],
    [DATE_RE.test(c.passportExpiryDate), 'passport expiry date', 'passportExpiryDate'],
    [Boolean(c.passportIssuePlace), 'passport issue place', 'passportIssuePlace'],
    [Boolean(c.nationalId), 'national ID', 'nationalId'],
    [Boolean(c.visaType || 'wv'), 'visa type', 'visaType'],
    [Boolean(c.profession || professionFor(c.gender)), 'profession', 'profession'],
  ];
  for (const k of SENSITIVE) if (marks[k] === 'check') checks.push([false, `confirm ${SENSITIVE_NAME[k]}`, k]);
  const problems = checks.filter(([ok]) => !ok).map(([, name]) => name);
  const filledPct = Math.round(((checks.length - problems.length) / checks.length) * 100);
  const canLink = !problems.length && settingsReady;

  // A required field left empty: scroll to the first one smoothly and shake it (300 ms)
  const showFirstEmpty = () => {
    const key = checks.find(([ok]) => !ok)?.[2];
    const el = key && document.querySelector(`[data-field="${key}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    el.classList.remove('field-shake');
    void el.offsetWidth; // restart the shake when pressed again
    el.classList.add('field-shake');
    el.addEventListener('animationend', () => el.classList.remove('field-shake'), { once: true });
    el.querySelector('input, button, select')?.focus({ preventScroll: true });
  };

  // Wafid's page needs a moment after the form is filled (it opens in the background, and its security check
  // does not pass a save made at once): Create Pay Link opens 10 seconds after the form is complete
  const LINK_WAIT = 10;
  const [readyAt, setReadyAt] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setReadyAt(canLink ? Date.now() : null);
    setNow(Date.now());
  }, [canLink, c.passportNumber]);
  const linkLeft = readyAt ? Math.max(0, Math.ceil(LINK_WAIT - (now - readyAt) / 1000)) : 0;
  useEffect(() => {
    if (!linkLeft) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [linkLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Create Pay Link unlocking (the form became complete and the wait is over): when, for its unlock animation
  const payReady = canLink && creditOk && !linkLeft;
  const wasReady = useRef(payReady);
  const [unlockAt, setUnlockAt] = useState(0);
  useEffect(() => {
    if (payReady && !wasReady.current) setUnlockAt(Date.now());
    wasReady.current = payReady;
  }, [payReady]);
  // A save on Wafid just ended: with a link (ok) or without (fail), for the button's success / error look
  const [linkResult, setLinkResult] = useState({ result: null, at: 0 });
  const wasSaving = useRef(false);
  useEffect(() => {
    if (wasSaving.current && !saving) setLinkResult({ result: linkTime ? 'ok' : 'fail', at: Date.now() });
    wasSaving.current = saving;
  }, [saving]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Next": the form fades out (150 ms), is cleared, and fades back in empty (200 ms)
  const reduceMotion = useReducedMotion();
  const formFade = useAnimationControls();
  const fading = useRef(false);
  const next = async () => {
    if (reduceMotion) return reset();
    if (fading.current) return undefined;
    fading.current = true;
    await formFade.start({ opacity: 0, transition: { duration: DURATION.fast, ease: 'easeIn' } });
    reset();
    await formFade.start({ opacity: 1, transition: { duration: DURATION.base, ease: EASE } });
    fading.current = false;
    return undefined;
  };

  const saveHere = (data) => api.put(`/wafid/candidates/${encodeURIComponent(c.passportNumber)}`, data);

  // submit: also press "Save and continue" on Wafid, which then shows the booking's payment page (its link)
  const openWafid = async (submit) => {
    if (wafidExtOutdated()) {
      setSetupOpen(true);
      return toast.error(`এক্সটেনশন আপডেট করুন (v${wafidExtVersion()} → v${WAFID_EXT_VERSION}) — তারপর বুকিং করা যাবে`);
    }
    if (!settingsReady) {
      toast.error('Set the country travelling to, email and phone first');
      return setSettingsOpen(true);
    }
    if (problems.length) {
      showFirstEmpty();
      return toast.error(`Fill in: ${problems.join(', ')}`);
    }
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
    // Copy and open first, while the click still counts (browsers block both later): a blank tab, sent to
    // Wafid once the credit is taken. The extension reads the details from the link; the copy is for the bookmark.
    const tab = window.open('', '_blank');
    try {
      await navigator.clipboard.writeText(wafidPayload(c, settings, false));
    } catch {
      /* the bookmark can still read them from the link */
    }
    // The pay link Wafid gives once the person presses Save there comes back to the booking list (extension 1.6+)
    const job = newFillJob({
      passport: c.passportNumber,
      name: [c.firstName, c.lastName].filter((x) => x && x !== '.').join(' '),
      linkedFor: { country: settings.country, city: settings.city, traveledCountry: settings.traveledCountry },
    });
    try {
      const { data } = await api.post('/wafid/charge', { passport: c.passportNumber, kind: 'fill', job });
      setCredits(data.credits);
    } catch (err) {
      tab?.close();
      takeFillJob(job);
      if (err?.response?.status === 402) refreshUser().catch(() => {});
      return toast.error(errMsg(err));
    }
    // The coin is used only once Wafid's form is filled: the extension (1.6.3) says so; if not, it comes back
    if (!freeUse && wafidExtReady()) addCharge(job, { kind: 'fill', passport: c.passportNumber });
    if (tab) {
      tab.opener = null;
      tab.location.href = wafidLink(c, settings, false, job);
    } else window.open(wafidLink(c, settings, false, job), '_blank', 'noopener');
    toast.success(freeUse ? 'Wafid opened — the form fills itself (else click the bookmark there)' : 'Wafid opened (1 coin) — the form fills itself; not filled: the coin comes back');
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
    const t0 = Date.now();
    setLinkTime(null);
    setSaving(true);
    setSaveError('');
    const passportNumber = c.passportNumber;
    const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let charged = false;
    const giveBack = async () => {
      if (!charged || freeUse) return false;
      charged = false;
      if (!takeCharge(`l${job}`)) return false; // another MediDesk tab gave it back already
      const back = await api.post('/wafid/refund', { passport: passportNumber }).catch(() => null);
      if (back?.data?.refunded) setCredits(back.data.credits);
      return Boolean(back?.data?.refunded);
    };
    try {
      await saveHere(c);
      setSaved(true);
      try {
        const { data } = await api.post('/wafid/charge', { passport: passportNumber, kind: 'link' });
        setCredits(data.credits);
        charged = true;
        // Kept until the link comes: if MediDesk is closed meanwhile, the coin comes back on the next visit
        if (!freeUse) addCharge(`l${job}`, { kind: 'link', passport: passportNumber });
      } catch (err) {
        if (err?.response?.status === 402) refreshUser().catch(() => {});
        return toast.error(errMsg(err));
      }
      const r = await saveOnWafidInBackground(wafidLink(c, settings, true, job), job);
      if (!r.ok) {
        setSaveError(r.msg || 'Wafid did not Link.');
        // No link: the credit comes back
        await giveBack();
        return toast.error(freeUse ? 'লিংক তৈরি হয়নি — নিচে কারণ দেখুন' : 'লিংক তৈরি হয়নি — ক্রেডিট ফেরত দেওয়া হয়েছে, নিচে কারণ দেখুন');
      }
      setC((x) => (x.passportNumber === passportNumber ? { ...x, payLink: r.link } : x));
      setLinkTime({ passportNumber, link: r.link, secs: (Date.now() - t0) / 1000 });
      toast.success('Saved on Wafid — the payment link is ready');
      charged = false; // used: the link is here
      takeCharge(`l${job}`);
      await api.put(`/wafid/candidates/${encodeURIComponent(passportNumber)}`, {
        payLink: r.link,
        linkCenter: r.center || '', // the medical center on the pay page (extension 1.6+)
        linkedFor: { country: settings.country, city: settings.city, traveledCountry: settings.traveledCountry },
      }).catch(() => {});
    } catch (err) {
      setSaveError(errMsg(err));
      if (await giveBack()) toast('Coin given back', { icon: '↩️' });
    } finally {
      setSaving(false);
    }
  };

  const age = ageFrom(c.dateOfBirth);
  const chips = [
    [FaCity, 'City', cityName(settings.country, settings.city)],
    [FaPlaneDeparture, 'Travelling to', travelName(settings.traveledCountry)],
    [FaEnvelope, 'Email', settings.email],
    [FaPhone, 'Phone', settings.phone],
  ];
  const withImage = scan.previews.length > 0;
  const st = scan.state;
  // How long the pay link took, shown while it is this candidate's link
  const linkSecs =
    linkTime && linkTime.passportNumber === c.passportNumber && linkTime.link === c.payLink ? (
      <span className="text-base-content/60"> · pay link in {fmtSecs(linkTime.secs)}</span>
    ) : null;
  const date = (k, extra) => (
    <Cap value={c[k]} onChange={set(k)} placeholder="DD/MM/YYYY" maxLength={10} className="font-mono text-base tracking-wide" auto={marks[k] === 'scan'} {...extra} />
  );

  // [section, field] in order; the sections show as headings only without the passport image
  const fields = [
    ['Applicant details', FaUser,
      <Field key="fn" name="firstName" flash={fl('firstName')} label="First name *" mark={marks.firstName} onConfirm={confirmField('firstName')} hint="The passport’s “Given Name(s)” · not there: “.”">
        <Cap value={c.firstName} onChange={set('firstName')} maxLength={50} placeholder="First name" className="font-semibold" auto={marks.firstName === 'scan'} />
      </Field>],
    [null, null,
      <Field key="ln" name="lastName" flash={fl('lastName')} label="Last name *" mark={marks.lastName} onConfirm={confirmField('lastName')} hint="The passport’s “Surname” · not there: “.”">
        <Cap value={c.lastName} onChange={set('lastName')} maxLength={50} placeholder="Last name" className="font-semibold" auto={marks.lastName === 'scan'} />
      </Field>],
    [null, null,
      <Field key="dob" name="dateOfBirth" flash={fl('dateOfBirth')} label="Date of birth *" mark={marks.dateOfBirth} hint={age != null ? `${age} years old` : 'DD/MM/YYYY'}>
        {date('dateOfBirth')}
      </Field>],
    [null, null,
      <Field key="nat" label="Nationality" hint="From the settings">
        <input className="input w-full" value={countryOf(settings.country)?.[3][0] || ''} readOnly tabIndex={-1} />
      </Field>],
    [null, null,
      <Field key="g" name="gender" flash={fl('gender')} label="Gender *" mark={marks.gender}>
        <SegmentedToggle allowEmpty ariaLabel="Gender" options={Object.keys(GENDERS)} value={label(GENDERS, c.gender)} onChange={(v) => set('gender')(GENDERS[v] || '')} auto={marks.gender === 'scan' || marks.gender === 'verified'} />
      </Field>],
    [null, null,
      <Field key="ms" name="maritalStatus" flash={fl('maritalStatus')} label="Marital status *" mark={marks.maritalStatus} hint={maritalAuto ? `By age: ${MARITAL_HINT}` : 'Changed by hand'}>
        <SegmentedToggle
          allowEmpty
          ariaLabel="Marital status"
          options={Object.keys(MARITAL)}
          value={label(MARITAL, c.maritalStatus)}
          onChange={(v) => {
            setMaritalAuto(false);
            set('maritalStatus')(MARITAL[v] || '');
          }}
        />
      </Field>],
    ['Passport information', FaIdCard,
      <Field key="pn" name="passportNumber" flash={fl('passportNumber')} label="Passport number *" mark={marks.passportNumber} onConfirm={confirmField('passportNumber')}>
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
      <Field key="vt" name="visaType" flash={fl('visaType')} label="Visa type *" hint={c.visaType === 'wv' ? 'Work Visa unless changed' : 'Changed by hand'}>
        <select className="select w-full" value={c.visaType || 'wv'} onChange={(e) => set('visaType')(e.target.value)}>
          {WAFID_VISAS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </Field>],
    [null, null,
      <Field key="pi" name="passportIssueDate" flash={fl('passportIssueDate')} label="Passport issue date *" mark={marks.passportIssueDate}>
        {date('passportIssueDate')}
      </Field>],
    [null, null,
      <Field key="pe" name="passportExpiryDate" flash={fl('passportExpiryDate')} label="Passport expiry date *" mark={marks.passportExpiryDate}>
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
      <Field key="pp" name="passportIssuePlace" flash={fl('passportIssuePlace')} label="Passport issue place *" mark={marks.passportIssuePlace} hint="DHAKA unless changed (not read from the passport)">
        <Cap value={c.passportIssuePlace} onChange={set('passportIssuePlace')} maxLength={50} placeholder="DHAKA" auto={marks.passportIssuePlace === 'scan'} />
      </Field>],
    ['Additional information', FaCircleInfo,
      <Field key="nid" name="nationalId" flash={fl('nationalId')} label="National ID *" mark={marks.nationalId} hint="“Personal No.” in the passport">
        <Cap value={c.nationalId} onChange={set('nationalId')} maxLength={50} placeholder="National ID" className="font-mono text-base tracking-wide" auto={marks.nationalId === 'scan'} />
      </Field>],
    [null, null,
      <Field key="pr" name="profession" flash={fl('profession')} label="Profession *" mark={marks.profession} hint={c.profession ? 'Changed by hand' : `By gender: Worker, women House Maid`}>
        <select className="select w-full" value={c.profession || professionFor(c.gender)} onChange={(e) => set('profession')(e.target.value)}>
          {WAFID_PROFESSIONS.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </Field>],
    [null, null,
      <Field key="ref" name="reference" label="Reference (optional)" hint="Who sent this candidate, e.g. an agent: it goes on the copied booking details">
        <input className="input w-full" value={c.reference || ''} onChange={(e) => set('reference')(e.target.value)} maxLength={80} placeholder="e.g. Morshed" />
      </Field>],
  ];

  return (
    <div className="wafid-page pb-4">
      {/* Settings every booking uses, and the extension */}
      <section className="hero-surface hero-rise relative mb-5 overflow-hidden rounded-3xl p-5 text-white shadow-lg md:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="hero-drift absolute -left-10 top-1/2 size-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <span className="hero-spin absolute -right-16 -top-16 size-56 rounded-full border-28 border-dashed border-white/6" />
          <span className="absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] bg-size-[18px_18px] mask-[linear-gradient(90deg,transparent,black_60%)]" />
        </div>
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="hidden size-14 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur sm:grid">
              <FaPassport className="size-6 text-cyan-200" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200/80">GCC medical · Wafid</p>
              <h1 className="mt-1 font-display text-2xl font-bold md:text-3xl">Wafid booking</h1>
              <p className="mt-1 text-sm text-white/65">Upload a passport — MediDesk fills Wafid’s form and brings back the payment link.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {chips.map(([Icon, short, v]) => (
                  <span key={short} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/10 backdrop-blur">
                    <Icon className="size-3 text-cyan-200/80" />
                    <span className="text-white/55">{short}</span>
                    <span className={`font-semibold ${v ? '' : 'text-amber-200'}`}>{v || 'Not set'}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            {/* Settings above, the extension below: one glass panel, a row each */}
            <div className="w-60 overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur">
              <HeroAction
                icon={FaGear}
                title="Settings"
                sub={settingsReady ? 'All set for booking' : 'Set city, email, phone'}
                ok={settingsReady}
                onClick={() => setSettingsOpen(true)}
              />
              <div className="mx-3 h-px bg-white/10" />
              <HeroAction
                icon={FaPuzzlePiece}
                title="Extension"
                sub={extOk ? `v${wafidExtVersion()} · connected` : wafidExtVersion() ? `v${wafidExtVersion()} · update to v${WAFID_EXT_VERSION}` : 'Not set up yet'}
                ok={extOk}
                onClick={() => setSetupOpen(true)}
              />
            </div>
          </div>
        </div>
        {!settingsReady && (
          <p className="relative mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs text-amber-100 ring-1 ring-amber-300/30">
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
            <form onSubmit={find} className="join min-w-0 flex-1 sm:flex-none">
              <input
                className="input input-sm join-item w-full min-w-0 font-mono uppercase sm:w-40"
                placeholder="Find saved passport"
                value={passport}
                onChange={(e) => setPassport(e.target.value.toUpperCase().replace(/\s/g, ''))}
              />
              <button className="btn btn-sm join-item" disabled={finding} title="Find a candidate saved here before">
                {finding ? <span className="loading loading-spinner loading-xs" /> : <FaMagnifyingGlass />}
              </button>
            </form>
            {!creditOk ? (
              <Link
                to="/coins"
                title={NO_COINS_UPLOAD}
                className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-warning/40 bg-warning/10 px-4 text-sm font-semibold transition-colors sm:w-auto hover:bg-warning/20"
              >
                <FaLock className="size-3.5 text-warning" /> কয়েন শেষ — আপলোড বন্ধ · Buy coins
              </Link>
            ) : (
            <button
              type="button"
              className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-primary/25 bg-primary/5 px-4 text-sm font-semibold text-primary transition-colors sm:w-auto hover:border-primary/40 hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
              onClick={() => fileRef.current?.click()}
              disabled={st.status === 'scanning'}
            >
              {st.status === 'scanning' ? <span className="loading loading-spinner loading-xs" /> : <LuScanLine className="size-4.5 opacity-80" />} Upload Passport &amp; Auto-Fill
            </button>
            )}
            <NextButton className="btn-sm btn-ghost" onClick={next} title="Clear for the next candidate" />
            <input
              ref={fileRef}
              type="file"
              accept={SCAN_TYPES.join(',')}
              multiple
              className="hidden"
              onChange={(e) => {
                takeNew(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
          <p className="w-full text-xs text-base-content/55">
            {st.status === 'scanning' ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                <FaWandMagicSparkles className="animate-pulse" /> {st.ai ? (st.strong ? 'A stronger AI is double-checking the passport number and name… (up to a minute)' : 'AI is reading the passport…') : `Reading the MRZ lines… ${st.progress}%`}
              </span>
            ) : st.status === 'done' ? (
              <span className={problems.length ? 'text-warning' : 'text-success'}>
                <b>{filledPct}% ready</b>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={SENSITIVE.some((k) => marks[k] === 'check') ? 'verify' : problems.length ? 'need' : 'done'}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: DURATION.fast, ease: EASE }}
                  >
                {SENSITIVE.some((k) => marks[k] === 'check')
                  ? ' · please verify the fields marked in red against the passport'
                  : problems.length
                    ? null
                    : ' · all fields filled — please review them before creating the pay link'}
                  </motion.span>
                </AnimatePresence>
                {st.secs ? <span className="text-base-content/60"> · scanned in {fmtSecs(st.secs)}</span> : null}
                {linkSecs}
              </span>
            ) : linkSecs ? (
              <span className="text-success">
                <b>{filledPct}% ready</b>
                {linkSecs}
              </span>
            ) : st.status === 'failed' ? (
              <span className="text-error">Could not read it. Use a clear, straight photo page, or type the details.</span>
            ) : (
              'Upload the passport photo page (image or PDF) to fill the form — or drop it anywhere on this page.'
            )}
          </p>
        </div>

        <motion.div animate={formFade} className={`grid gap-5 p-5 ${withImage ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}`}>
          {withImage && (
            <div className="lg:sticky lg:top-20 lg:self-start">
              <ImageViewer urls={scan.previews} busy={st.status === 'scanning'} scanLabel="AI reading passport..." scanSweep onRescan={scan.rescan} boxClass="h-104 lg:h-[calc(100vh-13rem)]" />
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
              {!saving && saveError && <WafidErrorBox message={saveError} onClose={() => setSaveError('')} />}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="line-clamp-3 min-w-0 flex-1 text-xs text-base-content/60 sm:line-clamp-none">
                  <FillProgress pct={problems.length ? filledPct : 100} />
                  {/* The line after the bar fades from one state to the next (nothing while fields are still empty) */}
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={problems.length ? 'need' : !settingsReady ? 'settings' : 'ready'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: DURATION.fast, ease: EASE }}
                    >
                  {problems.length ? null : !settingsReady ? (
                    <span className="text-warning">· set the country travelling to, email and phone in Settings first</span>
                  ) : (
                    <>
                      · Ready · Standard Appointment
                      {!freeUse && (
                        <span className={creditOk ? 'text-base-content/60' : 'font-semibold text-error'}>
                          {' · '}
                          {creditOk ? `1 coin each · you have ${user?.credits || 0}` : NO_COINS}
                        </span>
                      )}
                    </>
                  )}
                    </motion.span>
                  </AnimatePresence>
                </p>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <button type="button" className="btn btn-outline btn-primary btn-sm w-full sm:w-auto" onClick={() => openWafid(false)} disabled={busy || saving || !creditOk} title={creditOk ? `Fill the form on Wafid; you press Save and continue${freeUse ? '' : ' (1 coin)'}` : NO_COINS}>
                    <FaArrowUpRightFromSquare /> Fill on Wafid
                  </button>
                  {canLink && linkLeft > 0 && !busy && !saving ? (
                    // Counting down: a magic glow sweeps in from the left with sparkles at its edge; the label turns white behind it
                    <button
                      type="button"
                      className="btn btn-sm magic-tank relative w-full min-w-34 overflow-hidden sm:w-auto"
                      aria-disabled="true"
                      onClick={(e) => e.preventDefault()}
                      title={`Getting Wafid ready — opens in ${linkLeft} sec`}
                      style={{ '--magic-time': `${LINK_WAIT}s` }}
                    >
                      <span key={readyAt} className="magic-fill" aria-hidden="true">
                        <span className="magic-dot" style={{ left: '20%', top: '22%' }} />
                        <span className="magic-dot" style={{ left: '48%', top: '62%', animationDelay: '0.5s' }} />
                        <span className="magic-dot" style={{ left: '75%', top: '28%', animationDelay: '1s' }} />
                        <span className="magic-edge" />
                        <span className="magic-star" style={{ top: '12%' }} />
                        <span className="magic-star" style={{ top: '45%', animationDelay: '0.35s' }} />
                        <span className="magic-star" style={{ top: '72%', animationDelay: '0.7s' }} />
                      </span>
                      <span className="relative inline-flex items-center gap-1.5">
                        <span className="inline-flex w-[1em] justify-center text-[10px] font-bold leading-none tabular-nums">{linkLeft}</span> Create Pay Link
                      </span>
                      <span key={`l${readyAt}`} className="magic-label gap-1.5" aria-hidden="true">
                        <span className="inline-flex w-[1em] justify-center text-[10px] font-bold leading-none tabular-nums">{linkLeft}</span> Create Pay Link
                      </span>
                    </button>
                  ) : (
                    <PayLinkButton
                      className="w-full min-w-34 sm:w-auto sm:min-w-42"
                      ready={payReady}
                      blocked={busy}
                      loading={saving}
                      pct={problems.length ? filledPct : 100}
                      unlockAt={unlockAt}
                      result={linkResult.result}
                      resultAt={linkResult.at}
                      onClick={() => openWafid(true)}
                      title={
                        !creditOk
                          ? NO_COINS
                          : canLink
                            ? `Fill and save on Wafid in the background, and show the payment link here${freeUse ? '' : ' (1 coin; given back if no link comes)'}`
                            : 'Fill in every field first (100%)'
                      }
                    />
                  )}
                </div>
              </div>
              {/* The payment link slides up under the buttons (its own AnimatePresence: the page's one blocks first animations) */}
              <AnimatePresence>{!saving && c.payLink && <PayLinkBox key={c.payLink} link={c.payLink} />}</AnimatePresence>
            </div>
          </div>
        </motion.div>
      </section>

      {/* A file dragged over the page: the whole page becomes the drop place */}
      <AnimatePresence>
        {dragging && (
          <motion.div
            key="drop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE }}
            className="pointer-events-none fixed inset-0 z-80 bg-primary/15 p-3 backdrop-blur-sm sm:p-5"
          >
            <div className="grid h-full place-items-center rounded-3xl border-[3px] border-dashed border-primary bg-base-100/60">
              <div className="drop-pulse text-center">
                <FaCloudArrowUp className="mx-auto mb-2 text-5xl text-primary" />
                <p className="font-display text-xl font-bold text-primary">{creditOk ? 'Drop passport here' : 'কয়েন শেষ — আপলোড বন্ধ'}</p>
                <p className="mt-1 text-sm text-base-content/60">{creditOk ? 'The form fills itself' : 'কয়েন কিনুন, তারপর আপলোড করুন'}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
