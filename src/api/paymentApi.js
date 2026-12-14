import { apiRequest } from './client.js';

export function createPaymentOrder(bookingId) {
  return apiRequest('/payments/order', {
    method: 'POST',
    body: { bookingId },
  });
}

export function simulatePayment(payment) {
  return apiRequest('/payments/verify', {
    method: 'POST',
    body: payment,
  });
}
