import React, { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import criticalStyles from './seats-critical.css?inline';

const templates = import.meta.glob('./pages/*.html', { eager: true, query: '?raw', import: 'default' });
const screens = [
  { path: '/admin', title: "Administrator sign in · SpotLight",
    description: "Administrator access for SpotLight.",
    commerce: false, markup: templates['./pages/admin.html'], start: () => import('./admin.js') },
  { path: '/bookings', legacy: '/bookings.html', title: "My bookings — SpotLight",
    description: "View your SpotLight reservations and tickets.",
    commerce: true, markup: templates['./pages/bookings.html'], start: () => import('./bookings/main.js') },
  { path: '/checkout', legacy: '/checkout.html', title: "Checkout — SpotLight",
    description: "Review your SpotLight reservation and complete a simulated demo payment.",
    commerce: true, markup: templates['./pages/checkout.html'], start: () => import('./checkout/checkout.js') },
  { path: '/seats', legacy: '/index.html', title: "Select seats — SpotLight",
    description: "An immersive cinema seat-booking prototype: pick seats and see the real view from them in a 3D hall before you pay.",
    commerce: false, markup: templates['./pages/index.html'], start: () => import('./main.js') },
  { path: '/movies', legacy: '/movies.html', title: "Movies in Mumbai today",
    description: "Pick a movie playing in Mumbai today and find the best seats.",
    commerce: false, markup: templates['./pages/movies.html'], start: () => import('./movies/main.js') },
  { path: '/shows', legacy: '/shows.html', title: "Showtimes — SpotLight",
    description: "Find movie showtimes at cinemas near you.",
    commerce: false, markup: templates['./pages/shows.html'], start: () => import('./shows/main.js') },
  { path: '/staff-validation', legacy: '/staff-validation.html', title: "Ticket validation — SpotLight",
    description: "Staff-only SpotLight ticket validation.",
    commerce: true, markup: templates['./pages/staff-validation.html'], start: () => import('./staff/validation.js') },
];

// Each existing module owns document listeners and timers for its lifetime.
// Keep document navigation until those modules support unmounting.
function Screen({ screen }) {
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    document.body.classList.toggle('commerce-page', screen.commerce);
    screen.start().catch(error => {
      console.error(error);
      setFailed(true);
    });
  }, [screen]);

  if (failed) return <p role="alert">Unable to load this page. <a href="">Retry</a></p>;
  return <>
    <title>{screen.title}</title>
    <meta name="description" content={screen.description} />
    {screen.path === '/seats' && <style>{criticalStyles}</style>}
    {/* Only static HTML bundled from src/pages is inserted here. */}
    <div id="page" dangerouslySetInnerHTML={{ __html: screen.markup }} />
  </>;
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      {screens.flatMap(screen => {
        const paths = screen.legacy ? [screen.path, screen.legacy] : [screen.path];
        if (screen.path === '/seats') paths.push('/');
        return paths.map(path => <Route key={path} path={path} element={<Screen screen={screen} />} />);
      })}
      <Route path="*" element={<p>Page not found. <a href="/movies">Browse movies</a></p>} />
    </Routes>
  </BrowserRouter>
);
