# SpotLight backend

Use Java 17 with java.exe on PATH and Docker Desktop running Linux containers. Start in Windows PowerShell. Check that java -version reports 17. No global Maven installation is needed.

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

The script creates a local ignored .env only once. Compose passes it to PostgreSQL and the backend container. If you already created it, fill every field in .env.example in your .env. Use a separate random database password and a Base64 JWT_SECRET containing at least 32 random bytes. Set the administrator credentials only in this ignored file and never commit it. Environment variables override the file. Keep the database credentials consistent with the existing volume. Changing JWT_SECRET invalidates issued tokens.

PostgreSQL 17 runs as movie-booking-postgres on localhost port 5433, mapped to container port 5432. The Spring Boot backend runs as movie-booking-backend on localhost port 8080 and connects to PostgreSQL over the Compose network. The database is movie_booking_db. Flyway creates users and Hibernate validates the schema. The JVM runs in UTC to avoid legacy Windows timezone aliases. Vite origin defaults to http://localhost:5173.

The admin page is available only at `/admin`. Its credentials come from `ADMIN_EMAIL` and `ADMIN_PASSWORD`; customer signup and account roles do not grant administrator access.

Run `docker compose stop` to stop the backend and PostgreSQL while retaining data. For local Maven development instead, use `docker compose up -d --wait postgres` and then run `.\mvnw.cmd spring-boot:run` from backend/.

## Verify

Run `.\mvnw.cmd clean verify` in backend/. Testcontainers starts disposable PostgreSQL 17 on a separate random port. Tests generate their own JWT key. The build reads ../docs/openapi.yml, so keep the repository layout intact.

## Try Swagger

