import { loadTrailer } from './screen.js';
import { getUser } from './auth/session.js';
import { CATS, fmt, seats, rows, state, groupLabel, findGroup, selSeats } from './data.js';
import { paintSeats, setView, viewStats, cam, layoutOffset, getViewSeat, syncAudience } from './scene.js';
import { ApiError } from './api/client.js';
import { getShowSeatMap } from './api/discoveryApi.js';
import { holdSeats } from './api/bookingApi.js';
import { clearActiveHold, getActiveHold, holdExpired, saveActiveHold } from './booking/booking.js';
import { mocksEnabled } from './api/authApi.js';
import { isAuthenticated, openAuthDialog, verifyCurrentSession } from './auth/auth.js';
import { formatShowDateTime, formatShowTime } from './shows/data.js';

// Seat grid, selection, preview strip, suggestions, mini-map and checkout.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = id => document.getElementById(id);
const searchParams = new URLSearchParams(window.location.search);
const suggestedSeatParams = searchParams.getAll('seats');
state.showId = searchParams.get('show')?.trim() || null;
state.show = null;
const seatMapStatus = $('seatStatus');
const cityName = searchParams.get('city') || readSavedCityName();
const showArea = searchParams.get('area');
let checkoutValidationPending = false;
let checkoutResumePending = false;
let seatMapRequestPending = false;
let seatMapLoaded = false;
let seatPollTimer = 0;

function readSavedCityName() {
  try {
    const saved = JSON.parse(localStorage.getItem('movie-ticket-city') || 'null');
    return typeof saved?.name === 'string' ? saved.name : '';
  } catch (error) {
    console.warn('Could not read the selected city.', error);
    return '';
  }
}

