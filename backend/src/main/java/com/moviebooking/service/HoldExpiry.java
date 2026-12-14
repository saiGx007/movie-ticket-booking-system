package com.moviebooking.service;

import com.moviebooking.repository.BookingRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
public class HoldExpiry {
    private final JdbcTemplate db;
    private final BookingRepository bookings;

    public HoldExpiry(JdbcTemplate db, BookingRepository bookings) {
        this.db = db;
        this.bookings = bookings;
    }

    @Scheduled(fixedDelay = 15000)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void clean() {
        db.queryForList("""
                SELECT id FROM bookings WHERE status='HELD' AND expires_at<=clock_timestamp()
                ORDER BY expires_at,id FOR UPDATE SKIP LOCKED
                """, String.class).forEach(bookings::expire);
    }
}
