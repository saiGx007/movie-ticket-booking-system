import { fallbackPoster } from '../poster.js';
import { getMovies, getShows } from '../api/discoveryApi.js';
import { mountCityPicker } from '../location/cityPicker.js';
import { mountAuth } from '../auth/auth.js';
import {
  formatDate,
  formatShowTime,
  indiaDateKey,
  nextSevenDates,
  PERIODS,
  periodOf,
} from './data.js';
import './shows.css';

const $ = selector => document.querySelector(selector);
const dates = nextSevenDates();
const today = indiaDateKey();
const params = new URLSearchParams(window.location.search);
const state = {
  city: null,
  date: dates[0],
  movieId: params.get('movie'),
  movie: null,
  movies: [],
  shows: [],
  language: 'all',
  format: 'all',
  period: 'all',
  sort: 'recommended',
  query: '',
  theatreId: 'all',
  tab: 'best',
  favourites: readFavourites(),
};

let movieRequest = 0;
let showRequest = 0;
mountAuth();

function readFavourites() {
  try {
    const saved = JSON.parse(localStorage.getItem('favCinemas') || '[]');
    return new Set(Array.isArray(saved) ? saved.filter(value => typeof value === 'string') : []);
  } catch (error) {
    console.warn('Could not read favourite theatres.', error);
    return new Set();
  }
}

function saveFavourites() {
  try {
    localStorage.setItem('favCinemas', JSON.stringify([...state.favourites]));
  } catch (error) {
    console.warn('Could not save favourite theatres.', error);
  }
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

function updateMovie(movie) {
  state.movie = movie;
  const title = movie?.title || 'Discover showtimes';
  $('#title').textContent = title;
  $('#sub').textContent = movie && state.city
    ? `Showtimes in ${state.city.name}`
    : state.city
      ? `No movies are currently listed in ${state.city.name}`
      : 'Choose a city to see available showtimes';
  $('#cert').textContent = movie?.cert || '';
  $('#cert').hidden = !movie?.cert;
  $('#runtime').textContent = '';
  $('#runtime').hidden = true;
  $('#metaDot').hidden = !movie?.genres?.length;
  $('#genres').textContent = Array.isArray(movie?.genres) ? movie.genres.join(' · ') : '';
  $('#likes').textContent = movie?.likes ? `${movie.likes} Likes` : '';
  document.title = movie ? `${title} — Showtimes` : 'Showtimes — CineBook';

  const poster = $('#posterImage');
  poster.alt = movie ? `${movie.title} poster` : '';
  poster.src = movie?.poster || fallbackPoster(movie?.title);
  poster.onerror = () => {
    poster.onerror = null;
    poster.src = fallbackPoster(movie?.title);
  };
  playMovieAnimation(movie);
}

function playMovieAnimation(movie) {
  const clip = $('#posterClip');
  clip.classList.remove('playing');
  clip.removeAttribute('src');

  if (movie?.movieId !== 'M1') return;

  clip.onload = () => {
    if (state.movie?.movieId === movie.movieId) clip.classList.add('playing');
  };
  clip.onerror = () => console.warn('Could not load the local movie poster animation.');
  clip.src = './assets/doom.gif';
}

function updateCity(city) {
  state.city = city;
}

function updateMovieUrl(movieId) {
  const url = new URL(window.location.href);
  if (movieId) url.searchParams.set('movie', movieId);
  else url.searchParams.delete('movie');
  window.history.replaceState(null, '', url);
}

function validMovie(movie) {
  return movie
    && typeof movie.movieId === 'string'
    && typeof movie.title === 'string'
    && typeof movie.cert === 'string'
    && typeof movie.lang === 'string'
    && Array.isArray(movie.genres)
    && movie.genres.every(genre => typeof genre === 'string')
    && (movie.poster === null || typeof movie.poster === 'string')
    && typeof movie.likes === 'string';
}

function validShow(show) {
  return show
    && ['showId', 'movieId', 'cityId', 'theatreId', 'theatre', 'area', 'screen', 'startsAt', 'format', 'lang']
      .every(field => typeof show[field] === 'string' && show[field].length > 0)
    && Number.isFinite(Date.parse(show.startsAt));
}

function dateLabel(date) {
  const weekday = date === today
    ? 'Today'
    : new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
    });
  const day = new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
  });
  return { weekday, day };
}

