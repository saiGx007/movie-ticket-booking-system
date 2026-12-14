import { apiRequest } from './client.js';

export function validateTicket(ticketCode) {
  return apiRequest('/tickets/validate', {
    method: 'POST',
    body: { ticketCode },
  });
}
