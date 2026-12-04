import { decisionHeaders, newIdempotencyKey } from '../../src/lib/idempotencyKey.js';

const API_KEY_PATTERN = /^[\w-]{8,100}$/;

afterEach(() => vi.unstubAllGlobals());

test('a new key per call, in the format the API accepts', () => {
  const keys = new Set(Array.from({ length: 50 }, newIdempotencyKey));
  expect(keys.size).toBe(50);
  keys.forEach((key) => expect(key).toMatch(API_KEY_PATTERN));
});

test('without randomUUID (plain http on another address) the key is 32 random hex digits', () => {
  vi.stubGlobal('crypto', {
    getRandomValues: (bytes) => bytes.map((_, i) => i * 17),
  });
  expect(newIdempotencyKey()).toBe('00112233445566778899aabbccddeeff');
});

test('decision headers carry a fresh key each time', () => {
  const first = decisionHeaders()['Idempotency-Key'];
  const second = decisionHeaders()['Idempotency-Key'];
  expect(first).toMatch(API_KEY_PATTERN);
  expect(second).not.toBe(first);
});
