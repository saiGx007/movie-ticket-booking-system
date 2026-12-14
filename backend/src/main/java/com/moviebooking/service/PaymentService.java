package com.moviebooking.service;

import com.moviebooking.dto.Checkout.*;
import com.moviebooking.entity.*;
import com.moviebooking.exception.CheckoutException;
import com.moviebooking.repository.*;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {
    private final BookingRepository bookings;
    private final PaymentRepository payments;
    private final JdbcTemplate db;
    private final SecureRandom random = new SecureRandom();

    public PaymentService(BookingRepository bookings, PaymentRepository payments,
                          JdbcTemplate db) {
        this.bookings = bookings;
        this.payments = payments;
        this.db = db;
    }

    @Transactional(noRollbackFor = CheckoutException.Expired.class)
    public OrderResult order(String user, String id) {
        Booking b = bookings.lock(id, user);
        checkHold(b);
        var existing = payments.find(id);
        Payment p = existing.orElseGet(() -> new Payment(id, "order_demo_" + UUID.randomUUID(),
                "demo_only", b.total(), null));
        if (!"demo_only".equals(p.keyId())) throw CheckoutException.invalid();
        if (existing.isEmpty()) payments.insert(p);
        checkHold(b);
        return new OrderResult(new Order(id, p.orderId(), b.total(), "INR", p.keyId()), existing.isEmpty());
    }

    private void checkHold(Booking booking) {
        if (booking.expired()) {
            bookings.expire(booking.id());
            throw new CheckoutException.Expired();
        }
        if (!booking.status().equals("HELD")) throw CheckoutException.invalid();
    }

    @Transactional(noRollbackFor = CheckoutException.Expired.class)
    public Confirmation verify(String user, Verify request) {
        String id = request.bookingId();
        Booking b = bookings.lock(id, user);
        Payment p = payments.find(id).orElseThrow(CheckoutException::invalid);
        if (!p.orderId().equals(request.orderId()) || p.amount() != b.total()) throw CheckoutException.invalid();
        if (!"demo_only".equals(p.keyId())) throw CheckoutException.invalid();
        if (p.paymentId() != null) {
            if (!b.status().equals("CONFIRMED") || !"demo_success".equals(request.signature())) {
                throw CheckoutException.invalid();
            }
            return new Confirmation(id, "CONFIRMED", p.paymentId(), b.total());
        }
        checkHold(b);
        if ("demo_failure".equals(request.signature())) {
            throw new CheckoutException(400, "INVALID_INPUT", "Demo payment declined. No money moved. Try again.");
        }
        String transaction = "pay_demo_" + UUID.randomUUID();
        int confirmed = db.update("""
                UPDATE bookings SET status='CONFIRMED',confirmed_at=clock_timestamp()
                WHERE id=? AND status='HELD' AND expires_at>clock_timestamp()
                """, id);
        if (confirmed == 0) {
            bookings.expire(id);
            throw new CheckoutException.Expired();
        }
        payments.capture(id, transaction);
        int changed = db.update("UPDATE show_seats SET status='BOOKED' WHERE booking_id=? AND status='HELD'", id);
        if (changed == 0 || changed != db.queryForObject(
                "SELECT count(*) FROM booking_seats WHERE booking_id=?", Integer.class, id)) {
            throw new IllegalStateException("Allocation mismatch");
        }
        byte[] code = new byte[32];
        random.nextBytes(code);
        db.update("INSERT INTO tickets(booking_id,code) VALUES(?,?)", id,
                Base64.getUrlEncoder().withoutPadding().encodeToString(code));
        db.update("INSERT INTO email_deliveries(booking_id) VALUES(?)", id);
        return new Confirmation(id, "CONFIRMED", transaction, b.total());
    }
}
