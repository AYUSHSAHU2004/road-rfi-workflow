import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

/** Planned km of a package in one month, by layer. */
export function usePlanMonth(packageId, month) {
  return useQuery({
    queryKey: ['plans', packageId, month],
    queryFn: async () => (await apiFetch(`/plans?packageId=${packageId}&month=${month}`)).items,
    enabled: packageId !== undefined && Boolean(month),
  });
}

/**
 * Saves a plan, from a CSV file or from rows; all or nothing. Afterwards the plan and the
 * comparisons with it load again.
 * @returns {import('@tanstack/react-query').UseMutationResult<
 *   { inserted: number, updated: number, unchanged: number }, Error, File | object[]>}
 */
export function useUploadPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileOrRows) => {
      if (Array.isArray(fileOrRows)) {
        return apiFetch('/plans/upload', { method: 'POST', body: { rows: fileOrRows } });
      }
      const body = new FormData();
      body.append('file', fileOrRows);
      return apiFetch('/plans/upload', { method: 'POST', body });
    },
    onSuccess: () =>
      Promise.all(
        ['plans', 'plannedVsActual'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

/** Tells what a save did, for example "2 inserted, 1 updated, 3 unchanged". */
export const describeSave = ({ inserted, updated, unchanged }) =>
  `${inserted} inserted, ${updated} updated, ${unchanged} unchanged`;
