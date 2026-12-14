const HOLD_KEY = 'movie-ticket-active-hold';
const BOOKING_STATUSES = new Set(['HELD', 'EXPIRED', 'CONFIRMED', 'CANCELLED']);

function validHold(hold) {
  return hold
    && typeof hold.bookingId === 'string'
    && typeof hold.showId === 'string'
    && Array.isArray(hold.seatIds)
    && hold.seatIds.length > 0
    && hold.seatIds.every(seatId => typeof seatId === 'string')
    && new Set(hold.seatIds).size === hold.seatIds.length
    && hold.status === 'HELD'
    && typeof hold.expiresAt === 'string'
    && Number.isFinite(Date.parse(hold.expiresAt))
    && ['subtotalPaise', 'feePaise', 'gstPaise', 'totalPaise']
      .every(field => Number.isInteger(hold[field]) && hold[field] >= 0);
}

export function saveActiveHold(hold, context = {}) {
  if (!validHold(hold)) {
    throw new TypeError('The booking hold response does not match the API contract.');
  }

  const saved = { hold, context };
  try {
    sessionStorage.setItem(HOLD_KEY, JSON.stringify(saved));
  } catch (error) {
    console.error('Could not preserve the active hold for checkout navigation.', error);
    throw new Error('Your seats were held, but checkout could not preserve the booking. Keep this page open and retry.');
  }
  return saved;
}

export function getActiveHold() {
  try {
    const raw = sessionStorage.getItem(HOLD_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!validHold(saved?.hold) || !saved.context || typeof saved.context !== 'object') {
      sessionStorage.removeItem(HOLD_KEY);
      return null;
    }
    return saved;
  } catch (error) {
    console.warn('Could not restore the active booking hold.', error);
    return null;
  }
}

export function clearActiveHold() {
  try {
    sessionStorage.removeItem(HOLD_KEY);
  } catch (error) {
    console.warn('Could not clear the active booking hold.', error);
  }
}

export function holdExpired(hold, now = Date.now()) {
  return !hold || Date.parse(hold.expiresAt) <= now;
}

export function isBookingStatus(value) {
  return BOOKING_STATUSES.has(value);
}
