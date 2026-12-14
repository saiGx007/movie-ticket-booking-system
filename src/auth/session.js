const SESSION_KEY = 'movie-ticket-auth';

let session = null;
let hydrated = false;

function isValidSession(value) {
  return value
    && typeof value.accessToken === 'string'
    && value.accessToken.length > 0
    && value.user
    && typeof value.user.id === 'string'
    && typeof value.user.name === 'string'
    && typeof value.user.email === 'string';
}

export function restoreSession() {
  if (hydrated) return session;
  hydrated = true;

  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) return null;

    const parsed = JSON.parse(saved);
    if (!isValidSession(parsed)) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    session = parsed;
  } catch (error) {
    console.warn('Could not restore the browser session; continuing signed out.', error);
    session = null;
  }

  return session;
}

export function getAccessToken() {
  return (session || restoreSession())?.accessToken || null;
}

export function getUser() {
  return (session || restoreSession())?.user || null;
}

export function setSession(accessToken, user) {
  const next = { accessToken, user };
  if (!isValidSession(next)) {
    throw new TypeError('The authentication response did not contain a valid token and user.');
  }

  session = next;
  hydrated = true;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn('Could not persist the session across page navigation; it remains in memory.', error);
  }
}

export function clearSession() {
  session = null;
  hydrated = true;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (error) {
    console.warn('Could not remove the persisted session from this browser.', error);
  }
}
