import { Matrix4 } from 'three';
import { camera, SCR } from './scene.js';

// YouTube frames cannot be sampled as WebGL textures. Project the player
// onto the same screen plane using the live Three.js camera instead.
const trailers = {
  M25: 'NgBoMJy386M', // RRR (Telugu)
  M26: 'g3JUbgOHgdw', // Pushpa 2 (Telugu)
  M27: 'y1-w1kUGuz8', // Kalki 2898 AD (Telugu)
  M10: 'hhVmT1FyIkA', // Aranya
  M8: 'TeabJRIR7lI',  // Static
  M3: '8IZYdCasLEs',  // Last Ferry
};

const width = 1280;
const height = Math.round(width * SCR.h / SCR.w);
const plane = new Matrix4().makeScale(SCR.w / width, -SCR.h / height, 1);
plane.setPosition(-SCR.w / 2, SCR.y + SCR.h / 2, SCR.z);
const projection = new Matrix4();
let frame;

export function positionTrailer() {
  if (!frame) return;
  const x = innerWidth / 2, y = innerHeight / 2;
  // Map clip space to CSS pixels, flatten depth and retain perspective w.
  projection.set(x, 0, 0, x, 0, -y, 0, y, 0, 0, 1, 0, 0, 0, 0, 1)
    .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(plane);
  const m = projection.elements;
  m[2] = m[6] = m[14] = 0;
  m[10] = 1;
  frame.style.transform = 'matrix3d(' + m.join(',') + ')';
}

export function playTrailer(show, sound) {
  const id = trailers[show.movieId];
  if (!id) return;
  const params = new URLSearchParams({
    autoplay: 1, mute: 1, playsinline: 1, loop: 1, playlist: id,
    enablejsapi: 1, origin: location.origin, rel: 0, controls: 0,
  });
  frame = document.createElement('iframe');
  frame.title = show.title + ' trailer';
  frame.allow = 'autoplay; encrypted-media; fullscreen';
  frame.width = width;
  frame.height = height;
  frame.className = 'cinema-trailer';
  frame.tabIndex = -1;
  frame.src = 'https://www.youtube.com/embed/' + id + '?' + params;
  document.getElementById('gl').after(frame);

  const fallback = () => {
    if (!frame) return;
    frame.remove();
    frame = null;
    sound.hidden = true;
    const link = document.createElement('a');
    link.href = 'https://www.youtube.com/watch?v=' + id;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Watch trailer ↗';
    link.className = 'trailer-link';
    document.querySelector('.ttl').append(link);
  };

  window.onYouTubeIframeAPIReady = () => {
    if (!frame) return;
    new window.YT.Player(frame, {
      events: {
        onReady({ target }) {
          sound.hidden = false;
          sound.addEventListener('click', () => {
            if (target.isMuted()) {
              target.unMute();
              target.setVolume(80);
              target.playVideo();
            } else target.mute();
          });
        },
        onError: fallback,
        onAutoplayBlocked({ target }) {
          document.addEventListener('click', () => target.playVideo(), { once: true });
        },
      },
    });
  };
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.onerror = fallback;
  document.head.append(script);
}
