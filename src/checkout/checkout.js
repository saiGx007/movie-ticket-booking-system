import QRCode from 'qrcode';
import { fallbackPoster } from '../poster.js';
import { getMovies } from '../api/discoveryApi.js';
import { getBooking, getBookingPdf, getBookingQr } from '../api/bookingApi.js';
import { createPaymentOrder, simulatePayment } from '../api/paymentApi.js';
import { getShowSeatMap } from '../api/discoveryApi.js';
import { ApiError } from '../api/client.js';
import { getActiveHold, clearActiveHold, holdExpired } from '../booking/booking.js';
import { startCountdown } from '../booking/countdown.js';
import { mountAuth, isAuthenticated, openAuthDialog } from '../auth/auth.js';
import { formatShowDateTime } from '../shows/data.js';
import './checkout.css';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const bookingId = params.get('bookingId')?.trim() || '';
const savedHold = getActiveHold();
const holdRecord = savedHold?.hold.bookingId === bookingId ? savedHold : null;
const context = holdRecord?.context || {};
const state = {
  booking: null,
  order: null,
  busy: false,
  expired: false,
  paymentVerified: false,
  paymentResult: null,
  verificationPending: null,
  verificationPromise: null,
  qrUrl: '',
  countdownStop: null,
  loadingDetails: false,
};

mountAuth();

