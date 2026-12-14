# Movie Booking backend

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
    @("POSTGRES_USER=movie_app", "POSTGRES_PASSWORD=$(New-MovieSecret)", "JWT_SECRET=$(New-MovieSecret)") | Set-Content .env -Encoding ascii
}
docker compose up -d --wait
.\mvnw.cmd spring-boot:run
```

The script creates a local ignored .env only once. Compose and Spring read it from backend/. If you already created it, fill every field in .env.example in your .env. Use a separate random database password and a Base64 JWT_SECRET containing at least 32 random bytes. Environment variables override the file. Keep the database credentials consistent with the existing volume. Changing JWT_SECRET invalidates issued tokens.

PostgreSQL 17 runs as movie-booking-postgres on localhost port 5433, mapped to container port 5432. The database is movie_booking_db. Flyway creates users and Hibernate validates the schema. The JVM runs in UTC to avoid legacy Windows timezone aliases. Vite origin defaults to http://localhost:5173.

Stop Spring with Ctrl+C. Run `docker compose stop` to stop PostgreSQL while retaining data.

## Verify

Run `.\mvnw.cmd clean verify` in backend/. Testcontainers starts disposable PostgreSQL 17 on a separate random port. Tests generate their own JWT key. The build reads ../docs/openapi.yml, so keep the repository layout intact.

## Try Swagger

Open [Swagger UI](http://localhost:8080/swagger-ui.html). The [OpenAPI endpoint](http://localhost:8080/v3/api-docs) uses the shared contract for the currently implemented authentication, booking, payment, and ticket paths. Expand an operation, select **Try it out**, then **Execute**.

## Booking and simulated payment demo

Flyway creates a demo show `S101` and its complete 158-seat map. The booking endpoints implement
five-minute holds, server-calculated totals, simulated payments, persistent seat confirmation,
backend-generated QR/PDF tickets, ownership checks, and simulated cancellation refunds.

The payment API never contacts a gateway and does not accept or store UPI or card credentials.
`POST /api/payments/order` creates a pending demo order. `POST /api/payments/verify` accepts only
the order ID, `UPI` or `CARD`, and a demo `SUCCESS` or `FAILURE` outcome. On success the backend
generates the transaction ID and atomically confirms the booking and marks seats BOOKED. A failure
leaves the hold active and creates no ticket. Canceling a confirmed future show records a backend
demo refund; repeating the cancellation does not create another refund.

Sign-up always creates a `USER`. Ticket validation requires a `STAFF` role assigned by an
administrator; it is not selectable in a sign-up request. CORS exposes `Content-Disposition` so
the frontend can use the generated PDF filename.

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

## Optional application image

From the repository root run `docker build -f backend/Dockerfile -t movie-auth .` so the shared YAML is available. On Docker Desktop with the Compose database running, use `docker run --rm --network movie-booking_default --env-file backend/.env -e SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/movie_booking_db -p 8080:8080 movie-auth` instead of the local JVM.
