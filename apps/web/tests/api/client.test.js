import { ApiError, apiFetch } from '../../src/api/client.js';
import { tokenStore } from '../../src/api/tokenStore.js';

/** Makes fetch answer with the given status and body text. */
function mockResponse(status, text) {
  fetch.mockResolvedValue(new Response(text, { status }));
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe('apiFetch requests', () => {
  test('prefixes the path, sends credentials and returns the parsed body', async () => {
    mockResponse(200, '{"status":"ok"}');

    await expect(apiFetch('/health')).resolves.toEqual({ status: 'ok' });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/v1/health');
    expect(options).toMatchObject({ method: 'GET', credentials: 'include', body: undefined });
    expect(options.headers).toEqual({ Accept: 'application/json' });
  });

  test('sends the body as JSON, the token and the caller headers', async () => {
    tokenStore.set('abc');
    mockResponse(201, '{"id":1}');

    await apiFetch('/rfis', { method: 'POST', body: { a: 1 }, headers: { 'X-Test': 'yes' } });

    const [, options] = fetch.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(options.body).toBe('{"a":1}');
    expect(options.headers).toEqual({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer abc',
      'X-Test': 'yes',
    });
  });

  test('sends no token after it is cleared', async () => {
    tokenStore.set('abc');
    tokenStore.clear();
    mockResponse(200, '{}');

    await apiFetch('/health');

    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  test('returns null for an empty response', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiFetch('/auth/logout', { method: 'POST' })).resolves.toBeNull();
  });
});

describe('apiFetch errors', () => {
  test('throws ApiError with code, message and details for a 409 JSON error', async () => {
    const body = { code: 'STALE_RFI', message: 'Already changed', details: { version: 3 } };
    mockResponse(409, JSON.stringify(body));

    const error = await apiFetch('/rfis/1').catch((err) => err);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, ...body });
  });

  test('throws NETWORK_ERROR when the server cannot be reached', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await apiFetch('/health').catch((err) => err);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR', details: {} });
  });

  test.each([
    ['an error with an empty body', 500, ''],
    ['an error that is not JSON', 502, '<h1>Bad gateway</h1>'],
    ['a success that is not JSON', 200, '<!doctype html>'],
  ])('throws UNEXPECTED_RESPONSE for %s', async (_name, status, text) => {
    mockResponse(status, text);
    await expect(apiFetch('/health')).rejects.toMatchObject({
      status,
      code: 'UNEXPECTED_RESPONSE',
      details: {},
    });
  });
});

describe('apiFetch with files', () => {
  test('sends form data as it is, so that the browser sets its type', async () => {
    mockResponse(201, '{"items":[]}');
    const body = new FormData();
    await apiFetch('/rfis/1/attachments', { method: 'POST', body });

    const [, options] = fetch.mock.calls[0];
    expect(options.body).toBe(body);
    expect(options.headers).not.toHaveProperty('Content-Type');
  });

  test('returns content as a Blob when asked to', async () => {
    mockResponse(200, 'content');
    const blob = await apiFetch('/attachments/1/download', { asBlob: true });
    expect(blob.size).toBe('content'.length);
  });

  test('an error is still an ApiError', async () => {
    mockResponse(404, '{"code":"ATTACHMENT_NOT_FOUND","message":"No file","details":{}}');
    const download = apiFetch('/attachments/1/download', { asBlob: true });
    await expect(download).rejects.toMatchObject({ status: 404, code: 'ATTACHMENT_NOT_FOUND' });
  });
});
