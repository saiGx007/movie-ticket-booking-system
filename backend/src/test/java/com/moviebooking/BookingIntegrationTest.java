package com.moviebooking;

import com.fasterxml.jackson.databind.*;
import com.google.zxing.*;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.moviebooking.security.TokenService;
import com.moviebooking.service.*;
import java.io.ByteArrayInputStream;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(useMainMethod = SpringBootTest.UseMainMethod.ALWAYS,
        properties = {"app.email-delay=3600000","app.refund-delay=3600000","SMTP_FROM="})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext
@Testcontainers
class BookingIntegrationTest {
    @Container
    static PostgreSQLContainer<?> db = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", db::getJdbcUrl);
        registry.add("spring.datasource.username", db::getUsername);
        registry.add("spring.datasource.password", db::getPassword);
        byte[] key = new byte[32];
        new java.security.SecureRandom().nextBytes(key);
        registry.add("app.jwt-secret", () -> Base64.getEncoder().encodeToString(key));
        registry.add("app.admin.email", () -> "operator@example.test");
        registry.add("app.admin.password", () -> "test-only-admin-password");
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired TokenService tokens;
    @Autowired EmailService email;
    @Autowired RefundService refunds;
    @Autowired HoldExpiry expiry;

    String owner, other, staff, show;
    private static final String BASE = "/api/bookings/";
    private static final String ORDER = "/api/payments/order";
    private static final String VERIFY = "/api/payments/verify";
    private static final String VALIDATE = "/api/tickets/validate";

    @BeforeEach
    void prepare() {
        owner = account("USER");
        other = account("USER");
        staff = account("STAFF");
        show = jdbc.queryForObject("""
                SELECT id FROM shows WHERE starts_at>now() AND screen_id='aur-lp-1'
                AND NOT EXISTS (SELECT 1 FROM bookings WHERE show_id=shows.id)
                ORDER BY starts_at DESC LIMIT 1
                """, String.class);
    }

