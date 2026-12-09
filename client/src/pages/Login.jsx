import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaEnvelope, FaLock, FaEye, FaEyeSlash, FaArrowRight, FaPassport, FaWandMagicSparkles, FaFilePdf } from 'react-icons/fa6';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../lib/api';
import Logo from '../components/Logo';

const POINTS = [
  [FaWandMagicSparkles, 'Forms filled from the passport by AI'],
  [FaPassport, 'Every MiGRAMS worker form in one place'],
  [FaFilePdf, 'The office PDF in one click'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(email, password);
      toast.success(`Welcome, ${u.name}`);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-base-100 lg:grid-cols-[1.1fr_1fr]">
      {/* Left: brand panel */}
      <aside className="hero-surface relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="hero-drift absolute -left-16 top-1/3 size-96 rounded-full bg-cyan-400/15 blur-3xl" />
          <span className="hero-spin absolute -right-24 -top-24 size-80 rounded-full border-[36px] border-dashed border-white/[0.06]" />
          {/* Heartbeat line */}
          <svg viewBox="0 0 400 80" className="absolute bottom-24 left-0 w-full text-cyan-300/30" fill="none">
            <path className="pulse-line" d="M0 40h120l14-26 18 52 16-40 12 14h220" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <Logo light className="relative" />
        <div className="relative max-w-md">
          <h1 className="font-display text-4xl font-extrabold leading-tight">
            Office work,
            <br />
            <span className="text-cyan-300">fast and accurate.</span>
          </h1>
          <ul className="mt-8 space-y-4">
            {POINTS.map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3 text-white/85">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">© {new Date().getFullYear()} MediDesk</p>
      </aside>

      {/* Right: form */}
      <main className="flex items-center justify-center p-6 sm:p-10">
        <form onSubmit={submit} className="hero-rise w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h2 className="font-display text-3xl font-bold">Log in</h2>
          <p className="mt-1 text-base-content/60">Sign in to your account</p>

          <label className="mt-8 flex flex-col gap-1.5">
            <span className="text-sm font-medium text-base-content/75">Email</span>
            <label className="input input-lg w-full">
              <FaEnvelope className="opacity-40" />
              <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
          </label>
          <label className="mt-4 flex flex-col gap-1.5">
            <span className="text-sm font-medium text-base-content/75">Password</span>
            <label className="input input-lg w-full">
              <FaLock className="opacity-40" />
              <input type={show ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              <button type="button" className="opacity-50 hover:opacity-100" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <FaEyeSlash /> : <FaEye />}
              </button>
            </label>
          </label>

          <button className="btn btn-primary btn-lg mt-8 w-full shadow-lg shadow-primary/25" disabled={busy}>
            {busy ? <span className="loading loading-spinner" /> : <>Log in <FaArrowRight /></>}
          </button>
          <p className="mt-6 text-center text-xs text-base-content/50">Need an account? Ask your admin.</p>
        </form>
      </main>
    </div>
  );
}