function seatPrice(seat) {
  return Number.isFinite(seat.price) ? seat.price : CATS[seat.cat].price;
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

function updateShowContext(show) {
  if (!state.show) loadTrailer(show);
  state.show = show;
  document.querySelector('.ttl h1').textContent = show.title;
  document.querySelector('.ttl p').textContent = [
    show.theatre,
    showArea,
    show.screen,
    cityName,
  ].filter(Boolean).join(' · ');
  document.querySelector('.tag').textContent = show.format;
  document.querySelector('.dpill b').textContent = formatShowDateTime(show.startsAt);
  document.querySelector('#pv .pvtop h2').textContent = show.title;
  document.title = `${show.title} — Select seats`;
  $('times').innerHTML = `<span class="time on">${escapeHtml(formatShowTime(show))}<small>${escapeHtml(show.format)} · ${escapeHtml(show.lang)}</small></span>`;
}

function validateSeatMap(data) {
  if (!data || data.showId !== state.showId || !Array.isArray(data.seats)) {
    throw new Error('The seat map response does not match the selected show.');
  }
  if (![data.movieId, data.title, data.theatre, data.screen, data.cityId, data.startsAt, data.format, data.lang]
    .every(value => typeof value === 'string' && value.length > 0)) {
    throw new Error('The show details response is incomplete.');
  }

  const records = new Map();
  for (const record of data.seats) {
    if (!record || typeof record.seatId !== 'string') {
      throw new Error('The seat map contains a malformed seat entry.');
    }
    const seat = seats.find(item => item.id === record.seatId);
    if (!seat || records.has(record.seatId)) {
      throw new Error(`The seat map contains an invalid or duplicate seat ID: ${record.seatId}.`);
    }
    if (record.category !== seat.cat) {
      throw new Error(`The category for seat ${record.seatId} does not match the theatre layout.`);
    }
    if (!Number.isInteger(record.pricePaise) || record.pricePaise !== CATS[seat.cat].price * 100) {
      throw new Error(`The price for seat ${record.seatId} does not match the theatre layout.`);
    }
    if (!['AVAILABLE', 'HELD', 'BOOKED'].includes(record.status)) {
      throw new Error(`Seat ${record.seatId} has an unsupported availability status.`);
    }
    records.set(record.seatId, record);
  }

  if (!mocksEnabled && records.size !== seats.length) {
    throw new Error(`The live seat map must include all ${seats.length} seats.`);
  }
  if (!records.size) throw new Error('The seat map did not include any seats.');

  return records;
}

function activeHold() {
  const saved = getActiveHold();
  if (saved?.context.ownerId && saved.context.ownerId !== getUser()?.id) return null;
  if (!saved) return null;
  if (holdExpired(saved.hold)) {
    clearActiveHold();
    return null;
  }
  return saved;
}

function activeHoldForShow() {
  const saved = activeHold();
  return saved?.hold.showId === state.showId ? saved : null;
}

function applySeatMap(data, { preserveSelection = false } = {}) {
  const records = validateSeatMap(data);
  const savedHold = activeHoldForShow();
  const ownSeatIds = new Set(savedHold?.hold.seatIds || []);
  const selectionBeforeRefresh = preserveSelection ? [...state.sel] : [];
  let availabilityChanged = false;
  seats.forEach(seat => {
    const record = records.get(seat.id);
    const previousTaken = seat.taken;
    seat.status = record?.status || 'UNAVAILABLE';
    if (ownSeatIds.has(seat.id)) seat.status = 'HELD';
    seat.taken = seat.status !== 'AVAILABLE' && !ownSeatIds.has(seat.id);
    seat.price = record ? record.pricePaise / 100 : CATS[seat.cat].price;
    availabilityChanged = availabilityChanged || previousTaken !== seat.taken;
  });
  const selectedIds = savedHold ? savedHold.hold.seatIds : selectionBeforeRefresh;
  state.sel = selectedIds.filter(id => {
    const seat = seats.find(item => item.id === id);
    return seat && (!seat.taken || ownSeatIds.has(id));
  });
  if (savedHold) state.tickets = savedHold.hold.seatIds.length;
  state.hoverGroup = null;
  updateShowContext(data);
  if (availabilityChanged) syncAudience();
  seatMapLoaded = true;
  seatMapStatus.textContent = 'Seat availability is up to date.';
  $('retrySeatMap').hidden = true;
}

async function loadSeatMap({ preserveSelection = false, quiet = false, forceRefresh = false } = {}) {
  if (seatMapRequestPending) {
    if (!forceRefresh) return;
    await new Promise(resolve => {
      const waitForCurrentRequest = () => {
        if (!seatMapRequestPending) resolve();
        else window.setTimeout(waitForCurrentRequest, 40);
      };
      waitForCurrentRequest();
    });
    return loadSeatMap({ preserveSelection, quiet });
  }
  $('retrySeatMap').hidden = true;
  if (!state.showId) {
    seatMapStatus.textContent = 'Choose a showtime before selecting seats.';
    document.querySelector('.ttl h1').textContent = 'Select a showtime';
    document.querySelector('.ttl p').textContent = 'Return to showtimes to choose a movie and session.';
    document.querySelector('.tag').textContent = '';
    document.querySelector('.dpill b').textContent = 'No show selected';
    document.querySelector('#pv .pvtop h2').textContent = 'Select a showtime';
    $('times').replaceChildren();
    $('maphelp').textContent = 'No showtime selected. Return to showtimes to choose one.';
    if (!quiet) render();
    return;
  }

  seatMapRequestPending = true;
  if (!quiet) {
    seatMapStatus.textContent = 'Loading live seat availability…';
    $('maphelp').textContent = `Loading seats for show ${state.showId}.`;
  }
  const selectionBeforeRefresh = [...state.sel];
  try {
    const firstLoad = !seatMapLoaded;
    const data = await getShowSeatMap(state.showId);
    applySeatMap(data, { preserveSelection });
    const removed = selectionBeforeRefresh.filter(id => !state.sel.includes(id));
    if (removed.length) toast(`Unavailable seats removed: ${removed.join(', ')}.`);
    if (firstLoad && !activeHoldForShow()) restoreSuggestedSeats();
    render();
    if (state.sel.length && !preserveSelection) setView(selSeats());
    if (!quiet) $('maphelp').textContent = 'Seat map. Use the arrow keys to move between available seats and Enter to select.';
  } catch (error) {
    if (!seatMapLoaded) {
      seats.forEach(seat => {
        seat.status = 'UNAVAILABLE';
        seat.taken = true;
      });
      state.sel = [];
      syncAudience();
      document.querySelector('.ttl h1').textContent = 'Show unavailable';
      document.querySelector('.ttl p').textContent = 'Show details could not be verified.';
      document.querySelector('.tag').textContent = '';
      document.querySelector('.dpill b').textContent = 'Availability unavailable';
      document.querySelector('#pv .pvtop h2').textContent = 'Show unavailable';
      $('times').replaceChildren();
      document.title = 'Show unavailable — Select seats';
      $('maphelp').textContent = 'Seat selection is disabled because availability could not be verified.';
    }
    render();
    seatMapStatus.textContent = `Seat availability could not be refreshed. ${error.message}`;
    $('retrySeatMap').hidden = false;
    console.error('Show seat map request failed.', error);
  } finally {
    seatMapRequestPending = false;
    scheduleSeatPolling();
  }
}
$('retrySeatMap').addEventListener('click', () => loadSeatMap({ preserveSelection: true }));

function scheduleSeatPolling() {
  clearTimeout(seatPollTimer);
  if (!state.showId || document.hidden) return;
  seatPollTimer = window.setTimeout(async () => {
    await loadSeatMap({ preserveSelection: true, quiet: true });
  }, 10000);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(seatPollTimer);
    return;
  }
  loadSeatMap({ preserveSelection: true, quiet: true });
});

