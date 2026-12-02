import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

/** Cache keys; everything about RFIs is below ['rfis']. */
export const rfiKeys = {
  all: ['rfis'],
  lists: ['rfis', 'list'],
  list: (query) => ['rfis', 'list', query],
  detail: (id) => ['rfis', 'detail', String(id)],
  audit: (id) => ['rfis', 'audit', String(id)],
  attachments: (id) => ['rfis', 'attachments', String(id)],
};

/** Builds a query string without the fields that are not set. */
function toSearch(query) {
  const given = Object.entries(query).filter(([, value]) => value !== undefined && value !== '');
  return new URLSearchParams(given).toString();
}

/** Query of one page of RFIs, for useQuery and useQueries. */
export const rfiListQuery = (query) => ({
  queryKey: rfiKeys.list(query),
  queryFn: () => apiFetch(`/rfis?${toSearch(query)}`),
});

/**
 * One page of RFIs. What was shown stays visible while the next page of the package loads.
 * @param {object} query fields of GET /rfis
 * @param {{ enabled?: boolean }} [options]
 */
export function useRfiList(query, { enabled = true } = {}) {
  return useQuery({
    ...rfiListQuery(query),
    placeholderData: (shown, shownQuery) =>
      shownQuery?.queryKey.at(-1).packageId === query.packageId ? shown : undefined,
    enabled,
  });
}

/** One RFI with its revisions, parent and allowed actions. */
export function useRfi(id, { enabled = true } = {}) {
  return useQuery({
    queryKey: rfiKeys.detail(id),
    queryFn: () => apiFetch(`/rfis/${id}`),
    enabled,
  });
}

/** The history of one RFI, newest first. */
export function useRfiAudit(id) {
  return useQuery({
    queryKey: rfiKeys.audit(id),
    queryFn: async () => (await apiFetch(`/rfis/${id}/audit`)).items,
  });
}

/** The files of one RFI, and whether the user may add more: { items, canUpload }. */
export function useAttachments(id) {
  return useQuery({
    queryKey: rfiKeys.attachments(id),
    queryFn: () => apiFetch(`/rfis/${id}/attachments`),
  });
}

/**
 * A change of an RFI. It is done only when everything that shows RFIs is up to date again. Its
 * button may be gone by then, so the callbacks belong here and not into the call of mutate.
 * @param {{
 *   mutationFn: (input: any) => Promise<any>,
 *   onSuccess: (result: any, input: any) => void,
 *   onError: (error: Error) => void,
 * }} change
 */
export function useRfiMutation({ mutationFn, onSuccess, onError }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (result, input) => {
      await queryClient.invalidateQueries({ queryKey: rfiKeys.all });
      onSuccess(result, input);
    },
    onError,
  });
}
