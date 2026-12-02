import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

/** Query text without the fields that are not set. */
function toSearch(query) {
  const given = Object.entries(query).filter(([, value]) => value !== undefined && value !== '');
  const text = new URLSearchParams(given).toString();
  return text ? `?${text}` : '';
}

/**
 * A list of the admin API, for example useAdminList('users', { role: 'PM' }).
 * @param {'companies' | 'packages' | 'layers' | 'users' | 'audit'} path
 * @param {object} [query]
 */
export function useAdminList(path, query = {}) {
  return useQuery({
    queryKey: ['admin', path, query],
    queryFn: () => apiFetch(`/admin/${path}${toSearch(query)}`),
    placeholderData: keepPreviousData,
  });
}

/**
 * Everything that admin changes can show up in: the admin lists, the lookups of all pages and
 * the variant switches.
 */
const CHANGED_KEYS = [['admin'], ['packages'], ['layers'], ['me'], ['variants']];

/**
 * A change of the admin API; afterwards everything it may show up in loads again.
 * @param {(input: any) => Promise<any>} mutationFn
 */
export function useAdminMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all(CHANGED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

/** Sends a body to the admin API. */
export const sendAdmin = (method, path, body) => apiFetch(`/admin/${path}`, { method, body });
