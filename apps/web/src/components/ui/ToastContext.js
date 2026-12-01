import { createContext, useContext } from 'react';

export const ToastContext = createContext(null);

/**
 * Short messages that disappear by themselves.
 * @returns {{
 *   success: (message: string) => void,
 *   error: (message: string) => void,
 *   info: (message: string) => void,
 * }}
 */
export function useToast() {
  return useContext(ToastContext);
}