window.addEventListener('storage', event => {
  if (event.key !== 'movie-ticket-booking-changed' || !event.newValue) return;
  try {
    const change = JSON.parse(event.newValue);
    if (change.showId === state.showId) loadSeatMap({ preserveSelection: true, quiet: true });
  } catch (error) {
    console.warn('Could not read the booking availability notification.', error);
  }
});

window.addEventListener('auth:authenticated', () => {
  if (!checkoutResumePending) return;
  checkoutResumePending = false;
  openSheet();
});
window.addEventListener('auth:cancelled', () => { checkoutResumePending = false; });

// seat map
// "Bestseller": free seats with the top view scores (centre of the sweet-spot rows)
function markBest() {
  if (seats[0].best !== undefined) return;
  const sc = seats.map(s => [s, viewStats([s]).score]);
  const cut = sc.map(x => x[1]).sort((a,b) => b-a)[Math.floor(seats.length * 0.18)];
  sc.forEach(([s, v]) => s.best = v >= cut);
}
const XICON = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
let focusId = null;
function seatBtn(s, selSet, hovSet, strip=false) {
  const sel = selSet.has(s.id);
  const cls = ['s']; if (s.rec) cls.push('rec'); if (s.taken) cls.push('t'); else if (s.best) cls.push('best');
  if (sel) cls.push('sel'); else if (hovSet.has(s.id)) cls.push('h');
  const label = `Row ${s.row.id} seat ${s.num}, ${CATS[s.cat].name} ${fmt(seatPrice(s))}, ${s.status === 'AVAILABLE' ? 'available' : s.status.toLowerCase()}${s.best && !s.taken ? ', bestseller' : ''}${sel ? ', selected' : ''}`;
  const tab = strip ? '' : ` tabindex="${s.id === focusId ? 0 : -1}"`;
  return `<button class="${cls.join(' ')}" data-id="${s.id}"${tab}${s.taken ? ' aria-disabled="true"' : ''} aria-pressed="${sel}" aria-label="${label}">${s.taken ? XICON : (sel || strip ? s.num : '')}</button>`;
}
function rowHtml(row, selSet, hovSet, extra='', strip=false) {
  return `<div class="row ${extra}"><span class="rl">${row.id}</span>${row.blocks.map((b, i) =>
    `<div class="blk">${b.map(s => seatBtn(s, selSet, hovSet, strip)).join('')}</div>${i < row.blocks.length-1 ? '<div class="gap"></div>' : ''}`).join('')}<span class="rl">${row.id}</span></div>`;
}
function renderMap() {
  markBest();
  if (!focusId || !seats.find(s => s.id === focusId)) focusId = state.sel[0] || seats.find(s => !s.taken)?.id || seats[0].id;
  const selSet = new Set(state.sel), hovSet = new Set((state.hoverGroup||[]).map(s => s.id));
  let html = '', last = '';
  rows.forEach(row => {
    if (row.cat !== last) { const c = CATS[row.cat]; html += `<div class="cat"><span><b>${fmt(c.price)}</b> &nbsp;${c.name}</span><span>${row.cat==='recliner'?'Motorised · Blanket service':row.cat==='prime'?'Best view':'Front rows'}</span></div>`; last = row.cat; }
    html += rowHtml(row, selSet, hovSet);
  });
  $('map').innerHTML = html;
  requestAnimationFrame(drawMini);
}
// Preview seat strip: every row, vertically scrollable, snapping one active row to the centre
let stripRow = 4, stripSelKey = '';
function renderStrip() {
  const ss = selSeats();
  const key = state.sel.join(',');
  if (ss.length && key !== stripSelKey) stripRow = rows.indexOf(ss[0].row); // jump to a new selection's row
  stripSelKey = key;
  const selSet = new Set(state.sel), hovSet = new Set();
  const el = $('strip');
  el.innerHTML = rows.map((r, k) => rowHtml(r, selSet, hovSet, k === stripRow ? '' : 'ghost', true)).join('');
  scrollStripTo(stripRow, false);
  markStrip();
}
function stripPitch() { const r = $('strip').querySelector('.row'); return r ? r.offsetHeight : 30; }
function scrollStripTo(i, smooth = true) {
  const el = $('strip'); stripRow = clamp(i, 0, rows.length - 1);
  el.scrollTo({ top: stripRow * stripPitch(), behavior: smooth ? 'smooth' : 'instant' });
}
function markStrip() {
  const el = $('strip');
  [...el.children].forEach((r, k) => r.classList.toggle('ghost', k !== stripRow));
  const r = rows[stripRow], c = CATS[r.cat];
  $('rowtag').innerHTML = `<b>Row ${r.id}</b>· ${c.name} · ${fmt(c.price)}`;
  $('rUp').disabled = stripRow === 0; $('rDn').disabled = stripRow === rows.length - 1;
}
$('strip').addEventListener('scroll', () => {
  const i = clamp(Math.round($('strip').scrollTop / stripPitch()), 0, rows.length - 1);
  if (i !== stripRow) { stripRow = i; markStrip(); }
}, { passive:true });
$('rUp').onclick = () => scrollStripTo(stripRow - 1);
$('rDn').onclick = () => scrollStripTo(stripRow + 1);
function renderSummary() {
  const ss = selSeats();
  const total = ss.reduce((a, s) => a + seatPrice(s), 0);
  const savedHold = activeHold();
  const hold = savedHold?.hold.showId === state.showId ? savedHold : null;
  const html = ss.length
    ? `<span><b>Row ${ss[0].row.id}</b> <span class="m">· Seats ${ss.map(s=>s.num).join('–')}</span></span><span class="m">${ss.length} × ${fmt(seatPrice(ss[0]))}</span>`
    : `<span class="m">Select ${state.tickets} seat${state.tickets>1?'s':''} — hover to preview the view</span><span></span>`;
  $('sum').innerHTML = html; $('sum2').innerHTML = html;
  const label = hold
    ? 'Continue checkout'
    : savedHold
      ? 'Finish existing booking'
    : checkoutValidationPending
      ? 'Securing seats…'
      : ss.length ? `Book seats · ${fmt(total)}` : 'Book seats';
  $('bBook').textContent = label; $('bBook2').textContent = label;
  $('bBook').disabled = $('bBook2').disabled = checkoutValidationPending
    || (!savedHold && ss.length !== state.tickets);
  $('bBook').setAttribute('aria-busy', String(checkoutValidationPending));
  $('bBook2').setAttribute('aria-busy', String(checkoutValidationPending));
  $('pvsub').textContent = `${state.show ? formatShowDateTime(state.show.startsAt) : 'Select a showtime'}${state.show ? ` · ${state.show.screen}` : ''}${ss.length ? ' · ' + groupLabel(ss) : ''}`;
}
function renderSteppers() {
  const html = `<button data-d="-1" aria-label="Fewer">−</button><span>${state.tickets} ticket${state.tickets>1?'s':''}</span><button data-d="1" aria-label="More">+</button>`;
  $('stepB').innerHTML = html; $('stepC').innerHTML = html;
}
// ---- floating mini-map: whole hall at a glance + where you are in the list
function drawMini() {
  const wrap = $('mapwrap'), mini = $('mini'), c = $('miniC');
  const overflow = wrap.scrollHeight > wrap.clientHeight + 6;
  mini.classList.toggle('on', overflow && state.mode === 'map');
  if (!overflow) return;
  const mapEl = $('map'), btns = mapEl.querySelectorAll('.s');
  const W = wrap.scrollWidth, H = wrap.scrollHeight;
  const cw = 66, ch = Math.round(cw * H / W);
  const dpr = devicePixelRatio || 1;
  c.width = cw * dpr; c.height = ch * dpr; c.style.height = ch + 'px';
  const g = c.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, cw, ch);
  const k = cw / W;
  g.fillStyle = 'rgba(180,180,190,.5)'; g.fillRect(cw*0.15, 2, cw*0.7, 1.5); // screen
  btns.forEach(b => {
    const cl = b.classList;
    g.fillStyle = cl.contains('sel') ? '#1fc46e' : cl.contains('t') ? '#2c2c32' : cl.contains('best') ? '#d6dfda' : '#77777f';
    g.fillRect(b.offsetLeft * k, b.offsetTop * k, Math.max(1.4, b.offsetWidth * k), Math.max(1.4, b.offsetHeight * k));
  });
  mini.style.top = (wrap.offsetTop + 10) + 'px';
  syncMini();
}
function syncMini() {
  const wrap = $('mapwrap'), v = $('miniV'), c = $('miniC');
  const ch = c.offsetHeight, H = wrap.scrollHeight;
  v.style.top = (5 + wrap.scrollTop / H * ch) + 'px';
  v.style.height = Math.max(8, wrap.clientHeight / H * ch) + 'px';
}
$('mapwrap').addEventListener('scroll', syncMini, { passive:true });
{ // tap or drag on the mini-map to jump
  const mini = $('mini'); let on = false;
  const go = e => { const r = $('miniC').getBoundingClientRect(), w = $('mapwrap');
    const f = clamp((e.clientY - r.top) / r.height, 0, 1);
    w.style.scrollBehavior = on === 'drag' ? 'auto' : 'smooth';
    w.scrollTop = f * w.scrollHeight - w.clientHeight / 2; };
  mini.addEventListener('pointerdown', e => { on = 'tap'; mini.setPointerCapture(e.pointerId); go(e); });
  mini.addEventListener('pointermove', e => { if (on) { on = 'drag'; go(e); } });
  mini.addEventListener('pointerup', () => { on = false; $('mapwrap').style.scrollBehavior = 'smooth'; });
}
new ResizeObserver(() => drawMini()).observe($('mapwrap'));
$('panel').addEventListener('transitionend', drawMini);

