import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaFloppyDisk, FaLock, FaRightFromBracket, FaUser } from 'react-icons/fa6';
import api, { errMsg, tokenStore } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/roles';
import { PageHeader, Field } from '../../components/admin/ui';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', again: '' });
  const [busy, setBusy] = useState('');

  const save = async (what) => {
    if (what === 'pw' && pw.newPassword !== pw.again) return toast.error('New passwords do not match');
    setBusy(what);
    try {
      const body = what === 'pw' ? { currentPassword: pw.currentPassword, newPassword: pw.newPassword } : { name };
      const { data } = await api.put('/auth/me', body);
      if (data.token) tokenStore.set(data.token);
      setUser(data.user);
      if (what === 'pw') setPw({ currentPassword: '', newPassword: '', again: '' });
      toast.success(what === 'pw' ? 'Password changed' : 'Saved');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  // Every other phone / computer signed in to this account has to log in again
  const logoutAll = async () => {
    if (!window.confirm('Log out on every other device? They will have to log in again.')) return;
    setBusy('all');
    try {
      const { data } = await api.post('/auth/logout-all');
      tokenStore.set(data.token);
      setUser(data.user);
      toast.success('Logged out on every other device');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const card = 'rounded-3xl border border-base-300/80 bg-base-100 p-6 shadow-sm';
  return (
    <div className="max-w-3xl">
      <PageHeader title="My profile" sub={`${user?.email} · ${ROLE_LABEL[user?.role] || user?.role}`} />
      <div className="grid gap-5">
        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault();
            save('name');
          }}
        >
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold">
            <FaUser className="text-primary" /> Name
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Your name" className="flex-1">
              <input className="input w-full" required value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <button className="btn btn-primary" disabled={!!busy || name.trim() === user?.name}>
              {busy === 'name' ? <span className="loading loading-spinner loading-sm" /> : <FaFloppyDisk />} Save
            </button>
          </div>
        </form>

        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault();
            save('pw');
          }}
        >
          <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
            <FaLock className="text-primary" /> Change password
          </h2>
          <p className="mb-4 text-sm text-base-content/55">Changing it logs you out on every other device.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Current password">
              <input className="input w-full" type="password" required autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            </Field>
            <Field label="New password">
              <input className="input w-full" type="password" required minLength={8} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            </Field>
            <Field label="New password again">
              <input className="input w-full" type="password" required minLength={8} autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <button className="btn btn-primary" disabled={!!busy}>
              {busy === 'pw' ? <span className="loading loading-spinner loading-sm" /> : <FaLock />} Change password
            </button>
          </div>
        </form>

        <section className={card}>
          <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
            <FaRightFromBracket className="text-primary" /> Devices
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-base-content/55">Lost a phone, or logged in on someone else's computer? Log out there from here. This device stays logged in.</p>
            <button type="button" className="btn btn-outline shrink-0" onClick={logoutAll} disabled={!!busy}>
              {busy === 'all' ? <span className="loading loading-spinner loading-sm" /> : <FaRightFromBracket />} Log out on all other devices
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
