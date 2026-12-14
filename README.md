# Immersive ticket booking experience

A cinema seat-booking prototype where you can **see the view from your seat before you pay**. Pick seats on a familiar seat map and a live 3D cinema hall flies the camera to that exact seat, with the trailer playing on the screen.

**Live demo:** https://immersive-ticket-booking-experience.vercel.app/


<img width="800" height="450" alt="immersive-experience-preview" src="https://github.com/user-attachments/assets/cff0562b-8b24-471e-a100-360fbaff8a3d" />



## Features

- **Seat map with a 3D preview.** Selecting seats moves the camera to their real eye position, framed so the screen sits centred even from side seats.
- **Full-screen Preview.** Drag to look around and scroll through the rows to try other seats without leaving the 3D view.
- **Choose the best seats for me.** One tap picks the best available group for your ticket count.
- **Switch to better seats?** If you pick a weak spot (steep side angle, too close), the app quietly offers a nearby better group.
- **Realistic hall.** Raked rows, instanced seats, dim house lights, and light from the screen that follows the colour of the film.
- **Clean edges.** MSAA on the post-processing pipeline, so the bloom pass doesn't bring back jagged edges.
- **Built for phones too.** A bottom-sheet seat map, sizing tuned for touch, and a lighter render on mobile.
- **Accessible.** Arrow-key navigation across the seat grid, full screen-reader labels, visible focus, and WCAG-checked colour contrast.

## Run it locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

```bash
npm run build     # production build in dist/
npm run preview   # serve the build locally
```

## Authentication development

The frontend sends signup and login requests to `VITE_API_BASE_URL` and uses the returned JWT for
`GET /auth/me`. Copy `.env.example` to `.env.local` and keep `VITE_USE_MOCKS=false` when connecting
to the Spring Boot API. The backend must allow requests from the Vite origin through CORS.

While the backend is under development, set `VITE_USE_MOCKS=true` in `.env.local` to use the
development-only responses in `docs/examples/`. The mock accepts the documented account
`sharan@example.com` with password `DemoOnly!482`, and it is not included in production builds.
Mock signup responses are local only and are not saved as accounts on the backend.

## Movie discovery development

Movie discovery, city selection, showtimes, and the 3D seat map use the public `/cities`,
`/movies?cityId=...`, `/shows?movieId=...&cityId=...&date=...`, and
`/shows/{showId}/seats` endpoints through the same `VITE_API_BASE_URL`. Set
`VITE_USE_MOCKS=true` only while running Vite locally to use the small shared API examples;
the example seat map contains only F9 and F10, so other seats remain unavailable in mock mode.
Live seat-map responses must contain the complete 158-seat layout and match the existing
seat categories and prices.

Current-location lookup is optional. Configure `VITE_REVERSE_GEOCODING_URL` in `.env.local`
with a reverse-geocoding endpoint that accepts `lat` and `lon` query parameters and returns
a city name. Without it, location lookup reports that it is unavailable and manual city
selection remains available.

## Booking, checkout, tickets, and staff validation

The booking experience uses the remaining contract routes through the shared API client:
`POST /bookings/hold`, `POST /payments/order`, `POST /payments/verify`,
`GET /bookings/me`, `GET /bookings/{id}`, `POST /bookings/{id}/cancel`,
`GET /bookings/{id}/qr`, `GET /bookings/{id}/pdf`, and
`POST /tickets/validate`. Start with the same `.env.local` settings above and run the
Spring Boot backend at `http://localhost:8080`. Booking, payment, cancellation, ticket
downloads, and staff validation always use the backend; they do not fall back to client-side
mock responses when a request fails. Configure CORS for the Vite origin and expose
the `Content-Disposition` response header if the backend should choose PDF download filenames;
otherwise the frontend uses a booking-based filename.

Payments are explicitly simulated demos: no gateway, API keys, or real payment credentials
are used. Choose a dummy UPI or fictional card experience and a simulated success/failure;
the backend validates the order and hold, generates the transaction ID, and atomically
confirms bookings and seats on success. Cancellations use backend-recorded simulated refunds.
Use `checkout.html` for a held booking, `bookings.html` for the signed-in customer's history,
and `staff-validation.html` for ticket checks. The staff page relies on backend authorization
and is not linked from ordinary customer navigation.

When `VITE_USE_MOCKS=true`, the existing development mocks cover only authentication and
movie discovery. Booking, payment, cancellation, ticket, and refund actions still require
the backend; payment outcomes are simulated server-side and never fall back to client mocks.

## Use your own video

The cinema screen plays whatever video you give it. Any MP4 works, at any aspect ratio, because it's cover-fitted to the screen.

| File | Committed? | Purpose |
|---|---|---|
| `public/assets/trailer.local.mp4` | No (git-ignored) | Your own full-length video. Used first when it's present. |
| `public/assets/trailer.mp4` | Yes | A short 7-second clip that ships with the repo, so the live demo has something to play. |
| `public/assets/doom.gif` | Yes | Fallback if no video can play, and the thumbnail on the checkout card. |

To watch something longer locally, drop an MP4 into `public/assets/` named `trailer.local.mp4` and refresh. It never gets pushed to GitHub. To change what the live demo shows, replace `trailer.mp4` with a short clip you have the rights to.

### Full video on a deployed site (without committing it)

1. Upload the video somewhere that serves a direct MP4 link with CORS, for example **Vercel → Storage → Blob → Upload**, then copy the file's URL.
2. In your hosting project, add an environment variable `VITE_TRAILER_URL` set to that URL (Vercel: **Settings → Environment Variables**).
3. Redeploy. The site streams the full video, the repo still contains only the short clip, and if that URL ever goes away the site falls back to the clip automatically.

See `.env.example`.

Browsers only autoplay muted video, so use the speaker button (top right) to turn the sound on.

## Project structure

```
├── index.html          page markup
├── checkout.html       held-booking checkout and payment
├── bookings.html       booking history and ticket access
├── staff-validation.html staff ticket validation
├── src/
│   ├── api/            shared client and contract API modules
│   ├── booking/        hold state and expiry countdown
│   ├── checkout/       checkout and payment flow
│   ├── bookings/       booking history and cancellation
│   ├── staff/          ticket validation
│   ├── main.js         starts the app and the render loop
│   ├── data.js         seat layout, prices, showtimes, booking state
│   ├── seatMap.js      seat grid, selection, suggestions, hold flow
│   ├── scene.js        3D cinema hall (Three.js) and camera
│   ├── screen.js       trailer on the cinema screen, sound toggle
│   └── styles.css
├── public/             static assets (video clip, GIF, favicon)
└── .github/workflows/
    └── deploy.yml      builds and publishes to GitHub Pages on push to main
```

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. To turn this on once, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.

## Built with

[Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). No UI framework.

## Credits

- The seat-preview interaction is inspired by a concept by **Charles Postiaux**. This is an independent implementation with its own design and features.
- *Avengers: Doomsday* and its trailer are © Marvel Studios. The repo includes only a 7-second excerpt and a small GIF, as placeholder content for a non-commercial design prototype. This project isn't affiliated with or endorsed by Marvel, Disney or any cinema chain. Rights holders can open an issue and the media will be removed.

## License

[MIT](LICENSE) for the code. The video excerpt and film artwork aren't covered by this licence.
