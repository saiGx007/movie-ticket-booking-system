'use strict';

const el = id => document.getElementById(id);
const amount = paise => (paise / 100).toLocaleString('en-IN', {style:'currency', currency:'INR'});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let token, show, seatIds, order, timer, busy = false;
let bookingId = new URLSearchParams(location.search).get('bookingId');
const bookingPath = () => '/bookings/' + encodeURIComponent(bookingId);

function view(id) {
  for (const panel of document.querySelectorAll('article > div')) panel.hidden = panel.id !== id;
}

async function api(path, body, binary = false, method = body ? "POST" : "GET") {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api' + path, {
    method, headers, body: JSON.stringify(body), cache:'no-store'
  });
  if (!response.ok) {
    const error = await response.json();
    if (response.status === 401) {
      token = null;
      view('signin');
    }
    if (response.status === 410) showClosed('Seat hold expired');
    throw new Error(error.message);
  }
  return binary ? response.blob() : response.json();
}

function action(id, handler) {
  const form = el(id).tagName === 'FORM';
  el(id).addEventListener(form ? 'submit' : 'click', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const button = form ? event.submitter : el(id);
    button.disabled = true;
    el('notice').textContent = '';
    try {
      await handler();
    } catch (error) {
      if (!el('progress').hidden) view('payment');
      el('notice').textContent = error.message;
    } finally {
      busy = false;
      button.disabled = false;
    }
  });
}

function summary(b) {
  el('movie').textContent = b.title;
  el('venue').textContent = b.theatre + ' / ' + b.screen + '\n' +
    new Date(b.startsAt).toLocaleString('en-IN', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}) + ' IST';
  el('seats').textContent = b.seatIds.join(', ');
  el('total').textContent = amount(b.totalPaise);
}

async function preview() {
  const tomorrow = new Date(Date.now() + 86400000);
  const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kolkata'}).format(tomorrow);
  // A fresh development database may still be populating its first schedule.
  const path = '/shows?movieId=M1&cityId=C1&date=' + date;
  let shows = await api(path);
  for (let i = 0; !shows.length && i < 8; i++) {
    el('venue').textContent = 'Loading showtimes...';
    await wait(1000);
    shows = await api(path);
  }
  for (const item of shows) {
    const map = await api('/shows/' + encodeURIComponent(item.showId) + '/seats');
    const pair = map.seats.filter(s => ['F9','F10'].includes(s.seatId) && s.status === 'AVAILABLE');
    if (pair.length !== 2) continue;
    show = item.showId;
    seatIds = pair.map(s => s.seatId);
    const subtotal = pair.reduce((sum, s) => sum + s.pricePaise, 0);
    const fee = Math.round(subtotal * .06 / 100);
    summary({...map, seatIds, totalPaise: subtotal + 100 * (fee + Math.round(fee * .18))});
    view('review');
    return;
  }
  showClosed('No demo pairs available');
}

async function checkout() {
  const b = await api(bookingPath());
  summary(b);
  if (b.status === 'CONFIRMED') return confirmed();
  if (b.status !== 'HELD') return showClosed('Booking ' + b.status.toLowerCase());
  order = await api('/payments/order', {bookingId});
  if (order.keyId !== 'demo_only') throw new Error('Only demo orders are supported.');
  el('total').textContent = amount(order.amountPaise);
  el('pay').textContent = 'Simulate payment \u00b7 ' + amount(order.amountPaise);
  view('payment');
}

action('login', async () => {
  const credentials = {email:el('email').value, password:el('password').value};
  el('password').value = '';
  token = (await api('/auth/login', credentials)).accessToken;
  await (bookingId ? checkout() : preview());
});

action('hold', async () => {
  if (!bookingId) {
    const hold = await api('/bookings/hold', {showId:show, seatIds});
    bookingId = hold.bookingId;
    history.replaceState(null, '', '?bookingId=' + encodeURIComponent(bookingId));
    const tick = () => {
      const left = Math.max(0, Math.ceil((Date.parse(hold.expiresAt) - Date.now()) / 1000));
      el('clock').textContent = left ? 'Seat hold \u00b7 ' + Math.floor(left / 60) + ':' +
        String(left % 60).padStart(2, '0') : 'Hold time elapsed';
    };
    tick();
    timer = setInterval(tick, 1000);
  }
  await checkout();
});

function instrument() {
  const method = document.querySelector('[name=method]:checked').value;
  const upi = method === 'demo_upi';
  el('instrument').classList.toggle('card', !upi);
  el('kind').textContent = upi ? 'DEMO UPI' : method === 'demo_debit' ? 'DEMO DEBIT' : 'DEMO CREDIT';
  el('number').textContent = upi ? 'cinema@demo.invalid' :
    method === 'demo_debit' ? '\u2022\u2022\u2022\u2022  \u2022\u2022\u2022\u2022  \u2022\u2022\u2022\u2022  0420' : '\u2022\u2022\u2022\u2022  \u2022\u2022\u2022\u2022  \u2022\u2022\u2022\u2022  0917';
  el('holder').textContent = upi ? 'Fictional UPI account' : 'A. Moviegoer   /   Fictional card';
  return method;
}
el('methods').addEventListener('change', instrument);
instrument();

action('pay', async () => {
  const body = {bookingId, orderId:order.orderId, paymentId:instrument(), signature:el('outcome').value};
  view('progress');
  await wait(1100);
  const result = await api('/payments/verify', body);
  if (result.status !== 'CONFIRMED') throw new Error('Booking confirmation unavailable.');
  await confirmed(result.paymentId);
});

function stopClock() {
  clearInterval(timer);
  el('clock').textContent = '';
}

async function confirmed(id) {
  stopClock();
  view('success');
  el('transaction').textContent = id ? 'Demo transaction ' + id : 'Booking ' + bookingId;
  el('ticket').src = URL.createObjectURL(await api(bookingPath() + '/qr', undefined, true));
}

action('download', async () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await api(bookingPath() + '/pdf', undefined, true));
  link.download = 'demo-ticket.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
});

function showClosed(message) {
  stopClock();
  el('state').textContent = message;
  view('closed');
}

action('cancel', async () => {
  if (!confirm('Cancel this booking and release the seats?')) return;
  let result = await api(bookingPath() + '/cancel', undefined, false, 'POST');
  showClosed('Booking cancelled');
  URL.revokeObjectURL(el('ticket').src);
  el('ticket').removeAttribute('src');
  el('refund').textContent = 'Simulated refund pending';
  for (let i = 0; i < 10 && result.refundStatus === 'PENDING'; i++) {
    await wait(1000);
    result = await api(bookingPath());
  }
  el('refund').textContent = 'Simulated refund \u00b7 ' + result.refundStatus;
});
