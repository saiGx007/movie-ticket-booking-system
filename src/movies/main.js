import { fallbackPoster } from '../poster.js';
import './movies.css';
import { mountAuth } from '../auth/auth.js';
import { getMovies } from '../api/discoveryApi.js';
import { mountCityPicker } from '../location/cityPicker.js';

mountAuth();

const $ = id => document.getElementById(id);
const state = { city: null, movies: [], filter: 'All', query: '', requestId: 0 };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function posterUrl(value, title) {
  if (!value) return fallbackPoster(title);
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : fallbackPoster(title);
  } catch {
    return fallbackPoster(title);
  }
}

function loadingCards() {
  $('grid').setAttribute('aria-busy', 'true');
  $('grid').innerHTML = Array.from({ length: 4 }, () => `
    <div class="movie-skeleton" aria-hidden="true">
      <div class="skeleton-poster"></div>
      <span></span><i></i><i></i>
    </div>`).join('');
}

function render() {
  $('grid').removeAttribute('aria-busy');
  const languages = [...new Set(state.movies.map(movie => movie.lang).filter(Boolean))].sort();
  const genres = [...new Set(state.movies.flatMap(movie => movie.genres || []).filter(Boolean))].sort();
  const filters = ['All', ...languages, ...genres.filter(genre => !languages.includes(genre))];
  $('chips').innerHTML = filters.map(value => `
    <button class="chip${state.filter === value ? ' on' : ''}" data-filter="${escapeHtml(value)}"
      aria-pressed="${state.filter === value}">${escapeHtml(value)}</button>`).join('')
    + (languages.length && genres.length ? '<span class="sep" aria-hidden="true"></span>' : '');

  const query = state.query.trim().toLocaleLowerCase();
  const movies = state.movies.filter(movie =>
    (state.filter === 'All' || movie.lang === state.filter || (movie.genres || []).includes(state.filter))
    && (!query || `${movie.title} ${movie.lang} ${(movie.genres || []).join(' ')}`.toLocaleLowerCase().includes(query)));

  $('grid').innerHTML = movies.length
    ? movies.map(movie => {
      const title = escapeHtml(movie.title);
      const genresText = (movie.genres || []).map(escapeHtml).join(' · ');
      const href = `./shows.html?movie=${encodeURIComponent(movie.movieId)}`;
      return `<a class="movie live" href="${href}" aria-label="${title}, ${escapeHtml(genresText)}">
        <div class="poster"><img src="${escapeHtml(posterUrl(movie.poster, movie.title))}" alt="${title} poster" loading="lazy" />
          <span class="cert">${escapeHtml(movie.cert)}</span></div>
        <h2>${title}</h2>
        <p class="g">${genresText}</p>
        ${movie.likes ? `<p class="likes"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>${escapeHtml(movie.likes)} Likes</p>` : ''}
      </a>`;
    }).join('')
    : '<p class="empty" role="status">No movies match your search and filters.</p>';

  $('grid').querySelectorAll('.poster img').forEach(image => {
    image.addEventListener('error', () => { image.src = fallbackPoster(image.alt); }, { once: true });
  });
}

function showError(error) {
  console.error('Movie list request failed.', error);
  $('grid').removeAttribute('aria-busy');
  $('chips').replaceChildren();
  $('grid').innerHTML = `
    <div class="discovery-error" role="alert">
      <b>Movies could not be loaded.</b>
      <p>Check your connection and try again.</p>
      <button type="button" data-retry-movies>Retry</button>
    </div>`;
}

async function loadMovies(city) {
  const requestId = ++state.requestId;
  state.city = city;
  $('city-label').textContent = city.name;
  $('city-label-title').textContent = city.name;
  document.title = `Movies in ${city.name} today`;
  loadingCards();
  try {
    const movies = await getMovies(city.cityId);
    if (requestId !== state.requestId) return;
    // Only feature titles with actual screenings in the selected city.
    const featured = ['M1', 'M25', 'M26', 'M27', 'M10', 'M8', 'M3'];
    state.movies = featured
      .map(id => movies.find(movie => movie?.movieId === id))
      .filter(movie => typeof movie?.title === 'string')
      .slice(0, 4);
    const validFilters = new Set(['All', ...state.movies.map(movie => movie.lang), ...state.movies.flatMap(movie => movie.genres || [])]);
    if (!validFilters.has(state.filter)) state.filter = 'All';
    render();
  } catch (error) {
    if (requestId === state.requestId) showError(error);
  }
}

$('chips').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  state.filter = button.dataset.filter === state.filter && state.filter !== 'All'
    ? 'All'
    : button.dataset.filter;
  render();
});
$('q').addEventListener('input', event => {
  state.query = event.target.value;
  render();
});
$('grid').addEventListener('click', event => {
  if (event.target.closest('[data-retry-movies]') && state.city) loadMovies(state.city);
});

mountCityPicker({ onCityChange: loadMovies });
