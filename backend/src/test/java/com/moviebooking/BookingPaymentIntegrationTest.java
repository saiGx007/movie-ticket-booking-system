package com.moviebooking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.moviebooking.entity.Booking;
import com.moviebooking.entity.PaymentOrder;
import com.moviebooking.entity.ShowSeat;
import com.moviebooking.entity.User;
import com.moviebooking.repository.*;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(useMainMethod = SpringBootTest.UseMainMethod.ALWAYS)
@AutoConfigureMockMvc
@Testcontainers
class BookingPaymentIntegrationTest {
    @Container
    static PostgreSQLContainer<?> db = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", db::getJdbcUrl);
        registry.add("spring.datasource.username", db::getUsername);
        registry.add("spring.datasource.password", db::getPassword);
        byte[] key = new java.security.SecureRandom().generateSeed(32);
        registry.add("app.jwt-secret", () -> Base64.getEncoder().encodeToString(key));
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JwtEncoder encoder;
    @Autowired UserRepository users;
    @Autowired BookingRepository bookings;
    @Autowired BookingSeatRepository bookingSeats;
    @Autowired PaymentOrderRepository paymentOrders;
    @Autowired ShowSeatRepository showSeats;
    @Autowired JdbcTemplate jdbc;

    private User owner;
    private String ownerToken;

    @BeforeEach
    void reset() {
        jdbc.update("UPDATE show_seats SET status = 'AVAILABLE', current_booking_id = NULL");
        paymentOrders.deleteAll();
        bookingSeats.deleteAll();
        bookings.deleteAll();
        users.deleteAll();
        owner = users.saveAndFlush(new User("Demo Owner", "owner@example.com", "unused"));
        ownerToken = token(owner);
    }