/* ---------- Best available + better-seat upsell ---------- */
function allGroups() {
  const seen = new Set(), out = [];
  seats.forEach(s => { const g = findGroup(s); if (!g || seen.has(g[0].id)) return; seen.add(g[0].id);
    out.push({ g, st: viewStats(g), price: seatPrice(g[0]) }); });
  return out;
}
function bestGroup() {
  let b = null;
  allGroups().forEach(o => { if (!b || o.st.score > b.st.score || (o.st.score === b.st.score && o.price < b.price)) b = o; });
  return b;
}
// For side / front picks: the cheapest group of the same size with a clearly better view
function suggestion(arr) {
  if (!arr.length) return null;
  const cur = viewStats(arr);
  if (cur.score >= 75) return null;
  const c = allGroups().filter(o => o.st.score >= Math.max(cur.score + 15, 75));
  if (!c.length) return null;
  c.sort((a, b) => (a.price - b.price) || (b.st.score - a.st.score));
  return { ...c[0], cur, extra: c[0].price - seatPrice(arr[0]) };
}
function renderBest() {
  const b = bestGroup(), btn = $('bBest');
  const ss = selSeats();
  const already = b && ss.length && b.g.every(s => state.sel.includes(s.id));
  // shown only before any seats are chosen; after that, "Switch to better seats?" covers it
  btn.hidden = !b || ss.length > 0 || Boolean(activeHold());
  const n = state.tickets;
  btn.innerHTML = `<span class="bz"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg></span><span>Choose the best ${n > 1 ? n + ' seats' : 'seat'} for me</span>`;
  btn.removeAttribute('aria-label');
}
let upsDismissed = '', upsShownKey = '', upsTimer = 0;
function renderUpsell() {
  const ss = selSeats(), sug = suggestion(ss), key = state.sel.join(',');
  if (!sug || upsDismissed === key) { clearTimeout(upsTimer); $('ups').classList.remove('show'); $('ups').innerHTML = ''; $('ups2').innerHTML = ''; return; }
  const why = sug.cur.off > 18 ? 'You’ll be watching at a steep side angle.' : sug.cur.hfov > 60 ? 'You’ll be very close to the screen.' : 'The view from there is limited.';
  const extra = sug.extra > 0 ? `+${fmt(sug.extra)} per ticket` : sug.extra < 0 ? `${fmt(-sug.extra)} cheaper per ticket` : 'the same price';
  const ids = sug.g.map(s => s.id).join(',');
  const info = `${why} ${groupLabel(sug.g)} has a better view, ${extra}.`;
  const line = `<span>Switch to better seats?</span><button data-switch="${ids}" title="${info}" aria-label="Switch to better seats: ${info}">Switch</button><button class="x2" data-keep aria-label="No thanks, keep my seats">✕</button>`;
  $('ups').innerHTML = `<div><div class="ups2 inpanel" role="region" aria-label="Better seats available">${line}</div></div>`;
  // same selection already revealed: keep it visible; new selection: reveal after the Preview cue (2.1s) + a beat
  if (upsShownKey === key) $('ups').classList.add('show');
  else {
    $('ups').classList.remove('show'); clearTimeout(upsTimer);
    upsTimer = setTimeout(() => { if (state.sel.join(',') === key) { upsShownKey = key; $('ups').classList.add('show'); } }, 3500);
  }
  $('ups2').innerHTML = `<div class="ups2" role="region" aria-label="Better seats available">${line}</div>`;
}
const scoreWord = s => s >= 85 ? 'Sweet spot' : s >= 65 ? 'Great' : s >= 45 ? 'Good' : 'Poor';
let toastT = 0;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
let cuedKey = '';
function cuePreview() {
  const btn = $('bPrev'), key = state.sel.join(',');
  btn.classList.toggle('cue', !!key);
  if (!key || key === cuedKey) { if (!key) cuedKey = ''; return; }
  cuedKey = key;
  btn.classList.remove('sweep'); void btn.offsetWidth; btn.classList.add('sweep'); // restart the one-shot
}
function selectGroup(g, msg) {
  const keep = $('map').contains(document.activeElement);
  state.sel = g ? g.map(s => s.id) : []; state.hoverGroup = null; tip.style.opacity = 0;
  if (g) focusId = g[0].id;
  document.body.classList.remove('expanded');
  render(); setView(state.sel.length ? selSeats() : null);
  if (keep) { const b = $('map').querySelector(`[data-id="${focusId}"]`); b && b.focus({ preventScroll:true }); }
  if (msg) toast(msg);
}
$('bBest').onclick = () => { const b = bestGroup(); if (b) selectGroup(b.g); };
document.addEventListener('click', e => {
  if (activeHold()) return;
  const sw = e.target.closest('[data-switch]');
  if (sw) { selectGroup(sw.dataset.switch.split(',').map(id => seats.find(s => s.id === id)), 'Switched to the better view'); return; }
  if (e.target.closest('[data-keep]')) { upsDismissed = state.sel.join(','); renderUpsell(); }
});