function renderDates() {
  const html = dates.map(date => {
    const label = dateLabel(date);
    return `<button class="date${date === state.date ? ' on' : ''}" data-day="${date}" role="radio" aria-checked="${date === state.date}">
      <small>${escapeHtml(label.weekday)}</small><b>${escapeHtml(label.day.split(' ')[0])}</b><small>${escapeHtml(label.day.split(' ').slice(1).join(' '))}</small>
    </button>`;
  }).join('');
  $('#dates').innerHTML = html;
  $('#datesM').innerHTML = html;
  $('#summaryText').textContent = `${formatDate(state.date, today)} · ${state.period === 'all' ? 'All day' : PERIODS.find(period => period.id === state.period)?.label}`;
}

function getTheatres(shows = state.shows) {
  const theatres = new Map();
  shows.forEach(show => {
    if (!theatres.has(show.theatreId)) {
      theatres.set(show.theatreId, {
        id: show.theatreId,
        name: show.theatre,
        area: show.area,
      });
    }
  });
  return [...theatres.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function renderTheatreFilters() {
  const theatres = getTheatres();
  const button = theatre => `<button class="chip${state.theatreId === theatre.id ? ' on' : ''}" data-theatre="${escapeHtml(theatre.id)}" aria-pressed="${state.theatreId === theatre.id}">
    <span>${escapeHtml(theatre.name)}</span>${state.favourites.has(theatre.id) ? '<span aria-label="Favourite">♥</span>' : ''}
  </button>`;
  const allButton = `<button class="chip${state.theatreId === 'all' ? ' on' : ''}" data-theatre="all" aria-pressed="${state.theatreId === 'all'}">All theatres</button>`;
  const html = theatres.length
    ? allButton + theatres.map(theatre => button(theatre)).join('')
    : `${allButton}<p class="filter-note">Theatres appear when showtimes are available.</p>`;
  $('#side').innerHTML = `<div class="card">
    <p class="cap">THEATRES</p><div class="chips col">${html}</div>
    <p class="filter-note">Choose a theatre to narrow the results. Use the heart on a listing to save a favourite.</p>
  </div>`;
  $('#sideM').innerHTML = `<div class="card">
    <p class="cap">THEATRES</p><div class="chips col">${html}</div>
    <p class="filter-note">Choose a theatre to narrow the results. Use the heart on a listing to save a favourite.</p>
  </div>`;
}

function renderDropdown(element, options, value) {
  const current = options.find(option => option.value === value) || options[0];
  element.innerHTML = `<button class="ddbtn" aria-haspopup="true" aria-expanded="false">${escapeHtml(current.label)} <span aria-hidden="true">⌄</span></button>
    <div class="menu" role="menu">${options.map(option => `<button role="menuitem" data-value="${escapeHtml(option.value)}" class="${option.value === value ? 'on' : ''}" aria-selected="${option.value === value}">${escapeHtml(option.label)}</button>`).join('')}</div>`;
}

function renderDropdowns() {
  const languages = [...new Set(state.shows.map(show => show.lang).filter(Boolean))].sort();
  const formats = [...new Set(state.shows.map(show => show.format).filter(Boolean))].sort();
  const languageOptions = [
    { value: 'all', label: 'All languages' },
    ...languages.map(value => ({ value, label: value })),
  ];
  const formatOptions = [
    { value: 'all', label: 'All formats' },
    ...formats.map(value => ({ value, label: value })),
  ];
  const sortOptions = [
    { value: 'recommended', label: 'Recommended' },
    { value: 'time', label: 'Earliest first' },
    { value: 'theatre', label: 'Theatre A–Z' },
  ];
  renderDropdown($('#langDrop'), languageOptions, state.language);
  renderDropdown($('#langDropMobile'), languageOptions, state.language);
  renderDropdown($('#formatDrop'), formatOptions, state.format);
  renderDropdown($('#formatDropMobile'), formatOptions, state.format);
  renderDropdown($('#sortDrop'), sortOptions, state.sort);
  renderDropdown($('#sortDropMobile'), sortOptions, state.sort);
}

function countForPeriod(period) {
  return period === 'all'
    ? state.shows.length
    : state.shows.filter(show => periodOf(show) === period).length;
}

function renderPeriods() {
  const periods = [{ id: 'all', label: 'All day' }, ...PERIODS];
  const html = periods.map(period => {
    const count = countForPeriod(period.id);
    return `<button class="period${state.period === period.id ? ' on' : ''}" data-period="${period.id}" aria-pressed="${state.period === period.id}"${count ? '' : ' disabled'}>
      <b>${escapeHtml(period.label)}</b><span>${count}</span>
    </button>`;
  }).join('');
  $('#periods').innerHTML = html;
  $('#periodsM').innerHTML = html;
}

function matchesFilters(show) {
  const search = state.query.trim().toLocaleLowerCase();
  const theatreMatches = state.theatreId === 'all' || show.theatreId === state.theatreId;
  const languageMatches = state.language === 'all' || show.lang === state.language;
  const formatMatches = state.format === 'all' || show.format === state.format;
  const textMatches = !search || `${show.theatre} ${show.area} ${show.screen} ${show.lang} ${show.format}`
    .toLocaleLowerCase().includes(search);
  const periodMatches = state.period === 'all' || periodOf(show) === state.period;
  return theatreMatches && languageMatches && formatMatches && textMatches && periodMatches;
}

function sortShows(shows) {
  return [...shows].sort((a, b) => {
    if (state.sort === 'theatre') {
      return a.theatre.localeCompare(b.theatre) || new Date(a.startsAt) - new Date(b.startsAt);
    }
    return new Date(a.startsAt) - new Date(b.startsAt);
  });
}

function theatreInitials(name) {
  return name.split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
}

function renderStats() {
  const theatres = getTheatres();
  const earliest = [...state.shows].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0];
  $('#statShows').textContent = String(state.shows.length);
  $('#statCinemas').textContent = String(theatres.length);
  $('#statNext').textContent = earliest ? formatShowTime(earliest) : '—';
  $('#statNextLabel').textContent = 'Next show';
}

function showSkeletons() {
  $('#status').textContent = 'Loading showtimes…';
  $('#list').innerHTML = Array.from({ length: 3 }, () => '<div class="show-skeleton" aria-hidden="true"></div>').join('');
  $('#list').setAttribute('aria-busy', 'true');
}

function renderError(message, retryType) {
  const retryAttribute = retryType === 'movies' ? 'data-retry-movies' : 'data-retry-shows';
  $('#status').textContent = 'Showtimes could not be loaded.';
  $('#list').innerHTML = `<div class="empty"><h3>We couldn’t load this right now</h3><p>${escapeHtml(message)}</p><button class="retry" ${retryAttribute}>Try again</button></div>`;
  $('#list').removeAttribute('aria-busy');
}

function renderList() {
  const filtered = sortShows(state.shows.filter(matchesFilters));
  const groupedMap = new Map();
  filtered.forEach(show => {
    if (!groupedMap.has(show.theatreId)) {
      groupedMap.set(show.theatreId, {
        id: show.theatreId,
        name: show.theatre,
        area: show.area,
        shows: [],
      });
    }
    groupedMap.get(show.theatreId).shows.push(show);
  });
  const groups = [...groupedMap.values()].map(group => ({
    ...group,
    shows: sortShows(group.shows),
  }));
  groups.sort((a, b) => {
    if (state.sort === 'theatre') return a.name.localeCompare(b.name);
    const favouriteOrder = state.sort === 'recommended'
      ? Number(state.favourites.has(b.id)) - Number(state.favourites.has(a.id))
      : 0;
    return favouriteOrder || new Date(a.shows[0].startsAt) - new Date(b.shows[0].startsAt);
  });
  if (state.tab === 'best') {
    groups.forEach(group => {
      group.shows = group.shows.slice(0, 1);
    });
  }

  $('#status').textContent = `${filtered.length} show${filtered.length === 1 ? '' : 's'} · ${groups.length} theatre${groups.length === 1 ? '' : 's'} · ${formatDate(state.date, today)}`;
  if (!groups.length) {
    const hasShows = state.shows.length > 0;
    $('#list').innerHTML = `<div class="empty"><h3>${hasShows ? 'No matching showtimes' : 'No shows available'}</h3>
      <p>${hasShows ? 'Try another date, theatre, language, or format.' : `There are no showtimes listed for ${escapeHtml(state.city?.name || 'this city')} on ${escapeHtml(formatDate(state.date, today))}.`}</p>
      ${hasShows ? '<button class="retry" data-clear-filters>Clear filters</button>' : ''}</div>`;
    $('#list').removeAttribute('aria-busy');
    renderStats();
    return;
  }

  $('#list').innerHTML = groups.map(group => `<article class="cin">
    <div class="cin-head">
      <div class="logo">${escapeHtml(theatreInitials(group.name))}</div>
      <div class="cin-info"><h3>${escapeHtml(group.name)}</h3><p>${escapeHtml(group.area || '')}</p></div>
      <button class="heart${state.favourites.has(group.id) ? ' on' : ''}" data-fav="${escapeHtml(group.id)}" aria-label="${state.favourites.has(group.id) ? 'Remove favourite' : 'Add favourite'} theatre" aria-pressed="${state.favourites.has(group.id)}">${state.favourites.has(group.id) ? '♥' : '♡'}</button>
    </div>
    <div class="times">${group.shows.map(show => {
      const query = new URLSearchParams({
        show: show.showId,
        movie: show.movieId,
        city: state.city?.name || '',
        area: show.area || '',
      });
      return `<a class="time" href="./index.html?${query}" aria-label="Select ${escapeHtml(formatShowTime(show))} show at ${escapeHtml(group.name)}, ${escapeHtml(show.screen)}">
      <b>${escapeHtml(formatShowTime(show))}</b><small>${escapeHtml(show.format)} · ${escapeHtml(show.lang)}</small><span>${escapeHtml(show.screen)}</span>
    </a>`;
    }).join('')}</div>
  </article>`).join('');
  $('#list').removeAttribute('aria-busy');
  renderStats();
}

function renderResults() {
  renderDates();
  renderTheatreFilters();
  renderDropdowns();
  renderPeriods();
  renderList();
}

async function loadShows() {
  if (!state.city || !state.movieId) return;
  const request = ++showRequest;
  showSkeletons();
  try {
    const shows = await getShows({
      movieId: state.movieId,
      cityId: state.city.cityId,
      date: state.date,
    });
    if (request !== showRequest) return;
    if (!shows.every(show => validShow(show)
      && show.movieId === state.movieId
      && show.cityId === state.city.cityId
      && indiaDateKey(new Date(show.startsAt)) === state.date)) {
      throw new Error('The showtimes service returned invalid data for this movie, city, or date.');
    }
    state.shows = shows;
    if (state.theatreId !== 'all' && !shows.some(show => show.theatreId === state.theatreId)) {
      state.theatreId = 'all';
    }
    if (!shows.some(show => show.lang === state.language)) state.language = 'all';
    if (!shows.some(show => show.format === state.format)) state.format = 'all';
    renderResults();
  } catch (error) {
    if (request !== showRequest) return;
    state.shows = [];
    renderTheatreFilters();
    renderDropdowns();
    renderPeriods();
    renderError(error.message, 'shows');
    renderStats();
  }
}

async function loadMoviesForCity(city) {
  updateCity(city);
  state.shows = [];
  state.theatreId = 'all';
  const request = ++movieRequest;
  const currentShowRequest = ++showRequest;
  showSkeletons();
  try {
    const movies = await getMovies(city.cityId);
    if (request !== movieRequest) return;
    if (!movies.every(validMovie)) {
      throw new Error('The movie service returned data that does not match the API contract.');
    }
    state.movies = movies;
    const selected = movies.find(movie => movie.movieId === state.movieId) || movies[0] || null;
    state.movieId = selected?.movieId || null;
    updateMovieUrl(state.movieId);
    updateMovie(selected);
    if (!selected) {
      state.shows = [];
      renderResults();
      $('#list').innerHTML = `<div class="empty"><h3>No movies available</h3><p>There are no movies listed for ${escapeHtml(city.name)} right now.</p></div>`;
      return;
    }
    if (currentShowRequest === showRequest) await loadShows();
  } catch (error) {
    if (request !== movieRequest) return;
    state.movieId = null;
    updateMovie(null);
    renderError(error.message, 'movies');
  }
}

function toggleFavourite(theatreId) {
  if (state.favourites.has(theatreId)) state.favourites.delete(theatreId);
  else state.favourites.add(theatreId);
  saveFavourites();
  renderResults();
}

function updateTab(tab) {
  state.tab = tab;
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.classList.toggle('sel', button.dataset.tab === tab);
    button.setAttribute('aria-selected', String(button.dataset.tab === tab));
  });
  renderList();
}

