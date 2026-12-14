package com.moviebooking.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class RefundService {
    private final JdbcTemplate db;

    public RefundService(JdbcTemplate db) {
        this.db = db;
    }

    // Only simulated captures can receive simulated refunds.
    @Scheduled(fixedDelayString = "${app.refund-delay:5000}")
    public void process() {
        db.update("""
                UPDATE refunds r SET status='REFUNDED', updated_at=clock_timestamp(),
                       provider_id='refund_demo_' || r.booking_id
                FROM payments p JOIN bookings b ON b.id=p.booking_id
                WHERE r.booking_id=p.booking_id AND r.status='PENDING' AND b.status='CANCELLED'
                  AND p.key_id='demo_only' AND starts_with(p.payment_id,'pay_demo_')
                  AND p.amount_paise=b.total_paise AND p.captured_at IS NOT NULL
                """);
    }
}