Open [Swagger UI](http://localhost:8080/swagger-ui.html). The [OpenAPI endpoint](http://localhost:8080/v3/api-docs) uses the shared contract for all 16 Phase 1 operations. Expand an operation, select **Try it out**, then **Execute**.

### POST /api/auth/signup

```json
{"name":"Sharan","email":"sharan@example.com","password":"DemoOnly!482"}
```

201 Created. IDs are generated UUID strings.

```json
{"id":"72af918b-fc77-421d-8179-8340306c9132","name":"Sharan","email":"sharan@example.com"}
```

Invalid inputs return 400 INVALID_INPUT. Emails are trimmed and lowercased. A database uniqueness constraint handles concurrent registrations. Duplicates return 409.

```json
{"code":"EMAIL_EXISTS","message":"Email already registered."}
```

Only the server assigns USER. Passwords are SHA-256 prehashed and Base64 encoded before BCrypt cost 12 to avoid BCrypt's 72-byte input limit.

### POST /api/auth/login

```json
{"email":"sharan@example.com","password":"DemoOnly!482"}
```

200 OK. The example token is a placeholder.

```json
{"accessToken":"example-token","user":{"id":"72af918b-fc77-421d-8179-8340306c9132","name":"Sharan","email":"sharan@example.com"}}
```

Unknown accounts and incorrect passwords both return 401 INVALID_CREDENTIALS.

### GET /api/auth/me

Choose **Authorize**, paste the actual accessToken value without the Bearer prefix and confirm. Execute GET /api/auth/me with no body. Other clients send `Authorization: Bearer <accessToken>`. A successful 200 response matches the signup profile. HS256 tokens expire after one hour. Missing, invalid and expired tokens share the documented 401 response. Clear authorization and log in again.

```json
{"code":"TOKEN_EXPIRED","message":"Sign in again."}
```

## Public discovery

Flyway V2 creates the discovery tables. V3 loads the catalogue, two theatres per city and three screens per theatre. Each auditorium uses 158 numbered seats across three blocks per row. On startup and every midnight in Asia/Kolkata the demo schedule adds today and the next seven days. Existing shows and seat statuses are left intact. The movie listing requires a future show. The schedule returns only future sessions on the requested local day. V5 adds a Hyderabad programme on dedicated screens without changing existing bookings or seat allocations.

### Hyderabad (C2)

Use [Hyderabad movies](http://localhost:8080/api/movies?cityId=C2) and select a movieId such as M16. The nine titles supplied for 14 December 2026 are stored under DEC_2026. The other twelve are SPECIAL demonstration screenings. Neither category represents a live feed. The programme uses the existing movie title when present and sets the language of each new screening to Telugu. No likes are estimated. Runtime and series stay internal to preserve the API schema.

The 17 new screens each run three 2D demo shows per day. Starts are at least 270 minutes apart. Rotation uses the absolute India date so yesterday's schedule generation and tomorrow's restart agree. Each new show creates exactly 158 allocation rows once. Existing shows and history are retained. The new programme adds at most 408 shows and 64,464 allocations for an initial eight-day window, then 51 shows and 8,058 allocations per additional day.

Original, title-based SVG artwork is served publicly at /posters/{movieId}.svg. Movie responses include the full URL. Set POSTER_BASE_URL to the public backend origin if it differs from the default http://localhost:8080. No poster credentials are needed.

Venue references from BookMyShow include [Prasads Multiplex](https://in.bookmyshow.com/cinemas/hyderabad/prasads-multiplex-hyderabad/buytickets/PRHN/20261214), [PVR RK Cineplex](https://in.bookmyshow.com/cinemas/hyd/pvr-rk-cineplex-hyderabad/buytickets/PRCX/20261214), [INOX Prism Mall](https://in.bookmyshow.com/cinemas/hyd/inox-prism-mall-hyderabad/buytickets/IPRS/20261214), [Miraj Cinemas Geeta](https://in.bookmyshow.com/cinemas/HYD/miraj-cinemas-geeta-chandanagar/buytickets/MRGT/20261214) and [PVR Musarambagh](https://in.bookmyshow.com/cinemas/HYD/pvr-musarambagh-hyderabad/buytickets/PVUM/20261214). Other locations use fictional cinema brands. Every screen, price, availability and schedule is simulated.

Film metadata references for genres, certificates and runtimes follow. Titles use the requested display names. Different cuts can have different runtimes.

| BookMyShow film listing | Minutes |
| --- | ---: |
| [Vrushakarma](https://in.bookmyshow.com/movies/hyderabad/vrushakarma/ET00472260) | 170 |
| [Idupu Kayitham](https://in.bookmyshow.com/movies/hyderabad/idupu-kayitham/ET00526528) | 161 |
| [Alias Rukmini](https://in.bookmyshow.com/movies/hyderabad/alias-rukmini/ET00521603) | 140 |
| [AOT - Aakasamlo Oka Tara](https://in.bookmyshow.com/movies/hyderabad/aot-aakasamlo-oka-tara/ET00482388) | 159 |
| [Ramayana](https://in.bookmyshow.com/movies/hyderabad/ramayana/ET00451914) | 195 |
| [ENE Repeat](https://in.bookmyshow.com/movies/hyderabad/ene-repeat/ET00506990) | 163 |
| [Bhootham Praytham](https://in.bookmyshow.com/movies/hyderabad/bhootham-praytham/ET00479426) | 119 |
| [Mr Bhaarath](https://in.bookmyshow.com/movies/hyderabad/mr-bhaarath/ET00509728) | 133 |
| [Oo Torture Prema](https://in.bookmyshow.com/movies/hyderabad/oo-torture-prema/ET00526583) | 124 |
| [RRR](https://in.bookmyshow.com/movies/hyderabad/rrr/ET00094579) | 182 |
| [Pushpa 2: The Rule](https://in.bookmyshow.com/movies/hyderabad/pushpa-2-the-rule/ET00356724) | 220 |
| [Kalki 2898 AD](https://in.bookmyshow.com/movies/hyderabad/kalki-2898-ad/ET00402574) | 181 |
| [Salaar: Part 1](https://in.bookmyshow.com/movies/hyderabad/salaar-cease-fire-part-1/ET00301886) | 175 |
| [Devara: Part 1](https://in.bookmyshow.com/movies/hyderabad/devara-part-1/ET00310216) | 177 |
| [Baahubali: The Beginning](https://in.bookmyshow.com/movies/hyderabad/baahubali-the-beginning-part-i/ET00025874) | 159 |
| [Baahubali 2: The Conclusion](https://in.bookmyshow.com/movies/hyderabad/baahubali-2-the-conclusion/ET00056481) | 168 |
| [HIT: The Third Case](https://in.bookmyshow.com/movies/hyderabad/hit-the-third-case/ET00410905) | 157 |
| [Sankranthiki Vasthunam](https://in.bookmyshow.com/movies/hyderabad/sankranthiki-vasthunam/ET00418119) | 144 |
| [Game Changer](https://in.bookmyshow.com/movies/hyderabad/game-changer/ET00407897) | 165 |
| [OG](https://in.bookmyshow.com/movies/hyderabad/they-call-him-og/ET00369074) | 154 |
| [Mirai](https://in.bookmyshow.com/movies/hyderabad/mirai/ET00395402) | 169 |

From PowerShell, use tomorrow in India to avoid selecting an elapsed show.

```powershell
$api = "http://localhost:8080/api"
$day = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, "India Standard Time").AddDays(1).ToString("yyyy-MM-dd")
Invoke-RestMethod "$api/cities"
Invoke-RestMethod "$api/movies?cityId=C1"
$shows = Invoke-RestMethod "$api/shows?movieId=M1&cityId=C1&date=$day"
$shows
$demo = $shows | Where-Object { $_.theatreId -eq "aur-lp" -and $_.screen -eq "Screen 1" -and $_.startsAt -like "*T20:30*" }
$map = Invoke-RestMethod "$api/shows/$($demo.showId)/seats"
$map.seats.Count
$map.seats | Where-Object { $_.seatId -in "F9","F10" }
```

The Mumbai Aurora Cinemas Screen 1 show at 20:30 starts with F9 and F10 available. Use the returned showId. Seat labels such as F9 are scoped to the screen, and availability is stored separately per show. Discovery reads availability. Use the authenticated hold endpoint to reserve seats.

## Checkout and tickets

V4 adds booking history, current seat allocations, payment references, tickets, refunds and confirmation delivery. Existing PostgreSQL data and the first three migrations are retained. Restart the backend after editing the ignored backend/.env. Never place provider secrets in Vite variables or source control.

### Demo payments only

Open [the demo checkout](http://localhost:8080/demo/checkout.html) and sign in with an existing Movie Booking account. Register through Swagger first if needed. The standalone page can create a five-minute hold on tomorrow's Mumbai programme. To use an existing hold, open /demo/checkout.html?bookingId=YOUR_BOOKING_ID and sign in as its owner. Do not put tokens in the URL.

Choose the fixed fictional UPI, debit or credit option. Select a decline to test retry, or approval to create a real database booking with QR and PDF. No bank or payment network is contacted. Do not enter financial credentials. These simulated tickets are for development only. The UI and server do not require payment keys.

#### Client integration

1. POST /api/bookings/hold with showId and seatIds. Use expiresAt for the countdown. A 409 indicates conflicting seats. A 410 requires a new hold.
2. POST /api/payments/order with bookingId. The returned keyId is the literal demo_only. Use the stored orderId, server amountPaise and currency. Retry returns the same pending order.
3. POST /api/payments/verify with the existing four string fields. In this simulation the request paymentId is a fixed method selector and signature is a scenario selector. Both are allowlisted. They carry no payment credentials or cryptographic proof. The response paymentId is a server-generated transaction identifier. Never treat this simulator as evidence of a financial payment.

```json
{"bookingId":"B101","orderId":"order_demo_101","paymentId":"demo_upi","signature":"demo_success"}
```

Methods are demo_upi, demo_debit and demo_credit. Scenarios are demo_success and demo_failure. A decline returns HTTP 400 INVALID_INPUT and the original hold can be retried before expiry. Success returns HTTP 200 with CONFIRMED, a pay_demo_ transaction ID and totalPaise. Repeated approvals return the original confirmation. Unconfigured, legacy or non-demo orders cannot be used.

4. GET /api/bookings/me lists history. GET /api/bookings/{id} includes emailStatus and refundStatus. Authenticated owners download /api/bookings/{id}/qr and /api/bookings/{id}/pdf as binary responses. Staff can validate the opaque QR ticket code.
5. POST /api/bookings/{id}/cancel without a request body before showtime. The ticket becomes invalid and the seats are released immediately. A scheduled worker completes the simulated refund for demo transactions only, typically within five seconds. REFUNDED here means a local database transition only.

### Confirmation mail

Set SMTP_HOST, SMTP_PORT (default 587), SMTP_USERNAME, SMTP_PASSWORD and SMTP_FROM to a verified sender and its authenticated STARTTLS submission account. Quote-free values in .env are loaded as Java properties. Use process environment variables for credentials with special characters. A separate scheduled worker claims committed confirmation records and sends HTML with the PDF attached. Missing SMTP configuration logs a warning and delivery becomes FAILED. Booking confirmation remains valid. SENT indicates SMTP acceptance. A process crash after claim requires manual reconciliation before any resend.

### Development staff account

On a private development database only, register a separate test account with your own credentials. Open the local PostgreSQL console from backend/.

```powershell
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Enter these commands in psql, supplying the exact normalized test email when prompted. Verify that one row changed.

```sql
\prompt 'Local staff email? ' staff_email
UPDATE users SET role = 'STAFF' WHERE email = :'staff_email' RETURNING id, role;
```

Authenticate as that user and POST /api/tickets/validate with the decoded ticketCode. Validation consults the current database role. Repeated scans of a confirmed ticket remain valid and update the last validation timestamp. Revoke the development role in the same psql session after testing.

```sql
UPDATE users SET role = 'USER' WHERE email = :'staff_email';
\q
```

## Optional application image

From the repository root run `docker build -f backend/Dockerfile -t movie-auth .` so the shared YAML is available. On Docker Desktop with the Compose database running, use `docker run --rm --network movie-booking_default --env-file backend/.env -e SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/movie_booking_db -p 8080:8080 movie-auth` instead of the local JVM.
