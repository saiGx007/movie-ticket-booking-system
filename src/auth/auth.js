import { clearActiveHold } from '../booking/booking.js';
import './auth.css';
import { getCurrentUser, logIn, signUp } from '../api/authApi.js';
import { ApiError } from '../api/client.js';
import {
  clearSession,
  getAccessToken,
  getUser,
  restoreSession,
  setSession,
} from './session.js';
import { validateLogin, validateSignup } from './validation.js';

let root = null;
let overlay = null;
let mode = 'login';
let previousFocus = null;
let pending = false;
let mounted = false;
let bodyOverflow = '';
let sessionCheck = null;

export function isAuthenticated() {
  return Boolean(getAccessToken() && getUser());
}

export async function verifyCurrentSession() {
  const token = getAccessToken();
  if (!token) return false;
  if (sessionCheck?.token === token) return sessionCheck.promise;

  const promise = (async () => {
    const user = await getCurrentUser();
    if (getAccessToken() !== token) return false;
    setSession(token, user);
    renderAuthControl();
    return true;
  })();
  sessionCheck = { token, promise };

  try {
    return await promise;
  } finally {
    if (sessionCheck?.promise === promise) sessionCheck = null;
  }
}

export function openAuthDialog(nextMode = 'login', notice = '') {
  if (!overlay) return;
  mode = nextMode === 'signup' ? 'signup' : 'login';
  previousFocus = document.activeElement;
  renderDialog('', notice);
  overlay.hidden = false;
  bodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.getElementById('auth-email')?.focus();
}

function closeAuthDialog(cancelled = true) {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.style.overflow = bodyOverflow;
  if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
  if (cancelled) window.dispatchEvent(new Event('auth:cancelled'));
}

function setStatus(message, kind = 'info') {
  const status = root?.querySelector('.auth-status');
  if (!status) return;
  status.textContent = message;
  status.dataset.kind = kind;
  status.hidden = !message;
}

