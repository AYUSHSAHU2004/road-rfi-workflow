import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

/** Query text of an IST day; none means today. */
const asOnQuery = (asOn) => (asOn ? `?asOn=${asOn}` : '');

/**
 * Km done per layer of a package as on a day.
 * @param {number | undefined} packageId
 * @param {string | null} asOn "YYYY-MM-DD", null for today
 */
export function useProgress(packageId, asOn) {
  return useQuery({
    queryKey: ['progress', packageId, asOn],
    queryFn: () => apiFetch(`/packages/${packageId}/progress${asOnQuery(asOn)}`),
    enabled: packageId !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Plan and actual per layer and month, compared with the plan as on a day. */
export function usePlannedVsActual(packageId, asOn) {
  return useQuery({
    queryKey: ['plannedVsActual', packageId, asOn],
    queryFn: () => apiFetch(`/packages/${packageId}/planned-vs-actual${asOnQuery(asOn)}`),
    enabled: packageId !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Open, overdue, rejected and recently approved RFIs of a package, right now. */
export function useSummary(packageId) {
  return useQuery({
    queryKey: ['summary', packageId],
    queryFn: () => apiFetch(`/packages/${packageId}/summary`),
    enabled: packageId !== undefined,
  });
}
