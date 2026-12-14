# Movie Ticket Booking System · Phase 1 API contract

The primary API contract is [docs/openapi.yml](openapi.yml). This guide explains the business rules and examples.

The examples use illustrative IDs. Select an upcoming show and use its actual identifiers for live requests.

## Shared rules

- Local API base URL http://localhost:8080/api. Append each route below once. Configure the frontend through `VITE_API_BASE_URL`.
- Use JSON with camelCase keys. Send `Content-Type: application/json` for JSON bodies. Lists are arrays. Empty results return [].
- Public routes cover signup, login and browsing. For other routes send `Authorization: Bearer <accessToken>`. The backend gets the user ID from the token. Only the owner can access a booking. Ticket validation requires staff access.
- IDs are strings. Show dates use India local time. Timestamps include the timezone. Use a future show for live tests. The examples use a fixed test clock.
- All money is in integer paise. Divide by 100 to display rupees. The server decides the price and total.
- In each example the request comes first if a body is needed, followed by the response. Save response JSON only in `docs/examples/`. Use fictional test values.

## 1. Accounts

### `POST /auth/signup`

Public · 201 · signup.json

**Request**

```json
{
  "name": "Sharan",
  "email": "sharan@example.com",
  "password": "DemoOnly!482"
}
```

**Response**

```json
{
  "id": "U101",
  "name": "Sharan",
  "email": "sharan@example.com"
}
```

Require a nonblank name, valid email and password of at least 8 characters. Duplicate email returns 409 EMAIL_EXISTS. Never return a password or hash.

### `POST /auth/login`

Public · 200 · login.json

**Request**

```json
{
  "email": "sharan@example.com",
  "password": "DemoOnly!482"
}
```

**Response**

```json
{
  "accessToken": "example-token",
  "user": {
    "id": "U101",
    "name": "Sharan",
    "email": "sharan@example.com"
  }
}
```

Wrong credentials return 401 INVALID_CREDENTIALS. The example token is a placeholder.

### `GET /auth/me`

Signed in · 200 · me.json

**Response**

```json
{
  "id": "U101",
  "name": "Sharan",
  "email": "sharan@example.com"
}
```

On logout clear the token. On expiry ask the user to log in again and retain the chosen show.

## 2. Browse movies and shows

### `GET /cities`

Public · 200 · cities.json

**Response**

```json
[
  {
    "cityId": "C1",
    "name": "Mumbai"
  },
  {
    "cityId": "C2",
    "name": "Hyderabad"
  }
]
```

Ask before using device location. Always offer manual city selection. Send cityId to the API.

### `GET /movies?cityId=C1`

Public · 200 · movies.json

**Response**

```json
[
  {
    "movieId": "M1",
    "title": "Avengers: Doomsday",
    "cert": "UA16+",
    "lang": "English",
    "genres": [
      "Action",
      "Adventure",
      "Fantasy"
    ],
    "poster": null,
    "likes": "1.2M+"
  }
]
```

Use a fallback image for a null poster. Keep title search, genre and language filters on the website.

### `GET /shows?movieId=M1&cityId=C1&date=2026-12-20`

Public · 200 · shows.json

**Response**

```json
[
  {
    "showId": "S101",
    "movieId": "M1",
    "cityId": "C1",
    "theatreId": "aur-lp",
    "theatre": "Aurora Cinemas",
    "area": "Lower Parel",
    "screen": "Screen 1",
    "startsAt": "2026-12-20T20:30:00+05:30",
    "format": "IMAX 3D",
    "lang": "English"
  }
]
```

All three filters are required. Group shows by theatreId. Open `index.html?show=S101` with the returned showId. Suggested seats in the URL must be checked again.

### `GET /shows/{showId}/seats`

Public · 200 · seats.json

Example path /shows/S101/seats. This example shows two seats. The live endpoint returns the full map.

**Response**

```json
{
  "showId": "S101",
  "movieId": "M1",
  "title": "Avengers: Doomsday",
  "theatre": "Aurora Cinemas",
  "screen": "Screen 1",
  "cityId": "C1",
  "startsAt": "2026-12-20T20:30:00+05:30",
  "format": "IMAX 3D",
  "lang": "English",
  "seats": [
    {
      "seatId": "F9",
      "category": "prime",
      "pricePaise": 38000,
      "status": "AVAILABLE"
    },
    {
      "seatId": "F10",
      "category": "prime",
      "pricePaise": 38000,
      "status": "AVAILABLE"
    }
  ]
}
```

Match `src/data.js` by seatId. Use lowercase category keys classic, prime, recliner. Display the corresponding names Classic, Prime, Recliner. Rows A–C cost ₹240, D–H ₹380 and J ₹650 in the sample layout. Rows A–H have 18 seats each and J has 14. Never use an array position as the seat ID. Only AVAILABLE seats are selectable. HELD and BOOKED seats are unavailable. Replace random availability in the live flow.

## 3. Reserve seats

### `POST /bookings/hold`

Signed in · 201 · hold.json

**Request**

```json
{
  "showId": "S101",
  "seatIds": [
    "F9",
    "F10"
  ]
}
```

**Response**

```json
{
  "bookingId": "B101",
  "showId": "S101",
  "seatIds": [
    "F9",
    "F10"
  ],
  "status": "HELD",
  "expiresAt": "2026-12-20T19:05:00+05:30",
  "subtotalPaise": 76000,
  "feePaise": 4600,
  "gstPaise": 800,
  "totalPaise": 81400
}
```

