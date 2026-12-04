import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.js';
import Alert from '../../components/ui/Alert.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { canOpen, homePath } from '../../routes.js';
import DemoAccounts from './DemoAccounts.jsx';
import LoginForm from './LoginForm.jsx';

/** The page that was asked for before the login, if this user may open it, or their home page. */
function findTarget(user, from) {
  return from && canOpen(from.pathname, user.role) ? from : homePath(user.role);
}

/** Login page. Users who are logged in are sent on. */
export default function Login() {
  const { user, notice, login } = useAuth();
  const { state } = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  if (user) return <Navigate to={findTarget(user, state?.from)} replace />;
  // Read at render, like the demo reset, so a test can switch it.
  const isDemo = import.meta.env.VITE_DEMO_MODE === 'true';

  const handleLogin = async (email, password) => {
    setIsLoading(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err);
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="inline-flex rounded-xl bg-slate-900 p-3 text-white">
            <Icon name="road" className="h-7 w-7" />
          </span>
          <h1 className="mt-3 text-2xl font-semibold">RFI Progress</h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspection requests and progress for road construction
          </p>
        </div>
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          {notice && !error && <Alert kind="warning">{notice}</Alert>}
          <ErrorBanner error={error} />
          <LoginForm loading={isLoading} onSubmit={handleLogin} />
        </div>
        {isDemo && <DemoAccounts disabled={isLoading} onLogin={handleLogin} />}
      </div>
    </main>
  );
}
