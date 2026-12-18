import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaMagnifyingGlass, FaFilePdf, FaPen, FaPassport, FaEye } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { downloadMigramsPdf, viewMigramsPdf } from '../../lib/migrams';
import { PageHeader, Empty, Pagination } from '../../components/admin/ui';
import { ListSkeleton } from '../../components/Skeleton';

/** MiGRAMS (Foreign Workers Information for Malaysia) — saved forms */
export default function Migrams() {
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
      .get('/migrams', { params: { q: search || undefined, page, limit: 20 } })
      .then((r) => alive && setData(r.data))
      .catch((e) => alive && (toast.error(errMsg(e)), setData({ items: [], total: 0, pages: 1 })));
    return () => {
      alive = false;
    };
  }, [search, page]);

  const download = async (f, view = false) => {
    setBusyId(f._id + (view ? ':view' : ''));
    try {
      await (view ? viewMigramsPdf : downloadMigramsPdf)(f);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div>
      <PageHeader title="MiGRAMS" sub="Foreign Workers Information for Malaysia — add a passport copy and the form fills itself">
        <Link to="/migrams/new" className="btn btn-primary">
          <FaPlus /> New form
        </Link>
      </PageHeader>

      <div className="rounded-box border border-base-300 bg-base-100">
        <div className="border-b border-base-300 p-3 sm:p-4">
          <label className="input w-full sm:max-w-sm">
            <FaMagnifyingGlass className="opacity-50" />
            <input type="search" placeholder="Name, passport or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        {!data ? (
          <div className="p-4">
            <ListSkeleton rows={5} />
          </div>
        ) : !data.items.length ? (
          <Empty text={search ? 'No form matches your search' : 'No forms yet — press "New form" and add a passport copy'} />
        ) : (
          <>
            {/* Computer: table */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>Passport</th>
                    <th>Phone</th>
                    <th>Next of kin</th>
                    <th>Saved</th>
                    <th className="text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="stagger">
                  {data.items.map((f) => (
                    <tr key={f._id} className="hover">
                      <td>
                        <Link to={`/migrams/${f._id}`} className="font-medium hover:text-primary">
                          {f.name}
                        </Link>
                        {f.fatherName && <div className="text-xs text-base-content/60">Father: {f.fatherName}</div>}
                      </td>
                      <td className="font-mono text-sm">{f.passportNumber}</td>
                      <td className="text-sm">{f.phone || '—'}</td>
                      <td className="text-sm">
                        {f.kinName || '—'}
                        {f.kinRelationship && <span className="text-base-content/60"> · {f.kinRelationship}</span>}
                      </td>
                      <td className="text-sm text-base-content/70">
                        {fmtDate(f.createdAt)}
                        {f.createdBy?.name && <div className="text-xs text-base-content/50">{f.createdBy.name}</div>}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button className="btn btn-sm btn-ghost" onClick={() => download(f, true)} disabled={!!busyId} aria-label="View PDF" title="View PDF">
                    {busyId === f._id + ':view' ? <span className="loading loading-spinner loading-xs" /> : <FaEye />} View
                  </button>
                  <button className="btn btn-sm btn-primary" onClick={() => download(f)} disabled={!!busyId}>
                            {busyId === f._id ? <span className="loading loading-spinner loading-xs" /> : <FaFilePdf />} PDF
                          </button>
                          <Link to={`/migrams/${f._id}`} className="btn btn-sm btn-ghost" aria-label="Edit">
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
              {data.items.map((f) => (
                <li key={f._id} className="flex items-center gap-3 p-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FaPassport />
                  </span>
                  <Link to={`/migrams/${f._id}`} className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.name}</p>
                    <p className="truncate text-xs text-base-content/60">
                      {f.passportNumber} · {fmtDate(f.createdAt)}
                    </p>
                  </Link>
                  <button className="btn btn-sm btn-ghost" onClick={() => download(f, true)} disabled={!!busyId} aria-label="View PDF" title="View PDF">
                    {busyId === f._id + ':view' ? <span className="loading loading-spinner loading-xs" /> : <FaEye />} View
                  </button>
                  <button className="btn btn-sm btn-primary" onClick={() => download(f)} disabled={!!busyId}>
                    {busyId === f._id ? <span className="loading loading-spinner loading-xs" /> : <FaFilePdf />} PDF
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-2 border-t border-base-300 p-3 text-sm text-base-content/60">
              <span>{data.total} form{data.total === 1 ? '' : 's'}</span>
              <Pagination page={page} pages={data.pages} onChange={setPage} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
