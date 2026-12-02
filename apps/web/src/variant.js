import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api/client.js';

/** Cache key of the variant switches; the admin page reloads it after a change. */
export const VARIANTS_KEY = ['variants'];

/**
 * The variants of this build and their switches, from GET /variants: B (revoked approval) and
 * D (minimum length). The API decides what each allows; screens only use this to explain.
 * @returns {{ variants: object[], isEnabled: (code: string) => boolean, isLoading: boolean }}
 */
export function useVariants() {
  const { data, isPending } = useQuery({
    queryKey: VARIANTS_KEY,
    queryFn: async () => (await apiFetch('/variants')).items,
  });
  const variants = data ?? [];
  return {
    variants,
    isEnabled: (code) => variants.some((variant) => variant.code === code && variant.enabled),
    isLoading: isPending,
  };
}
