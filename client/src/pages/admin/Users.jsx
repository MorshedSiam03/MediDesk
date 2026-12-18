import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaPlus, FaMinus, FaPen, FaTrash, FaUserShield, FaUser, FaCoins } from 'react-icons/fa6';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/roles';
import { PageHeader, AnimatedModal, Field } from '../../components/admin/ui';
import { ListSkeleton, LoadError } from '../../components/Skeleton';

const blank = { name: '', email: '', role: 'staff', password: '', active: true, modules: null }; // modules null: all (filled in when the modal opens)

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [modules, setModules] = useState([]); // [{ key, label }]: the parts a user can be given
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null); // { mode: 'add' | 'edit', id, form }
  const [credit, setCredit] = useState(null); // { user, mode: 'add' | 'remove', amount } — the "Credits" window
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(null); // id of the user being turned on/off

  const load = () => {
    setError(null);
    api
      .get('/users')
      .then((r) => {
        setUsers(r.data.users);
        setModules(r.data.modules || []);
      })
      .catch(setError);
  };
  useEffect(load, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const f = modal.form;
      if (modal.mode === 'add') await api.post('/users', f);
      else await api.put(`/users/${modal.id}`, { name: f.name, role: f.role, active: f.active, modules: f.modules, ...(f.password && { password: f.password }) });
      toast.success('Saved');
      setModal(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  /** Turn an account on/off straight from its card (off = cannot sign in; logged out at once) */
  const setActive = async (u, active) => {
    if (!active && !confirm(`Deactivate ${u.name}? They will be signed out and cannot sign in until you turn the account on again.`)) return;
    setSwitching(u._id);
    try {
      await api.put(`/users/${u._id}`, { active });
      toast.success(`${u.name}: ${active ? 'account active' : 'account deactivated'}`);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSwitching(null);
    }
  };

  const creditAmount = (c) => Number(c.amount);
  const creditOk = (c) => Number.isInteger(creditAmount(c)) && creditAmount(c) > 0 && (c.mode === 'add' || creditAmount(c) <= c.user.credits);

  const giveCredits = async (e) => {
    e.preventDefault();
    const n = creditAmount(credit);
    if (!Number.isInteger(n) || n <= 0) return toast.error('Enter a whole number of credits');
    if (credit.mode === 'remove' && n > credit.user.credits) return toast.error(`${credit.user.name} has only ${credit.user.credits}`);
    const amount = credit.mode === 'add' ? n : -n;
    setBusy(true);
    try {
      const { data } = await api.post(`/users/${credit.user._id}/credits`, { amount });
      toast.success(`${data.user.name} now has ${data.user.credits} credit${data.user.credits === 1 ? '' : 's'}`);
      setCredit(null);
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
        <button className="btn btn-primary" onClick={() => setModal({ mode: 'add', form: { ...blank, modules: modules.map((m) => m.key) } })}>
          <FaPlus /> Add user
        </button>
      </PageHeader>

      {!users ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className={`badge badge-soft badge-sm ${u.role === 'admin' ? 'badge-primary' : 'badge-ghost'}`}>{ROLE_LABEL[u.role]}</span>
                    {!u.active && <span className="badge badge-soft badge-error badge-sm">Deactivated</span>}
                    {u.role === 'admin' ? (
                      <span className="badge badge-soft badge-ghost badge-sm" title="Admins make forms and reports without credits">No credits needed</span>
                    ) : (
                      <span className={`badge badge-soft badge-sm ${u.credits > 0 ? 'badge-success' : 'badge-warning'}`}>
                        <FaCoins /> {u.credits} credit{u.credits === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  {u.role !== 'admin' && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {modules.map((m) => (
                        <span key={m.key} className={`badge badge-sm ${u.modules?.includes(m.key) ? 'badge-soft badge-primary' : 'badge-ghost text-base-content/35 line-through'}`}>
                          {m.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {String(u._id) !== String(me?.id) && (
                <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-base-200/60 px-3 py-2">
                  <span className="text-sm">
                    <span className="font-medium">{u.active ? 'Account active' : 'Account deactivated'}</span>
                    <span className="block text-xs text-base-content/55">{u.active ? 'Can sign in' : 'Cannot sign in'}</span>
                  </span>
                  {switching === u._id ? (
                    <span className="loading loading-spinner loading-sm" />
                  ) : (
                    <input type="checkbox" className="toggle toggle-success" checked={u.active} onChange={(e) => setActive(u, e.target.checked)} aria-label={`${u.name} account active`} />
                  )}
                </label>
              )}
              <div className="mt-3 flex justify-end gap-1">
                {u.role !== 'admin' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setCredit({ user: u, mode: 'add', amount: '' })}>
                    <FaCoins /> Credits
                  </button>
                )}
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

      <AnimatedModal open={Boolean(credit)} onClose={() => setCredit(null)} title={credit ? `Credits — ${credit.user.name}` : 'Credits'}>
        {credit && (
          <form onSubmit={giveCredits} className="grid gap-4">
            <p className="text-sm text-base-content/70">
              Now: <b>{credit.user.credits}</b> credit{credit.user.credits === 1 ? '' : 's'}. Each new MiGRAMS form or medical report uses 1 credit; editing a saved one is free.
            </p>
            <div className="join w-full">
              {[
                ['add', 'Add credits', FaPlus],
                ['remove', 'Remove credits', FaMinus],
              ].map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  className={`btn join-item flex-1 ${credit.mode === mode ? (mode === 'add' ? 'btn-success' : 'btn-error') : 'btn-soft'}`}
                  onClick={() => setCredit({ ...credit, mode, amount: '' })}
                >
                  <Icon /> {label}
                </button>
              ))}
            </div>
            <Field label={credit.mode === 'add' ? 'How many credits to add' : 'How many credits to remove'}>
              <input
                className="input w-full"
                type="number"
                min="1"
                max={credit.mode === 'remove' ? credit.user.credits : undefined}
                step="1"
                autoFocus
                required
                value={credit.amount}
                onChange={(e) => setCredit({ ...credit, amount: e.target.value })}
                placeholder="e.g. 50"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {(credit.mode === 'add' ? [1, 10, 50, 100, 500] : [1, 10, 50].filter((n) => n <= credit.user.credits)).map((n) => (
                <button key={n} type="button" className="btn btn-soft btn-sm" onClick={() => setCredit({ ...credit, amount: String(n) })}>
                  {credit.mode === 'add' ? '+' : '−'}
                  {n}
                </button>
              ))}
              {credit.mode === 'remove' && credit.user.credits > 0 && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setCredit({ ...credit, amount: String(credit.user.credits) })}>
                  Remove all ({credit.user.credits})
                </button>
              )}
            </div>
            {credit.mode === 'remove' && !credit.user.credits ? (
              <p className="text-sm text-warning">{credit.user.name} has no credits to remove.</p>
            ) : (
              creditOk(credit) && (
                <p className="text-sm">
                  New balance: <b>{credit.user.credits + (credit.mode === 'add' ? 1 : -1) * creditAmount(credit)}</b>
                </p>
              )
            )}
            {credit.mode === 'remove' && creditAmount(credit) > credit.user.credits && <p className="text-sm text-error">Only {credit.user.credits} to remove.</p>}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setCredit(null)}>
                Cancel
              </button>
              <button className={`btn ${credit.mode === 'add' ? 'btn-primary' : 'btn-error'}`} disabled={busy || !creditOk(credit)}>
                {busy && <span className="loading loading-spinner loading-sm" />} {credit.mode === 'add' ? 'Add' : 'Remove'}
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      <AnimatedModal open={Boolean(modal)} onClose={() => setModal(null)} title={modal?.mode === 'add' ? 'Add user' : 'Edit user'}>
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
                <option value="staff">User — makes forms and reports, sees only their own (1 credit for each new one)</option>
                <option value="admin">Admin — everything: all forms and reports, users, deleting, activity log</option>
              </select>
            </Field>
            {f.role === 'admin' ? (
              <p className="rounded-2xl bg-base-200/60 px-3 py-2 text-sm text-base-content/65">An admin can use every part of MediDesk.</p>
            ) : (
              <div className="grid gap-2">
                <span className="text-sm font-medium text-base-content/75">Can use</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {modules.map((m) => {
                    const on = f.modules?.includes(m.key);
                    return (
                      <label key={m.key} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm transition-colors ${on ? 'border-primary/40 bg-primary/5' : 'border-base-300'}`}>
                        <input
                          type="checkbox"
                          className="checkbox checkbox-primary checkbox-sm"
                          checked={Boolean(on)}
                          onChange={(e) =>
                            setModal({ ...modal, form: { ...f, modules: e.target.checked ? [...(f.modules || []), m.key] : (f.modules || []).filter((k) => k !== m.key) } })
                          }
                        />
                        <span className="font-medium">{m.label}</span>
                      </label>
                    );
                  })}
                </div>
                {!f.modules?.length && <p className="text-xs text-warning">Nothing ticked: this user can sign in but cannot use any part.</p>}
              </div>
            )}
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
      </AnimatedModal>
    </div>
  );
}
