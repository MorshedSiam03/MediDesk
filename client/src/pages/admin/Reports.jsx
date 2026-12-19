import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaMagnifyingGlass, FaFilePdf, FaPen, FaNotesMedical, FaEye } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { downloadReportPdf, viewReportPdf } from '../../lib/reports';
import { PageHeader, Empty, Pagination } from '../../components/admin/ui';
import { ListSkeleton } from '../../components/Skeleton';

const FitBadge = ({ fit }) =>
  fit ? <span className={`badge badge-soft badge-sm font-semibold ${fit === 'FIT' ? 'badge-success' : 'badge-error'}`}>{fit === 'FIT' ? 'Fit' : 'Not fit'}</span> : null;

export default function Reports() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState('');

  // Search 300ms after typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    api
      .get('/reports', { params: { q: search || undefined, page, limit: 20 } })
      .then((r) => alive && setData(r.data))
      .catch((e) => alive && (toast.error(errMsg(e)), setData({ items: [], total: 0, pages: 1 })));
    return () => {
      alive = false;
    };
  }, [search, page]);

  // View opens the PDF in a new browser tab (as MiGRAMS does); PDF downloads it
  const download = async (r, view = false) => {
    setBusyId(r._id + (view ? ':view' : ''));
    try {
      await (view ? viewReportPdf : downloadReportPdf)(r);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyId('');
    }
  };

  const viewButton = (r) => (
    <button className="btn btn-sm btn-ghost" onClick={() => download(r, true)} disabled={!!busyId} aria-label="View PDF" title="Open the report in a new tab">
      {busyId === r._id + ':view' ? <span className="loading loading-spinner loading-xs" /> : <FaEye />}
    </button>
  );
  const pdfButton = (r) => (
    <button className="btn btn-sm btn-primary" onClick={() => download(r)} disabled={busyId === r._id}>
      {busyId === r._id ? <span className="loading loading-spinner loading-xs" /> : <FaFilePdf />} PDF
    </button>
  );

  return (
    <div>
      <PageHeader title="Malaysia Report" sub="Medical report for foreign worker — sample copy in your clinic's design, filled from a MiGRAMS form or passport">
        <Link to="/reports/new" className="btn btn-primary">
          <FaPlus /> New report
        </Link>
      </PageHeader>

      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="border-b border-base-300 p-3 sm:p-4">
          <label className="input w-full sm:max-w-sm">
            <FaMagnifyingGlass className="opacity-50" />
            <input type="search" placeholder="Name, passport or MC Ref. No" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        {!data ? (
          <div className="p-4">
            <ListSkeleton rows={5} />
          </div>
        ) : !data.items.length ? (
          <Empty text={search ? 'No report matches your search' : 'No reports yet — press "New report"'} />
        ) : (
          <>
            {/* Computer: table */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>Passport</th>
                    <th>MC Ref. No</th>
                    <th>Approval · valid until</th>
                    <th>Result</th>
                    <th>Saved</th>
                    <th className="text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="stagger">
                  {data.items.map((r) => (
                    <tr key={r._id} className="hover">
                      <td>
                        <Link to={`/reports/${r._id}`} className="font-medium hover:text-primary">
                          {r.name}
                        </Link>
                        {r.agencyName && <div className="text-xs text-base-content/60">{r.agencyName}</div>}
                      </td>
                      <td className="font-mono text-sm">{r.passportNumber}</td>
                      <td className="font-mono text-sm">{r.mcRefNo}</td>
                      <td className="text-sm">
                        {r.approvalDate} <span className="text-base-content/50">→ {r.validUntil}</span>
                      </td>
                      <td>
                        <FitBadge fit={r.fit} />
                      </td>
                      <td className="text-sm text-base-content/70">
                        {fmtDate(r.createdAt)}
                        {r.createdBy?.name && <div className="text-xs text-base-content/50">{r.createdBy.name}</div>}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {viewButton(r)}
                          {pdfButton(r)}
                          <Link to={`/reports/${r._id}`} className="btn btn-sm btn-ghost" aria-label="Edit">
                            <FaPen />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone: cards */}
            <ul className="stagger divide-y divide-base-300 xl:hidden">
              {data.items.map((r) => (
                <li key={r._id} className="flex items-center gap-3 p-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FaNotesMedical />
                  </span>
                  <Link to={`/reports/${r._id}`} className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-medium">
                      <span className="truncate">{r.name}</span> <FitBadge fit={r.fit} />
                    </p>
                    <p className="truncate text-xs text-base-content/60">
                      {r.passportNumber} · {r.mcRefNo} · {r.approvalDate}
                    </p>
                  </Link>
                  {viewButton(r)}
                  {pdfButton(r)}
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-2 border-t border-base-300 p-3 text-sm text-base-content/60">
              <span>
                {data.total} report{data.total === 1 ? '' : 's'}
              </span>
              <Pagination page={page} pages={data.pages} onChange={setPage} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
