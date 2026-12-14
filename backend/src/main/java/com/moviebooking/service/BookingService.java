package com.moviebooking.service;

import com.moviebooking.dto.Checkout.*;
import com.moviebooking.exception.CheckoutException;
import com.moviebooking.repository.BookingRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {
    private final JdbcTemplate db;
    private final BookingRepository bookings;
    private final HoldExpiry expiry;

    public BookingService(JdbcTemplate db, BookingRepository bookings, HoldExpiry expiry) {
        this.db = db;
        this.bookings = bookings;
        this.expiry = expiry;
    }

    public List<Summary> history(String user) {
        expiry.clean();
        return bookings.details(user, null).stream().map(b -> new Summary(b.bookingId(), b.showId(),
                b.title(), b.startsAt(), b.seatIds(), b.status(), b.totalPaise())).toList();
    }

    @Transactional
    public Detail detail(String user, String id) {
        var b = bookings.lock(id, user);
        if (b.expired()) bookings.expire(id);
        return bookings.details(user, id).get(0);
    }

    @Transactional
    public Cancellation cancel(String user, String id) {
        var b = bookings.lock(id, user);
        if (!b.status().equals("CANCELLED")) {
            if (!b.status().equals("CONFIRMED") || !Instant.now().isBefore(b.startsAt())) {
                throw CheckoutException.invalid();
            }
            db.update("UPDATE bookings SET status='CANCELLED',cancelled_at=now() WHERE id=?", id);
            bookings.release(id, "BOOKED");
            db.update("UPDATE tickets SET invalidated_at=now() WHERE booking_id=?", id);
            db.update("INSERT INTO refunds(booking_id,reason) VALUES(?,'CANCELLATION')", id);
        }
        return new Cancellation(id, "CANCELLED",
                db.queryForObject("SELECT status FROM refunds WHERE booking_id=?", String.class, id));
    }
}
