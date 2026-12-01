import { shouldRetry } from '../../src/api/queryClient.js';

test.each([
  [0, 503, true],
  [1, 503, false],
  [0, 0, true],
  [0, 400, false],
  [0, 409, false],
  [0, 499, false],
])('after %i retries with status %i: retry is %s', (failureCount, status, expected) => {
  expect(shouldRetry(failureCount, { status })).toBe(expected);
});
