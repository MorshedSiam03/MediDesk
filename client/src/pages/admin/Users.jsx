import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaPlus, FaPen, FaTrash, FaUserShield, FaUser } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/roles';
import { PageHeader, Modal, Field } from '../../components/admin/ui';
import { ListSkeleton, LoadError } from '../../components/Skeleton';

const blank = { name: '', email: '', role: 'staff', password: '', active: true };

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null); // { mode: 'add' | 'edit', id, form }
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError(null);
    api
      .get('/users')
      .then((r) => setUsers(r.data.users))
      .catch(setError);
  };
  useEffect(load, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const f = modal.form;
      if (modal.mode === 'add') await api.post('/users', f);
      else await api.put(`/users/${modal.id}`, { name: f.name, role: f.role, active: f.active, ...(f.password && { password: f.password }) });
      toast.success('Saved');
      setModal(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u) => {
    if (!confirm(`Delete ${u.name}'s account?`)) return;
    try {
      await api.delete(`/users/${u._id}`);
      toast.success('Deleted');
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  if (error) return <LoadError error={error} onRetry={load} />;
  const f = modal?.form;
  const setF = (k) => (e) => setModal({ ...modal, form: { ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } });

  return (
    <div>
      <PageHeader title="Users" sub="Who can sign in to MediDesk">
        <button className="btn btn-primary" onClick={() => setModal({ mode: 'add', form: blank })}>
          <FaPlus /> Add user
        </button>
      </PageHeader>

      {!users ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {users.map((u) => (
            <div key={u._id} className={`rounded-3xl border border-base-300/80 bg-base-100 p-5 shadow-sm ${u.active ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <span className={`grid size-12 shrink-0 place-items-center rounded-2xl text-lg ${u.role === 'admin' ? 'bg-primary text-primary-content' : 'bg-base-200 text-base-content/70'}`}>
                  {u.role === 'admin' ? <FaUserShield /> : <FaUser />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {u.name} {String(u._id) === String(me?.id) && <span className="text-xs font-normal text-base-content/50">(you)</span>}
                  </p>
                  <p className="truncate text-sm text-base-content/60">{u.email}</p>
                  <div className="mt-2 flex gap-1.5">
                    <span className={`badge badge-soft badge-sm ${u.role === 'admin' ? 'badge-primary' : 'badge-ghost'}`}>{ROLE_LABEL[u.role]}</span>
                    {!u.active && <span className="badge badge-soft badge-error badge-sm">Off</span>}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-1">
                <button className="btn btn-ghost btn-sm" onClick={() => setModal({ mode: 'edit', id: u._id, form: { ...blank, ...u, password: '' } })}>
                  <FaPen /> Edit
                </button>
                {String(u._id) !== String(me?.id) && (
                  <button className="btn btn-ghost btn-sm text-error" onClick={() => remove(u)}>
                    <FaTrash />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={modal?.mode === 'add' ? 'Add user' : 'Edit user'}>
        {f && (
          <form onSubmit={save} className="grid gap-4">
            <Field label="Name">
              <input className="input w-full" required value={f.name} onChange={setF('name')} />
            </Field>
            <Field label="Email">
              <input className="input w-full" type="email" required disabled={modal.mode === 'edit'} value={f.email} onChange={setF('email')} />
            </Field>
            <Field label="Role">
              <select className="select w-full" value={f.role} onChange={setF('role')}>
                <option value="staff">Staff — make and edit forms</option>
                <option value="admin">Admin — everything (users, deleting, activity log)</option>
              </select>
            </Field>
            <Field label={modal.mode === 'add' ? 'Password' : 'New password (leave empty to keep it)'}>
              <input className="input w-full" type="text" required={modal.mode === 'add'} minLength={8} value={f.password} onChange={setF('password')} placeholder="At least 8 characters" />
            </Field>
            {modal.mode === 'edit' && (
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" className="toggle toggle-primary" checked={f.active} onChange={setF('active')} />
                <span className="text-sm">Account on (when off, this user cannot sign in)</span>
              </label>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={busy}>
                {busy && <span className="loading loading-spinner loading-sm" />} Save
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
