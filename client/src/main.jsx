import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { LazyMotion, MotionConfig } from 'framer-motion';

const loadMotion = () => import('./lib/motionFeatures').then((r) => r.default);
import { AuthProvider } from './context/AuthContext';
import App from './App';
import './index.css';

// Saved theme before first paint (no flash)
try {
  const t = localStorage.getItem('medidesk_theme');
  if (t) document.documentElement.dataset.theme = t;
} catch {
  /* ignore */
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": no movement for people who turned on "reduce motion" on their device */}
    <MotionConfig reducedMotion="user">
    {/* Only the animation parts the app uses (layout animations included): keeps the download small */}
    <LazyMotion features={loadMotion} strict>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="top-right"
          toastOptions={{ duration: 3500, style: { background: 'var(--color-base-100)', color: 'var(--color-base-content)', border: '1px solid var(--color-base-300)' } }}
        />
      </AuthProvider>
    </BrowserRouter>
    </LazyMotion>
    </MotionConfig>
  </StrictMode>
);
