import { endSession } from './session.js';
import { tokenStore } from './tokenStore.js';

const API_BASE = '/api/v1';
const EXPIRED_MESSAGE = 'Session expired. Please log in again.';

/** Answers that mean the token is of no use any more, also not after a refresh. */
const SESSION_OVER_CODES = ['UNAUTHENTICATED', 'ACCOUNT_DISABLED'];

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

/** Sends one request, without any session handling. */
async function request(path, { method = 'GET', body, headers } = {}) {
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

let pendingRefresh = null;

/** Asks for a new access token with the refresh cookie. */
async function fetchAccessToken() {
  const { accessToken } = await request('/auth/refresh', { method: 'POST' });
  tokenStore.set(accessToken);
}

/**
 * Gets a new access token. Callers at the same time share one request.
 * @returns {Promise<void>}
 * @throws {ApiError} with status 401 when there is no valid refresh cookie
 */
export function refreshAccessToken() {
  pendingRefresh ??= fetchAccessToken().finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

/** Repeats a request once with a new token; ends the session when there is none. */
async function retryWithNewToken(path, options) {
  try {
    await refreshAccessToken();
  } catch (err) {
    if (err.status === 401) endSession(EXPIRED_MESSAGE);
    throw err;
  }
  return request(path, options);
}

/**
 * Calls the API with JSON in and out. An expired token is renewed once, without the caller
 * noticing.
 * @param {string} path path below /api/v1, for example "/health"
 * @param {{ method?: string, body?: unknown, headers?: Record<string, string> }} [options]
 * @returns {Promise<any>} the parsed body, or null when the response is empty
 * @throws {ApiError}
 */
export async function apiFetch(path, options) {
  try {
    return await request(path, options);
  } catch (err) {
    if (err.code === 'TOKEN_EXPIRED') return retryWithNewToken(path, options);
    const isSessionOver = SESSION_OVER_CODES.includes(err.code) && tokenStore.get() !== null;
    if (isSessionOver) endSession(err.message);
    throw err;
  }
}
