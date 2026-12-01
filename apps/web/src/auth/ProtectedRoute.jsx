import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Forbidden from '../pages/Forbidden.jsx';
import { useAuth } from './AuthContext.js';

/**
 * Shows its content to logged-in users, or only to those with one of the roles.
 * @param {{ roles?: string[], children?: import('react').ReactNode }} props without children it is a
 *   layout route
 */
export default function ProtectedRoute({ roles, children = <Outlet /> }) {
  const { user, hasRole, hasLoggedOut } = useAuth();
  const location = useLocation();

  if (!user) {
    // After a logout the next user starts on their own home page.
    const from = hasLoggedOut ? null : location;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  return roles && !hasRole(...roles) ? <Forbidden /> : children;
}
