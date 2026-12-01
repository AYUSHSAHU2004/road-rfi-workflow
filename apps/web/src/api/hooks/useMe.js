import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

export const ME_KEY = ['me'];

/** The logged-in user with company and packages. */
export function useMe({ enabled = true } = {}) {
  return useQuery({ queryKey: ME_KEY, queryFn: () => apiFetch('/me'), enabled });
}
