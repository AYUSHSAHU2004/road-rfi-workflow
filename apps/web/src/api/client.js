import { tokenStore } from './tokenStore.js';

const API_BASE = '/api/v1';

/** A failed API call. `status` is 0 when the server was never reached. */
export class ApiError extends Error {
  constructor({ status, code, message, details = {} }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Builds the request headers; headers given by the caller win. */
function buildHeaders(headers, hasBody) {
  const token = tokenStore.get();
  return {
    Accept: 'application/json',
    ...(hasBody && { 'Content-Type': 'application/json' }),
    ...(token && { Authorization: `Bearer ${token}` }),
    ...headers,
  };
}

/** Sends the request and reads the whole response as text. */
async function send(url, options) {
  try {
    const response = await fetch(url, options);
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  }
}

/** Parses a JSON body. Returns null for an empty body and undefined for one that is not JSON. */
function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Turns an error response into an ApiError, also when a proxy answered instead of the API. */
function toApiError(status, payload) {
  return new ApiError({
    status,
    code: payload?.code ?? 'UNEXPECTED_RESPONSE',
    message: payload?.message ?? `The server sent an unexpected response (HTTP ${status}).`,
    details: payload?.details,
  });
}

/**
 * Calls the API with JSON in and out.
 * @param {string} path path below /api/v1, for example "/health"
 * @param {{ method?: string, body?: unknown, headers?: Record<string, string> }} [options]
 * @returns {Promise<any>} the parsed body, or null when the response is empty
 * @throws {ApiError}
 */
export async function apiFetch(path, { method = 'GET', body, headers } = {}) {
  const hasBody = body !== undefined;
  const { ok, status, text } = await send(`${API_BASE}${path}`, {
    method,
    headers: buildHeaders(headers, hasBody),
    body: hasBody ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });

  const payload = parseJson(text);
  if (!ok || payload === undefined) throw toApiError(status, payload);
  return payload;
}
