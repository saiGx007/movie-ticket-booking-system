import { clearSession, getAccessToken } from '../auth/session.js';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.seatIds = Array.isArray(details.seatIds) ? details.seatIds : [];
  }
}

function requestHeaders({ body, authenticated, accept, accessToken }) {
  const headers = new Headers({ Accept: accept });
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  const token = authenticated ? (accessToken || getAccessToken()) : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

async function sendRequest(path, {
  method = 'GET', body, authenticated = true, accept = 'application/json', accessToken,
} = {}) {
  const response = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`, {
    method,
    headers: requestHeaders({ body, authenticated, accept, accessToken }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const responseText = await response.text();
    let payload = null;
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        payload = null;
      }
    }

    const code = typeof payload?.code === 'string' ? payload.code : 'HTTP_ERROR';
    const message = typeof payload?.message === 'string'
      ? payload.message
      : `The request failed with status ${response.status}.`;

    if (response.status === 401 && authenticated && !accessToken) {
      clearSession();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }

    throw new ApiError(response.status, code, message, payload || {});
  }

  return response;
}

export async function apiRequest(path, options = {}) {
  const response = await sendRequest(path, options);
  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned invalid JSON.');
    }
  }

  return payload;
}

export async function apiBinaryRequest(path, { expectedContentType, ...options } = {}) {
  if (!expectedContentType) {
    throw new TypeError('An expected binary response content type is required.');
  }

  const response = await sendRequest(path, { ...options, accept: expectedContentType + ', application/json' });
  const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== expectedContentType.toLowerCase()) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', `The server did not return ${expectedContentType}.`);
  }

  const blob = await response.blob();
  if (!blob.size) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned an empty file.');
  }
  return { blob, headers: response.headers };
}
