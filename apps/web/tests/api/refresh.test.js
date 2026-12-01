import { apiFetch, refreshAccessToken } from '../../src/api/client.js';
import { onSessionEnd } from '../../src/api/session.js';
import { tokenStore } from '../../src/api/tokenStore.js';
import { apiError, jsonResponse } from '../helpers/renderApp.jsx';

let handleEnd;
let stopListening;

/** Answers fetch with the given functions, one after the other. */
function answerWith(...answers) {
  answers.forEach((answer) => fetch.mockImplementationOnce(async () => answer()));
}

const expired = () => apiError(401, 'TOKEN_EXPIRED');
const newToken = () => jsonResponse(200, { accessToken: 'new' });
const urls = () => fetch.mock.calls.map(([url]) => url.replace('/api/v1', ''));
const authorizationOf = (call) => fetch.mock.calls[call][1].headers.Authorization;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  tokenStore.set('old');
  handleEnd = vi.fn();
  stopListening = onSessionEnd(handleEnd);
});

afterEach(() => {
  stopListening();
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe('an expired token', () => {
  test('is renewed and the request repeated, unnoticed', async () => {
    answerWith(expired, newToken, () => jsonResponse(200, { id: 1 }));

    await expect(apiFetch('/rfis/1', { method: 'PUT', body: { a: 1 } })).resolves.toEqual({
      id: 1,
    });

    expect(urls()).toEqual(['/rfis/1', '/auth/refresh', '/rfis/1']);
    expect([authorizationOf(0), authorizationOf(2)]).toEqual(['Bearer old', 'Bearer new']);
    expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'PUT', body: '{"a":1}' });
    expect(handleEnd).not.toHaveBeenCalled();
  });

  test('is renewed only once per request', async () => {
    answerWith(expired, newToken, expired);
    await expect(apiFetch('/rfis')).rejects.toMatchObject({ code: 'TOKEN_EXPIRED' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test('is renewed once for requests at the same time', async () => {
    const seen = {};
    fetch.mockImplementation(async (url) => {
      if (url.endsWith('/auth/refresh')) return newToken();
      seen[url] = (seen[url] ?? 0) + 1;
      return seen[url] === 1 ? expired() : jsonResponse(200, { url });
    });
    const results = await Promise.all(['/a', '/b', '/c'].map((path) => apiFetch(path)));
    expect(results).toHaveLength(3);
    expect(urls().filter((url) => url === '/auth/refresh')).toHaveLength(1);
  });

  test('that cannot be renewed ends the session', async () => {
    answerWith(expired, () => apiError(401, 'INVALID_REFRESH'));
    await expect(apiFetch('/rfis')).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(handleEnd).toHaveBeenCalledExactlyOnceWith('Session expired. Please log in again.');
  });

  test('keeps the session when the server cannot be reached for the renewal', async () => {
    answerWith(expired, () => Promise.reject(new TypeError('Failed')));
    await expect(apiFetch('/rfis')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(handleEnd).not.toHaveBeenCalled();
    expect(tokenStore.get()).toBe('old');
  });

  test('passes on the error of the repeated request', async () => {
    answerWith(expired, newToken, () => apiError(409, 'STALE_RFI', 'Already approved'));
    await expect(apiFetch('/rfis/1')).rejects.toMatchObject({ code: 'STALE_RFI' });
  });
});

describe('other errors', () => {
  test.each(['UNAUTHENTICATED', 'ACCOUNT_DISABLED'])('%s ends the session', async (code) => {
    answerWith(() => apiError(401, code, 'The reason'));
    await expect(apiFetch('/rfis')).rejects.toMatchObject({ code });
    expect(handleEnd).toHaveBeenCalledExactlyOnceWith('The reason');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('a refused login does not end a session, because there is none', async () => {
    tokenStore.clear();
    answerWith(() => apiError(401, 'ACCOUNT_DISABLED'));
    await expect(apiFetch('/auth/login', { method: 'POST' })).rejects.toBeDefined();
    expect(handleEnd).not.toHaveBeenCalled();
  });

  test.each([
    [403, 'FORBIDDEN_ROLE'],
    [409, 'STALE_RFI'],
    [500, 'INTERNAL_ERROR'],
  ])('%i %s is neither renewed nor the end', async (status, code) => {
    answerWith(() => apiError(status, code));
    await expect(apiFetch('/rfis')).rejects.toMatchObject({ status, code });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(handleEnd).not.toHaveBeenCalled();
  });
});

test('refreshAccessToken can be used again after a failure', async () => {
  answerWith(() => apiError(401, 'INVALID_REFRESH'), newToken);
  await expect(refreshAccessToken()).rejects.toMatchObject({ status: 401 });
  await refreshAccessToken();
  expect(tokenStore.get()).toBe('new');
});
