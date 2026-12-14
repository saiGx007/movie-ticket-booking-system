import { getCities } from '../api/discoveryApi.js';
import './cityPicker.css';

const STORAGE_KEY = 'movie-ticket-city';
const reverseGeocodingUrl = import.meta.env.VITE_REVERSE_GEOCODING_URL || '';
let cities = [];
let selectedCity = null;
let trigger = null;
let overlay = null;
let list = null;
let search = null;
let status = null;
let locationButton = null;
let onChange = () => {};
let previousFocus = null;

const normalize = value => String(value || '').trim().toLocaleLowerCase();
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function storedCity() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return saved && typeof saved.cityId === 'string' && typeof saved.name === 'string'
      ? saved
      : null;
  } catch (error) {
    console.warn('Could not read the saved city selection.', error);
    return null;
  }
}

function renderTrigger() {
  if (!trigger) return;
  const label = trigger.querySelector('[data-city-name]');
  if (label) label.textContent = selectedCity?.name || 'Choose city';
  trigger.setAttribute('aria-label', `City: ${selectedCity?.name || 'Choose city'}`);
}

function renderCities() {
  if (!list) return;
  const query = normalize(search.value);
  const matches = cities.filter(city => normalize(city.name).includes(query));
  list.innerHTML = matches.length
    ? matches.map(city => `<button class="city-option" type="button" role="option" data-city-id="${escapeHtml(city.cityId)}" aria-selected="${city.cityId === selectedCity?.cityId}">${escapeHtml(city.name)}</button>`).join('')
    : '<p class="city-empty">No cities match your search.</p>';
}

function setStatus(message, kind = 'info') {
  status.textContent = message;
  status.dataset.kind = kind;
  status.hidden = !message;
}

function openDialog() {
  if (!overlay) return;
  previousFocus = document.activeElement;
  overlay.hidden = false;
  document.body.classList.add('city-dialog-open');
  search.value = '';
  renderCities();
  search.focus();
}

function closeDialog() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.classList.remove('city-dialog-open');
  if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
}

function chooseCity(city) {
  const previous = selectedCity;
  selectedCity = city;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(city));
  renderTrigger();
  closeDialog();
  renderCities();
  if (previous?.cityId !== city.cityId) onChange(city, previous);
}

function geolocationMessage(error) {
  if (error.code === 1) return 'Location permission was denied. Choose a city from the list instead.';
  if (error.code === 2) return 'Your location could not be determined. Choose a city manually.';
  if (error.code === 3) return 'Location lookup timed out. Choose a city manually or try again.';
  return 'Location is unavailable. Choose a city manually.';
}

// Approximate city centres for local demos without reverse geocoding.
// Restrict matches to nearby supported cities, never send coordinates off-device.
function nearbyCity({ latitude, longitude }) {
  const centres = {
    Hyderabad: [17.385, 78.487], Mumbai: [19.076, 72.878],
    Bengaluru: [12.972, 77.595], Chennai: [13.083, 80.271],
    Delhi: [28.614, 77.209], Pune: [18.52, 73.857], Kolkata: [22.573, 88.364],
  };
  return cities.find(({ name }) => {
    const centre = centres[name];
    if (!centre) return false;
    const east = (longitude - centre[1]) * Math.cos(latitude * Math.PI / 180);
    return Math.hypot(latitude - centre[0], east) * 111 <= 35;
  });
}