function render() { renderMap(); renderStrip(); renderSummary(); renderSteppers(); renderBest(); renderUpsell(); paintSeats(); cuePreview(); }
function restoreSuggestedSeats() {
  if (!suggestedSeatParams.length) return;
  if (suggestedSeatParams.length !== 1) {
    toast('Suggested seats are invalid. Please choose seats again.');
    return;
  }

  const ids = suggestedSeatParams[0].split(',').map(id => id.trim());
  if (!ids.length || ids.length > 8 || ids.some(id => !id) || new Set(ids).size !== ids.length) {
    toast('Suggested seats are invalid. Please choose seats again.');
    return;
  }

  const suggested = ids.map(id => seats.find(seat => seat.id === id));
  if (suggested.some(seat => !seat || seat.taken)) {
    toast('Some suggested seats are unavailable. Please choose seats again.');
    return;
  }

  state.tickets = suggested.length;
  state.sel = suggested.map(seat => seat.id);
  focusId = state.sel[0];
}
render();
loadSeatMap();

// stepper
document.addEventListener('click', e => {
  const b = e.target.closest('.stepper button'); if (!b) return;
  if (activeHold()) { toast('Finish your active booking before changing seats.'); return; }
  state.tickets = clamp(state.tickets + +b.dataset.d, 1, 8);
  // try to keep the current selection by re-fitting the group
  const ss = selSeats();
  if (ss.length) { const g = findGroup(ss[0]); state.sel = g ? g.map(s => s.id) : []; if (!g) toast(`No ${state.tickets} seats together there — pick again or use Best available`); }
  render(); setView(state.sel.length ? selSeats() : null);
});

