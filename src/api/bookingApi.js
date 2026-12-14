import { apiBinaryRequest, apiRequest } from './client.js';

export function holdSeats(showId, seatIds) {
  return apiRequest('/bookings/hold', {
    method: 'POST',
    body: { showId, seatIds },
  });
}

export function getMyBookings() {
  return apiRequest('/bookings/me');
}

export function getBooking(bookingId) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingId)}`);
}

export function cancelBooking(bookingId) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
  });
}

export function getBookingQr(bookingId) {
  return apiBinaryRequest(`/bookings/${encodeURIComponent(bookingId)}/qr`, {
    expectedContentType: 'image/png',
  });
}

export function getBookingPdf(bookingId) {
  return apiBinaryRequest(`/bookings/${encodeURIComponent(bookingId)}/pdf`, {
    expectedContentType: 'application/pdf',
  });
}
