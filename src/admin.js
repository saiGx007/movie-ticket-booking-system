import './admin.css';
import { mountAuth, isAuthenticated, openAuthDialog } from './auth/auth.js';
import { apiRequest } from './api/client.js';

const $ = id => document.getElementById(id);
const dates = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});
const prices = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
let accounts = [];
let selected;
let version = 0;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function clearPanel(message) {
  version++;
  accounts = [];
  selected = null;
  $('accounts').replaceChildren();
  $('history').replaceChildren();
  $('stats').textContent = $('search').value = '';
  $('dashboard').hidden = true;
  $('signin').hidden = isAuthenticated();
  $('message').textContent = message;
}

function handleError(error) {
  if (error.status === 403) clearPanel('Admin access required. Sign out to change accounts.');
  else if (!isAuthenticated()) clearPanel('Sign in with your admin account.');
  else $('message').textContent = 'Could not load data. Please refresh.';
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
    const items = await apiRequest('/admin/accounts/' + encodeURIComponent(account.id) + '/bookings');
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
  for (const a of matches) {
    const row = element('button', '');
    row.dataset.id = a.id;
    row.append(element('strong', a.name), element('span', a.email),
      element('small', a.confirmedCount + ' confirmed · ' + a.bookingCount + ' total'));
    row.onclick = () => selectAccount(a);
    $('accounts').append(row);
  }
  if (matches.length) selectAccount(matches.find(a => a.id === selected) || matches[0]);
  else {
    version++;
    $('history').textContent = 'No matching accounts.';
  }
}

async function load() {
  if (!isAuthenticated()) return clearPanel('Sign in with your admin account.');
  const current = ++version;
  $('message').textContent = 'Loading accounts…';
  $('signin').hidden = true;
  try {
    const data = await apiRequest('/admin/accounts');
    if (current !== version) return;
    accounts = data;
    $('stats').textContent = accounts.length + ' accounts · ' +
      accounts.reduce((n, a) => n + a.confirmedCount, 0) + ' confirmed bookings';
    $('dashboard').hidden = false;
    filterAccounts();
  } catch (error) {
    if (current === version) handleError(error);
  }
}

$('signin').onclick = () => openAuthDialog('login');
$('refresh').onclick = load;
$('search').oninput = filterAccounts;
window.addEventListener('auth:authenticated', load);
window.addEventListener('auth:expired', () => clearPanel('Please sign in again.'));
window.addEventListener('pagehide', () => clearPanel(''));
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
mountAuth();
load();
