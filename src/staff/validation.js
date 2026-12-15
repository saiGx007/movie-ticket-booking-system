import './validation.css';
import { validateTicket } from '../api/ticketApi.js';
import { ApiError } from '../api/client.js';
import { mountAuth } from '../auth/auth.js';

const $ = id => document.getElementById(id);
let stream = null;
let detector = null;
let animationFrame = 0;
let scanPending = false;
let validating = false;

mountAuth();

function setStatus(message, kind = 'info') {
  $('validation-status').textContent = message;
  $('validation-status').dataset.kind = kind;
  $('validation-status').hidden = !message;
}

function setCameraStatus(message) {
  $('camera-status').textContent = message;
}

function errorMessage(error) {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError
      ? 'Could not reach ticket validation. Check the service connection and retry.'
      : error.message || 'Ticket validation failed.';
  }
  if (error.status === 401) return 'Sign in with a staff account to validate tickets.';
  if (error.status === 403) return 'This account does not have staff permission to validate tickets.';
  if (error.status === 404 || error.code === 'TICKET_NOT_FOUND') return 'This ticket code was not found.';
  if (error.status === 409 || error.code === 'TICKET_INVALID') return 'This ticket is invalid or has been cancelled.';
  if (error.status === 400) return `The ticket code is invalid: ${error.message}`;
  return `Ticket validation is unavailable. ${error.message}`;
}

function renderResult(result) {
  const container = $('validation-result');
  container.hidden = false;
  if (typeof result.bookingId !== 'string'
    || typeof result.showId !== 'string'
    || !Array.isArray(result.seatIds)
    || !result.seatIds.length
    || !result.seatIds.every(id => typeof id === 'string')) {
    throw new Error('The ticket validation response does not match the shared API contract.');
  }
  if (!result.valid) {
    container.dataset.kind = 'error';
    container.innerHTML = '<h2>Ticket is not valid</h2><p>The booking service did not approve this ticket.</p>';
    return;
  }
  container.dataset.kind = 'success';
  container.innerHTML = `<h2>Ticket valid</h2><dl>
    <div><dt>Booking reference</dt><dd>${escapeHtml(result.bookingId)}</dd></div>
    <div><dt>Show reference</dt><dd>${escapeHtml(result.showId)}</dd></div>
    <div><dt>Seats</dt><dd>${escapeHtml(result.seatIds.join(', '))}</dd></div>
  </dl>`;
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

async function submitCode(value) {
  const ticketCode = String(value || '').trim();
  if (!ticketCode) {
    setStatus('Enter or scan a ticket code first.', 'error');
    $('ticket-code').focus();
    return;
  }
  if (validating) return;

  validating = true;
  $('validate-button').disabled = true;
  $('validate-button').setAttribute('aria-busy', 'true');
  $('validation-result').hidden = true;
  setStatus('Checking ticket with the booking service…');
  try {
    const result = await validateTicket(ticketCode);
    if (!result || typeof result.valid !== 'boolean') {
      throw new Error('The ticket validation response does not match the shared API contract.');
    }
    renderResult(result);
    setStatus(result.valid ? 'Ticket approved by the booking service.' : 'The booking service rejected this ticket.', result.valid ? 'success' : 'error');
  } catch (error) {
    setStatus(errorMessage(error), 'error');
    $('validation-result').hidden = true;
    console.error('Ticket validation request failed.', error);
  } finally {
    validating = false;
    $('validate-button').disabled = false;
    $('validate-button').removeAttribute('aria-busy');
  }
}

function stopCamera(message = '') {
  if (animationFrame) window.cancelAnimationFrame(animationFrame);
  animationFrame = 0;
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  $('scanner-video').pause();
  $('scanner-video').srcObject = null;
  $('scanner-video').hidden = true;
  $('camera-placeholder').hidden = false;
  $('start-camera').disabled = false;
  $('stop-camera').disabled = true;
  if (message) setCameraStatus(message);
}

async function scanFrame() {
  if (!stream || !detector || scanPending) return;
  scanPending = true;
  try {
    const codes = await detector.detect($('scanner-video'));
    const code = codes.find(item => typeof item.rawValue === 'string' && item.rawValue.trim());
    if (code) {
      const ticketCode = code.rawValue.trim();
      $('ticket-code').value = ticketCode;
      stopCamera('QR code detected. Verifying ticket…');
      await submitCode(ticketCode);
      return;
    }
  } catch (error) {
    stopCamera('The camera scanner could not read this QR. Enter the ticket code manually.');
    console.error('QR scan failed.', error);
    return;
  } finally {
    scanPending = false;
  }
  if (stream) animationFrame = window.requestAnimationFrame(scanFrame);
}

async function startCamera() {
  if (typeof window.BarcodeDetector !== 'function') {
    setCameraStatus('This browser does not support QR detection. Use the manual ticket-code field.');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    setCameraStatus('Camera access is unavailable in this browser. Use the manual ticket-code field.');
    return;
  }
  $('start-camera').disabled = true;
  setCameraStatus('Requesting camera permission…');
  try {
    detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    $('scanner-video').srcObject = stream;
    $('scanner-video').hidden = false;
    $('camera-placeholder').hidden = true;
    $('stop-camera').disabled = false;
    await $('scanner-video').play();
    setCameraStatus('Point the camera at a confirmed ticket QR code.');
    scanFrame();
  } catch (error) {
    stopCamera(error.name === 'NotAllowedError'
      ? 'Camera permission was denied. You can still enter the ticket code manually.'
      : 'Camera could not be started. You can still enter the ticket code manually.');
    console.error('Could not start the ticket scanner camera.', error);
  }
}

$('ticket-form').addEventListener('submit', event => {
  event.preventDefault();
  submitCode($('ticket-code').value);
});
$('start-camera').addEventListener('click', startCamera);
$('stop-camera').addEventListener('click', () => stopCamera('Camera stopped.'));
window.addEventListener('pagehide', () => stopCamera());