function renderAuthControl() {
  if (!root) return;
  const user = getUser();
  if (!user || !getAccessToken()) {
    if (root.querySelector('[data-auth-open]')) return;
    root.innerHTML = `
      <button class="auth-trigger" type="button" data-auth-open="login">Sign in</button>
      <span class="auth-status" role="status" aria-live="polite" hidden></span>`;
    return;
  }

  if (root.querySelector('[data-profile-toggle]')) {
    root.querySelector('.auth-profile-name').textContent = user.name;
    root.querySelector('.auth-profile-email').textContent = user.email;
    root.querySelector('.auth-avatar').textContent = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    return;
  }

  root.innerHTML = `
    <div class="auth-profile">
      <button class="auth-profile-trigger" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="auth-profile-menu" data-profile-toggle>
        <span class="auth-avatar" aria-hidden="true"></span>
        <span class="auth-profile-name"></span>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4"/></svg>
      </button>
      <div class="auth-profile-menu" id="auth-profile-menu" role="menu" hidden>
        <span class="auth-profile-email"></span>
        <a href="./bookings.html" role="menuitem">My bookings</a>
        <a href="./admin.html" role="menuitem">Admin panel</a>
        <button type="button" role="menuitem" data-auth-logout>Sign out</button>
      </div>
    </div>
    <span class="auth-status" role="status" aria-live="polite" hidden></span>`;
  root.querySelector('.auth-profile-name').textContent = user.name;
  root.querySelector('.auth-profile-email').textContent = user.email;
  root.querySelector('.auth-avatar').textContent = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function renderDialog(email = '', notice = '', noticeKind = 'info') {
  const signingUp = mode === 'signup';
  overlay.innerHTML = `
    <section class="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
      <button class="auth-close" type="button" aria-label="Close sign in dialog" data-auth-close>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>
      </button>
      <div class="auth-brand" aria-hidden="true"><span> A </span></div>
      <p class="auth-eyebrow">${signingUp ? 'A better night starts here' : 'Your next screening awaits'}</p>
      <h2 id="auth-dialog-title">${signingUp ? 'Join the audience' : 'Welcome back'}</h2>
      <p class="auth-intro">${signingUp
        ? 'Create an account to keep your booking journey close.'
        : 'Sign in to continue to your show and selected seats.'}</p>
      <p class="auth-notice" role="status" aria-live="polite" hidden></p>
      <form class="auth-form" novalidate>
        ${signingUp ? `
          <div class="auth-field">
            <label for="auth-name">Your name</label>
            <input id="auth-name" name="name" type="text" autocomplete="name" required aria-describedby="auth-name-error">
            <span class="auth-field-error" id="auth-name-error"></span>
          </div>` : ''}
        <div class="auth-field">
          <label for="auth-email">Email address</label>
          <input id="auth-email" name="email" type="email" inputmode="email" autocomplete="email" required aria-describedby="auth-email-error">
          <span class="auth-field-error" id="auth-email-error"></span>
        </div>
        <div class="auth-field">
          <label for="auth-password">Password</label>
          <div class="auth-password-control">
            <input id="auth-password" name="password" type="password" autocomplete="${signingUp ? 'new-password' : 'current-password'}" required aria-describedby="auth-password-error">
            <button type="button" class="auth-password-toggle" data-password-toggle="auth-password" aria-label="Show password" aria-pressed="false">Show</button>
          </div>
          <span class="auth-field-error" id="auth-password-error"></span>
        </div>
        ${signingUp ? `
          <div class="auth-field">
            <label for="auth-confirm-password">Confirm password</label>
            <div class="auth-password-control">
              <input id="auth-confirm-password" name="confirmPassword" type="password" autocomplete="new-password" required aria-describedby="auth-confirmPassword-error">
              <button type="button" class="auth-password-toggle" data-password-toggle="auth-confirm-password" aria-label="Show confirm password" aria-pressed="false">Show</button>
            </div>
            <span class="auth-field-error" id="auth-confirmPassword-error"></span>
          </div>` : ''}
        <p class="auth-form-error" role="alert" aria-live="assertive" hidden></p>
        <button class="auth-submit" type="submit">
          <span class="auth-submit-label">${signingUp ? 'Create account' : 'Sign in'}</span>
          <span class="auth-spinner" aria-hidden="true"></span>
        </button>
      </form>
      <p class="auth-switch">
        ${signingUp ? 'Already a member?' : 'New to the cinema?'}
        <button type="button" data-auth-mode="${signingUp ? 'login' : 'signup'}">${signingUp ? 'Sign in' : 'Create an account'}</button>
      </p>
      <p class="auth-footnote">Your password is sent securely to the sign-in service and is never saved in this browser.</p>
    </section>`;

  const emailInput = overlay.querySelector('#auth-email');
  emailInput.value = email;
  const noticeNode = overlay.querySelector('.auth-notice');
  if (notice) {
    noticeNode.textContent = notice;
    noticeNode.dataset.kind = noticeKind;
    noticeNode.hidden = false;
  }
}

function showFieldErrors(errors) {
  for (const [field, message] of Object.entries(errors)) {
    const input = overlay.querySelector(`[name="${field}"]`);
    const error = overlay.querySelector(`#auth-${field === 'confirmPassword' ? 'confirmPassword' : field}-error`);
    if (!input || !error) continue;
    input.setAttribute('aria-invalid', 'true');
    error.textContent = message;
  }
}

function clearFieldError(input) {
  const field = input.name;
  const errorId = field === 'confirmPassword' ? 'confirmPassword' : field;
  input.removeAttribute('aria-invalid');
  const error = overlay.querySelector(`#auth-${errorId}-error`);
  if (error) error.textContent = '';
  const formError = overlay.querySelector('.auth-form-error');
  formError.hidden = true;
  formError.textContent = '';
}

function setPending(isPending) {
  pending = isPending;
  const form = overlay.querySelector('.auth-form');
  const button = overlay.querySelector('.auth-submit');
  if (!form || !button) return;
  form.setAttribute('aria-busy', String(isPending));
  button.disabled = isPending;
  button.classList.toggle('is-loading', isPending);
  overlay.querySelector('.auth-submit-label').textContent = isPending
    ? (mode === 'signup' ? 'Creating account…' : 'Signing in…')
    : (mode === 'signup' ? 'Create account' : 'Sign in');
}

function authErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return 'That email and password combination was not recognised.';
    if (error.code === 'EMAIL_EXISTS') return 'An account already uses this email. Sign in instead.';
    if (error.code === 'INVALID_INPUT') return error.message || 'Check the information and try again.';
    if (error.code === 'INTERNAL_ERROR') return 'The sign-in service had a problem. Please try again.';
    return error.message;
  }
  return 'Could not reach the sign-in service. Check the backend connection or enable the development mock explicitly.';
}