    String account(String role) {
        String id = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO users(id,name,email,password_hash,role) VALUES(?,'Test',?,'unused',?)",
                id, id + "@example.com", role);
        return "Bearer " + tokens.issue(id);
    }

    ResultActions send(String url, String auth, Object body) throws Exception {
        return mvc.perform(post(url).header("Authorization", auth).contentType("application/json")
                .content(json.writeValueAsBytes(body)));
    }

    ResultActions read(String url, String auth) throws Exception {
        return mvc.perform(get(url).header("Authorization", auth));
    }

    JsonNode result(ResultActions response) throws Exception {
        return json.readTree(response.andReturn().getResponse().getContentAsByteArray());
    }

    ResultActions hold(String auth, String... seats) throws Exception {
        return send(BASE + "hold", auth, Map.of("showId",show, "seatIds",seats, "totalPaise",1));
    }

    String reserve() throws Exception {
        return result(hold(owner,"F9","F10").andExpect(status().isCreated())).get("bookingId").asText();
    }

    Map<String,String> order(String id) throws Exception {
        var body = Map.of("bookingId",id);
        var created = result(send(ORDER, owner, body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.keyId").value("demo_only"))
                .andExpect(jsonPath("$.amountPaise").value(81400)));
        String orderId = created.get("orderId").asText();
        send(ORDER, owner, body).andExpect(status().isOk()).andExpect(jsonPath("$.orderId").value(orderId));
        return Map.of("bookingId", id, "orderId", orderId,
                "paymentId", "demo_upi", "signature", "demo_success");
    }

    void age(String id) {
        jdbc.update("UPDATE bookings SET expires_at=now()-interval '1 minute' WHERE id=?", id);
    }

    @Test
    void holdPricingHistoryAndOwnership() throws Exception {
        var response = hold(owner,"F9","F10").andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("HELD"))
                .andExpect(jsonPath("$.subtotalPaise").value(76000))
                .andExpect(jsonPath("$.feePaise").value(4600))
                .andExpect(jsonPath("$.gstPaise").value(800))
                .andExpect(jsonPath("$.totalPaise").value(81400));
        String id = result(response).get("bookingId").asText();
        assertThat(jdbc.queryForObject("SELECT expires_at-created_at=interval '5 minutes' FROM bookings WHERE id=?",
                Boolean.class, id)).isTrue();
        read(BASE+"me",owner).andExpect(jsonPath("$[0].bookingId").value(id));
        read(BASE+"me",other).andExpect(jsonPath("$.length()").value(0));
        for (String suffix : List.of("", "/qr", "/pdf")) read(BASE+id+suffix,other).andExpect(status().isForbidden());
        send(ORDER,other,Map.of("bookingId",id)).andExpect(status().isForbidden());
        send(BASE+id+"/cancel",other,Map.of()).andExpect(status().isForbidden());
        read(BASE+id+"/qr",owner).andExpect(status().isConflict());
        mvc.perform(get(BASE+"me")).andExpect(status().isUnauthorized());
    }

    @Test
    void invalidSeatsAndPastShows() throws Exception {
        hold(owner,"F9","F9").andExpect(status().isBadRequest());
        hold(owner,"F9","I99").andExpect(status().isBadRequest());
        hold(owner).andExpect(status().isBadRequest());
        jdbc.update("UPDATE shows SET starts_at=now()-interval '1 year' WHERE id=?", show);
        hold(owner,"F9").andExpect(status().isBadRequest());
        show = "missing";
        hold(owner,"F9").andExpect(status().isNotFound());
    }

    @Test
    void oppositeSeatOrderHasOnlyOneWinner() throws Exception {
        var pool = Executors.newFixedThreadPool(2);
        try {
            CyclicBarrier gate = new CyclicBarrier(2);
            var first = pool.submit(() -> { gate.await(); return hold(owner,"F9","F10"); });
            var second = pool.submit(() -> { gate.await(); return hold(other,"F10","F9"); });
            var results = List.of(first.get(15,TimeUnit.SECONDS), second.get(15,TimeUnit.SECONDS));
            assertThat(results.stream().map(a -> a.andReturn().getResponse().getStatus()).toList())
                    .containsExactlyInAnyOrder(201,409);
            for (var response : results) {
                if (response.andReturn().getResponse().getStatus() == 409) {
                    response.andExpect(jsonPath("$.code").value("SEAT_UNAVAILABLE"))
                            .andExpect(jsonPath("$.seatIds.length()").value(2));
                }
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void expiryReleasesOnlyItsOwnSeats() throws Exception {
        String id = result(hold(owner,"F9")).get("bookingId").asText();
        hold(other,"F10").andExpect(status().isCreated());
        age(id);
        expiry.clean();
        send(ORDER,owner,Map.of("bookingId",id)).andExpect(status().isGone());
        hold(owner,"F9","F10").andExpect(status().isConflict()).andExpect(jsonPath("$.seatIds[0]").value("F10"));
        hold(owner,"F9").andExpect(status().isCreated());
        read(BASE+id,owner).andExpect(jsonPath("$.status").value("EXPIRED"));
    }

    @Test
    void expiredSimulationCannotChargeOrTakeNewOwnersSeats() throws Exception {
        String id = reserve();
        var body = order(id);
        age(id);
        hold(other,"F9","F10").andExpect(status().isCreated());
        for (int i=0; i<2; i++) send(VERIFY,owner,body).andExpect(status().isGone());
        read(BASE+id,owner).andExpect(jsonPath("$.refundStatus").value("NONE"));
        hold(owner,"F9").andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tickets WHERE booking_id=?",Integer.class,id)).isZero();
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"demo_upi","demo_debit","demo_credit"})
    void demoFailureAllowsRetryWithoutCharge(String method) throws Exception {
        String id = reserve();
        var request = new HashMap<>(order(id));
        request.put("paymentId",method);
        request.put("signature","demo_failure");
        send(VERIFY,owner,request).andExpect(status().isBadRequest());
        read(BASE+id,owner).andExpect(jsonPath("$.status").value("HELD"));
        read(BASE+id+"/qr",owner).andExpect(status().isConflict());
        request.put("signature","demo_success");
        request.put("paymentId","unsupported");
        send(VERIFY,owner,request).andExpect(status().isBadRequest());
        request.put("paymentId",method);
        send(VERIFY,owner,request).andExpect(status().isOk());
    }

    @Test
    void confirmationTicketAndCancellation() throws Exception {
        show = jdbc.queryForObject("""
                SELECT id FROM shows WHERE starts_at > now() AND movie_id='M16'
                ORDER BY starts_at LIMIT 1
                """, String.class);
        String id = reserve();
        var callback = order(id);
        send(VERIFY,other,callback).andExpect(status().isForbidden());
        var confirmed = result(send(VERIFY,owner,callback).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED")));
        assertThat(confirmed.get("paymentId").asText()).startsWith("pay_demo_");
        assertThat(result(send(VERIFY,owner,callback))).isEqualTo(confirmed);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM show_seats WHERE booking_id=? AND status='BOOKED'",
                Integer.class, id)).isEqualTo(2);
        // Other test bookings may be ahead of this one in the delivery queue.
        int pending = jdbc.queryForObject("SELECT count(*) FROM email_deliveries WHERE claimed_at IS NULL", Integer.class);
        for (int i = 0; i < pending; i++) email.deliver();
        read(BASE+id,owner).andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.emailStatus").value("FAILED"));
        byte[] png = read(BASE+id+"/qr",owner).andExpect(content().contentType("image/png"))
                .andReturn().getResponse().getContentAsByteArray();
        var image = ImageIO.read(new ByteArrayInputStream(png));
        String code = new MultiFormatReader().decode(new BinaryBitmap(
                new HybridBinarizer(new BufferedImageLuminanceSource(image)))).getText();
        assertThat(code).doesNotContain(id).hasSize(43);
        var ticket = Map.of("ticketCode",code);
        send(VALIDATE,owner,ticket).andExpect(status().isForbidden());
        send(VALIDATE,staff,Map.of("ticketCode","missing")).andExpect(status().isNotFound());
        send(VALIDATE,staff,ticket).andExpect(jsonPath("$.valid").value(true));
        String staffAdmin = account("STAFF_ADMIN");
        send(VALIDATE,staffAdmin,ticket).andExpect(jsonPath("$.valid").value(true));
        byte[] pdf = read(BASE+id+"/pdf",owner).andExpect(content().contentType("application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        try (var document = Loader.loadPDF(pdf)) {
            assertThat(new PDFTextStripper().getText(document)).contains(id,"CONFIRMED","F9","F10","814.00");
        }
        for (int i=0; i<2; i++) mvc.perform(post(BASE+id+"/cancel").header("Authorization",owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.refundStatus").value("PENDING"));
        send(VALIDATE,staff,ticket).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TICKET_INVALID"));
        read(BASE+id+"/pdf",owner).andExpect(status().isConflict());
        hold(other,"F9","F10").andExpect(status().isCreated());
        refunds.process();
        refunds.process();
        read(BASE+id,owner).andExpect(jsonPath("$.refundStatus").value("REFUNDED"));
    }
}