// seat hover/click (map + strip)
const tip = $('tip');
let hoverTimer = 0;
function onSeatHover(e) {
  const b = e.target.closest('.s');
  if (!b) return;
  const s = seats.find(q => q.id === b.dataset.id);
  if (s.taken) return;
  const g = findGroup(s);
  state.hoverGroup = g;
  document.querySelectorAll('#map .s.h, #strip .s.h').forEach(x => x.classList.remove('h'));
  if (g) g.forEach(q => document.querySelectorAll(`[data-id="${q.id}"]`).forEach(el => !el.classList.contains('sel') && el.classList.add('h')));
  const r = b.getBoundingClientRect();
  tip.style.left = r.left + r.width/2 + 'px'; tip.style.top = r.top + 'px';
  tip.innerHTML = g ? `${groupLabel(g)}<small>${fmt(seatPrice(s) * g.length)}</small>` : `No ${state.tickets} seats together here`;
  tip.style.opacity = 1;
  paintSeats();
  // hover only highlights in the zoomed-out view; camera moves on selection
  if (state.mode === 'map' && getViewSeat() && !state.sel.length) setView(null);
}
function onSeatLeave(e) {
  if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.s')) return;
  tip.style.opacity = 0; state.hoverGroup = null;
  document.querySelectorAll('.s.h').forEach(x => x.classList.remove('h'));
  paintSeats();
}
function onSeatClick(e) {
  const b = e.target.closest('.s'); if (!b) return;
  if (activeHold()) { toast('Finish your active booking before changing seats.'); return; }
  const s = seats.find(q => q.id === b.dataset.id);
  if (s.taken) { toast(`Row ${s.row.id} seat ${s.num} is ${s.status.toLowerCase()}`); return; }
  if (state.sel.includes(s.id)) { selectGroup(null); return; }
  const g = findGroup(s); if (!g) { toast(`No ${state.tickets} seats together there`); return; }
  selectGroup(g);
}
// keyboard: one tab stop for the grid, arrow keys move between seats
$('map').addEventListener('focusin', e => { const b = e.target.closest('.s'); if (b) { focusId = b.dataset.id; onSeatHover({ target: b }); } });
$('map').addEventListener('focusout', e => { if (!$('map').contains(e.relatedTarget)) onSeatLeave({ relatedTarget: null }); });
$('map').addEventListener('keydown', e => {
  const b = e.target.closest('.s'); if (!b) return;
  const s = seats.find(q => q.id === b.dataset.id); let t = null;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') t = s.row.seats[s.row.seats.indexOf(s) + (e.key === 'ArrowLeft' ? -1 : 1)];
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const r = rows[rows.indexOf(s.row) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (r) t = r.seats.reduce((a, c) => Math.abs(c.x - s.x) < Math.abs(a.x - s.x) ? c : a);
  } else if (e.key === 'Home') t = s.row.seats[0];
  else if (e.key === 'End') t = s.row.seats[s.row.seats.length - 1];
  if (!t) return;
  e.preventDefault();
  b.tabIndex = -1;
  const nb = $('map').querySelector(`[data-id="${t.id}"]`); nb.tabIndex = 0; nb.focus(); nb.scrollIntoView({ block:'nearest' });
});
$('grab').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.body.classList.toggle('expanded'); } });
for (const el of [$('map'), $('strip')]) {
  el.addEventListener('pointerover', onSeatHover);
  el.addEventListener('pointerout', onSeatLeave);
  el.addEventListener('click', onSeatClick);
}

