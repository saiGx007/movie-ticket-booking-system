package com.moviebooking.controller;

import com.moviebooking.dto.Checkout.Detail;
import com.moviebooking.exception.CheckoutException;
import com.moviebooking.repository.BookingRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/accounts")
public class AdminController {
    private final JdbcTemplate db;
    private final BookingRepository bookings;

    public AdminController(JdbcTemplate db, BookingRepository bookings) {
        this.db = db;
        this.bookings = bookings;
    }

    public record Account(String id, String name, String email, String role, Instant createdAt,
                          long bookingCount, long confirmedCount) {}

    private void requireAdmin(Jwt jwt) {
        boolean admin = Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM users WHERE id=? AND role IN ('ADMIN','STAFF_ADMIN'))",
                Boolean.class, jwt.getSubject()));
        if (!admin) throw CheckoutException.forbidden();
    }

    @GetMapping
    public List<Account> accounts(@AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        return db.query("""
                SELECT u.id, u.name, u.email, u.role, u.created_at, count(b.id) AS bookings,
                       count(b.id) FILTER (WHERE b.status='CONFIRMED') AS confirmed
                FROM users u LEFT JOIN bookings b ON b.user_id=u.id
                GROUP BY u.id ORDER BY u.created_at DESC, u.id
                """, (rs, row) -> new Account(rs.getString("id"), rs.getString("name"),
                rs.getString("email"), rs.getString("role"), rs.getTimestamp("created_at").toInstant(),
                rs.getLong("bookings"), rs.getLong("confirmed")));
    }

    @GetMapping("/{id}/bookings")
    public List<Detail> history(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        requireAdmin(jwt);
        return bookings.details(id, null);
    }
}