document.addEventListener('click', event => {
  const dayButton = event.target.closest('[data-day]');
  if (dayButton) {
    state.date = dayButton.dataset.day;
    state.period = 'all';
    renderDates();
    renderPeriods();
    loadShows();
    return;
  }

  const periodButton = event.target.closest('[data-period]');
  if (periodButton) {
    state.period = periodButton.dataset.period;
    renderDates();
    renderPeriods();
    renderList();
    return;
  }

  const tabButton = event.target.closest('[data-tab]');
  if (tabButton) {
    updateTab(tabButton.dataset.tab);
    return;
  }

  const theatreButton = event.target.closest('[data-theatre]');
  if (theatreButton) {
    state.theatreId = theatreButton.dataset.theatre;
    renderTheatreFilters();
    renderList();
    return;
  }

  const favouriteButton = event.target.closest('[data-fav]');
  if (favouriteButton) {
    toggleFavourite(favouriteButton.dataset.fav);
    return;
  }

  const retryButton = event.target.closest('[data-retry-shows], [data-retry-movies]');
  if (retryButton) {
    if (retryButton.hasAttribute('data-retry-movies') && state.city) loadMoviesForCity(state.city);
    else loadShows();
    return;
  }

  if (event.target.closest('[data-clear-filters]')) {
    state.language = 'all';
    state.format = 'all';
    state.period = 'all';
    state.theatreId = 'all';
    state.query = '';
    $('#q').value = '';
    renderResults();
    return;
  }

  const dropdownOption = event.target.closest('.menu [data-value]');
  if (dropdownOption) {
    const dropdown = dropdownOption.closest('.dd');
    const value = dropdownOption.dataset.value;
    if (dropdown.id.startsWith('langDrop')) state.language = value;
    if (dropdown.id.startsWith('formatDrop')) state.format = value;
    if (dropdown.id.startsWith('sortDrop')) state.sort = value;
    dropdown.classList.remove('open');
    renderDropdowns();
    renderList();
    return;
  }

  const dropdownButton = event.target.closest('.ddbtn');
  document.querySelectorAll('.dd.open').forEach(dropdown => {
    if (!dropdown.contains(event.target)) {
      dropdown.classList.remove('open');
      dropdown.querySelector('.ddbtn')?.setAttribute('aria-expanded', 'false');
    }
  });
  if (dropdownButton) {
    const dropdown = dropdownButton.closest('.dd');
    dropdown.classList.toggle('open');
    dropdownButton.setAttribute('aria-expanded', String(dropdown.classList.contains('open')));
  }
});

