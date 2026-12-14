import citiesExample from '../../docs/examples/cities.json';
import moviesExample from '../../docs/examples/movies.json';
import showsExample from '../../docs/examples/shows.json';
import seatsExample from '../../docs/examples/seats.json';
import { mocksEnabled } from './authApi.js';
import { apiRequest, ApiError } from './client.js';

const mockDelay = () => new Promise(resolve => setTimeout(resolve, 180));
const requireArray = (value, label) => {
  if (!Array.isArray(value)) {
    throw new ApiError(200, 'INVALID_RESPONSE', `The server returned an invalid ${label} list.`);
  }
  return value;
};

export async function getCities() {
  if (mocksEnabled) {
    await mockDelay();
    return citiesExample;
  }
  return requireArray(await apiRequest('/cities', { authenticated: false }), 'city');
}

// The catalogue and checkout share the same local artwork.
const posters = {
  M1: 'movie-poster.avif',
  M25: 'rrr.jpg',
  M26: 'pushpa-2.jpg',
  M27: 'kalki.jpg',
  M10: 'aranya.jpg',
  M8: 'static.jpg',
  M3: 'last-ferry.jpg',
};

export async function getMovies(cityId) {
  if (mocksEnabled) {
    await mockDelay();
    return moviesExample;
  }
  const query = new URLSearchParams({ cityId });
  const movies = requireArray(await apiRequest(`/movies?${query}`, { authenticated: false }), 'movie');
  return movies.map(movie => {
    const artwork = posters[movie.movieId];
    return artwork ? { ...movie, poster: './assets/' + artwork } : movie;
  });
}

export async function getShows({ movieId, cityId, date }) {
  if (mocksEnabled) {
    await mockDelay();
    return showsExample.filter(show =>
      show.movieId === movieId
      && show.cityId === cityId
      && show.startsAt.slice(0, 10) === date);
  }
  const query = new URLSearchParams({ movieId, cityId, date });
  return requireArray(await apiRequest(`/shows?${query}`, { authenticated: false }), 'show');
}

export async function getShowSeatMap(showId) {
  if (mocksEnabled) {
    await mockDelay();
    if (showId !== seatsExample.showId) {
      throw new ApiError(404, 'SHOW_NOT_FOUND', 'No mock seat map exists for this show.');
    }
    return seatsExample;
  }
  return apiRequest(`/shows/${encodeURIComponent(showId)}/seats`, { authenticated: false });
}
