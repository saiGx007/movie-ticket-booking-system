package com.moviebooking.repository;

import com.moviebooking.dto.Checkout.Detail;
import com.moviebooking.entity.Booking;
import com.moviebooking.exception.CheckoutException;
import java.time.ZoneId;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class BookingRepository {
    private final JdbcTemplate db;

    public BookingRepository(JdbcTemplate db) {
        this.db = db;
    }

    public Booking lock(String id, String user) {
        Booking b = db.query("""
                SELECT b.*, s.starts_at FROM bookings b JOIN shows s ON s.id=b.show_id
                WHERE b.id=? FOR UPDATE OF b
                """, (rs, i) -> new Booking(id, rs.getString("user_id"), rs.getString("show_id"),
                rs.getString("status"), rs.getTimestamp("expires_at").toInstant(),
                rs.getTimestamp("starts_at").toInstant(), rs.getLong("total_paise")), id)
                .stream().findFirst().orElseThrow(() ->
                        new CheckoutException(404, "BOOKING_NOT_FOUND", "Booking not found."));
        if (!b.userId().equals(user)) throw CheckoutException.forbidden();
        return b;
    }

    public List<Detail> details(String user, String id) {
        return db.query("""
                SELECT b.*, m.title, t.name theatre, sc.name screen, sh.starts_at,
                    coalesce(e.status,'PENDING') email_status, coalesce(r.status,'NONE') refund_status,
                    ARRAY(SELECT s.label FROM booking_seats bs JOIN seats s ON s.id=bs.seat_id
                          WHERE bs.booking_id=b.id ORDER BY s.row_name,s.seat_number) labels
                FROM bookings b JOIN shows sh ON sh.id=b.show_id JOIN movies m ON m.id=sh.movie_id
                JOIN screens sc ON sc.id=sh.screen_id JOIN theatres t ON t.id=sc.theatre_id
                LEFT JOIN refunds r ON r.booking_id=b.id LEFT JOIN email_deliveries e ON e.booking_id=b.id
                WHERE b.user_id=? AND (CAST(? AS text) IS NULL OR b.id=?)
                ORDER BY b.created_at DESC,b.id
                """, (rs, i) -> new Detail(rs.getString("id"), rs.getString("show_id"), rs.getString("title"),
                rs.getString("theatre"), rs.getString("screen"), rs.getTimestamp("starts_at").toInstant()
                .atZone(ZoneId.of("Asia/Kolkata")).toOffsetDateTime(),
                Arrays.asList((String[]) rs.getArray("labels").getArray()), rs.getString("status"),
                rs.getLong("total_paise"), rs.getString("email_status"), rs.getString("refund_status")),
                user, id, id);
    }

    public void release(String id, String status) {
        db.update("""
                UPDATE show_seats SET status='AVAILABLE', booking_id=NULL
                WHERE booking_id=? AND status=?
                """, id, status);
    }

    public void expire(String id) {
        if (db.update("UPDATE bookings SET status='EXPIRED' WHERE id=? AND status='HELD'", id) == 1) {
            release(id, "HELD");
        }
    }
}