function money(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function categoryName(seatIds) {
  const row = seatIds[0]?.[0];
  if (['A', 'B', 'C'].includes(row)) return 'Classic';
  if (['D', 'E', 'F', 'G', 'H'].includes(row)) return 'Prime';
  if (row === 'J') return 'Recliner';
  return 'Cinema seats';
}

function validBooking(booking) {
  return booking
    && booking.bookingId === bookingId
    && typeof booking.showId === 'string'
    && typeof booking.title === 'string'
    && typeof booking.theatre === 'string'
    && typeof booking.screen === 'string'
    && typeof booking.startsAt === 'string'
    && Number.isFinite(Date.parse(booking.startsAt))
    && Array.isArray(booking.seatIds)
    && booking.seatIds.every(id => typeof id === 'string')
    && ['HELD', 'EXPIRED', 'CONFIRMED', 'CANCELLED'].includes(booking.status)
    && Number.isInteger(booking.totalPaise)
    && ['PENDING', 'SENT', 'FAILED'].includes(booking.emailStatus)
    && ['NONE', 'PENDING', 'REFUNDED', 'FAILED'].includes(booking.refundStatus)
    && (booking.transactionId == null || typeof booking.transactionId === 'string')
    && (booking.paymentId == null || typeof booking.paymentId === 'string')
    && (booking.paymentMethod == null || ['UPI', 'CARD', 'DEBIT', 'CREDIT'].includes(booking.paymentMethod));
}

function setNotice(message, kind = 'info') {
  const status = $('checkout-status');
  status.textContent = message;
  status.dataset.kind = kind;
  status.hidden = !message;
}

function setTicketNotice(message, kind = 'info') {
  const status = $('ticket-status');
  status.textContent = message;
  status.dataset.kind = kind;
  status.hidden = !message;
}

function buildSeatReturnUrl() {
  const url = new URL('./index.html', window.location.href);
  if (holdRecord) {
    url.searchParams.set('show', holdRecord.hold.showId);
    url.searchParams.set('seats', holdRecord.hold.seatIds.join(','));
    if (context.movieId) url.searchParams.set('movie', context.movieId);
    if (context.cityName) url.searchParams.set('city', context.cityName);
    if (context.area) url.searchParams.set('area', context.area);
  }
  return url.href;
}

function renderHold() {
  if (!holdRecord) return false;
  const hold = holdRecord.hold;
  $('checkout-layout').hidden = false;
  $('booking-reference').textContent = `· ${hold.bookingId}`;
  $('movie-title').textContent = context.title || 'Your selected movie';
  $('show-format').textContent = [context.format, context.lang].filter(Boolean).join(' · ');
  $('theatre-name').textContent = context.theatre || 'Selected cinema';
  $('show-screen').textContent = context.screen || 'Screen details';
  $('show-date').textContent = context.startsAt ? formatShowDateTime(context.startsAt) : 'Showtime details';
  $('selected-seats').textContent = hold.seatIds.join(', ');
  $('ticket-count').textContent = `${hold.seatIds.length} ticket${hold.seatIds.length === 1 ? '' : 's'}`;
  $('ticket-category').textContent = categoryName(hold.seatIds);
  $('subtotal').textContent = money(hold.subtotalPaise);
  $('convenience-fee').textContent = money(hold.feePaise);
  $('gst').textContent = money(hold.gstPaise);
  $('total').textContent = money(hold.totalPaise);
  const poster = $('movie-poster');
  poster.src = fallbackPoster(context.title);
  poster.onerror = () => {
    poster.onerror = null;
    poster.src = fallbackPoster(context.title);
  };
  if (context.cityId) {
    getMovies(context.cityId).then(movies => {
      const movie = movies.find(item => item.movieId === context.movieId);
      if (movie?.poster) poster.src = movie.poster;
    }).catch(() => { /* Keep the title fallback if discovery is offline. */ });
  }
  $('movie-poster').alt = `${context.title || 'Movie'} poster`;
  $('back-to-seats').href = buildSeatReturnUrl();
  document.title = `Checkout · ${context.title || 'CineBook'}`;
  if (holdExpired(hold)) {
    expireHold();
  } else {
    state.countdownStop = startCountdown(
      $('hold-countdown'),
      hold.expiresAt,
      expireHold,
      seconds => { $('hold-warning').hidden = seconds >= 60 || seconds === 0; },
    );
  }
  return true;
}

function setPaymentControls() {
  const canPay = Boolean(holdRecord && state.booking?.status === 'HELD'
    && !state.expired && !state.busy && !state.verificationPending);
  $('pay-button').disabled = !canPay;
  $('pay-button').textContent = state.busy
    ? 'Processing…'
    : state.expired
      ? 'Reservation expired'
      : 'Pay securely';
  $('pay-button').setAttribute('aria-busy', String(state.busy));
  $('retry-verification').hidden = !state.verificationPending || state.busy || state.paymentVerified;
}

async function refreshSeatAvailability() {
  if (!holdRecord) return;
  try {
    await getShowSeatMap(holdRecord.hold.showId);
    setNotice('Your reservation expired. Seat availability has been refreshed; return to choose seats again.', 'error');
  } catch (error) {
    setNotice(`Your reservation expired. Seat availability could not be refreshed: ${error.message}`, 'error');
  }
}

function expireHold() {
  if (state.expired) return;
  state.expired = true;
  $('payment-dialog').close('expired');
  clearActiveHold();
  if (state.countdownStop) state.countdownStop();
  $('hold-warning').hidden = true;
  setPaymentControls();
  setNotice('Your reservation has expired. Select seats again to start a new hold.', 'error');
  refreshSeatAvailability();
}

async function loadBookingDetails() {
  if (!bookingId) {
    setNotice('A booking reference is required. Return to the seat map and reserve seats first.', 'error');
    return;
  }
  if (!isAuthenticated()) {
    setNotice('Sign in to securely view this reservation.', 'info');
    openAuthDialog('login', 'Sign in to continue to your reservation.');
    return;
  }
  if (state.loadingDetails) return;
  state.loadingDetails = true;
  $('retry-booking').hidden = true;

  try {
    if (holdRecord) renderHold();
    else {
      $('pay-button').disabled = true;
      $('checkout-layout').hidden = true;
    }
    setNotice('Verifying your reservation…');
    const booking = await getBooking(bookingId);
    if (!validBooking(booking)) throw new Error('Booking details do not match the shared API contract.');
    state.booking = booking;
    if (booking.status === 'CONFIRMED') {
      state.paymentVerified = true;
      state.expired = false;
      clearActiveHold();
      await showSuccess(booking);
      setNotice('');
      return;
    }
    if (booking.status === 'EXPIRED' || booking.status === 'CANCELLED') {
      state.expired = true;
      clearActiveHold();
      $('checkout-layout').hidden = !holdRecord;
      setPaymentControls();
      setNotice(`This booking is ${booking.status.toLowerCase()} and cannot be paid.`, 'error');
      if (booking.status === 'EXPIRED') void refreshSeatAvailability();
      return;
    }
    if (holdRecord && booking.totalPaise !== holdRecord.hold.totalPaise) {
      state.expired = true;
      setPaymentControls();
      setNotice('The reservation total differs from the server hold response. Payment is disabled; contact support.', 'error');
      return;
    }
    if (!holdRecord) {
      setNotice('The booking is on hold, but its expiry and price breakdown are unavailable in this browser session. Return to seat selection.', 'error');
      return;
    }
    if (holdExpired(holdRecord.hold)) {
      expireHold();
      return;
    }
    setNotice('Review your selected seats before proceeding.');
    setPaymentControls();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    setPaymentControls();
    setNotice(`Booking details could not be verified. ${error.message || 'Check your connection and retry.'}`, 'error');
    $('retry-booking').hidden = false;
    console.error('Booking detail request failed.', error);
  } finally {
    state.loadingDetails = false;
  }
}

function validOrder(order) {
  return order
    && order.bookingId === bookingId
    && typeof order.orderId === 'string'
    && Number.isInteger(order.amountPaise)
    && order.currency === 'INR'
    && order.keyId === 'demo_only';
}

function validPaymentResult(result, request) {
  const totalMatchesHold = result?.totalPaise === holdRecord?.hold.totalPaise;
  return result
    && result.bookingId === request.bookingId
    && result.status === 'CONFIRMED'
    && Number.isInteger(result.totalPaise) && totalMatchesHold
    && typeof result.paymentId === 'string' && result.paymentId.length > 0;
}

async function completeVerification(request) {
  if (state.verificationPromise) return state.verificationPromise;
  if (state.paymentVerified) return;

  state.busy = true;
  setPaymentControls();
  $('payment-processing').hidden = false;
  const verification = simulatePayment(request)
    .then(async result => {
      if (!validPaymentResult(result, request)) {
        throw new Error('The backend returned an invalid simulated payment result.');
      }
      state.paymentResult = result;
      state.verificationPending = null;
      $('retry-verification').hidden = true;

      $('attempt-transaction').textContent = `Backend payment ID: ${result.paymentId}`;
      state.paymentVerified = true;
      state.expired = false;
      clearActiveHold();
      if (state.countdownStop) state.countdownStop();
      setNotice('Demo payment confirmed. Loading your ticket details…', 'success');
      setTicketNotice('Loading your confirmed booking and ticket QR…');
      try {
        const booking = await getBooking(bookingId);
        if (!validBooking(booking) || booking.status !== 'CONFIRMED') {
          throw new Error('The demo payment was confirmed, but booking details are still updating.');
        }
        state.booking = booking;
        await showSuccess(booking);
        setNotice('');
      } catch (error) {
        renderConfirmedPending(result);
        setNotice(`The demo payment is confirmed, but booking details are not available yet. ${error.message}`, 'error');
      }
    })
    .catch(error => {
      if (error instanceof ApiError && error.status === 400) {
        state.verificationPending = null;
        setNotice('Demo payment declined. Retry before the hold expires.', 'error');
        return;
      }
      if (error instanceof ApiError && error.status === 410) {
        state.expired = true;
        state.verificationPending = null;
        clearActiveHold();
        setNotice('The hold expired before the demo result was processed. No ticket was issued.', 'error');
        refreshSeatAvailability();
      } else if (error instanceof ApiError && error.status === 401) {
        state.verificationPending = request;
        setNotice('Sign in again, then retry verification for this same demo payment attempt.', 'error');
      } else {
        state.verificationPending = request;
        setNotice(`The demo result was not confirmed. Retry the same request while the hold is active. ${error.message}`, 'error');
      }
      console.error('Simulated payment processing failed.', error);
    })
    .finally(() => {
      state.busy = false;
      state.verificationPromise = null;
      $('payment-processing').hidden = true;
      setPaymentControls();
    });
  state.verificationPromise = verification;
  return verification;
}

function renderConfirmedPending(confirmation) {
  $('checkout-layout').hidden = true;
  $('success-panel').hidden = false;
  window.scrollTo(0, 0);
  $('page-title').textContent = 'Payment completed';
  $('page-intro').textContent = 'The backend confirmed this demo transaction. Booking details are still loading.';
  $('success-reference').textContent = confirmation.bookingId;
  $('success-seats').textContent = holdRecord?.hold.seatIds.join(', ') || 'See booking details';
  $('success-total').textContent = money(confirmation.totalPaise);
  $('success-transaction').textContent = confirmation.paymentId;
  $('email-status').textContent = 'Booking details pending';
  $('download-pdf').disabled = true;
  $('retry-booking-details').hidden = false;
}

async function retryConfirmedDetails() {
  $('retry-booking-details').hidden = true;
  setTicketNotice('Loading confirmed booking details…');
  try {
    const booking = await getBooking(bookingId);
    if (!validBooking(booking) || booking.status !== 'CONFIRMED') {
      throw new Error('The confirmed booking details are still updating.');
    }
    state.booking = booking;
    await showSuccess(booking);
    setNotice('');
  } catch (error) {
    setTicketNotice(`Booking details are still unavailable. ${error.message}`, 'error');
    $('retry-booking-details').hidden = false;
  }
}

async function showPaymentQr(order) {
  const dialog = $('payment-dialog');
  $('payment-amount').textContent = money(order.amountPaise);
  // Plain text only. This is neither a UPI payment URI nor an admission ticket.
  await QRCode.toCanvas($('payment-qr'), 'CineBook demo only · ' + order.orderId, {
    width: 256, margin: 4, color: { dark: '#0a2119', light: '#ffffff' },
  });
  if (state.expired) return false;
  dialog.returnValue = '';
  $('payment-seconds').textContent = '10';
  $('payment-progress').value = 10;
  dialog.showModal();
  return new Promise(resolve => {
    const end = performance.now() + 10000;
    const timer = window.setInterval(() => {
      const left = Math.max(0, (end - performance.now()) / 1000);
      $('payment-seconds').textContent = Math.ceil(left);
      $('payment-progress').value = left;
      if (!left) dialog.close('complete');
    }, 100);
    dialog.addEventListener('close', () => {
      window.clearInterval(timer);
      resolve(dialog.returnValue === 'complete');
    }, { once: true });
  });
}

async function openPayment() {
  if (state.busy || state.paymentVerified) return;
  if (!isAuthenticated()) {
    openAuthDialog('login', 'Sign in to continue payment.');
    return;
  }
  if (!holdRecord || holdExpired(holdRecord.hold) || state.expired) {
    expireHold();
    return;
  }
  if (state.booking?.status !== 'HELD') {
    setNotice('The server has not verified an active hold. Refresh booking details before paying.', 'error');
    return;
  }
  if (state.verificationPending) {
    await completeVerification(state.verificationPending);
    return;
  }

  state.busy = true;
  setPaymentControls();
  $('payment-processing').hidden = false;
  $('attempt-transaction').textContent = '';
  try {
    const order = state.order || await createPaymentOrder(bookingId);
    if (!validOrder(order)) throw new Error('The simulated payment order does not match the shared API contract.');
    if (order.amountPaise !== holdRecord.hold.totalPaise) {
      throw new Error('The demo order does not match the server-calculated booking total.');
    }
    state.order = order;
    const proceed = await showPaymentQr(order);
    if (!proceed || state.expired || holdExpired(holdRecord.hold)) {
      state.busy = false;
      $('payment-processing').hidden = true;
      if (holdExpired(holdRecord.hold)) expireHold();
      setPaymentControls();
      return;
    }
    state.verificationPending = {
      bookingId,
      orderId: order.orderId,
      paymentId: 'demo_upi',
      signature: 'demo_success',
    };
    setNotice('Confirming payment…');
    await completeVerification(state.verificationPending);
  } catch (error) {
    state.busy = false;
    $('payment-processing').hidden = true;
    setPaymentControls();
    if (error instanceof ApiError && error.status === 410) {
      expireHold();
      return;
    }
    if (error instanceof ApiError && error.status === 401) return;
    setNotice(error.message || 'The demo payment could not be processed. Retry while the hold is active.', 'error');
    console.error('Demo payment request failed.', error);
  }
}

function showSuccess(booking) {
  $('checkout-layout').hidden = true;
  $('success-panel').hidden = false;
  window.scrollTo(0, 0);
  $('page-title').textContent = 'Payment completed';
  $('page-intro').textContent = 'Keep your booking reference and ticket QR ready for your visit.';
  $('success-reference').textContent = booking.bookingId;
  $('success-seats').textContent = booking.seatIds.join(', ');
  $('success-total').textContent = money(booking.totalPaise);
  $('success-transaction').textContent = booking.paymentId
    || booking.transactionId
    || state.paymentResult?.paymentId
    || 'Unavailable';
  $('email-status').textContent = booking.emailStatus === 'SENT'
    ? 'Sent'
    : booking.emailStatus === 'FAILED'
      ? 'Not sent — please check My bookings'
      : 'Pending';
  $('download-pdf').disabled = booking.status !== 'CONFIRMED';
  $('retry-verification').hidden = true;
  $('retry-booking-details').hidden = true;
  void loadQr();
}

async function loadQr() {
  if (state.booking?.status !== 'CONFIRMED') return;
  $('retry-qr').hidden = true;
  $('ticket-status').textContent = 'Loading your genuine ticket QR…';
  try {
    const { blob } = await getBookingQr(bookingId);
    if (state.qrUrl) URL.revokeObjectURL(state.qrUrl);
    state.qrUrl = URL.createObjectURL(blob);
    $('ticket-qr').src = state.qrUrl;
    $('large-qr').src = state.qrUrl;
    $('ticket-qr-container').hidden = false;
    setTicketNotice('Your ticket QR is ready.', 'success');
  } catch (error) {
    setTicketNotice(`Ticket QR could not be loaded. ${error.message}`, 'error');
    $('retry-qr').hidden = false;
    console.error('Ticket QR request failed.', error);
  }
}

function safeFilenameFromHeaders(headers, fallback) {
  const disposition = headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i);
  const candidate = match?.[1]?.replace(/["']/g, '').trim();
  return candidate && /^[\w.-]+$/.test(candidate) ? candidate : fallback;
}

async function downloadPdf() {
  const button = $('download-pdf');
  if (!state.booking || state.booking.status !== 'CONFIRMED' || button.disabled) return;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const { blob, headers } = await getBookingPdf(bookingId);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = safeFilenameFromHeaders(headers, `ticket-${bookingId}.pdf`);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setTicketNotice('Your PDF ticket download has started.', 'success');
  } catch (error) {
    setTicketNotice(`PDF ticket could not be downloaded. ${error.message}`, 'error');
    console.error('PDF ticket request failed.', error);
  } finally {
    button.disabled = state.booking?.status !== 'CONFIRMED';
    button.removeAttribute('aria-busy');
  }
}

function openQrDialog() {
  if (!state.qrUrl) return;
  $('qr-overlay').hidden = false;
  $('close-qr').focus();
}

function closeQrDialog() {
  $('qr-overlay').hidden = true;
  $('enlarge-qr').focus();
}

$('pay-button').addEventListener('click', openPayment);
$('retry-verification').addEventListener('click', async () => {
  if (state.verificationPending) await completeVerification(state.verificationPending);
});
$('retry-booking').addEventListener('click', loadBookingDetails);
$('retry-booking-details').addEventListener('click', retryConfirmedDetails);
$('retry-qr').addEventListener('click', loadQr);
$('download-pdf').addEventListener('click', downloadPdf);
$('enlarge-qr').addEventListener('click', openQrDialog);
$('close-qr').addEventListener('click', closeQrDialog);
$('qr-overlay').addEventListener('click', event => {
  if (event.target === $('qr-overlay')) closeQrDialog();
});
document.addEventListener('keydown', event => {
  if ($('qr-overlay').hidden) return;
  if (event.key === 'Escape') {
    closeQrDialog();
    return;
  }
  if (event.key === 'Tab') {
    event.preventDefault();
    $('close-qr').focus();
  }
});
window.addEventListener('auth:authenticated', loadBookingDetails);
window.addEventListener('pagehide', () => {
  if (state.countdownStop) state.countdownStop();
  if (state.qrUrl) URL.revokeObjectURL(state.qrUrl);
});

setPaymentControls();
loadBookingDetails();