    @Test
    void successConfirmsSeatsAndGeneratesRealTicketFilesThenSimulatesRefund() throws Exception {
        String bookingId = createHold(ownerToken, List.of("F9", "F10"));
        mvc.perform(get("/api/shows/S101/seats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seats.length()").value(158))
                .andExpect(jsonPath("$.seats[?(@.seatId == 'F9')].status").value(List.of("HELD")));

        JsonNode order = createOrder(ownerToken, bookingId, 201);
        assertThat(order.get("demoMode").asBoolean()).isTrue();
        assertThat(order.has("keyId")).isFalse();
        assertThat(order.get("methods").toString()).contains("UPI", "CARD");
        JsonNode reused = createOrder(ownerToken, bookingId, 200);
        assertThat(reused.get("orderId").asText()).isEqualTo(order.get("orderId").asText());

        JsonNode payment = simulate(ownerToken, bookingId, order.get("orderId").asText(), "UPI", "SUCCESS");
        assertThat(payment.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(payment.get("transactionId").asText()).startsWith("txn_demo_");
        assertThat(payment.get("paymentMethod").asText()).isEqualTo("UPI");
        Booking confirmed = bookings.findById(bookingId).orElseThrow();
        assertThat(confirmed.getStatus().name()).isEqualTo("CONFIRMED");
        assertThat(confirmed.getTicketCode()).startsWith("ticket_");
        assertThat(showSeats.findByCurrentBookingIdOrderBySeatId(bookingId))
                .extracting(seat -> seat.getStatus().name())
                .containsExactlyInAnyOrder("BOOKED", "BOOKED");
        JsonNode repeatedPayment = simulate(ownerToken, bookingId, order.get("orderId").asText(),
                "UPI", "SUCCESS");
        assertThat(repeatedPayment.get("transactionId").asText())
                .isEqualTo(payment.get("transactionId").asText());

        byte[] qr = mvc.perform(get("/api/bookings/{id}/qr", bookingId)
                        .header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.IMAGE_PNG))
                .andReturn().getResponse().getContentAsByteArray();
        String qrContents = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(
                new BufferedImageLuminanceSource(ImageIO.read(new ByteArrayInputStream(qr)))))).getText();
        assertThat(qrContents).isEqualTo(confirmed.getTicketCode());

        byte[] pdf = mvc.perform(get("/api/bookings/{id}/pdf", bookingId)
                        .header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition",
                        org.hamcrest.Matchers.containsString("ticket-" + bookingId + ".pdf")))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(pdf, 0, 4, StandardCharsets.US_ASCII)).isEqualTo("%PDF");

        jdbc.update("UPDATE users SET role = 'STAFF' WHERE id = ?", owner.getId());
        mvc.perform(post("/api/tickets/validate").header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("ticketCode", confirmed.getTicketCode()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.seatIds").isArray());

        JsonNode cancelled = cancel(ownerToken, bookingId);
        assertThat(cancelled.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(cancelled.get("refundStatus").asText()).isEqualTo("REFUNDED");
        assertThat(cancelled.get("refundId").asText()).startsWith("refund_demo_");
        JsonNode repeated = cancel(ownerToken, bookingId);
        assertThat(repeated.get("refundId").asText()).isEqualTo(cancelled.get("refundId").asText());
        assertThat(showSeats.findByShowIdOrderBySeatId("S101").stream()
                .filter(seat -> List.of("F9", "F10").contains(seat.getSeatId()))
                .map(ShowSeat::getStatus).map(Enum::name))
                .containsOnly("AVAILABLE", "AVAILABLE");
        mvc.perform(post("/api/tickets/validate").header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("ticketCode", confirmed.getTicketCode()))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TICKET_INVALID"));
    }

    @Test
    void failureLeavesHoldAndSeatsHeldAndCreatesNoTicket() throws Exception {
        String bookingId = createHold(ownerToken, List.of("F11", "F12"));
        JsonNode order = createOrder(ownerToken, bookingId, 201);
        JsonNode result = simulate(ownerToken, bookingId, order.get("orderId").asText(), "CARD", "FAILURE");

        assertThat(result.get("status").asText()).isEqualTo("FAILED");
        assertThat(result.get("transactionId").asText()).startsWith("txn_demo_");
        assertThat(bookings.findById(bookingId).orElseThrow().getStatus().name()).isEqualTo("HELD");
        assertThat(showSeats.findByCurrentBookingIdOrderBySeatId(bookingId))
                .extracting(seat -> seat.getStatus().name())
                .containsOnly("HELD", "HELD");
        assertThat(createOrder(ownerToken, bookingId, 201).get("orderId").asText())
                .isNotEqualTo(order.get("orderId").asText());
        mvc.perform(get("/api/bookings/{id}/qr", bookingId)
                        .header("Authorization", bearer(ownerToken)))
                .andExpect(status().isConflict());
    }

    @Test
    void paymentOrderRequiresBookingOwnershipAndExpiredHoldsReleaseSeats() throws Exception {
        String bookingId = createHold(ownerToken, List.of("G9", "G10"));
        User other = users.saveAndFlush(new User("Other User", "other@example.com", "unused"));
        mvc.perform(post("/api/payments/order").header("Authorization", bearer(token(other)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("bookingId", bookingId))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        JsonNode order = createOrder(ownerToken, bookingId, 201);
        jdbc.update("UPDATE bookings SET expires_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), bookingId);
        mvc.perform(post("/api/payments/verify").header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of(
                                "bookingId", bookingId,
                                "orderId", order.get("orderId").asText(),
                                "paymentMethod", "UPI",
                                "outcome", "SUCCESS"))))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("HOLD_EXPIRED"));
        mvc.perform(post("/api/payments/order").header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("bookingId", bookingId))))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("HOLD_EXPIRED"));
        assertThat(bookings.findById(bookingId).orElseThrow().getStatus().name()).isEqualTo("EXPIRED");
        assertThat(showSeats.findByShowIdOrderBySeatId("S101").stream()
                .filter(seat -> List.of("G9", "G10").contains(seat.getSeatId()))
                .map(ShowSeat::getStatus).map(Enum::name))
                .containsOnly("AVAILABLE", "AVAILABLE");
    }

    @Test
    void concurrentHoldsForTheSameSeatOnlyAllowOneOwner() throws Exception {
        User other = users.saveAndFlush(new User("Concurrent User", "concurrent@example.com", "unused"));
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = executor.submit(() -> holdStatus(start, ownerToken, "H9"));
            Future<Integer> second = executor.submit(() -> holdStatus(start, token(other), "H9"));
            start.countDown();
            List<Integer> statuses = List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
            assertThat(statuses).containsExactlyInAnyOrder(201, 409);
        } finally {
            executor.shutdownNow();
        }
    }

    private int holdStatus(CountDownLatch start, String accessToken, String seatId) throws Exception {
        start.await();
        return mvc.perform(post("/api/bookings/hold").header("Authorization", bearer(accessToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("showId", "S101", "seatIds", List.of(seatId)))))
                .andReturn().getResponse().getStatus();
    }

    private String createHold(String accessToken, List<String> seatIds) throws Exception {
        MvcResult result = mvc.perform(post("/api/bookings/hold").header("Authorization", bearer(accessToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("showId", "S101", "seatIds", seatIds))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("HELD"))
                .andExpect(jsonPath("$.expiresAt").isString())
                .andReturn();
        JsonNode hold = json.readTree(result.getResponse().getContentAsString());
        if (seatIds.equals(List.of("F9", "F10"))) {
            assertThat(hold.get("subtotalPaise").asLong()).isEqualTo(76000);
            assertThat(hold.get("feePaise").asLong()).isEqualTo(4600);
            assertThat(hold.get("gstPaise").asLong()).isEqualTo(800);
            assertThat(hold.get("totalPaise").asLong()).isEqualTo(81400);
        }
        return hold.get("bookingId").asText();
    }

    private JsonNode createOrder(String accessToken, String bookingId, int status) throws Exception {
        MvcResult result = mvc.perform(post("/api/payments/order")
                        .header("Authorization", bearer(accessToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("bookingId", bookingId))))
                .andExpect(status().is(status))
                .andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }

    private JsonNode simulate(String accessToken, String bookingId, String orderId,
                              String method, String outcome) throws Exception {
        MvcResult result = mvc.perform(post("/api/payments/verify")
                        .header("Authorization", bearer(accessToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of(
                                "bookingId", bookingId,
                                "orderId", orderId,
                                "paymentMethod", method,
                                "outcome", outcome))))
                .andExpect(status().isOk())
                .andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }

    private JsonNode cancel(String accessToken, String bookingId) throws Exception {
        MvcResult result = mvc.perform(post("/api/bookings/{id}/cancel", bookingId)
                        .header("Authorization", bearer(accessToken)))
                .andExpect(status().isOk())
                .andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }

    private String token(User user) {
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().subject(user.getId())
                .issuedAt(now).expiresAt(now.plusSeconds(600)).build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