- Require distinct, valid seat IDs and a future show. Reserve the whole group or none of it. Lock rows by showId and seatId in one transaction. The same seat at another show remains independent.
- Hold for five minutes from server time. Refresh availability after a conflict or expiry. The client countdown uses expiresAt.
- Match the current checkout rounding in `src/seatMap.js`. Round the 6% fee to whole rupees, then round 18% of that fee to whole rupees. Example ₹760 + ₹46 + ₹8 = ₹814. These are demo rules.
- Concurrent requests for F9 must yield one success and one 409 SEAT_UNAVAILABLE. Never accept totals from the browser.

## 4. Simulated payments

### `POST /payments/order`

Owner · 201 · order.json

**Request**

```json
{
  "bookingId": "B101"
}
```

**Response**

```json
{
  "bookingId": "B101",
  "orderId": "order_demo_784f2120-c40c-4ed4-8586-4817316c482f",
  "amountPaise": 81400,
  "currency": "INR",
  "keyId": "demo_only"
}
```

Simulated only. No money moves. New orders return 201, retries reuse the order with 200. Expired holds return 410.

### `POST /payments/verify`

Owner · 200 · verify.json

**Request**

```json
{
  "bookingId": "B101",
  "orderId": "order_demo_784f2120-c40c-4ed4-8586-4817316c482f",
  "paymentId": "demo_upi",
  "signature": "demo_success"
}
```

**Response**

```json
{
  "bookingId": "B101",
  "status": "CONFIRMED",
  "paymentId": "pay_demo_3b0ddbca-e88d-44ea-a7f1-f115d7349e87",
  "totalPaise": 81400
}
```

Use paymentId for demo_upi, demo_debit or demo_credit and signature for demo_success or demo_failure. Never send real credentials. The server checks ownership, order and hold expiry. A decline returns 400 INVALID_INPUT and permits retry until expiry (410). Success confirms the booking and marks seats BOOKED atomically. Response paymentId is a server-generated transaction ID. Repeating success returns the same confirmation.

## 5. My bookings and tickets

### `GET /bookings/me`

Signed in · 200 · history.json

**Response**

```json
[
  {
    "bookingId": "B101",
    "showId": "S101",
    "title": "Avengers: Doomsday",
    "startsAt": "2026-12-20T20:30:00+05:30",
    "seatIds": [
      "F9",
      "F10"
    ],
    "status": "CONFIRMED",
    "totalPaise": 81400
  }
]
```

Return only the current user's bookings, newest first.

### `GET /bookings/{id}`

Owner · 200 · booking.json

**Response**

```json
{
  "bookingId": "B101",
  "showId": "S101",
  "title": "Avengers: Doomsday",
  "theatre": "Aurora Cinemas",
  "screen": "Screen 1",
  "startsAt": "2026-12-20T20:30:00+05:30",
  "seatIds": [
    "F9",
    "F10"
  ],
  "status": "CONFIRMED",
  "totalPaise": 81400,
  "emailStatus": "SENT",
  "refundStatus": "NONE"
}
```

Booking states are HELD, EXPIRED, CONFIRMED and CANCELLED. Email states are PENDING, SENT and FAILED. Send one confirmation after payment. Email failure must not undo the booking.

### `GET /bookings/{id}/qr`

Owner · 200

Return image/png with a real scannable QR containing only an opaque ticket code. Fetch as a blob with the auth header. Only confirmed tickets are valid.

### `GET /bookings/{id}/pdf`

Owner · 200

Return application/pdf as a download with show details, seats, booking ID and QR. Use the same access rules as the QR. Neither binary endpoint returns JSON on success.

### `POST /tickets/validate`

Staff · 200 · validate.json

**Request**

```json
{
  "ticketCode": "demo-ticket-code"
}
```

**Response**

```json
{
  "valid": true,
  "bookingId": "B101",
  "showId": "S101",
  "seatIds": [
    "F9",
    "F10"
  ]
}
```

Unknown codes return 404 TICKET_NOT_FOUND. Cancelled codes return 409 TICKET_INVALID.

### `POST /bookings/{id}/cancel`

Owner · 200 · cancel.json

No request body. Allow cancellation of confirmed bookings before showtime. Release seats and invalidate ticket together. Repeated cancellation returns the same result without a second refund request.

**Response**

```json
{
  "bookingId": "B101",
  "status": "CANCELLED",
  "refundStatus": "PENDING"
}
```

Refunds are simulated. The background worker completes pending refunds without moving funds. Refund states are NONE, PENDING, REFUNDED and FAILED. Only show a completed refund after confirmation.

## 6. Shared errors · error.json

**Response**

```json
{
  "code": "SEAT_UNAVAILABLE",
  "message": "F9 is no longer available.",
  "seatIds": [
    "F9"
  ]
}
```

All errors include code and message. Only seat conflicts need seatIds.

| HTTP | Example code | Frontend action |
| --- | --- | --- |
| 400 | INVALID_INPUT | Highlight invalid fields |
| 401 | TOKEN_EXPIRED | Prompt login |
| 403 | FORBIDDEN | Deny access |
| 404 | SHOW_NOT_FOUND | Return to show selection |
| 409 | SEAT_UNAVAILABLE | Refresh the map |
| 410 | HOLD_EXPIRED | Start a new hold |
| 500 | INTERNAL_ERROR | Show a retry option |

## 7. Live testing

Use the [local startup and demo instructions](../README.md) and the [response examples](examples/). Test competing holds in separate browser sessions.
