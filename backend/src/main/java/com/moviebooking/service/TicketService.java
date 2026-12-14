package com.moviebooking.service;

import com.moviebooking.dto.Checkout.*;
import com.moviebooking.exception.CheckoutException;
import com.moviebooking.repository.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketService {
    private final BookingRepository bookings;
    private final JdbcTemplate db;
    private final TicketRenderer renderer;

    public TicketService(BookingRepository bookings, JdbcTemplate db, TicketRenderer renderer) {
        this.bookings = bookings;
        this.db = db;
        this.renderer = renderer;
    }

    private String activeCode(String user, String id) {
        if (!bookings.lock(id, user).status().equals("CONFIRMED")) throw invalidTicket();
        return db.queryForList("SELECT code FROM tickets WHERE booking_id=? AND invalidated_at IS NULL",
                String.class, id).stream().findFirst().orElseThrow(this::invalidTicket);
    }

    @Transactional
    public byte[] qr(String user, String id) {
        return renderer.qr(activeCode(user, id));
    }

    @Transactional
    public byte[] pdf(String user, String id) {
        String code = activeCode(user, id);
        return renderer.pdf(bookings.details(user, id).get(0), code);
    }

    @Transactional
    public Validation validate(String staff, String code) {
        if (!Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM users WHERE id=? AND role IN ('STAFF','STAFF_ADMIN'))", Boolean.class, staff))) {
            throw CheckoutException.forbidden();
        }
        var ticket = db.queryForList("""
                SELECT b.id, b.user_id, b.status, t.invalidated_at FROM tickets t
                JOIN bookings b ON b.id=t.booking_id WHERE t.code=? FOR UPDATE OF b
                """, code);
        if (ticket.isEmpty()) throw new CheckoutException(404, "TICKET_NOT_FOUND", "Ticket not found.");
        var row = ticket.get(0);
        if (!"CONFIRMED".equals(row.get("status")) || row.get("invalidated_at") != null) throw invalidTicket();
        String id = (String) row.get("id");
        db.update("UPDATE tickets SET last_validated_at=clock_timestamp() WHERE booking_id=?", id);
        var detail = bookings.details((String) row.get("user_id"), id).get(0);
        return new Validation(true, id, detail.showId(), detail.seatIds());
    }

    private CheckoutException invalidTicket() {
        return new CheckoutException(409, "TICKET_INVALID", "Ticket is not valid.");
    }
}
