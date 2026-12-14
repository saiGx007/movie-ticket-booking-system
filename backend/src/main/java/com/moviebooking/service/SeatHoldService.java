package com.moviebooking.service;

import com.moviebooking.dto.Checkout.*;
import com.moviebooking.exception.*;
import com.moviebooking.repository.ShowingRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SeatHoldService {
    private final NamedParameterJdbcTemplate sql;
    private final ShowingRepository shows;
    private final HoldExpiry expiry;

    public SeatHoldService(NamedParameterJdbcTemplate sql, ShowingRepository shows, HoldExpiry expiry) {
        this.sql = sql;
        this.shows = shows;
        this.expiry = expiry;
    }

    private record Seat(long id, String label, long price, String status) {}

    @Transactional
    public Hold hold(String user, HoldRequest request) {
        var labels = request.seatIds();
        if (labels.size() > 158 || new HashSet<>(labels).size() != labels.size()) throw CheckoutException.invalid();
        expiry.clean();
        var show = shows.findById(request.showId()).orElseThrow(ShowNotFoundException::new);
        var seats = sql.query("""
                SELECT ss.seat_id,s.label,s.price_paise,ss.status
                FROM show_seats ss JOIN seats s ON ss.seat_id=s.id
                WHERE ss.show_id=:show AND s.label IN (:labels)
                ORDER BY ss.id FOR UPDATE OF ss
                """, Map.of("show", request.showId(), "labels", labels),
                (rs,i) -> new Seat(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getString(4)));
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        if (!show.getStartsAt().isAfter(now) || seats.size() != labels.size()) throw CheckoutException.invalid();
        var conflicts = seats.stream().filter(s -> !s.status().equals("AVAILABLE")).map(Seat::label).toList();
        if (!conflicts.isEmpty()) throw new CheckoutException(conflicts);

        long subtotal = seats.stream().mapToLong(Seat::price).sum();
        long fee = roundedPercent(subtotal, 6);
        long gst = roundedPercent(fee, 18);
        long total = subtotal + fee + gst;
        String id = UUID.randomUUID().toString();
        Instant expires = now.plusSeconds(300);
        var db = sql.getJdbcTemplate();
        db.update("""
                INSERT INTO bookings(id,user_id,show_id,created_at,expires_at,subtotal_paise,fee_paise,gst_paise,total_paise)
                VALUES(?,?,?,?,?,?,?,?,?)
                """, id, user, request.showId(), Timestamp.from(now), Timestamp.from(expires), subtotal, fee, gst, total);
        db.batchUpdate("INSERT INTO booking_seats(booking_id,show_id,seat_id,price_paise) VALUES(?,?,?,?)",
                seats.stream().map(s -> new Object[]{id, request.showId(), s.id(), s.price()}).toList());
        int changed = db.update("""
                UPDATE show_seats ss SET status='HELD',booking_id=?
                FROM booking_seats bs WHERE bs.booking_id=? AND ss.show_id=bs.show_id AND ss.seat_id=bs.seat_id
                AND ss.status='AVAILABLE'
                """, id, id);
        if (changed != labels.size()) throw new IllegalStateException("Seat count changed");
        return new Hold(id, request.showId(), labels, "HELD", expires, subtotal, fee, gst, total);
    }

    private long roundedPercent(long paise, int percent) {
        return ((paise * percent + 5000) / 10000) * 100;
    }
}
