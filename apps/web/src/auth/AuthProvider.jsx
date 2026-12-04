import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ME_KEY, useMe } from '../api/hooks/useMe.js';
import { apiFetch, refreshAccessToken } from '../api/client.js';
import { onSessionEnd } from '../api/session.js';
import { tokenStore } from '../api/tokenStore.js';
import FullPageError from '../components/ui/FullPageError.jsx';
import FullPageLoader from '../components/ui/FullPageLoader.jsx';
import { AuthContext } from './AuthContext.js';
import { announceLogout, onLogoutElsewhere } from './logoutChannel.js';

const RESTORING = { status: 'restoring' };
const ACTIVE = { status: 'active' };
const NONE = { status: 'none', notice: null, hasLoggedOut: false };
const LOGGED_OUT_ELSEWHERE = 'You logged out in another tab.';

/** Restores the session from the refresh cookie. */
async function restoreSession() {
  try {
    await refreshAccessToken();
    return ACTIVE;
  } catch (error) {
    return error.status === 401 ? NONE : { status: 'failed', error };
  }
}

/** Holds the session and shows a loader until it is known who is logged in. */
export default function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(RESTORING);
  const me = useMe({ enabled: session.status === 'active' });

  const restore = useCallback(async () => {
    setSession(RESTORING);
    setSession(await restoreSession());
  }, []);

  /** Starts or ends a session; nothing of another user stays in the cache. */
  const changeSession = useCallback(
    (next) => {
      setSession(next);
      queryClient.clear();
    },
    [queryClient],
  );

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => onSessionEnd((notice) => changeSession({ ...NONE, notice })), [changeSession]);

  useEffect(
    () =>
      onLogoutElsewhere(() => {
        tokenStore.clear();
        changeSession({ ...NONE, notice: LOGGED_OUT_ELSEWHERE });
      }),
    [changeSession],
  );

  const login = useCallback(
    async (email, password) => {
      const body = { email, password };
      const { accessToken, user } = await apiFetch('/auth/login', { method: 'POST', body });
      tokenStore.set(accessToken);
      changeSession(ACTIVE);
      queryClient.setQueryData(ME_KEY, user);
    },
    [changeSession, queryClient],
  );

  const logout = useCallback(async () => {
    await apiFetch('/auth/logout', { method: 'POST' });
    tokenStore.clear();
    announceLogout();
    changeSession({ ...NONE, hasLoggedOut: true });
  }, [changeSession]);

  const user = session.status === 'active' ? (me.data ?? null) : null;
  const value = useMemo(
    () => ({
      user,
      notice: session.notice ?? null,
      hasLoggedOut: session.hasLoggedOut ?? false,
      login,
      logout,
      hasRole: (...roles) => user !== null && roles.includes(user.role),
    }),
    [user, session, login, logout],
  );

  if (session.status === 'failed') return <FullPageError error={session.error} onRetry={restore} />;
  if (session.status === 'active' && me.isError && !user) {
    return <FullPageError error={me.error} onRetry={me.refetch} />;
  }
  if (session.status === 'restoring' || (session.status === 'active' && !user)) {
    return <FullPageLoader />;
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