async function submitForm(form) {
  if (pending) return;
  const values = Object.fromEntries(new FormData(form));
  const credentials = {
    name: String(values.name || ''),
    email: String(values.email || ''),
    password: String(values.password || ''),
    confirmPassword: String(values.confirmPassword || ''),
  };
  const errors = mode === 'signup' ? validateSignup(credentials) : validateLogin(credentials);
  showFieldErrors(errors);
  if (Object.keys(errors).length) {
    overlay.querySelector(`[name="${Object.keys(errors)[0]}"]`)?.focus();
    return;
  }

  const formError = overlay.querySelector('.auth-form-error');
  formError.hidden = true;
  formError.textContent = '';
  setPending(true);
  try {
    if (mode === 'signup') {
      const user = await signUp({
        name: credentials.name.trim(),
        email: credentials.email.trim(),
        password: credentials.password,
      });
      mode = 'login';
      renderDialog(user.email, 'Your account is ready. Sign in to continue.');
      overlay.querySelector('#auth-email').focus();
      return;
    }

    const result = await logIn({
      email: credentials.email.trim(),
      password: credentials.password,
    });
    setSession(result.accessToken, result.user);
    renderAuthControl();
    setStatus(`Signed in as ${result.user.name}. Your current show and seat selection are unchanged.`, 'success');
    closeAuthDialog(false);
    window.dispatchEvent(new CustomEvent('auth:authenticated', { detail: { user: result.user } }));
  } catch (error) {
    if (error instanceof ApiError && error.code === 'EMAIL_EXISTS') {
      showFieldErrors({ email: authErrorMessage(error) });
      overlay.querySelector('#auth-email')?.focus();
    } else {
      formError.textContent = authErrorMessage(error);
      formError.hidden = false;
    }
  } finally {
    setPending(false);
  }
}

function toggleProfileMenu(open) {
  const button = root?.querySelector('[data-profile-toggle]');
  const menu = root?.querySelector('.auth-profile-menu');
  if (!button || !menu) return;
  const shouldOpen = open ?? menu.hidden;
  menu.hidden = !shouldOpen;
  button.setAttribute('aria-expanded', String(shouldOpen));
}

function onDialogClick(event) {
  const closeButton = event.target.closest('[data-auth-close]');
  if (closeButton || event.target === overlay) {
    closeAuthDialog();
    return;
  }

  const modeButton = event.target.closest('[data-auth-mode]');
  if (modeButton) {
    const email = overlay.querySelector('#auth-email')?.value || '';
    mode = modeButton.dataset.authMode;
    renderDialog(email);
    overlay.querySelector('#auth-email').focus();
    return;
  }

  const toggleButton = event.target.closest('[data-password-toggle]');
  if (toggleButton) {
    const input = overlay.querySelector(`#${toggleButton.dataset.passwordToggle}`);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    toggleButton.textContent = visible ? 'Hide' : 'Show';
    toggleButton.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} ${input.labels[0].textContent.toLowerCase()}`);
    toggleButton.setAttribute('aria-pressed', String(visible));
  }
}

function onKeydown(event) {
  if (!overlay || overlay.hidden) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeAuthDialog();
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = [...overlay.querySelectorAll('button:not([disabled]), input:not([disabled])')]
    .filter(element => !element.hidden);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

async function refreshCurrentUser() {
  const token = getAccessToken();
  if (!token) return;
  try {
    await verifyCurrentSession();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    const message = error instanceof Error ? error.message : 'Could not verify the current session.';
    setStatus(`Could not verify your session: ${message}`, 'error');
    console.error('Authentication session check failed.', error);
  }
}

export function mountAuth() {
  if (mounted) return;
  root = document.getElementById('auth-root');
  if (!root) return;
  mounted = true;
  root.classList.add('auth-mount', `auth-mount--${root.dataset.placement || 'topbar'}`);
  root.innerHTML = '<span class="auth-status" role="status" aria-live="polite" hidden></span>';

  overlay = document.createElement('div');
  overlay.className = 'auth-overlay';
  overlay.hidden = true;
  renderDialog();
  document.body.append(overlay);

  root.addEventListener('click', event => {
    if (event.target.closest('[data-auth-open]')) {
      openAuthDialog('login');
    } else if (event.target.closest('[data-profile-toggle]')) {
      toggleProfileMenu();
    } else if (event.target.closest('[data-auth-logout]')) {
      clearSession();
      clearActiveHold();
      if (document.querySelector('#booking-list, #checkout-layout, #ticket-form, #dashboard')) {
        window.location.replace('./movies.html');
        return;
      }
      renderAuthControl();
      setStatus('You have signed out.', 'success');
    }
  });
  document.addEventListener('click', event => {
    if (!root.contains(event.target)) toggleProfileMenu(false);
  });
  overlay.addEventListener('click', onDialogClick);
  overlay.addEventListener('input', event => {
    if (event.target.matches('input[name]')) clearFieldError(event.target);
  });
  overlay.addEventListener('submit', event => {
    if (!event.target.matches('.auth-form')) return;
    event.preventDefault();
    submitForm(event.target);
  });
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('auth:expired', () => {
    renderAuthControl();
    openAuthDialog('login', 'Your session expired. Sign in again; your show and seat selection are still here.', 'error');
  });

  restoreSession();
  renderAuthControl();
  refreshCurrentUser();
}
