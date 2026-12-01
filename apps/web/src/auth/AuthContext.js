import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

/**
 * The session.
 * @returns {{
 *   user: object | null,
 *   notice: string | null,
 *   hasLoggedOut: boolean,
 *   login: (email: string, password: string) => Promise<void>,
 *   logout: () => Promise<void>,
 *   hasRole: (...roles: string[]) => boolean,
 * }} notice tells why the session ended; hasLoggedOut is true after a logout of the user's own
 */
export function useAuth() {
  return useContext(AuthContext);
}
