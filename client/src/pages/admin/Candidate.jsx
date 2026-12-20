import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FaArrowLeft, FaIdCard, FaPlaneDeparture, FaPassport, FaNotesMedical, FaHospital, FaArrowUpRightFromSquare, FaClipboardList, FaUserTag, FaCircleCheck, FaLinkSlash, FaHourglassHalf, FaChevronRight } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { fmtDate, fmtClock } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { can } from '../../lib/roles';
import { cityName, travelName } from '../../lib/wafid';
import { nameOf, leftOf, stateOf, detailsOf, CopyButton, WhatsAppButton } from '../../components/admin/bookingBits';

const mmss = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function Section({ icon: Icon, title, count, children, empty }) {
  return (
    <section className="rounded-box border border-base-300 bg-base-100">
      <h2 className="flex items-center gap-2 border-b border-base-300 px-4 py-3 font-display font-semibold">
        <Icon className="text-primary" /> {title}
        <span className="badge badge-ghost badge-sm">{count}</span>
      </h2>
      {count ? <ul className="divide-y divide-base-300">{children}</ul> : <p className="px-4 py-6 text-center text-sm text-base-content/50">{empty}</p>}
    </section>
  );
}

function State({ b, now }) {
  const left = leftOf(b, now);
  const s = stateOf(b, left);
  if (s === 'complete')
    return (
      <span className="badge badge-success badge-soft badge-sm gap-1">
        <FaCircleCheck className="size-3" /> Complete
      </span>
    );
  if (s === 'expired')
    return (
      <span className="badge badge-ghost badge-sm gap-1">
        <FaLinkSlash className="size-3" /> Expired
      </span>
    );
  return (
    <span className="badge badge-warning badge-soft badge-sm gap-1 font-mono tabular-nums">
      <FaHourglassHalf className="size-3" /> {mmss(left)}
    </span>
  );
}

