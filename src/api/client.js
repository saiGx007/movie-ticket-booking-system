import { clearSession, getAccessToken } from '../auth/session.js';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, { method = 'GET', body, authenticated = true } = {}) {
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  const token = authenticated ? getAccessToken() : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch (error) {
      if (response.ok) {
        throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned invalid JSON.');
      }
    }
  }

  if (!response.ok) {
    const code = typeof payload?.code === 'string' ? payload.code : 'HTTP_ERROR';
    const message = typeof payload?.message === 'string'
      ? payload.message
      : `The request failed with status ${response.status}.`;

    if (response.status === 401 && code === 'TOKEN_EXPIRED') {
      clearSession();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }

    throw new ApiError(response.status, code, message);
  }

  return payload;
}
