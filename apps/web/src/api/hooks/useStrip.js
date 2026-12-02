import { useQuery } from '@tanstack/react-query';
import { formatChainage } from '../../lib/chainage.js';
import { apiFetch } from '../client.js';

/** Segments of every layer of a package, in build order. */
export function useStrip(packageId) {
  return useQuery({
    queryKey: ['strip', packageId],
    queryFn: () => apiFetch(`/packages/${packageId}/strip`),
    enabled: packageId !== undefined,
  });
}

/**
 * RFIs of one layer on a stretch, newest first, drafts left out.
 * @param {number} packageId
 * @param {{ layer: string, from: number, to: number }} stretch
 */
export function useStripRfis(packageId, { layer, from, to }) {
  const query = new URLSearchParams({ layer, from: formatChainage(from), to: formatChainage(to) });
  return useQuery({
    queryKey: ['strip', packageId, 'rfis', layer, from, to],
    queryFn: async () => (await apiFetch(`/packages/${packageId}/strip/rfis?${query}`)).items,
  });
}
