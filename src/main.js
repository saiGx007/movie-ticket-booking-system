import './styles.css';
import { mountAuth } from './auth/auth.js';
import { renderFrame } from './scene.js';
import { positionTrailer } from './trailers.js';
import { tickScreen } from './screen.js';
import './seatMap.js';

// Full stylesheet is applied by now: reveal the page behind the loader (critical CSS in index.html hides it until here)
document.body.classList.add('styled');
mountAuth();

// One loop drives both the trailer texture and the 3D render.
function loop(now) {
  tickScreen(now);
  renderFrame(now);
  positionTrailer();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
setTimeout(() => document.getElementById('load').classList.add('done'), 400);

// Return to the same movie's showtimes.
document.querySelector('.back')?.addEventListener('click', () => {
  const destination = new URL('./shows.html', location.href);
  const movieId = new URLSearchParams(location.search).get('movie');
  if (movieId) destination.searchParams.set('movie', movieId);
  location.href = destination;
});