function locate() {
  if (!navigator.geolocation) {
    setStatus('This browser does not support location. Choose a city from the list.', 'error');
    return;
  }

  locationButton.disabled = true;
  locationButton.setAttribute('aria-busy', 'true');
  setStatus('Finding your city…');
  navigator.geolocation.getCurrentPosition(async position => {
    try {
      if (!reverseGeocodingUrl) {
        const city = nearbyCity(position.coords);
        if (city) chooseCity(city);
        else setStatus('No supported city nearby. Choose a city from the list.', 'error');
        return;
      }

      const url = new URL(reverseGeocodingUrl, window.location.href);
      url.searchParams.set('lat', String(position.coords.latitude));
      url.searchParams.set('lon', String(position.coords.longitude));
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Location service returned ${response.status}.`);
      const place = await response.json();
      const address = place.address || place;
      const name = address.city || address.town || address.village || address.municipality || place.name;
      const city = cities.find(item => normalize(item.name) === normalize(name));
      if (!city) {
        setStatus(name
          ? `We do not serve ${name}. Choose a supported city below.`
          : 'Your location did not resolve to a supported city. Choose manually.',
        'error');
        return;
      }
      chooseCity(city);
    } catch (error) {
      setStatus('Could not look up your location. Choose a city manually or try again.', 'error');
      console.error('Reverse geocoding failed.', error);
    } finally {
      locationButton.disabled = false;
      locationButton.removeAttribute('aria-busy');
    }
  }, error => {
    setStatus(geolocationMessage(error), 'error');
    locationButton.disabled = false;
    locationButton.removeAttribute('aria-busy');
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

function createDialog() {
  overlay = document.createElement('div');
  overlay.className = 'city-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <section class="city-dialog" role="dialog" aria-modal="true" aria-labelledby="city-title">
      <button class="city-close" type="button" aria-label="Close city selection" data-city-close>×</button>
      <p class="city-eyebrow">Your cinema, your city</p>
      <h2 id="city-title">Where are you watching?</h2>
      <p class="city-intro">Choose a city to see movies and showtimes near you.</p>
      <button class="city-locate" type="button" data-city-locate>Use my current location</button>
      <p class="city-status" role="status" aria-live="polite" hidden></p>
      <label class="city-search-label" for="city-search">Or search cities</label>
      <input id="city-search" class="city-search" type="search" autocomplete="off" placeholder="Search cities" />
      <div class="city-list" role="listbox" aria-label="Available cities"></div>
      <button class="city-retry" type="button" data-city-retry hidden>Retry loading cities</button>
    </section>`;
  document.body.append(overlay);
  list = overlay.querySelector('.city-list');
  search = overlay.querySelector('#city-search');
  status = overlay.querySelector('.city-status');
  locationButton = overlay.querySelector('[data-city-locate]');

  trigger.addEventListener('click', openDialog);
  search.addEventListener('input', renderCities);
  overlay.addEventListener('click', event => {
    if (event.target === overlay || event.target.closest('[data-city-close]')) closeDialog();
    const option = event.target.closest('[data-city-id]');
    if (option) {
      const city = cities.find(item => item.cityId === option.dataset.cityId);
      if (city) chooseCity(city);
    }
    if (event.target.closest('[data-city-locate]')) locate();
    if (event.target.closest('[data-city-retry]')) loadCities();
  });
  document.addEventListener('keydown', event => {
    if (overlay.hidden) return;
    if (event.key === 'Escape') closeDialog();
    if (event.key === 'Tab') {
      const focusable = [...overlay.querySelectorAll('button:not([disabled]), input')]
        .filter(element => !element.hidden);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

async function loadCities() {
  const retry = overlay.querySelector('[data-city-retry]');
  retry.hidden = true;
  setStatus('Loading cities…');
  try {
    const result = await getCities();
    cities = result.filter(city =>
      city && typeof city.cityId === 'string' && typeof city.name === 'string');
    if (!cities.length) throw new Error('The city service returned no usable cities.');

    const saved = storedCity();
    const match = cities.find(city => city.cityId === saved?.cityId);
    if (match) {
      selectedCity = match;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(match));
    } else if (saved) {
      localStorage.removeItem(STORAGE_KEY);
      selectedCity = null;
    }
    renderTrigger();
    renderCities();
    setStatus('');
    if (selectedCity) onChange(selectedCity, null);
    else openDialog();
  } catch (error) {
    setStatus('Could not load cities. Try again, or use a previously selected city.', 'error');
    retry.hidden = false;
    const saved = storedCity();
    if (saved) {
      selectedCity = saved;
      renderTrigger();
      onChange(selectedCity, null);
    } else {
      openDialog();
    }
    console.error('City list request failed.', error);
  }
}

export function getSelectedCity() {
  return selectedCity;
}

export async function mountCityPicker({ buttonId = 'city', onCityChange = () => {} } = {}) {
  trigger = document.getElementById(buttonId);
  if (!trigger) return null;
  onChange = onCityChange;
  createDialog();
  renderTrigger();
  await loadCities();
  return selectedCity;
}