/** A detail in the top card; nothing when it is not known */
const Detail = ({ label, value, mono }) =>
  value ? (
    <div className="min-w-0">
      <dt className="text-xs text-base-content/55">{label}</dt>
      <dd className={`truncate font-medium ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  ) : null;

/** One candidate (by passport number): their details and every Wafid booking, MiGRAMS form and Malaysia report */
export default function Candidate() {
  const { passport } = useParams();
  const { user } = useAuth();
  const admin = user?.role === 'admin';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    api.get(`/dashboard/candidate/${encodeURIComponent(passport)}`).then(
      (r) => {
        if (!alive) return;
        setData(r.data);
        if (r.data.now) setSkew(r.data.now - Date.now());
      },
      (e) => alive && setError(errMsg(e))
    );
    return () => {
      alive = false;
    };
  }, [passport]);

  const back = (
    <Link to="/candidates" className="btn btn-ghost btn-sm mb-3 gap-2">
      <FaArrowLeft /> Candidates
    </Link>
  );
  if (error)
    return (
      <div>
        {back}
        <div className="rounded-box border border-base-300 bg-base-100 p-10 text-center">
          <FaIdCard className="mx-auto size-8 text-base-content/40" />
          <p className="mt-3 font-medium">{error}</p>
          <p className="mt-1 font-mono text-sm text-base-content/60">{passport}</p>
        </div>
      </div>
    );
  if (!data)
    return (
      <div>
        {back}
        <div className="h-40 animate-pulse rounded-box bg-base-200" />
        <div className="mt-4 h-64 animate-pulse rounded-box bg-base-200" />
      </div>
    );

  const { bookings, forms, reports } = data;
  // Details: from the Wafid booking (the passport's own reading) first, then the form, then the report
  const w = bookings[0] || {};
  const f = forms[0] || {};
  const r = reports[0] || {};
  const name = (bookings.length && nameOf(w) !== '—' ? nameOf(w) : '') || f.name || r.name || '—';
  const gender = w.gender || String(f.gender || r.gender || '').toLowerCase();
  const fit = r.fit;

  return (
    <div className="space-y-4">
      <div>{back}</div>
      <div className="relative overflow-hidden rounded-box border border-base-300 bg-base-100 p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-r from-cyan-500/15 via-teal-400/10 to-transparent" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-2xl text-primary">
            <FaIdCard />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl font-bold">{name}</h1>
            <p className="font-mono text-sm text-base-content/70">{data.passportNumber}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {bookings.some((b) => b.linkStatus === 'complete') && <span className="badge badge-success badge-soft badge-sm">Wafid paid</span>}
              {fit && <span className={`badge badge-soft badge-sm ${fit === 'FIT' ? 'badge-success' : 'badge-error'}`}>Medical: {fit}</span>}
              {bookings.some((b) => b.reference) && (
                <span className="badge badge-ghost badge-sm gap-1">
                  <FaUserTag className="size-3" /> Ref: {bookings.find((b) => b.reference).reference}
                </span>
              )}
            </div>
          </div>
          {can(user, 'wafid') && (
            <Link to={`/wafid?passport=${encodeURIComponent(data.passportNumber)}`} className="btn btn-primary btn-sm self-start" title="Opens the booking page with this candidate's saved details">
              <FaPlaneDeparture /> New Wafid booking
            </Link>
          )}
        </div>
        <dl className="relative mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-base-300 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <Detail label="Date of birth" value={w.dateOfBirth || f.dateOfBirth || r.dateOfBirth} />
          <Detail label="Gender" value={gender && gender[0].toUpperCase() + gender.slice(1)} />
          <Detail label="National ID" value={w.nationalId} mono />
          <Detail label="Passport issued" value={[w.passportIssueDate, w.passportIssuePlace].filter(Boolean).join(' · ')} />
          <Detail label="Passport expires" value={w.passportExpiryDate} />
          <Detail label="Father's name" value={f.fatherName || r.fatherName} />
          <Detail label="Phone" value={f.phone} mono />
          <Detail label="Medical ref. no." value={r.mcRefNo} mono />
        </dl>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {can(user, 'wafid') && (
          <div className="xl:col-span-2">
            <Section icon={FaPlaneDeparture} title="Wafid bookings" count={bookings.filter((b) => b.payLink).length} empty="No Wafid pay link for this passport yet">
              {bookings
                .filter((b) => b.payLink)
                .map((b) => {
                  const gone = stateOf(b, leftOf(b, now)) === 'expired';
                  const where = [cityName(b.linkCountry, b.linkCity) || b.linkCity, travelName(b.linkTravel) || b.linkTravel].filter(Boolean).join(' · ');
                  return (
                    <li key={b._id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          <State b={b} now={now} />
                          <span className="text-base-content/70">
                            {fmtDate(b.linkedAt)} · {b.linkedAt && fmtClock(b.linkedAt)}
                          </span>
                          {where && <span className="text-base-content/60">· {where}</span>}
                        </p>
                        {b.linkCenter && (
                          <p className="mt-1 flex min-w-0 items-center gap-1 text-sm font-medium text-primary">
                            <FaHospital className="size-3 shrink-0" /> <span className="truncate">{b.linkCenter}</span>
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-base-content/55">
                          {[b.reference && `Ref: ${b.reference}`, admin && `by ${b.createdBy?.name || 'Deleted user'}`].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {!gone && (
                        <span className="flex items-center gap-1">
                          <CopyButton text={b.payLink} />
                          <CopyButton text={detailsOf(b)} label="Copy details" Icon={FaClipboardList} />
                          <WhatsAppButton b={b} />
                          <a href={b.payLink} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-xs" title="Open on Wafid" aria-label="Open on Wafid">
                            <FaArrowUpRightFromSquare />
                          </a>
                        </span>
                      )}
                    </li>
                  );
                })}
            </Section>
          </div>
        )}
        {can(user, 'migrams') && (
          <Section icon={FaPassport} title="MiGRAMS forms" count={forms.length} empty="No MiGRAMS form for this passport">
            {forms.map((x) => (
              <li key={x._id}>
                <Link to={`/migrams/${x._id}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-base-200/60">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{x.name}</span>
                    <span className="block text-xs text-base-content/60">
                      {fmtDate(x.createdAt)}
                      {admin && ` · by ${x.createdBy?.name || 'Deleted user'}`}
                    </span>
                  </span>
                  <FaChevronRight className="size-3 text-base-content/40 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </Section>
        )}
        {can(user, 'reports') && (
          <Section icon={FaNotesMedical} title="Malaysia reports" count={reports.length} empty="No Malaysia report for this passport">
            {reports.map((x) => (
              <li key={x._id}>
                <Link to={`/reports/${x._id}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-base-200/60">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{x.name}</span>
                      {x.fit && <span className={`badge badge-soft badge-xs ${x.fit === 'FIT' ? 'badge-success' : 'badge-error'}`}>{x.fit}</span>}
                    </span>
                    <span className="block text-xs text-base-content/60">
                      {[x.mcRefNo, x.validUntil && `Valid until ${x.validUntil}`, fmtDate(x.createdAt), admin && `by ${x.createdBy?.name || 'Deleted user'}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <FaChevronRight className="size-3 text-base-content/40 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </Section>
        )}
      </div>
    </div>
  );
}
