import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { isAdmin, can, MODULE_HOME } from './lib/roles';
import NeedCredit from './components/admin/NeedCredit';
import Login from './pages/Login';
import Layout from './pages/admin/Layout';
import { DetailSkeleton } from './components/Skeleton';
import { PageRoutes } from './components/PageRoutes';

const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Migrams = lazy(() => import('./pages/admin/Migrams'));
const MigramsForm = lazy(() => import('./pages/admin/MigramsForm'));
const Reports = lazy(() => import('./pages/admin/Reports'));
const ReportForm = lazy(() => import('./pages/admin/ReportForm'));
const Wafid = lazy(() => import('./pages/admin/Wafid'));
const WafidBookings = lazy(() => import('./pages/admin/WafidBookings'));
const WafidCenters = lazy(() => import('./pages/admin/WafidCenters'));
const Candidates = lazy(() => import('./pages/admin/Candidates'));
const Candidate = lazy(() => import('./pages/admin/Candidate'));
const Users = lazy(() => import('./pages/admin/Users'));
const Activity = lazy(() => import('./pages/admin/Activity'));
const Profile = lazy(() => import('./pages/admin/Profile'));

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center">
      <span className="loading loading-ring loading-lg text-primary" />
    </div>
  );
}

function Private({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? children : <Navigate to="/login" replace />;
}

/** A part the admin gave this user; else back to the start page */
function NeedModule({ k, children }) {
  const { user } = useAuth();
  return can(user, k) ? children : <Navigate to="/" replace />;
}

/** The dashboard: for anyone who has at least one part of MediDesk */
function Home() {
  const { user } = useAuth();
  if (MODULE_HOME.some(([k]) => can(user, k))) return <Dashboard />;
  return (
    <div className="mx-auto mt-16 max-w-md rounded-3xl border border-base-300 bg-base-100 p-8 text-center shadow-sm">
      <h1 className="font-display text-xl font-bold">Nothing to use yet</h1>
      <p className="mt-2 text-sm text-base-content/65">An admin has not given your account any part of MediDesk. Ask them to turn on what you need.</p>
    </div>
  );
}

function AdminOnly({ children }) {
  const { user } = useAuth();
  return isAdmin(user) ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={loading ? <Splash /> : user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        element={
          <Private>
            <Layout />
          </Private>
        }
      >
        <Route
          path="/*"
          element={
            <Suspense fallback={<DetailSkeleton />}>
              <PageRoutes>
                <Route index element={<Home />} />
                <Route path="migrams" element={<NeedModule k="migrams"><Migrams /></NeedModule>} />
                <Route path="migrams/new" element={<NeedModule k="migrams"><NeedCredit what="MiGRAMS form" back="/migrams"><MigramsForm /></NeedCredit></NeedModule>} />
                <Route path="migrams/:id" element={<NeedModule k="migrams"><MigramsForm /></NeedModule>} />
                <Route path="reports" element={<NeedModule k="reports"><Reports /></NeedModule>} />
                <Route path="reports/new" element={<NeedModule k="reports"><NeedCredit what="medical report" back="/reports"><ReportForm /></NeedCredit></NeedModule>} />
                <Route path="reports/:id" element={<NeedModule k="reports"><ReportForm /></NeedModule>} />
                <Route path="wafid" element={<NeedModule k="wafid"><Wafid /></NeedModule>} />
                <Route path="wafid/bookings" element={<NeedModule k="wafid"><WafidBookings /></NeedModule>} />
                <Route path="wafid/centers" element={<NeedModule k="wafid"><WafidCenters /></NeedModule>} />
                <Route path="candidates" element={<Candidates />} />
                <Route path="candidates/:passport" element={<Candidate />} />
                <Route path="profile" element={<Profile />} />
                <Route path="users" element={<AdminOnly><Users /></AdminOnly>} />
                <Route path="activity" element={<AdminOnly><Activity /></AdminOnly>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </PageRoutes>
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}
