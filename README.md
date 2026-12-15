# SpotLight · Movie Ticket Booking System

Choose a movie and showtime, preview the view from a seat in a live Three.js cinema, and reserve seats with a five-minute hold. Spring Boot stores accounts, seat allocations and tickets in PostgreSQL. All payments and refunds are simulated.

Sharan developed the Java backend and Sai Ganesh developed the Vite frontend. 

## Run locally on Windows

Install JDK 17, Node.js with npm and Docker Desktop with Linux containers. Start Docker Desktop. In PowerShell, start the database and backend containers. Keep the existing ignored backend/.env and its database credentials. The setup below generates secrets only on first use. Configure the administrator email and password in that ignored file; they are not stored in the application source.

```powershell
Set-Location C:\hcl\movie-ticket-booking-system\backend
$env:JAVA_HOME = Split-Path (Split-Path (Get-Command java.exe).Source)
java -version
if (!(Test-Path .env)) {
    function New-MovieSecret {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes)
        $rng.Dispose()
        [Convert]::ToBase64String($bytes)
    }
    @("POSTGRES_USER=movie_app", "POSTGRES_PASSWORD=$(New-MovieSecret)", "JWT_SECRET=$(New-MovieSecret)", "ADMIN_EMAIL=", "ADMIN_PASSWORD=") | Set-Content .env -Encoding ascii
}
# Set ADMIN_EMAIL and ADMIN_PASSWORD in this ignored file before starting.
docker compose up -d --build --wait
```

The API is available at http://localhost:8080. In a second PowerShell window at the repository root run

```powershell
Set-Location C:\hcl\movie-ticket-booking-system
$env:VITE_USE_MOCKS = 'false'
$env:VITE_API_BASE_URL = 'http://localhost:8080/api'
npm.cmd ci
npm.cmd run dev -- --port 5173 --strictPort
```