$('#q').addEventListener('input', event => {
  state.query = event.target.value;
  renderList();
});

$('#tabs').addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const tabs = [...$('#tabs').querySelectorAll('[data-tab]')];
  const active = tabs.indexOf(document.activeElement);
  const next = event.key === 'ArrowRight' ? (active + 1) % tabs.length : (active - 1 + tabs.length) % tabs.length;
  tabs[next].focus();
});

function openSheet(id, trigger) {
  const sheet = $(id);
  if (!sheet) return;
  sheet.dataset.returnFocus = trigger?.id || '';
  sheet.hidden = false;
  sheet.classList.add('on');
  sheet.setAttribute('aria-hidden', 'false');
  sheet.querySelector('[data-close]')?.focus();
}

function closeSheet(sheet) {
  sheet.classList.remove('on');
  sheet.hidden = true;
  sheet.setAttribute('aria-hidden', 'true');
  const trigger = sheet.dataset.returnFocus && $(`#${sheet.dataset.returnFocus}`);
  trigger?.focus();
}

$('#summary').addEventListener('click', event => openSheet('#sheetPick', event.currentTarget));
$('#filterBtn').addEventListener('click', event => openSheet('#sheetFilter', event.currentTarget));
$('#allMovies').addEventListener('click', () => { window.location.href = './movies.html'; });

document.addEventListener('click', event => {
  const sheet = event.target.closest('.sheet');
  if (!sheet) return;
  if (event.target === sheet || event.target.closest('[data-close]')) closeSheet(sheet);
});

document.addEventListener('keydown', event => {
  const sheet = document.querySelector('.sheet.on');
  if (!sheet) return;
  if (event.key === 'Escape') {
    closeSheet(sheet);
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...sheet.querySelectorAll('button:not([disabled]), input')]
    .filter(element => !element.hidden);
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

renderDates();
renderPeriods();
renderStats();

mountCityPicker({
  onCityChange: loadMoviesForCity,
});
