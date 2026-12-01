import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../client.js';

export const PACKAGES_KEY = ['packages'];

/** The packages the user can see, with bounds and contractor. */
export function usePackages() {
  return useQuery({
    queryKey: PACKAGES_KEY,
    queryFn: async () => (await apiFetch('/packages')).items,
  });
}
