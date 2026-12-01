import { QueryClient } from '@tanstack/react-query';

const STALE_TIME_MS = 30_000;
const MAX_RETRIES = 1;

/** Retries once, but never a 4xx: the same request would fail the same way. */
export function shouldRetry(failureCount, error) {
  const isClientError = error.status >= 400 && error.status < 500;
  return !isClientError && failureCount < MAX_RETRIES;
}

/** Creates the query client with the app's defaults. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: STALE_TIME_MS, retry: shouldRetry } },
  });
}
