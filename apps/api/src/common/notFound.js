import { notFound as notFoundError } from './errors.js';

/** Catch-all middleware for requests that matched no route. */
export function notFound() {
  throw notFoundError('NOT_FOUND', 'Route not found');
}
