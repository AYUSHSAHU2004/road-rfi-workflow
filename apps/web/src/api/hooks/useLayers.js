import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

export const LAYERS_KEY = ['layers'];

/** The road layers from the bottom up. */
export function useLayers() {
  return useQuery({
    queryKey: LAYERS_KEY,
    queryFn: async () => (await apiFetch('/layers')).items,
  });
}
