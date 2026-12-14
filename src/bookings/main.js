import { cancelBooking, getBooking, getBookingPdf, getBookingQr, getMyBookings } from '../api/bookingApi.js';
import { getShowSeatMap } from '../api/discoveryApi.js';
import { ApiError } from '../api/client.js';
import { mountAuth, isAuthenticated, openAuthDialog } from '../auth/auth.js';
import './bookings.css';

const $ = id => document.getElementById(id);
const state = {
  bookings: [],
  filter: 'upcoming',
  detail: null,
  cancelTarget: null,
  previousFocus: null,
  qrUrl: '',
  qrBookingId: '',
  loading: false,
  cancelPending: false,
};
const REFUND_STATUSES = new Set(['NONE', 'PENDING', 'REFUNDED', 'FAILED']);
const BOOKING_STATUSES = new Set(['HELD', 'EXPIRED', 'CONFIRMED', 'CANCELLED']);
let toastTimer = 0;

mountAuth();

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function money(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function showDate(value) {
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function validSummary(item) {
  return item
    && typeof item.bookingId === 'string'
    && typeof item.showId === 'string'
    && typeof item.title === 'string'
    && typeof item.startsAt === 'string'
    && Number.isFinite(Date.parse(item.startsAt))
    && Array.isArray(item.seatIds)
    && item.seatIds.length > 0
    && item.seatIds.every(id => typeof id === 'string')
    && BOOKING_STATUSES.has(item.status)
    && Number.isInteger(item.totalPaise)
    && item.totalPaise >= 0;
}

function validBooking(booking, bookingId) {
  return validSummary(booking)
    && booking.bookingId === bookingId
    && typeof booking.theatre === 'string'
    && typeof booking.screen === 'string'
    && ['PENDING', 'SENT', 'FAILED'].includes(booking.emailStatus)
    && REFUND_STATUSES.has(booking.refundStatus);
}

function setStatus(message, kind = 'info') {
  const element = $('bookings-status');
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = !message;
}

function setDialogStatus(element, message, kind = 'info') {
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = !message;
}

function toast(message, kind = 'info') {
  const node = $('booking-toast');
  node.textContent = message;
  node.dataset.kind = kind;
  node.classList.add('on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.remove('on'), 3500);
}

function bookingCategory(booking, now = Date.now()) {
  if (booking.status === 'CANCELLED') return 'cancelled';
  if (booking.status === 'EXPIRED') return 'expired';
  if (Date.parse(booking.startsAt) >= now) return 'upcoming';
  return 'past';
}

function showSkeletons() {
  $('booking-list').setAttribute('aria-busy', 'true');
  $('booking-list').innerHTML = Array.from({ length: 3 }, () => '<div class="skeleton-card" aria-hidden="true"></div>').join('');
}

function renderBookings() {
  const list = $('booking-list');
  list.removeAttribute('aria-busy');
  const visible = state.bookings.filter(booking =>
    state.filter === 'all' || bookingCategory(booking) === state.filter);
  if (!visible.length) {
    const emptyMessage = state.bookings.length
      ? 'There are no bookings in this section.'
      : 'Bookings you make will appear here once they are available from the booking service.';
    list.innerHTML = `<div class="empty-state"><h2>${state.bookings.length ? 'Nothing to show yet' : 'Your next cinema night awaits'}</h2><p>${emptyMessage}</p><a href="./movies.html">Browse movies</a></div>`;
    return;
  }

  list.innerHTML = visible.map(booking => {
    const confirmed = booking.status === 'CONFIRMED';
    const canCancel = confirmed && Date.parse(booking.startsAt) > Date.now();
    return `<article class="booking-card">
      <div class="booking-main">
        <div class="booking-title-row"><h2 class="booking-title">${escapeHtml(booking.title)}</h2><span class="status-badge" data-status="${booking.status}">${escapeHtml(booking.status)}</span></div>
        <div class="booking-meta"><span>${escapeHtml(showDate(booking.startsAt))}</span><span>${booking.seatIds.length} seat${booking.seatIds.length === 1 ? '' : 's'} · ${escapeHtml(booking.seatIds.join(', '))}</span></div>
        <p class="booking-id">BOOKING · ${escapeHtml(booking.bookingId)}</p>
      </div>
      <p class="booking-amount">${money(booking.totalPaise)}</p>
      <div class="booking-actions">
        <button type="button" data-details="${escapeHtml(booking.bookingId)}">Booking details</button>
        <button type="button" data-qr="${escapeHtml(booking.bookingId)}" ${confirmed ? '' : 'disabled'}>View QR</button>
        <button type="button" data-pdf="${escapeHtml(booking.bookingId)}" ${confirmed ? '' : 'disabled'}>Download PDF</button>
        ${canCancel ? `<button class="cancel-link" type="button" data-cancel="${escapeHtml(booking.bookingId)}">Cancel booking</button>` : ''}
      </div>
    </article>`;
  }).join('');
}

function setLoadingError(error) {
  $('booking-list').removeAttribute('aria-busy');
  $('booking-list').innerHTML = `<div class="error-state"><h2>Bookings could not be loaded</h2><p>${escapeHtml(error.message || 'Check your connection and try again.')}</p><button class="retry-button" type="button" data-retry>Try again</button></div>`;
  setStatus('We could not retrieve your booking history.', 'error');
}

async function loadBookings() {
  if (state.loading) return;
  if (!isAuthenticated()) {
    setStatus('Sign in to view bookings associated with your account.');
    $('booking-list').removeAttribute('aria-busy');
    $('booking-list').innerHTML = '<div class="empty-state"><h2>Sign in to see your bookings</h2><p>Your booking history is private and available only to your account.</p><button class="retry-button" type="button" data-sign-in>Sign in</button></div>';
    return;
  }

  state.loading = true;
  setStatus('Loading your bookings…');
  showSkeletons();
  try {
    const bookings = await getMyBookings();
    if (!Array.isArray(bookings) || !bookings.every(validSummary)) {
      throw new Error('The booking history response does not match the shared API contract.');
    }
    state.bookings = bookings;
    setStatus(`${bookings.length} booking${bookings.length === 1 ? '' : 's'} in your account.`);
    renderBookings();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    setLoadingError(error);
    console.error('Booking history request failed.', error);
  } finally {
    state.loading = false;
  }
}

function updateFilter(filter) {
  state.filter = filter;
  document.querySelectorAll('[data-filter]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  });
  renderBookings();
}

function detailGrid(booking) {
  const rows = [
    ['Booking reference', booking.bookingId],
    ['Movie', booking.title],
    ['Theatre', booking.theatre],
    ['Screen', booking.screen],
    ['Showtime', showDate(booking.startsAt)],
    ['Seats', booking.seatIds.join(', ')],
    ['Status', booking.status],
    ['Total', money(booking.totalPaise)],
    ['Email confirmation', booking.emailStatus],
    ['Refund status', refundLabel(booking.refundStatus)],
  ];
  return `<div class="detail-grid">${rows.map(([label, value]) => `<p><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></p>`).join('')}</div>`;
}

function refundLabel(status) {
  return {
    NONE: 'No refund',
    PENDING: 'Refund pending',
    REFUNDED: 'Refund confirmed',
    FAILED: 'Refund failed',
  }[status] || status;
}

function showOverlay(id) {
  const overlay = $(id);
  state.previousFocus = document.activeElement;
  overlay.hidden = false;
  overlay.querySelector('button')?.focus();
}

function closeOverlay(id) {
  $(id).hidden = true;
  if (state.previousFocus instanceof HTMLElement && state.previousFocus.isConnected) {
    state.previousFocus.focus();
  }
}

async function openDetails(bookingId) {
  const summary = state.bookings.find(item => item.bookingId === bookingId);
  if (!summary) return;
  state.detail = summary;
  $('details-content').innerHTML = '';
  $('detail-actions').replaceChildren();
  setDialogStatus($('details-status'), 'Loading booking details…');
  showOverlay('details-overlay');
  try {
    const booking = await getBooking(bookingId);
    if (!validBooking(booking, bookingId)) {
      throw new Error('Booking details do not match the shared API contract.');
    }
    state.detail = booking;
    $('details-content').innerHTML = detailGrid(booking);
    const actions = [];
    if (booking.status === 'CONFIRMED') {
      actions.push('<button class="secondary-button" type="button" data-detail-qr>View ticket QR</button>');
      actions.push('<button class="secondary-button" type="button" data-detail-pdf>Download PDF ticket</button>');
      if (Date.parse(booking.startsAt) > Date.now()) {
        actions.push('<button class="danger-button" type="button" data-detail-cancel>Cancel booking</button>');
      }
    }
    $('detail-actions').innerHTML = actions.join('');
    setDialogStatus($('details-status'), '');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    setDialogStatus($('details-status'), `Booking details could not be loaded. ${error.message}`, 'error');
    console.error('Booking detail request failed.', error);
  }
}

function openCancelConfirmation(booking) {
  state.cancelTarget = booking;
  $('cancel-title').textContent = 'Cancel this booking?';
  $('cancel-description').textContent = 'This will cancel your confirmed reservation and invalidate its ticket.';
  document.querySelector('[data-close-cancel]').textContent = 'Keep booking';
  state.cancelPending = false;
  $('cancel-summary').innerHTML = `
    <div><b>${escapeHtml(booking.title)}</b> · ${escapeHtml(showDate(booking.startsAt))}</div>
    <div>Seats: <b>${escapeHtml(booking.seatIds.join(', '))}</b></div>
    <div>Booking: <b>${escapeHtml(booking.bookingId)}</b></div>
    <div>Amount paid: <b>${money(booking.totalPaise)}</b></div>`;
  setDialogStatus($('cancel-status'), '');
  $('confirm-cancel').disabled = false;
  $('confirm-cancel').textContent = 'Confirm cancellation';
  showOverlay('cancel-overlay');
}

async function confirmCancellation() {
  const booking = state.cancelTarget;
  if (!booking || state.cancelPending || $('confirm-cancel').disabled) return;
  const button = $('confirm-cancel');
  state.cancelPending = true;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Cancelling…';
  setDialogStatus($('cancel-status'), 'Confirming cancellation with the booking service…');
  try {
    const result = await cancelBooking(booking.bookingId);
    if (!result
      || result.bookingId !== booking.bookingId
      || result.status !== 'CANCELLED'
      || !REFUND_STATUSES.has(result.refundStatus)) {
      throw new Error('The cancellation response does not match the shared API contract.');
    }
    button.textContent = 'Booking cancelled';
    $('cancel-title').textContent = 'Booking cancelled';
    $('cancel-description').textContent = 'Your seats have been released and the ticket is no longer valid.';
    document.querySelector('[data-close-cancel]').textContent = 'Close';
    state.bookings = state.bookings.map(item => item.bookingId === booking.bookingId
      ? { ...item, status: 'CANCELLED' }
      : item);
    setDialogStatus($('cancel-status'), `Booking cancelled. Refund status: ${refundLabel(result.refundStatus)}.`, 'success');
    renderBookings();
    if (state.detail?.bookingId === booking.bookingId) {
      state.detail = { ...state.detail, status: 'CANCELLED', refundStatus: result.refundStatus };
      $('details-content').innerHTML = detailGrid(state.detail);
      $('detail-actions').replaceChildren();
    }
    try {
      await getShowSeatMap(booking.showId);
      try {
        localStorage.setItem('movie-ticket-booking-changed', JSON.stringify({
          showId: booking.showId,
          changedAt: Date.now(),
        }));
      } catch (error) {
        console.warn('Could not notify another tab about released seats.', error);
      }
    } catch (error) {
      console.error('Seat availability refresh after cancellation failed.', error);
      setDialogStatus($('cancel-status'), `Booking cancelled; refund status: ${refundLabel(result.refundStatus)}. Seat availability could not be refreshed yet.`, 'success');
    }
    await loadBookings();
    toast(`Booking cancelled. Refund status: ${refundLabel(result.refundStatus)}.`, 'success');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setDialogStatus($('cancel-status'), 'Sign in again to continue cancellation.', 'error');
      button.disabled = false;
      button.textContent = 'Confirm cancellation';
      return;
    }
    setDialogStatus($('cancel-status'), `Cancellation could not be completed. ${error.message}`, 'error');
    button.disabled = false;
    button.textContent = 'Try cancellation again';
    console.error('Booking cancellation failed.', error);
  } finally {
    state.cancelPending = false;
    button.removeAttribute('aria-busy');
  }
}

async function viewQr(bookingId) {
  const summary = state.bookings.find(item => item.bookingId === bookingId);
  if (summary?.status !== 'CONFIRMED') {
    toast('Ticket QR access is available only for confirmed bookings.', 'error');
    return;
  }
  $('qr-image').hidden = true;
  $('qr-image').removeAttribute('src');
  $('retry-qr').hidden = true;
  state.qrBookingId = bookingId;
  $('qr-title').dataset.bookingId = bookingId;
  setDialogStatus($('qr-status'), 'Loading verified ticket QR…');
  showOverlay('qr-overlay');
  try {
    const { blob } = await getBookingQr(bookingId);
    if (state.qrUrl) URL.revokeObjectURL(state.qrUrl);
    state.qrUrl = URL.createObjectURL(blob);
    $('qr-image').src = state.qrUrl;
    $('qr-image').hidden = false;
    setDialogStatus($('qr-status'), 'Backend-generated ticket QR ready.', 'success');
  } catch (error) {
    setDialogStatus($('qr-status'), `Ticket QR could not be loaded. ${error.message}`, 'error');
    $('retry-qr').hidden = false;
    console.error('Ticket QR request failed.', error);
  }
}

function filenameFromHeaders(headers, fallback) {
  const disposition = headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i);
  const candidate = match?.[1]?.replace(/["']/g, '').trim();
  return candidate && /^[\w.-]+$/.test(candidate) ? candidate : fallback;
}

async function downloadPdf(bookingId, button) {
  const booking = state.bookings.find(item => item.bookingId === bookingId);
  if (booking?.status !== 'CONFIRMED' || button.disabled) return;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const { blob, headers } = await getBookingPdf(bookingId);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filenameFromHeaders(headers, `ticket-${bookingId}.pdf`);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('PDF ticket download started.', 'success');
  } catch (error) {
    toast(`PDF ticket could not be downloaded. ${error.message}`, 'error');
    console.error('PDF ticket request failed.', error);
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

function onOverlayClick(event) {
  if (event.target.id === 'details-overlay' || event.target.closest('[data-close-details]')) {
    closeOverlay('details-overlay');
  } else if (event.target.id === 'cancel-overlay' || event.target.closest('[data-close-cancel]')) {
    if (!state.cancelPending) closeOverlay('cancel-overlay');
  } else if (event.target.id === 'qr-overlay' || event.target.closest('[data-close-qr]')) {
    closeOverlay('qr-overlay');
    if (state.qrUrl) {
      URL.revokeObjectURL(state.qrUrl);
      state.qrUrl = '';
    }
    $('qr-image').removeAttribute('src');
    $('qr-image').hidden = true;
  }
}

document.addEventListener('click', event => {
  const filter = event.target.closest('[data-filter]');
  if (filter) {
    updateFilter(filter.dataset.filter);
    return;
  }
  if (event.target.closest('[data-retry]')) {
    loadBookings();
    return;
  }
  if (event.target.closest('[data-sign-in]')) {
    openAuthDialog('login', 'Sign in to view your private booking history.');
    return;
  }
  const details = event.target.closest('[data-details]');
  if (details) {
    openDetails(details.dataset.details);
    return;
  }
  const qr = event.target.closest('[data-qr]');
  if (qr) {
    viewQr(qr.dataset.qr);
    return;
  }
  const pdf = event.target.closest('[data-pdf]');
  if (pdf) {
    downloadPdf(pdf.dataset.pdf, pdf);
    return;
  }
  const cancel = event.target.closest('[data-cancel]');
  if (cancel) {
    const booking = state.bookings.find(item => item.bookingId === cancel.dataset.cancel);
    if (booking) openCancelConfirmation(booking);
    return;
  }
  if (event.target.closest('[data-detail-qr]') && state.detail) {
    viewQr(state.detail.bookingId);
    return;
  }
  if (event.target.closest('[data-detail-pdf]') && state.detail) {
    downloadPdf(state.detail.bookingId, event.target.closest('[data-detail-pdf]'));
    return;
  }
  if (event.target.closest('[data-detail-cancel]') && state.detail) {
    openCancelConfirmation(state.detail);
  }
});

document.addEventListener('click', onOverlayClick);
$('confirm-cancel').addEventListener('click', confirmCancellation);
window.addEventListener('auth:authenticated', () => {
  loadBookings();
  if (!$('details-overlay').hidden && state.detail) openDetails(state.detail.bookingId);
  if (!$('qr-overlay').hidden && state.qrBookingId) viewQr(state.qrBookingId);
});
$('retry-qr').addEventListener('click', () => {
  if (state.qrBookingId) viewQr(state.qrBookingId);
});
document.addEventListener('keydown', event => {
  const overlay = [...document.querySelectorAll('.booking-overlay')].reverse().find(item => !item.hidden);
  if (!overlay) return;
  if (event.key === 'Escape') {
    onOverlayClick({ target: overlay });
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...overlay.querySelectorAll('button:not([disabled]),a[href]')];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
window.addEventListener('pagehide', () => {
  window.clearTimeout(toastTimer);
  if (state.qrUrl) URL.revokeObjectURL(state.qrUrl);
});

updateFilter('upcoming');
loadBookings();
