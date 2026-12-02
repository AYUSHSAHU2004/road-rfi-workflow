import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.js';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import Spinner from './components/ui/Spinner.jsx';
import Login from './pages/login/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import AuditPage from './pages/admin/audit/AuditPage.jsx';
import LayersAdminPage from './pages/admin/LayersAdminPage.jsx';
import PackagesAdminPage from './pages/admin/PackagesAdminPage.jsx';
import UsersPage from './pages/admin/users/UsersPage.jsx';
import VariantsAdminPage from './pages/admin/VariantsAdminPage.jsx';
import PlansPage from './pages/plans/PlansPage.jsx';
import RfiDetailPage from './pages/rfis/detail/RfiDetailPage.jsx';
import RfiEditPage from './pages/rfis/form/RfiEditPage.jsx';
import RfiNewPage from './pages/rfis/form/RfiNewPage.jsx';
import QueuePage from './pages/queue/QueuePage.jsx';
import StripPage from './pages/strip/StripPage.jsx';
import StuckPage from './pages/stuck/StuckPage.jsx';
import RfiListPage from './pages/rfis/list/RfiListPage.jsx';
import { homePath, ROUTE_ROLES } from './routes.js';

// Loaded when first opened, because the charts are large.
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage.jsx'));

/** Pages by path. */
const PAGES = {
  '/rfis': <RfiListPage />,
  '/rfis/new': <RfiNewPage />,
  '/rfis/:id': <RfiDetailPage />,
  '/rfis/:id/edit': <RfiEditPage />,
  '/queue': <QueuePage />,
  '/dashboard': <DashboardPage />,
  '/strip': <StripPage />,
  '/stuck': <StuckPage />,
  '/plans': <PlansPage />,
  '/admin/users': <UsersPage />,
  '/admin/packages': <PackagesAdminPage />,
  '/admin/layers': <LayersAdminPage />,
  '/admin/variants': <VariantsAdminPage />,
  '/admin/audit': <AuditPage />,
};

/** Sends users to the first page of their role. */
function HomeRedirect() {
  const { user } = useAuth();
  const { search } = useLocation();
  return <Navigate to={{ pathname: homePath(user.role), search }} replace />;
}

/** Route table. Every page except the login needs a session, and one of its roles. */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/admin" element={<HomeRedirect />} />
        <Route element={<AppLayout />}>
          {Object.entries(ROUTE_ROLES).map(([path, roles]) => (
            <Route
              key={path}
              path={path}
              element={
                <ProtectedRoute roles={roles}>
                  <Suspense fallback={<Spinner />}>{PAGES[path]}</Suspense>
                </ProtectedRoute>
              }
            />
          ))}
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