// mode switching
function enterPreview() {
  state.mode = 'preview'; document.body.classList.add('preview');
  if (!state.sel.length && !activeHold()) {
    // auto-pick the best available group for a delightful first look
    let best = null, bs = -1;
    seats.forEach(s => { const g = findGroup(s); if (g) { const sc = viewStats(g).score; if (sc > bs) { bs = sc; best = g; } } });
    if (best) state.sel = best.map(s => s.id);
  }
  render(); setView(selSeats()); layoutOffset();
  cam.tYaw = cam.tPitch = 0;
  $('look').classList.add('show'); setTimeout(() => $('look').classList.remove('show'), 3200);
}
function exitPreview() {
  state.mode = 'map'; document.body.classList.remove('preview');
  cam.tYaw = cam.tPitch = 0; layoutOffset(); render();
}
$('bPrev').onclick = enterPreview;
// bottom sheet: tap or swipe the grabber to expand / collapse (phones)
{ let y0 = null; const g = $('grab');
  g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointerup', e => { if (y0 === null) return; const dy = e.clientY - y0; y0 = null;
    if (Math.abs(dy) < 8) document.body.classList.toggle('expanded');
    else document.body.classList.toggle('expanded', dy < 0); });
}
$('bSeats').onclick = exitPreview;
addEventListener('keydown', e => { if (e.key === 'Escape' && state.mode === 'preview') exitPreview(); });