Open [Movies](http://localhost:5173/movies), [My bookings](http://localhost:5173/bookings), [Staff validation](http://localhost:5173/staff-validation) or [Swagger UI](http://localhost:8080/swagger-ui.html). PostgreSQL 17 uses localhost port 5433, container port 5432 and database movie_booking_db. Flyway migrates the existing volume automatically. Keep secrets out of Vite variables. See [backend setup](backend/README.md) for optional SMTP and Docker settings.

## Demo walkthrough

1. Allow location or choose from seven cities. Try Hyderabad, filter by Telugu, search for RRR, choose a date and open a theatre showtime. Listings depend on upcoming shows in Asia/Kolkata.
2. Use the recommendation or select adjacent seats. Preview the camera position and press Escape to return. Each auditorium has 158 seats. Classic costs ₹240, Prime ₹380 and Recliner ₹650 before fees.
3. Register and sign in. Continue to hold seats. The server calculates the amount in integer paise and prevents competing reservations. Checkout uses the server expiry timestamp.
4. Click **Pay securely**. A demo QR appears for 10 seconds. No scan or transfer is required. Cancel during the countdown or wait for the server to confirm the booking and issue the ticket.
5. Open the QR and PDF in My bookings. Only a STAFF account can validate the opaque QR code. Public signup creates USER accounts. Cancel before showtime to release the seats, invalidate the ticket and start a simulated refund. Refresh to see REFUNDED.

## Frontend routes

React Router in `src/router.jsx` maps `/movies`, `/shows`, `/seats`, `/checkout`, `/bookings`, `/admin` and `/staff-validation` to templates in `src/pages`. The root URL still opens seat selection. Existing HTML bookmarks remain valid; administrator access is only at `/admin`. Navigation reloads the document to reset page scripts and the Three.js loop.

Deploy at the site root and configure the web server to serve `index.html` for frontend routes. Vite dev and preview handle this automatically.

## Architecture

```mermaid
flowchart LR
  Browser[Vite · JavaScript · Three.js] -->|JSON and bearer JWT| API[Spring Boot 3 · Java 17]
  API --> Security[Spring Security · BCrypt]
  API --> Services[Discovery · Booking · Demo payments]
  Services -->|JPA and JDBC| DB[(PostgreSQL 17)]
  Flyway --> DB
  Services --> Tickets[ZXing QR · PDFBox]
  Services --> Mail[Optional SMTP]
```

### Database relationships

```mermaid
erDiagram
  cities ||--o{ theatres : has
  theatres ||--o{ screens : houses
  screens ||--o{ seats : contains
  screens ||--o{ shows : hosts
  movies ||--o{ shows : scheduled
  shows ||--o{ show_seats : allocates
  seats ||--o{ show_seats : appears
  users ||--o{ bookings : owns
  shows ||--o{ bookings : receives
  bookings ||--|{ booking_seats : records
  seats ||--o{ booking_seats : selected
  bookings ||--o{ show_seats : holds
  bookings ||--o| payments : orders
  bookings ||--o| tickets : issues
  payments ||--o| refunds : reverses
  bookings ||--o| email_deliveries : queues
```

## Administration

Open [SpotLight administration](http://localhost:5173/admin) and sign in with the administrator credentials configured privately in `backend/.env`. No customer account or sign-up flow grants admin access. The backend verifies the credentials and protects admin API requests with a separate administrator token.

## REST API

[OpenAPI contract](docs/openapi.yml) · [Business rules](docs/api.md) · [Live JSON](http://localhost:8080/v3/api-docs). In Swagger, sign in and paste the accessToken into Authorize.

| Method | Path and query | Access |
| --- | --- | --- |
| GET | `/api/admin/accounts` | Admin |
| GET | `/api/admin/accounts/{id}/bookings` | Admin |
| POST | `/api/auth/signup` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Signed in |
| GET | `/api/cities` | Public |
| GET | `/api/movies?cityId=C2` | Public |
| GET | `/api/shows?movieId=M16&cityId=C2&date=YYYY-MM-DD` | Public |
| GET | `/api/shows/{showId}/seats` | Public |
| POST | `/api/bookings/hold` | Signed in |
| POST | `/api/payments/order` | Signed in |
| POST | `/api/payments/verify` | Signed in |
| GET | `/api/bookings/me` | Signed in |
| GET | `/api/bookings/{id}` | Signed in |
| GET | `/api/bookings/{id}/qr` | Signed in |
| GET | `/api/bookings/{id}/pdf` | Signed in |
| POST | `/api/tickets/validate` | Staff |
| POST | `/api/bookings/{id}/cancel` | Signed in |

## Verification and limitations

With Docker running, execute these commands from the repository root in a separate shell. Maven uses JUnit, Mockito and Testcontainers with a disposable database.

```powershell
$env:JAVA_HOME = Split-Path (Split-Path (Get-Command java.exe).Source)
Push-Location backend
.\mvnw.cmd clean verify
Pop-Location
$env:VITE_USE_MOCKS = 'false'
$env:VITE_API_BASE_URL = 'http://localhost:8080/api'
npm.cmd run build
git diff --check
```

For a concurrency check, sign into two independent browser profiles, select the same seats on one show and continue together. Expect one hold and one conflict. Let the hold expire to check that the seats return. Use fictional accounts.

- No funds move. Email delivery requires configured SMTP. Failed delivery leaves the ticket valid.
- Location uses approximate city centres within 35 km by default. Configure VITE_REVERSE_GEOCODING_URL only for a trusted lookup service. Manual selection is always available.
- WebGL is required for seat preview. Camera scanning depends on browser support and permission. Staff can also enter the decoded ticket code.
- Static hosting publishes only the frontend. Deploy a reachable backend and configure API and CORS origins separately.

## Backend structure

- backend/src/main/java/com/moviebooking contains controllers, services, repositories, entities, DTOs, security, configuration and exception handlers.
- backend/src/main/resources contains application.yml and db/migration. Tests live in backend/src/test.
- backend/compose.yaml starts PostgreSQL. Maven packages the shared contract from docs/.

## Theatre trailers

The seat map chooses the trailer from the show’s movieId. RRR, Pushpa 2, Kalki 2898 AD, Aranya, Static and Last Ferry use the YouTube embeds in src/trailers.js and need internet access. Playback starts muted. Use the speaker button to enable sound.

## Use your own video for Avengers: Doomsday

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

## Frontend structure

```
├── index.html          React entry point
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

## Credits

- The seat-preview interaction is inspired by a concept by **Charles Postiaux**. This is an independent implementation with its own design and features.
- *Avengers: Doomsday* and its trailer are © Marvel Studios. The repo includes only a 7-second excerpt and a small GIF, as placeholder content for a non-commercial design prototype. This project isn't affiliated with or endorsed by Marvel, Disney or any cinema chain. Rights holders can open an issue and the media will be removed.

## License

[MIT](LICENSE) for the code. The video excerpt and film artwork aren't covered by this licence.
