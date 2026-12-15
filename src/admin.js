import './admin.css';
import { apiRequest } from './api/client.js';

const $ = id => document.getElementById(id);
const TOKEN_KEY = 'spotlight-admin-access-token';
const dates = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});
const prices = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
let accounts = [];
let selected;
let version = 0;
let signingIn = false;

function readToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch (error) {
    console.warn('Could not restore the administrator session.', error);
    return null;
  }
}

let adminToken = readToken();

function saveToken(token) {
  adminToken = token;
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    console.warn('Could not persist the administrator session.', error);
  }
}

function adminRequest(path) {
  return apiRequest(path, { accessToken: adminToken });
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function showLogin(message = '') {
  version++;
  accounts = [];
  selected = null;
  $('accounts').replaceChildren();
  $('history').replaceChildren();
  $('stats').textContent = $('search').value = '';
  $('dashboard').hidden = true;
  $('login-panel').hidden = false;
  $('login-status').textContent = message;
}

function handleError(error) {
  if (error.status === 401 || error.status === 403) {
    saveToken(null);
    showLogin('Sign in with the administrator credentials to continue.');
  } else {
    $('message').textContent = 'Could not load data. Please refresh.';
  }
}

async function selectAccount(account) {
  const current = ++version;
  selected = account.id;
  for (const row of $('accounts').children) {
    row.setAttribute('aria-pressed', String(row.dataset.id === account.id));
  }
  $('message').textContent = '';
  const panel = $('history');
  panel.replaceChildren(element('h2', account.name), element('p', account.email),
    element('small', account.role + ' · Joined ' + dates.format(new Date(account.createdAt))),
    element('h3', 'Booking history'));
  const loading = element('p', 'Loading bookings…');
  panel.append(loading);
  try {
    const items = await adminRequest('/admin/accounts/' + encodeURIComponent(account.id) + '/bookings');
    if (version !== current) return;
    loading.remove();
    if (!items.length) panel.append(element('p', 'No bookings yet.'));
    for (const item of items) {
      const ticket = element('article', '');
      const badge = element('small', item.status);
      badge.className = item.status;
      ticket.append(badge, element('h3', item.title),
        element('p', item.theatre + ' · ' + item.screen),
        element('p', dates.format(new Date(item.startsAt)) + ' IST'),
        element('strong', 'Seats ' + item.seatIds.join(', ') + ' · ' + prices.format(item.totalPaise / 100)),
        element('p', 'Refund ' + item.refundStatus + ' · Email ' + item.emailStatus),
        element('code', item.bookingId));
      panel.append(ticket);
    }
  } catch (error) {
    if (current === version) {
      loading.remove();
      handleError(error);
    }
  }
}

function filterAccounts() {
  const query = $('search').value.trim().toLowerCase();
  const matches = accounts.filter(a => (a.name + ' ' + a.email).toLowerCase().includes(query));
  $('accounts').replaceChildren();
  for (const account of matches) {
    const row = element('button', '');
    row.dataset.id = account.id;
    row.append(element('strong', account.name), element('span', account.email),
      element('small', account.confirmedCount + ' confirmed · ' + account.bookingCount + ' total'));
    row.onclick = () => selectAccount(account);
    $('accounts').append(row);
  }
  if (matches.length) selectAccount(matches.find(account => account.id === selected) || matches[0]);
  else {
    version++;
    $('history').textContent = 'No matching accounts.';
  }
}

async function load() {
  if (!adminToken) return showLogin();
  const current = ++version;
  $('login-panel').hidden = true;
  $('dashboard').hidden = false;
  $('message').textContent = 'Loading accounts…';
  try {
    const data = await adminRequest('/admin/accounts');
    if (current !== version) return;
    accounts = data;
    $('stats').textContent = accounts.length + ' accounts · ' +
      accounts.reduce((count, account) => count + account.confirmedCount, 0) + ' confirmed bookings';
    $('message').textContent = '';
    filterAccounts();
  } catch (error) {
    if (current === version) handleError(error);
  }
}

$('admin-login').addEventListener('submit', async event => {
  event.preventDefault();
  if (signingIn) return;
  signingIn = true;
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  $('login-status').textContent = 'Signing in…';
  const formData = new FormData(form);
  try {
    const result = await apiRequest('/admin/login', {
      method: 'POST',
      body: {
        email: String(formData.get('email') || '').trim(),
        password: String(formData.get('password') || ''),
      },
      authenticated: false,
    });
    if (typeof result?.accessToken !== 'string' || !result.accessToken) {
      throw new Error('The sign-in service returned an invalid response.');
    }
    saveToken(result.accessToken);
    form.reset();
    $('login-status').textContent = '';
    await load();
  } catch (error) {
    $('login-status').textContent = error.status === 401
      ? 'Incorrect email or password.'
      : 'Could not sign in. Check the backend connection and try again.';
  } finally {
    signingIn = false;
    submit.disabled = false;
  }
});

$('signout').addEventListener('click', () => {
  saveToken(null);
  $('admin-login').reset();
  showLogin('You have signed out.');
});
$('refresh').addEventListener('click', load);
$('search').addEventListener('input', filterAccounts);
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
load();