// checkout
async function openSheet() {
  if (checkoutValidationPending) return;
  const existingHold = activeHold();
  const hasActiveHold = existingHold && !holdExpired(existingHold.hold);
  if (!hasActiveHold && (!selSeats().length || !state.show)) return;
  if (!isAuthenticated()) {
    checkoutResumePending = true;
    openAuthDialog('login', 'Sign in to continue. Your selected seats will stay here.');
    return;
  }
  checkoutResumePending = true;
  checkoutValidationPending = true;
  renderSummary();

  try {
    const verified = await verifyCurrentSession();
    if (!verified) {
      checkoutResumePending = false;
      if (!isAuthenticated()) {
        checkoutResumePending = true;
        openAuthDialog('login', 'Sign in to continue. Your selected seats will stay here.');
      } else {
        toast('Your session changed. Verify it again before checkout.');
      }
      return;
    }

    checkoutResumePending = false;
    if (hasActiveHold && !holdExpired(existingHold.hold)) {
      const url = new URL('./checkout.html', window.location.href);
      url.searchParams.set('bookingId', existingHold.hold.bookingId);
      window.location.assign(url);
      return;
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    checkoutResumePending = false;
    toast(error instanceof TypeError
      ? 'Could not reach the sign-in service. Check your connection and try again.'
      : 'Could not verify your session. Checkout is unavailable right now.');
    console.error('Checkout session verification failed.', error);
    return;
  } finally {
    checkoutValidationPending = false;
    renderSummary();
  }

  if (existingHold && holdExpired(existingHold.hold)) clearActiveHold();
  const selected = selSeats();
  if (!selected.length) return;
  checkoutValidationPending = true;
  renderSummary();
  try {
    const hold = await holdSeats(state.showId, selected.map(seat => seat.id));
    const returnedSeatIds = new Set(hold?.seatIds || []);
    if (!hold
      || hold.showId !== state.showId
      || hold.status !== 'HELD'
      || !Array.isArray(hold.seatIds)
      || hold.seatIds.length !== selected.length
      || returnedSeatIds.size !== selected.length
      || selected.some(seat => !returnedSeatIds.has(seat.id))
      || typeof hold.bookingId !== 'string'
      || !hold.bookingId
      || !Number.isInteger(hold.totalPaise)
      || !Number.isFinite(Date.parse(hold.expiresAt))) {
      throw new Error('The server returned a booking hold that does not match your selected seats.');
    }
    saveActiveHold(hold, {
      title: state.show.title,
      theatre: state.show.theatre,
      screen: state.show.screen,
      startsAt: state.show.startsAt,
      format: state.show.format,
      lang: state.show.lang,
      ownerId: getUser()?.id,
      cityId: state.show.cityId,
      movieId: state.show.movieId,
      cityName,
      area: showArea || '',
    });
    const url = new URL('./checkout.html', window.location.href);
    url.searchParams.set('bookingId', hold.bookingId);
    window.location.assign(url);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return;
    if (error instanceof ApiError && error.status === 409) {
      await loadSeatMap({ preserveSelection: true, quiet: true, forceRefresh: true });
      const conflicted = error.seatIds.length ? error.seatIds.join(', ') : 'Some selected seats';
      toast(`${conflicted} became unavailable. Availability was refreshed; choose seats again.`);
    } else if (error instanceof ApiError && error.status === 400) {
      toast(`The seat selection was rejected: ${error.message}`);
    } else if (error instanceof ApiError && error.status === 403) {
      toast('Your account is not permitted to reserve these seats.');
    } else if (error instanceof ApiError && error.status === 404) {
      toast('This show is no longer available. Return to showtimes and choose another session.');
    } else if (error instanceof ApiError && error.status === 410) {
      toast('The seat hold expired. Refresh availability and choose seats again.');
      await loadSeatMap({ preserveSelection: true, quiet: true });
    } else {
      toast(error instanceof TypeError
        ? 'Could not reach the booking service. Check your connection and try again.'
        : error.message || 'Seats could not be reserved. Please try again.');
      console.error('Seat hold request failed.', error);
    }
  } finally {
    checkoutValidationPending = false;
    renderSummary();
  }
}
$('bBook').onclick = openSheet; $('bBook2').onclick = openSheet;
