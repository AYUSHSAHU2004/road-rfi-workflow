import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

/** Idle stretches and RFIs waiting for inspection of a package, with the thresholds used. */
export function useStuck(packageId) {
  return useQuery({
    queryKey: ['stuck', packageId],
    queryFn: () => apiFetch(`/packages/${packageId}/stuck`),
    enabled: packageId !== undefined,
  });
}
