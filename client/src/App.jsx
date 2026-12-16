import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { isAdmin } from './lib/roles';
import NeedCredit from './components/admin/NeedCredit';
import Login from './pages/Login';
import Layout from './pages/admin/Layout';
import { DetailSkeleton } from './components/Skeleton';

const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Migrams = lazy(() => import('./pages/admin/Migrams'));
const MigramsForm = lazy(() => import('./pages/admin/MigramsForm'));
const Reports = lazy(() => import('./pages/admin/Reports'));
const ReportForm = lazy(() => import('./pages/admin/ReportForm'));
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
              <Routes>
                <Route index element={<Dashboard />} />
                <Route path="migrams" element={<Migrams />} />
                <Route path="migrams/new" element={<NeedCredit what="MiGRAMS form" back="/migrams"><MigramsForm /></NeedCredit>} />
                <Route path="migrams/:id" element={<MigramsForm />} />
                <Route path="reports" element={<Reports />} />
                <Route path="reports/new" element={<NeedCredit what="medical report" back="/reports"><ReportForm /></NeedCredit>} />
                <Route path="reports/:id" element={<ReportForm />} />
                <Route path="profile" element={<Profile />} />
                <Route path="users" element={<AdminOnly><Users /></AdminOnly>} />
                <Route path="activity" element={<AdminOnly><Activity /></AdminOnly>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}
