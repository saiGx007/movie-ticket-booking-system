import { defineConfig } from 'vite';

// Emit each public discovery, booking, and staff entry point.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        shows: 'shows.html',
        movies: 'movies.html',
        checkout: 'checkout.html',
        admin: 'admin.html',
        bookings: 'bookings.html',
        staffValidation: 'staff-validation.html',
      },
    },
  },
});
